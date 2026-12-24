#!/usr/bin/env python3
"""Reads insurers' and hospitals' public price files and keeps the few rows the site needs.

    python3 -I tools/prices/extract.py --out <rows.json> [--only <insurer id>] [--link <source id>=<url>]

The output is the input of build.js, which applies the publishing rules. See README.md.
The files are large and untrusted. They are downloaded to a temporary directory of their
own, read as streams, and deleted.
"""
import argparse
import contextlib
import csv
import gzip
import io
import json
import math
import os
import re
import shutil
import subprocess
import sys
import tempfile
import urllib.parse
import urllib.request
import zipfile
import zlib
from datetime import date, datetime

import ijson

CODES = frozenset({'77067', '77063', '77065', '77066', 'G0279', '76641', '76642'})
CODE_TYPES = ('CPT', 'HCPCS')
AREA = 'Denver area'
HERE = os.path.dirname(os.path.realpath(__file__))
REPOSITORY = os.path.dirname(os.path.dirname(HERE))

PEEK = 1 << 20          # how much of a file is looked at to choose a reader
CHUNK = 1 << 20         # how much is read at a time while looking for in_network
LINE_LIMIT = 1 << 29    # a longer line means the file is not laid out one item per line
FIELD_LIMIT = 1 << 28   # the longest cell read from a hospital's table

# ZIP codes whose county is Adams, Arapahoe, Boulder, Broomfield, Denver, Douglas or
# Jefferson, Colorado. How the list was made is in README.md.
DENVER_AREA_ZIPS = frozenset((
    # Adams
    '80019 80022 80024 80030 80031 80037 80045 80102 80136 80221 80229 80233 '
    '80234 80241 80260 80601 80602 80614 80640 '
    # Arapahoe
    '80010 80011 80012 80013 80014 80015 80016 80017 80018 80040 80041 80042 '
    '80044 80046 80047 80103 80105 80110 80111 80112 80113 80120 80121 80122 '
    '80137 80150 80151 80155 80160 80161 80162 80163 80165 80166 80247 '
    # Boulder
    '80025 80026 80027 80301 80302 80303 80304 80305 80306 80307 80308 80309 '
    '80310 80314 80455 80466 80471 80481 80501 80502 80503 80504 80510 80533 '
    '80540 80544 '
    # Broomfield
    '80020 80023 80038 '
    # Denver
    '80201 80202 80203 80204 80205 80206 80207 80208 80209 80210 80211 80212 '
    '80216 80217 80218 80219 80220 80222 80223 80224 80225 80230 80231 80236 '
    '80237 80238 80239 80243 80244 80246 80248 80249 80250 80256 80257 80259 '
    '80261 80262 80263 80264 80265 80266 80271 80273 80274 80281 80290 80291 '
    '80293 80294 80299 '
    # Douglas
    '80104 80108 80109 80116 80118 80124 80125 80126 80129 80130 80131 80134 '
    '80135 80138 '
    # Jefferson
    '80001 80002 80003 80004 80005 80006 80007 80021 80033 80034 80035 80036 '
    '80123 80127 80128 80214 80215 80226 80227 80228 80232 80235 80401 80402 '
    '80403 80419 80425 80433 80437 80439 80453 80454 80457 80465 80470 '
).split())


class UnsupportedLayout(Exception):
    """The file is laid out in a way this tool does not read."""


class DownloadError(Exception):
    """The file could not be fetched."""


class UndatedFile(Exception):
    """The file has no last-updated date that can be read."""


class _NotLineLayout(Exception):
    """The insurer file does not have one item per line after all."""


def _amount(value):
    """Whether a value is a price: a finite number above zero."""
    try:
        return (isinstance(value, (int, float)) and not isinstance(value, bool)
                and math.isfinite(value) and value > 0)
    except OverflowError:   # an integer too large to be a price
        return False


@contextlib.contextmanager
def _file_data():
    """Data that is not the shape the schema says makes the file unreadable. Used only
    around the code that takes a file's values apart."""
    try:
        yield
    except (KeyError, TypeError, ValueError, AttributeError, OverflowError) as error:
        raise UnsupportedLayout('the data is not as expected: %s %s' % (type(error).__name__, error)) from None


def _date(text):
    """YYYY-MM-DD, or '' if it cannot be read. build.js treats '' as too old."""
    text = str(text or '').strip()
    for pattern, form in ((r'\d{4}-\d{2}-\d{2}', '%Y-%m-%d'), (r'\d{1,2}/\d{1,2}/\d{4}', '%m/%d/%Y')):
        found = re.match(pattern, text)
        if found:
            try:
                return datetime.strptime(found.group(0), form).date().isoformat()
            except ValueError:
                return ''
    return ''


# ---------------- Insurer files (Transparency in Coverage) ----------------

TYPES = {'negotiated': 'negotiated', 'fee schedule': 'negotiated', 'percentage': 'percentage'}


def _npis_in(group):
    """The provider numbers in a provider group, as strings."""
    found = {str(int(n)) for n in group.get('npi') or []}
    tin = group.get('tin') or {}
    if tin.get('type') == 'npi':
        found.add(str(tin.get('value')))
    return found


def _plain(name):
    return ' '.join(str(name).lower().split())


class _Collector:
    """Gathers the wanted rates and references, in whatever order the file gives them."""

    def __init__(self, npis, codes, network=None):
        self.npis, self.codes = set(npis), set(codes)
        self.network = network      # the network's name as the file writes it, if it is to be checked
        self.names = {}     # the networks the file names, by their plain form
        self.met = False    # whether any group names the wanted one
        self.rates = []     # (row without npi, its network, wanted inline (npi, network), reference ids)
        self.refs = {}      # reference id -> wanted (npi, network)
        self.seen = set()   # ids the rates use that the references list
        self.remote = set()  # those whose providers are listed in another file
        self._needed = None  # ids the rates use; all items come before the first reference

    def item(self, item):
        with _file_data():
            self._item(item)

    def _on_network(self, part):
        """Whether part is marked with the wanted network; None if it names no network."""
        names = part.get('network_name')
        if not names:
            return None
        names = {_plain(n): str(n) for n in ([names] if isinstance(names, str) else names)}
        for plain, name in names.items():
            self.names.setdefault(plain, name)
        if self.network is None:
            return None
        ours = _plain(self.network) in names
        self.met = self.met or ours
        return ours

    def _wanted(self, holder):
        """The wanted (npi, on the network or not) in a reference's or a rate's own provider groups.
        A group's own mark comes before that of what holds it."""
        above, found = self._on_network(holder), set()
        for group in holder.get('provider_groups') or []:
            mark = self._on_network(group)
            mark = above if mark is None else mark
            found.update((npi, mark) for npi in _npis_in(group) & self.npis)
        return found

    def _item(self, item):
        code = str(item.get('billing_code'))
        if (code not in self.codes
                or item.get('billing_code_type') not in (None,) + CODE_TYPES
                or str(item.get('negotiation_arrangement') or 'ffs').lower() != 'ffs'):
            return
        for rate in item.get('negotiated_rates') or []:
            inline, mark = self._wanted(rate), self._on_network(rate)
            ids = [int(i) for i in rate.get('provider_references') or []]
            if not inline and not ids:
                continue
            for price in rate.get('negotiated_prices') or []:
                kind = TYPES.get(price.get('negotiated_type'))
                # Inpatient prices are not for these scans. Older files have no setting.
                if (kind is None or str(price.get('setting') or '').lower() == 'inpatient'
                        or not _amount(price.get('negotiated_rate'))):
                    continue
                self.rates.append(({
                    'code': code,
                    'rate': price['negotiated_rate'],
                    'type': kind,
                    'cls': price.get('billing_class'),
                    'mod': [str(m) for m in price.get('billing_code_modifier') or [] if m],
                    # CSTM-00 is the schema's code for every place of service, the office included.
                    'office': bool({'11', 'CSTM-00'} & set(price.get('service_code') or [])),
                }, mark, inline, ids))

    def needed(self):
        if self._needed is None:
            self._needed = {i for _, _, _, ids in self.rates for i in ids}
        return self._needed

    def reference(self, entry):
        """Keeps only what the rates use, so memory does not grow with the references."""
        with _file_data():
            self._reference(entry)

    def _reference(self, entry):
        key = int(entry['provider_group_id'])
        if key not in self.needed():
            return
        self.seen.add(key)
        if 'provider_groups' not in entry and entry.get('location'):
            self.remote.add(key)
        wanted = self._wanted(entry)
        if wanted:
            self.refs.setdefault(key, set()).update(wanted)

    def rows(self, warnings):
        needed = self.needed()
        if self.remote:
            raise UnsupportedLayout('some provider lists are kept in separate files')
        if needed and not self.seen:
            raise UnsupportedLayout('rates point at provider references that are not in the file')
        unresolved = len(needed - self.seen)
        if unresolved and warnings is not None:
            warnings.append('%d provider reference id%s used by the rates %s not in the file' % (
                (unresolved, '', 'is') if unresolved == 1 else (unresolved, 's', 'are')))
        checked = bool(self.names) and self.network is not None
        if checked and not self.met:
            raise UnsupportedLayout('the file names networks, but not "%s"' % self.network)
        if len(self.names) > 1 and not checked and warnings is not None:
            warnings.append('the file names several networks and all of them were read, because networkLabel is not set: '
                            + '; '.join(sorted(self.names.values())))

        def kept(npi_mark, rate_mark):
            marks = (npi_mark, rate_mark)
            # In a file that marks its groups, one with no mark cannot be told to be on the network.
            return False not in marks and (True in marks or not checked)

        rows = {}
        for row, mark, inline, ids in self.rates:
            groups = inline.union(*(self.refs.get(i, ()) for i in ids))
            for npi in sorted({npi for npi, group_mark in groups if kept(group_mark, mark)}):
                full = dict(npi=npi, **row)
                rows[json.dumps(full, sort_keys=True)] = full
        return list(rows.values())


IN_NETWORK = re.compile(rb'"in_network"\s*:\s*\[')
UPDATED = re.compile(rb'"last_updated_on"\s*:\s*"([^"]*)"')
OVERLAP = 4096      # carried between chunks, so that nothing is missed where they meet


class _Dated:
    """Looks for the last-updated date in chunks as they go past."""

    def __init__(self):
        self.value, self._tail = None, b''

    def see(self, chunk):
        if self.value is None:
            text = self._tail + chunk
            found = UPDATED.search(text)
            if found:
                self.value = found.group(1).decode()
            self._tail = text[-OVERLAP:]


class _Joined:
    """Byte strings and streams read one after another, as ijson reads a file."""

    def __init__(self, *parts, seen=None):
        self.parts = [io.BytesIO(p) if isinstance(p, bytes) else p for p in parts]
        self.seen = seen

    def read(self, size=-1):
        while size and self.parts:
            chunk = self.parts[0].read(size)
            if chunk:
                if self.seen:
                    self.seen(chunk)
                return chunk
            self.parts.pop(0)
        return b''


class _Upto:
    """The first so many bytes of a stream."""

    def __init__(self, stream, length):
        self.stream, self.left = stream, length

    def read(self, size=-1):
        chunk = self.stream.read(self.left if size < 0 else min(size, self.left))
        self.left -= len(chunk)
        return chunk


def _references(source, found):
    """Streams the provider references in source, until every one the rates use has been met."""
    needed = found.needed()
    for entry in ijson.items(source, 'provider_references.item', use_float=True):
        found.reference(entry)
        if needed <= found.seen:
            break


def _read_by_line(stream, found, codes):
    """For files with one in_network item per line: only lines naming a wanted code are parsed.
    What comes before and after the items is streamed, never held. Returns the date."""
    quoted = [b'"%s"' % c.encode() for c in codes]
    dated = _Dated()
    window, offset = b'', 0
    while True:
        chunk = stream.read(CHUNK)
        if not chunk:
            raise _NotLineLayout()
        dated.see(chunk)
        window += chunk
        opening = IN_NETWORK.search(window)
        if opening:
            break
        offset += len(window[:-OVERLAP])
        window = window[-OVERLAP:]
    start = offset + opening.start()    # where the part before the items ends
    after = window[opening.end():]
    while b'\n' not in after and len(after) < OVERLAP:
        more = stream.read(OVERLAP)
        if not more:
            break
        after += more
    first, newline, after = after.partition(b'\n')
    if not newline or first.strip():
        raise _NotLineLayout()

    buffered = io.BytesIO(after)

    def piece(size):
        """The next line, or as much of it as size allows."""
        line = buffered.readline(size)
        if not line.endswith(b'\n') and len(line) < size:
            line += stream.readline(size - len(line))
        return line

    while True:
        line = piece(CHUNK)
        while line.isspace() and not line.endswith(b'\n'):
            line = piece(CHUNK)
        # The line that closes the items may also hold all the references: leave it unread.
        if line.lstrip().startswith(b']'):
            break
        parts, length, tail = [line], len(line), line
        while tail and not tail.endswith(b'\n') and length < LINE_LIMIT:
            more = piece(min(CHUNK, LINE_LIMIT - length))
            if not more:    # the file ends here
                break
            # Only an entry in the references has this key; the items have ended mid-line.
            if b'"provider_group_id"' in tail[-32:] + more:
                raise _NotLineLayout()
            parts.append(more)
            length += len(more)
            tail = tail[-32:] + more
        if not length or length >= LINE_LIMIT or b'"provider_group_id"' in line:
            raise _NotLineLayout()
        text = b''.join(parts).strip()
        text = text.rstrip(b',')
        if not (text.startswith(b'{') and text.endswith(b'}')):
            raise _NotLineLayout()
        if not any(q in text for q in quoted):
            continue
        try:
            item = json.loads(text)
        except ValueError:
            raise _NotLineLayout() from None
        if 'billing_code' not in item or 'negotiated_rates' not in item:
            raise _NotLineLayout()
        found.item(item)

    # The rest of the document, read to its end so that a cut file does not pass.
    rest = _Joined(b'{"_":0', line.lstrip()[1:], buffered, stream, seen=dated.see)
    try:
        for entry in ijson.items(rest, 'provider_references.item', use_float=True):
            found.reference(entry)
        if not found.needed() <= found.seen:    # the references came before the items
            stream.seek(0)
            _references(_Joined(_Upto(stream, start), b'"_":0}'), found)
    except ijson.JSONError:     # what looked like the end of the items was not
        raise _NotLineLayout() from None
    return dated.value


def _read_whole(stream, found, head):
    """Any other layout: a streaming parse, rates first and then the references they use."""
    stream.seek(0)
    items = 0
    for item in ijson.items(stream, 'in_network.item', use_float=True):
        items += 1
        found.item(item)
    if not items:   # an empty list is a price file; no list at all is some other kind of file
        stream.seek(0)
        if not any(prefix == 'in_network' and event == 'start_array'
                   for prefix, event, _ in ijson.parse(stream)):
            raise UnsupportedLayout('no in_network list; not a file of agreed rates')
    if found.needed():
        stream.seek(0)
        _references(stream, found)
    dated = UPDATED.search(head)
    if dated:
        return dated.group(1).decode()
    stream.seek(0)
    return next(ijson.items(stream, 'last_updated_on'), None)


def read_insurer_file(stream, npis, codes, warnings=None, network=None):
    """stream: the JSON, as a seekable binary stream. Returns (last_updated, rows), one row for
    each wanted provider number: {npi, code, rate, type, cls, mod, office}. Anything in the file
    that could not be followed is added to the warnings list, if one is given. network is the
    network's name as the file writes it: where the file marks its provider groups with network
    names, only groups marked with this one count."""
    head = stream.read(PEEK)
    stream.seek(0)
    if b'\n' in head:
        found = _Collector(npis, codes, network)
        try:
            updated = _read_by_line(stream, found, codes)
            return _date(updated), found.rows(warnings)
        except _NotLineLayout:
            pass
    found = _Collector(npis, codes, network)
    updated = _read_whole(stream, found, head)
    return _date(updated), found.rows(warnings)


# ---------------- Hospital files (CMS layout, one row per payer) ----------------

# Words that mark a line of business the site does not speak for. Matched as whole words.
OTHER_COVERAGE = ('medicare', 'mcr', 'ma', 'advantage', 'senior', 'medicaid', 'mcd', 'health first',
                  'chp', 'child health', 'dual', 'dsnp', 'd snp', 'tricare', 'va', 'veterans', 'ccn',
                  'work comp', 'workers', 'comp', 'compensation', 'auto',
                  # Plans a company or a hospital runs for its own staff.
                  'employee', 'employees', 'employer')
PRODUCT_TYPES = ('PPO', 'HMO', 'POS', 'EPO')
# How hospitals shorten a network's name.
NETWORK_NAMES = {'open access plus': ['OAP']}
# What a payer's name may hold beside the company's own. Any other word can mean another product.
NAME_WORDS = frozenset(('blue cross shield bcbs permanente health healthcare care insurance life plan plans '
                        'company co corporation corp inc llc of and the colorado commercial '
                        + ' '.join(PRODUCT_TYPES).lower()).split())
PAYER_NAMES = {
    'unitedhealthcare': ['unitedhealthcare', 'united healthcare', 'uhc'],
    'kaiserpermanente': ['kaiser'],
}


def payer_words_for(insurer):
    """(words that name the company, words that name the plan) for a networks.json entry."""
    squashed = re.sub(r'[^a-z]', '', insurer['name'].lower())
    company = PAYER_NAMES.get(squashed, [insurer['name'].split()[0].lower()])
    network = insurer['network']
    types = [t for t in PRODUCT_TYPES if _has(network, t) and t != network]
    return company, [network] + types + NETWORK_NAMES.get(network.lower(), [])


def _spaced(text):
    return ' %s ' % ' '.join(re.findall(r'[a-z0-9]+', str(text).lower()))


def _has(text, words):
    """Whether the words appear in the text as whole words."""
    return _spaced(words) in _spaced(text)


def _is_company(payer, names):
    """Whether a payer column holds one of the company's names and nothing that sets it apart."""
    return any(_has(payer, name) and NAME_WORDS.issuperset(_spaced(payer).replace(_spaced(name), ' ').split())
               for name in names)


def _money(text):
    """The price in a cell, or None if it does not hold an amount above zero."""
    try:
        amount = float(str(text).replace('$', '').replace(',', '').strip())
    except ValueError:
        return None
    return amount if _amount(amount) else None


def _column(name):
    return '|'.join(part.strip() for part in name.strip().lower().split('|'))


def read_hospital_file(stream, payer_words, codes):
    """stream: a seekable binary stream of the CSV. payer_words: as payer_words_for gives.
    Returns (last_updated, rows) of {code, rate, gross, label}. rate is None where the row is not
    this plan's dollar price; such rows are kept for the list price, or, with percent set, to show
    that this plan pays a percentage of charges. label is the row's
    "payer | plan", for a person checking what was matched."""
    opening = stream.read(64).lstrip(b'\xef\xbb\xbf \t\r\n')
    stream.seek(0)
    if opening[:1] in (b'{', b'['):
        raise UnsupportedLayout('a JSON file; only the CSV layout with one row per payer is read')
    text = io.TextIOWrapper(stream, encoding='utf-8-sig', errors='replace', newline='')
    try:
        return _hospital_rows(csv.reader(text), payer_words, codes)
    except csv.Error as error:
        raise UnsupportedLayout('the table cannot be read: %s' % error) from None
    finally:
        text.detach()


def _hospital_rows(reader, payer_words, codes):
    csv.field_size_limit(FIELD_LIMIT)
    preamble = []
    for line in reader:
        names = [_column(n) for n in line]
        if 'code|1' in names:
            break
        preamble.append(line)
        if len(preamble) > 10:
            raise UnsupportedLayout('no column header row was found')
    else:
        raise UnsupportedLayout('no column header row was found')
    at = {name: i for i, name in enumerate(names)}
    needed = ('setting', 'modifiers', 'standard_charge|gross', 'payer_name', 'plan_name', 'standard_charge|negotiated_dollar')
    missing = [n for n in needed if n not in at]
    if missing:
        raise UnsupportedLayout('not the one-row-per-payer layout; no column ' + ', '.join(missing))

    updated = ''
    if len(preamble) > 1:
        fields = dict(zip((_column(n) for n in preamble[0]), preamble[1]))
        updated = _date(fields.get('last_updated_on'))

    code_columns = [n for n in names if re.fullmatch(r'code\|\d+', n)]
    company, plan = payer_words
    rows = {}
    for line in reader:
        def value(name):
            i = at.get(name)
            return line[i].strip() if i is not None and i < len(line) else ''

        matched = {value(c).upper() for c in code_columns
                   if value(c).upper() in codes
                   and (c + '|type' not in at or value(c + '|type').upper() in CODE_TYPES)}
        if (len(matched) != 1
                or value('setting').lower() not in ('outpatient', 'both')
                or value('billing_class').lower() == 'professional'
                or value('modifiers')):
            continue
        payer, plan_name = value('payer_name'), value('plan_name')
        ours = (_is_company(payer, company)
                and any(_has(plan_name, w) for w in plan)
                and not any(_has(label, w) for label in (payer, plan_name) for w in OTHER_COVERAGE))
        method = value('standard_charge|methodology').lower()
        # A dollar cell beside a percentage or a formula is an estimate, not an agreed price.
        derived = (method == 'per diem' or 'percent' in method
                   or value('standard_charge|negotiated_percentage')
                   or value('standard_charge|negotiated_algorithm'))
        rate = None
        if ours and not derived:
            rate = _money(value('standard_charge|negotiated_dollar'))
        gross = _money(value('standard_charge|gross'))
        percent = bool(ours and ('percent' in method or value('standard_charge|negotiated_percentage')))
        if rate is None and gross is None and not percent:
            continue
        code = matched.pop()
        label = '%s | %s' % (payer, plan_name)
        row = {'code': code, 'rate': rate, 'gross': gross, 'label': label}
        if percent:
            row['percent'] = True
        rows[(code, rate, gross, label, percent)] = row
    return updated, list(rows.values())


# ---------------- Radiologist groups (federal provider registry) ----------------

REGISTRY = 'https://npiregistry.cms.hhs.gov/api/?version=2.1&'
SEARCHES = ('Radiology', 'Diagnostic Radiology', 'Mammography')
PAGE, LAST_SKIP = 200, 1000     # the registry's own limits


def _reads_scans(code):
    """Radiology physician groups (2085...) and radiology or mammography centres (261QR02...),
    leaving out radiation oncology and therapy, which do not read scans."""
    return code.startswith(('2085', '261QR02')) and code not in ('2085R0001X', '2085R0203X')


def reading_group_npis(fetch):
    """fetch(url) returns the registry's JSON answer, as text, bytes or already parsed.
    Returns the provider numbers of radiology organisations practising in the seven counties."""
    found = set()
    for search in SEARCHES:
        for skip in range(0, LAST_SKIP + 1, PAGE):
            query = {'enumeration_type': 'NPI-2', 'state': 'CO', 'address_purpose': 'LOCATION',
                     'taxonomy_description': search, 'limit': PAGE, 'skip': skip}
            answer = fetch(REGISTRY + urllib.parse.urlencode(query))
            if isinstance(answer, (str, bytes)):
                answer = json.loads(answer)
            if 'results' not in answer:
                raise RuntimeError('the provider registry refused the query: %s' % answer.get('Errors'))
            for entry in answer['results']:
                if (entry.get('enumeration_type') == 'NPI-2'
                        and any(_reads_scans(t.get('code', '')) for t in entry.get('taxonomies', []))
                        and any(a.get('address_purpose') == 'LOCATION' and a.get('state') == 'CO'
                                and str(a.get('postal_code', ''))[:5] in DENVER_AREA_ZIPS
                                for a in entry.get('addresses', []))):
                    found.add(str(entry['number']))
            if len(answer['results']) < PAGE:
                break
        else:
            raise RuntimeError('the registry has more "%s" entries than it will hand out' % search)
    return found


def http_fetch(url):
    with urllib.request.urlopen(url, timeout=60) as response:
        return response.read()


# ---------------- Downloading ----------------

def curl_download(url, path, tries=50):
    """Downloads to path, picking up where it left off when the connection is cut."""
    command = ['curl', '--fail', '--location', '--globoff', '--silent', '--proto', '=https',
               '--speed-limit', '1', '--speed-time', '120', '--user-agent', 'Mozilla/5.0',
               '--continue-at', '-', '--output', path, '--', url]
    for _ in range(tries):
        status = subprocess.run(command).returncode
        if status == 0:
            return
        if status == 33 and os.path.exists(path):   # the server will not resume
            os.remove(path)
    raise DownloadError('the download failed %d times (curl exit %d)' % (tries, status))


@contextlib.contextmanager
def open_download(path):
    """The file's contents as a seekable binary stream, whether plain, gzipped or zipped."""
    with open(path, 'rb') as raw:
        magic = raw.read(4)
        raw.seek(0)
        if magic.startswith(b'PK'):
            with zipfile.ZipFile(raw) as archive:
                members = [m for m in archive.infolist() if m.filename.lower().endswith(('.json', '.csv'))]
                if len(members) != 1:
                    raise UnsupportedLayout('the zip does not hold exactly one JSON or CSV file')
                try:
                    member = archive.open(members[0])
                except (NotImplementedError, RuntimeError) as error:    # compression or password
                    raise UnsupportedLayout('the zip cannot be opened: %s' % error) from None
                with member:
                    yield member
        elif magic.startswith(b'\x1f\x8b'):
            with gzip.GzipFile(fileobj=raw) as unzipped, io.BufferedReader(unzipped, PEEK) as stream:
                yield stream
        else:
            yield raw


# ---------------- Command line ----------------

def _load(path):
    with open(path, encoding='utf-8') as f:
        return json.load(f)


def _check(places, insurers):
    known = {p['id'] for p in places}
    for insurer in insurers:
        for source in insurer['files']:
            where = '%s, file "%s"' % (insurer['id'], source['id'])
            if source['kind'] not in ('insurer', 'hospital'):
                raise SystemExit(where + ': kind must be insurer or hospital')
            unknown = [p for p in source.get('for') or [] if p not in known]
            if unknown:
                raise SystemExit(where + ': no such place: ' + ', '.join(unknown))
            if source['kind'] == 'hospital' and not source.get('for'):
                raise SystemExit(where + ': a hospital file must say which places it is for')


def _npis_for(source, places):
    """The provider numbers a file is for. An insurer file with no list is for every place."""
    wanted = source.get('for')
    return {n for p in places if not wanted or p['id'] in wanted for n in p['npis']}


def _read(path, insurer, source, places, groups, out, warnings):
    """Reads one downloaded file for one insurer, adding its rows to out. Returns the file's date."""
    label = {'insurer': insurer['id'], 'source': source['id']}
    npis = _npis_for(source, places)
    hospital = source['kind'] == 'hospital'
    found = []
    with open_download(path) as stream:
        if hospital:
            updated, rows = read_hospital_file(stream, payer_words_for(insurer), CODES)
        else:
            updated, rows = read_insurer_file(stream, npis | groups, CODES, found, source.get('networkLabel'))
    if not updated:
        raise UndatedFile('no readable last-updated date')
    for warning in found:
        warnings.append('%s (%s): %s' % (source['id'], insurer['id'], warning))
        print('Warning: ' + warnings[-1], file=sys.stderr)
    if hospital:
        for npi in sorted(npis):
            out['hospitalRows'] += [dict(label, npi=npi, **row) for row in rows]
        count = sum(row['rate'] is not None for row in rows)
    else:
        ours = [dict(label, **row) for row in rows if row['npi'] in npis]
        out['rows'] += ours
        out['readingRows'] += [
            dict(label, npi=row['npi'], code=row['code'], rate=row['rate']) for row in rows
            if row['npi'] in groups and row['cls'] == 'professional'
            and row['mod'] == ['26'] and row['type'] == 'negotiated']
        count = len(ours)
    print('  %s: dated %s, %d rates for the listed places' % (insurer['id'], updated, count), file=sys.stderr)
    return updated


# What a bad or unreachable file raises. Anything else is a fault in this tool, and stops the run.
UNREADABLE = (UnsupportedLayout, UndatedFile, ijson.JSONError, json.JSONDecodeError, UnicodeDecodeError,
              csv.Error, EOFError, zlib.error, gzip.BadGzipFile, zipfile.BadZipFile)


def _skip(skipped, source, message):
    """Records a file that gave no rows, and says so."""
    reason = ' '.join(message.split())
    print('Skipped %s (%s): %s' % (source['id'], source['url'], reason), file=sys.stderr)
    entry = {'source': source['id'], 'reason': reason}
    if entry not in skipped:
        skipped.append(entry)


LINK_USAGE = '--link takes <source-id>=<https link>'


def _links(given, insurers):
    """{source id: download link} from the --link options. A link is private: no message
    here shows what was typed, except an id that is one."""
    known = {source['id'] for insurer in insurers for source in insurer['files']}
    links = {}
    for value in given:
        source, equals, link = value.partition('=')
        if not equals or not re.fullmatch(r'[\w.-]+', source):
            raise SystemExit(LINK_USAGE)
        if source not in known:
            raise SystemExit('--link names source "%s", which is not listed' % source)
        if not link.startswith('https://'):
            raise SystemExit('the link for "%s" must start with https://' % source)
        links[source] = link
    return links


def _without_links(error, links):
    """The error's message, with any private link replaced by its source id."""
    text = str(error)
    for source, link in links.items():
        text = text.replace(link, source)
    return text or type(error).__name__


def main(argv=None, download=curl_download, fetch=http_fetch):
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument('--out', required=True, help='where to write the rows')
    parser.add_argument('--only', help='read the files of one insurer only')
    parser.add_argument('--places', default=os.path.join(HERE, 'places.json'))
    parser.add_argument('--networks', default=os.path.join(HERE, 'networks.json'))
    parser.add_argument('--link', action='append', default=[], metavar='SOURCE=URL',
                        help='download that source from this link, which is not written anywhere')
    args, unknown = parser.parse_known_args(argv)
    if unknown:     # argparse would print them, and one may be a private link
        parser.error('unrecognised argument, not shown in case it holds a link; ' + LINK_USAGE)

    out_path = os.path.realpath(args.out)
    if not os.path.isdir(os.path.dirname(out_path)):
        raise SystemExit('the folder for --out does not exist: ' + args.out)
    if os.path.commonpath((out_path, REPOSITORY)) == REPOSITORY:
        raise SystemExit('--out must be outside the repository: ' + args.out)
    places = [dict(p, npis=[str(n) for n in p['npis']]) for p in _load(args.places)]
    insurers = _load(args.networks)
    links = _links(args.link, insurers)
    if args.only:
        insurers = [i for i in insurers if i['id'] == args.only]
        if not insurers:
            raise SystemExit('no insurer "%s" in %s' % (args.only, args.networks))
    _check(places, insurers)

    uses = {}   # download address -> the sources read from it
    for insurer in insurers:
        for source in insurer['files']:
            uses.setdefault(links.get(source['id'], source['url']), []).append((insurer, source))
    # Hospital files first: they are small, so a layout that cannot be read shows up early.
    addresses = sorted(uses, key=lambda a: any(s['kind'] == 'insurer' for _, s in uses[a]))

    groups = set()
    if any(s['kind'] == 'insurer' for i in insurers for s in i['files']):
        groups = reading_group_npis(fetch)
        print('%d radiology organisations in the area' % len(groups), file=sys.stderr)

    out = {'rows': [], 'hospitalRows': [], 'readingRows': []}
    dates, skipped, warnings = {}, [], []
    with tempfile.TemporaryDirectory(prefix='price-files-') as base:
        for address in addresses:
            # Only the public url from networks.json and the source ids are ever shown.
            print('%s: %s' % (', '.join(sorted({s['id'] for _, s in uses[address]})),
                              uses[address][0][1]['url']), file=sys.stderr)
            folder = tempfile.mkdtemp(dir=base)
            path = os.path.join(folder, 'download')
            try:
                try:
                    download(address, path)
                except DownloadError as error:
                    for _, source in uses[address]:
                        _skip(skipped, source, _without_links(error, links))
                    continue
                for insurer, source in uses[address]:
                    try:
                        dates[insurer['id'], source['id']] = _read(path, insurer, source, places, groups, out, warnings)
                    except UNREADABLE as error:
                        _skip(skipped, source, _without_links(error, links))
            finally:
                shutil.rmtree(folder)
    if not dates:
        raise SystemExit('No file could be read. Nothing was written.')

    result = {
        'today': date.today().isoformat(),
        'area': AREA,
        'places': places,
        'insurers': [{
            'id': i['id'], 'name': i['name'], 'network': i['network'], 'note': i.get('note', ''),
            **({'localNetwork': i['localNetwork']} if i.get('localNetwork') else {}),
            # Every configured file is listed, as build.js needs. No date means it was not read.
            'sources': [{'id': s['id'], 'title': s['title'], 'date': dates.get((i['id'], s['id']), ''),
                         'url': s['url'], 'kind': s['kind']} for s in i['files']],
        } for i in insurers],
    }
    result.update(out)
    result['skipped'] = skipped
    result['warnings'] = warnings
    with open(args.out, 'w', encoding='utf-8') as f:
        json.dump(result, f, indent=1, allow_nan=False)
        f.write('\n')


if __name__ == '__main__':
    main()
