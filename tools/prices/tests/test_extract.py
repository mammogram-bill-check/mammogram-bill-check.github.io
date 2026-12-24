"""Tests for extract.py, run on small made-up files.

    python3 -m unittest discover -s tools/prices/tests
"""
import contextlib
import csv
import gzip
import io
import json
import os
import shutil
import subprocess
import sys
import tempfile
import tracemalloc
import unittest
import unittest.mock
import zipfile
from datetime import date

HERE = os.path.dirname(os.path.abspath(__file__))
FIXTURES = os.path.join(HERE, 'fixtures')
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(HERE))

import extract  # noqa: E402

CODES = extract.CODES
NPIS = {'1111111111', '2222222222'}
INSURER_URL = 'https://files.example/insurer.json.gz'
HOSPITAL_URL = 'https://files.example/hospital.csv'


def fixture(name):
    with open(os.path.join(FIXTURES, name), 'rb') as f:
        return f.read()


def gz(data):
    return gzip.GzipFile(fileobj=io.BytesIO(gzip.compress(data)))


def document():
    return json.loads(fixture('insurer.json'))


def compact(value):
    return json.dumps(value, separators=(',', ':'))


def one_item_per_line(doc, refs_after=False):
    """The layout some insurers use: the references on one line, then one item on each."""
    head = {k: v for k, v in doc.items() if k not in ('provider_references', 'in_network')}
    refs = '"provider_references":' + compact(doc['provider_references'])
    items = ',\n'.join(compact(i) for i in doc['in_network'])
    text = compact(head)[:-1] + ',\n'
    if refs_after:
        text += '"in_network":[\n' + items + '\n],\n' + refs + '\n}\n'
    else:
        text += refs + ',\n"in_network":[\n' + items + '\n]}\n'
    return text.encode()


def references_beside_the_bracket(doc, newline=True):
    """Items one to a line, with the references after them on the line that closes the array."""
    data = one_item_per_line(doc, refs_after=True)
    assert data.count(b'\n],\n') == 1
    return data.replace(b'\n],\n', (b'\n' if newline else b'') + b'],')


def row(npi, code, rate, type_='negotiated', cls='professional', mod=(), office=True):
    return {'npi': npi, 'code': code, 'rate': rate, 'type': type_, 'cls': cls, 'mod': list(mod), 'office': office}


EXPECTED = [
    row('1111111111', '77067', 150),
    row('1111111111', '77067', 90, mod=['TC']),
    row('1111111111', '77067', 40, mod=['26'], office=False),
    row('2222222222', '77066', 816.5, cls='institutional', office=False),
    row('2222222222', '77066', 37, type_='percentage', cls='institutional', office=False),
    row('2222222222', '77066', 820, cls='institutional', office=False),
    row('2222222222', '77066', 821, cls='institutional', office=False),
    row('1111111111', '76642', 125),
    row('1111111111', 'G0279', 60),
    row('1111111111', '77065', 210),
]


def in_order(rows):
    return sorted(rows, key=lambda r: json.dumps(r, sort_keys=True))


class InsurerFile(unittest.TestCase):
    def read(self, data):
        updated, rows = extract.read_insurer_file(gz(data), NPIS, CODES)
        self.assertEqual(updated, '2026-12-01')
        return in_order(rows)

    def test_one_single_line_document(self):
        self.assertEqual(self.read(fixture('insurer.json')), in_order(EXPECTED))

    def test_one_item_per_line_gives_identical_rows(self):
        doc = document()
        for data in (one_item_per_line(doc), one_item_per_line(doc, refs_after=True),
                     one_item_per_line(doc).replace(b'"billing_code":', b'"billing_code": ')):
            self.assertEqual(self.read(data), in_order(EXPECTED))

    def test_the_code_for_every_place_of_service_counts_as_the_office(self):
        office = {r['code']: r['office'] for r in self.read(fixture('insurer.json')) if r['mod'] == []}
        self.assertIs(office['77065'], True)    # only CSTM-00 is listed
        self.assertIs(office['77066'], False)   # no place of service at all

    def test_one_item_per_line_takes_the_line_reader(self):
        with unittest.mock.patch.object(extract, '_read_whole', side_effect=AssertionError('parsed whole')):
            self.assertEqual(self.read(one_item_per_line(document())), in_order(EXPECTED))

    def test_other_line_breaks_fall_back_to_a_full_parse(self):
        doc = document()
        pretty = json.dumps(doc, indent=2).encode()
        header_then_one_line = b'{\n' + compact(doc).encode()[1:]
        two_on_a_line = one_item_per_line(doc).replace(b',\n{"negotiation', b',{"negotiation')
        for data in (pretty, header_then_one_line, two_on_a_line):
            self.assertEqual(self.read(data), in_order(EXPECTED))

    def test_a_broken_line_that_looks_like_the_end_of_the_items_falls_back(self):
        doc = document()
        other = compact(next(i for i in doc['in_network'] if i['billing_code'] == '99999'))
        self.assertTrue(other.endswith('}]}]}'))
        data = one_item_per_line(doc).replace(other.encode(), other[:-4].encode() + b'\n' + other[-4:].encode())
        json.loads(data)    # still the same document
        self.assertEqual(self.read(data), in_order(EXPECTED))

    def test_date_written_after_the_arrays_is_still_found(self):
        doc = document()
        doc['last_updated_on'] = doc.pop('last_updated_on')
        doc['reporting_entity_name'] = 'x' * (2 * extract.PEEK)
        doc = {'reporting_entity_name': doc.pop('reporting_entity_name'), **doc}
        self.assertEqual(self.read(compact(doc).encode()), in_order(EXPECTED))

    def test_a_group_known_by_its_provider_number_alone(self):
        doc = document()
        doc['provider_references'][0]['provider_groups'] = [{'tin': {'type': 'npi', 'value': '1111111111'}, 'npi': [0]}]
        self.assertEqual(self.read(compact(doc).encode()), in_order(EXPECTED))

    def test_a_file_cut_short_is_an_error(self):
        for data in (one_item_per_line(document()), fixture('insurer.json')):
            with self.assertRaises(Exception):
                extract.read_insurer_file(gz(data[:len(data) * 2 // 3]), NPIS, CODES)

    def test_provider_lists_kept_in_other_files_are_an_error(self):
        doc = document()
        doc['provider_references'][0] = {'provider_group_id': 1, 'location': 'https://files.example/1.json'}
        for data in (compact(doc).encode(), one_item_per_line(doc)):
            with self.assertRaises(extract.UnsupportedLayout):
                extract.read_insurer_file(gz(data), NPIS, CODES)

    def test_references_that_match_nothing_are_an_error(self):
        doc = document()
        del doc['provider_references']
        with self.assertRaises(extract.UnsupportedLayout):
            extract.read_insurer_file(gz(compact(doc).encode()), NPIS, CODES)

    # The network each provider group is marked with. A file may mark its references or its inline groups.
    def marked(self, *names):
        """The fixture, with its references and then its inline groups marked by these network names."""
        doc = document()
        groups = doc['provider_references'] + [
            g for i in doc['in_network'] for r in i['negotiated_rates'] for g in r.get('provider_groups', [])]
        for group, name in zip(groups, names):
            if name is not None:
                group['network_name'] = name
        return doc

    def of_network(self, doc, network='CO PPO'):
        got = [extract.read_insurer_file(gz(data), NPIS, CODES, network=network)[1]
               for data in (compact(doc).encode(), one_item_per_line(doc), one_item_per_line(doc, refs_after=True))]
        self.assertEqual(in_order(got[0]), in_order(got[1]))
        self.assertEqual(in_order(got[0]), in_order(got[2]))
        return got[0]

    def test_only_groups_marked_with_the_named_network_are_kept(self):
        doc = self.marked(['CO TRADITIONAL NETWORK', 'CO PPO'], ['CO TRADITIONAL NETWORK'], ['CO PPO'], ['CO PPO'], ['CO PPO'])
        rows = self.of_network(doc)
        self.assertEqual(in_order(rows), in_order(r for r in EXPECTED if r['code'] != '76642'))   # reference 2
        doc = self.marked(['CO PPO'], ['CO PPO'], ['CO PPO'], ['CO PPO'], ['CO TRADITIONAL NETWORK'])
        self.assertEqual({r['npi'] for r in self.of_network(doc)}, {'1111111111'})  # the inline group

    def test_a_network_name_must_match_in_full(self):
        doc = self.marked('co ppo ', ['CO PPO BLUE PRIORITY TIER 1'], 'CO PPO', 'CO PPO', 'CO PPO')
        self.assertNotIn('76642', {r['code'] for r in self.of_network(doc)})
        self.assertIn('77067', {r['code'] for r in self.of_network(doc)})

    def test_an_unmarked_group_is_dropped_only_where_others_are_marked(self):
        self.assertEqual(in_order(self.of_network(document())), in_order(EXPECTED))
        doc = self.marked('CO PPO', None, 'CO PPO', 'CO PPO', 'CO PPO')
        self.assertNotIn('76642', {r['code'] for r in self.of_network(doc)})

    def test_a_network_named_on_the_rate_itself_counts(self):
        doc = document()
        for item in doc['in_network']:
            for rate in item['negotiated_rates']:
                rate['network_name'] = ['CO HMO'] if item['billing_code'] == '77066' else ['CO PPO']
        self.assertEqual(in_order(self.of_network(doc)), in_order(r for r in EXPECTED if r['code'] != '77066'))

    def test_a_file_that_never_names_the_network_is_not_read_as_having_no_prices(self):
        with self.assertRaisesRegex(extract.UnsupportedLayout, 'CO PPO'):
            self.of_network(self.marked(*[['CO TRADITIONAL NETWORK']] * 5))

    def test_without_a_configured_network_the_names_change_nothing(self):
        doc = self.marked(['CO PPO'], ['CO TRADITIONAL NETWORK'], ['X'], ['X'], ['X'])
        self.assertEqual(in_order(self.of_network(doc, None)), in_order(EXPECTED))

    def test_several_networks_and_none_configured_is_a_warning(self):
        def warned(doc, network=None):
            warnings = []
            for data in (compact(doc).encode(), one_item_per_line(doc)):
                extract.read_insurer_file(gz(data), NPIS, CODES, warnings, network)
            return warnings

        several = self.marked(['CO PPO', 'CO HMO'], 'CO PPO', ['CO  ppo'], ['CO PPO'], ['CO PPO'])
        found = warned(several)
        self.assertEqual(len(found), 2)
        for warning in found:
            self.assertIn('networkLabel', warning)
            self.assertIn('CO HMO; CO PPO', warning)
        self.assertEqual(warned(several, 'CO PPO'), [])
        self.assertEqual(warned(self.marked(*[['CO PPO']] * 5)), [])    # one network throughout
        self.assertEqual(warned(document()), [])

    def test_inpatient_prices_are_dropped(self):
        rates = [r['rate'] for r in self.read(fixture('insurer.json'))]
        self.assertNotIn(5000, rates)
        self.assertIn(820, rates)   # outpatient
        self.assertIn(821, rates)   # both

    def test_a_rate_that_is_not_an_amount_above_zero_is_dropped(self):
        def with_rates(*rates):
            doc = document()
            prices = doc['in_network'][0]['negotiated_rates'][0]['negotiated_prices']
            prices[:] = [dict(prices[0], negotiated_rate=r) for r in rates]
            return doc

        def kept(data):
            return [r['rate'] for r in extract.read_insurer_file(gz(data), NPIS, CODES)[1]
                    if r['code'] == '77067']

        doc = with_rates(0, -5, None, '150', True, 7)
        for data in (compact(doc).encode(), one_item_per_line(doc)):
            self.assertEqual(kept(data), [7])
        # Only Python's parser, which the line reader uses, lets these through.
        data = one_item_per_line(with_rates(float('nan'), float('inf'), float('-inf'), 7))
        self.assertEqual(kept(data), [7])

    def test_a_file_without_in_network_is_the_wrong_layout(self):
        allowed = {'reporting_entity_name': 'Made Up', 'last_updated_on': '2026-12-01', 'out_of_network': []}
        for data in (compact(allowed).encode(), json.dumps(allowed, indent=2).encode()):
            with self.assertRaises(extract.UnsupportedLayout):
                extract.read_insurer_file(gz(data), NPIS, CODES)
        empty = dict(allowed, in_network=[])
        self.assertEqual(extract.read_insurer_file(gz(compact(empty).encode()), NPIS, CODES), ('2026-12-01', []))

    def test_some_missing_references_are_reported_not_hidden(self):
        doc = document()
        doc['in_network'][0]['negotiated_rates'][0]['provider_references'] = [1, 98, 99]
        for data in (compact(doc).encode(), one_item_per_line(doc), one_item_per_line(doc, refs_after=True)):
            warnings = []
            rows = extract.read_insurer_file(gz(data), NPIS, CODES, warnings)[1]
            self.assertEqual(in_order(rows), in_order(EXPECTED))
            self.assertEqual(len(warnings), 1)
            self.assertIn('2 provider reference ids', warnings[0])
        warnings = []
        extract.read_insurer_file(gz(fixture('insurer.json')), NPIS, CODES, warnings)
        self.assertEqual(warnings, [])

    def test_many_reference_groups(self):
        doc = document()
        others = [{'provider_group_id': 1000 + i, 'provider_groups': [{'npi': [4000000000 + i]}]}
                  for i in range(30000)]
        doc['provider_references'] = others[:15000] + doc['provider_references'] + others[15000:]
        for data in (compact(doc).encode(), one_item_per_line(doc), one_item_per_line(doc, refs_after=True)):
            self.assertEqual(self.read(data), in_order(EXPECTED))

    def test_the_line_reader_copes_with_any_chunk_boundary(self):
        for refs_after in (False, True):
            data = one_item_per_line(document(), refs_after=refs_after)
            for size in (7, 64, 301):
                with unittest.mock.patch.object(extract, 'CHUNK', size), \
                        unittest.mock.patch.object(extract, '_read_whole', side_effect=AssertionError('parsed whole')):
                    self.assertEqual(self.read(data), in_order(EXPECTED))

    def test_references_on_the_line_that_closes_the_items(self):
        data = references_beside_the_bracket(document())
        json.loads(data)
        with unittest.mock.patch.object(extract, '_read_whole', side_effect=AssertionError('parsed whole')):
            self.assertEqual(self.read(data), in_order(EXPECTED))
            for size in (7, 64, 301):
                with unittest.mock.patch.object(extract, 'CHUNK', size):
                    self.assertEqual(self.read(data), in_order(EXPECTED))

    def test_memory_does_not_grow_with_the_references_wherever_they_sit(self):
        doc = document()
        doc['provider_references'] += [{'provider_group_id': 1000 + i, 'provider_groups': [{'npi': [4000000000 + i]}]}
                                       for i in range(60000)]
        size = len(compact(doc['provider_references']))
        self.assertGreater(size, 4000000)
        layouts = {
            'before': one_item_per_line(doc),
            'after, own line': one_item_per_line(doc, refs_after=True),
            'after, beside the bracket': references_beside_the_bracket(doc),
            'after, beside the last item': references_beside_the_bracket(doc, newline=False),
        }
        for name, data in layouts.items():
            stream = io.BytesIO(data)
            with unittest.mock.patch.object(extract, 'PEEK', 1 << 16), \
                    unittest.mock.patch.object(extract, 'CHUNK', 1 << 16):
                tracemalloc.start()
                try:
                    rows = extract.read_insurer_file(stream, NPIS, CODES)[1]
                    peak = tracemalloc.get_traced_memory()[1]
                finally:
                    tracemalloc.stop()
            self.assertEqual(in_order(rows), in_order(EXPECTED), name)
            self.assertLess(peak, size / 2, name)    # about 1.1 MB of fixed buffers, at any size

    def test_malformed_data_is_an_unreadable_file(self):
        def no_id(doc):
            del doc['provider_references'][0]['provider_group_id']

        def word_for_id(doc):
            doc['provider_references'][0]['provider_group_id'] = 'one'

        def word_in_rate(doc):
            doc['in_network'][0]['negotiated_rates'][0]['provider_references'] = ['one']

        def rates_as_text(doc):
            doc['in_network'][0]['negotiated_rates'] = 'see the other file'

        def word_for_npi(doc):
            doc['provider_references'][0]['provider_groups'] = [{'npi': ['none']}]

        for spoil in (no_id, word_for_id, word_in_rate, rates_as_text, word_for_npi):
            doc = document()
            spoil(doc)
            for data in (compact(doc).encode(), one_item_per_line(doc)):
                with self.assertRaises(extract.UnsupportedLayout, msg=spoil.__name__):
                    extract.read_insurer_file(gz(data), NPIS, CODES)

    def test_a_number_too_large_to_be_a_price_is_dropped(self):
        doc = document()
        prices = doc['in_network'][0]['negotiated_rates'][0]['negotiated_prices']
        prices[:] = [dict(prices[0], negotiated_rate=r) for r in (10 ** 400, 7)]
        rows = extract.read_insurer_file(gz(one_item_per_line(doc)), NPIS, CODES)[1]
        self.assertEqual([r['rate'] for r in rows if r['code'] == '77067'], [7])


ANTHEM = (['anthem'], ['Blue Example PPO', 'PPO'])


class HospitalFile(unittest.TestCase):
    def read(self, data, words=ANTHEM):
        return extract.read_hospital_file(io.BytesIO(data), words, CODES)

    def test_tall_layout(self):
        updated, rows = self.read(fixture('hospital-tall.csv'))
        self.assertEqual(updated, '2026-03-01')
        got = sorted((r['code'], r['rate'] or 0, r['gross']) for r in rows)
        self.assertEqual(got, [
            ('76642', 0, 350.0),      # per diem is not the price of a scan
            ('77063', 1000.0, 1200.0),
            ('77066', 0, 204.0),      # the gross-only row
            ('77066', 0, 204.0),      # the percent row
            ('77067', 0, 900.0),      # other plans and companies: list price only
            ('77067', 0, 900.0),
            ('77067', 0, 900.0),
            ('77067', 300.0, 900.0),
        ])
        self.assertIn({'code': '77067', 'rate': 300.0, 'gross': 900.0,
                       'label': 'Anthem Blue Cross | Blue Example PPO'}, rows)
        self.assertIn({'code': '77066', 'rate': None, 'gross': 204.0, 'label': ' | '}, rows)

    def test_plan_is_named_by_network_or_product_type(self):
        rates = lambda words: sorted(r['rate'] for r in self.read(fixture('hospital-tall.csv'), words)[1] if r['rate'])
        self.assertEqual(rates((['anthem'], ['Blue Example PPO'])), [300.0])
        self.assertEqual(rates((['anthem'], ['HMO'])), [301.0])
        self.assertEqual(rates((['cigna'], ['LocalPlus'])), [303.0])
        self.assertEqual(rates((['aetna'], ['PPO'])), [])

    def test_words_for_a_company_and_its_network(self):
        words = lambda name, network: extract.payer_words_for({'name': name, 'network': network})
        self.assertEqual(words('Anthem', 'Blue Example PPO'), (['anthem'], ['Blue Example PPO', 'PPO']))
        self.assertEqual(words('Cigna', 'LocalPlus'), (['cigna'], ['LocalPlus']))
        self.assertIn('united healthcare', words('UnitedHealthcare', 'Choice HMO')[0])
        self.assertEqual(words('Kaiser Permanente', 'Commercial')[0], ['kaiser'])

    def test_preamble_of_three_rows_and_a_written_out_date(self):
        data = fixture('hospital-tall.csv').replace(b'2026-03-01', b'3/1/2026')
        data = data.replace(b'description,code', b'"An attestation."\ndescription,code', 1)
        updated, rows = self.read(data)
        self.assertEqual(updated, '2026-03-01')
        self.assertEqual(len(rows), 8)

    def added(self, rows, words=ANTHEM):
        """The rows read from a file holding only these (header and preamble from the fixture)."""
        out = io.StringIO()
        writer = csv.writer(out)
        lines = fixture('hospital-tall.csv').decode().splitlines()[:3]
        header = next(csv.reader(lines[2:]))
        for values in rows:
            full = dict({'code|1': '77067', 'code|1|type': 'CPT', 'setting': 'outpatient', 'payer_name': 'Anthem',
                         'plan_name': 'Blue Example PPO', 'standard_charge|gross': '900',
                         'standard_charge|negotiated_dollar': '300'}, **values)
            writer.writerow([full.get(name, '') for name in header + ['standard_charge|negotiated_algorithm']])
        lines[2] += ',standard_charge|negotiated_algorithm'
        return self.read(('\n'.join(lines) + '\n' + out.getvalue()).encode(), words)[1]

    def test_only_amounts_above_zero(self):
        for bad in ('0', '-5', 'nan', 'NaN', 'inf', '-Infinity', '1e999', 'n/a'):
            got = self.added([{'standard_charge|negotiated_dollar': bad}])
            self.assertEqual([(r['rate'], r['gross']) for r in got], [(None, 900.0)], bad)
            got = self.added([{'standard_charge|gross': bad}])
            self.assertEqual([(r['rate'], r['gross']) for r in got], [(300.0, None)], bad)
        self.assertEqual(self.added([{'standard_charge|gross': '0', 'standard_charge|negotiated_dollar': '-1'}]), [])

    def test_a_dollar_figure_worked_out_from_a_percentage_is_not_a_rate(self):
        for values in ({'standard_charge|methodology': 'percent of total billed charges'},
                       {'standard_charge|methodology': 'Percentage of Charges'},
                       {'standard_charge|methodology': 'per diem'},
                       {'standard_charge|negotiated_percentage': '45'},
                       {'standard_charge|negotiated_algorithm': 'APC grouper'}):
            self.assertEqual([r['rate'] for r in self.added([values])], [None], values)
        self.assertEqual([r['rate'] for r in self.added([{'standard_charge|methodology': 'fee schedule'}])], [300.0])

    def test_a_percentage_for_the_plan_is_marked(self):
        for values in ({'standard_charge|methodology': 'percent of total billed charges'},
                       {'standard_charge|negotiated_percentage': '51.94'}):
            self.assertEqual([(r['rate'], r.get('percent')) for r in self.added([values])], [(None, True)], values)
            others = self.added([dict(values, payer_name='Anthem Employee'), dict(values, plan_name='Other Plan')])
            self.assertEqual([r.get('percent') for r in others], [None, None], values)
            # It counts even where the hospital gives no list price.
            self.assertEqual(len(self.added([dict(values, **{'standard_charge|gross': ''})])), 1)
        for method in ('per diem', 'fee schedule'):
            self.assertNotIn('percent', self.added([{'standard_charge|methodology': method}])[0])

    def test_open_access_plus_is_also_written_oap(self):
        words = extract.payer_words_for({'name': 'Cigna', 'network': 'Open Access Plus'})
        for plan, ok in (('HMO/OAP/PPO', True), ('Open Access Plus', True), ('Local Plus/SureFit/Connect', False),
                         ('Colorado Rockies', False), ('PPO', False)):
            got = self.added([{'payer_name': 'Cigna', 'plan_name': plan}], words)
            self.assertEqual([r['rate'] is not None for r in got], [ok], plan)

    def test_plans_outside_commercial_coverage_are_not_matched(self):
        for plan in ('Medicare PPO', 'MA PPO', 'Advantage PPO', 'Senior PPO', 'Medicaid PPO',
                     'Health First Colorado PPO', 'CHP+ PPO', 'Child Health Plan PPO', 'Dual PPO', 'DSNP PPO',
                     'Tricare PPO', 'VA CCN PPO', 'va PPO', 'Veterans PPO', 'CCN PPO', 'Work Comp PPO',
                     'Workers Compensation PPO', 'Comp PPO', 'Auto PPO'):
            for values in ({'plan_name': plan}, {'payer_name': 'Anthem ' + plan.replace('PPO', '').strip()}):
                self.assertEqual([r['rate'] for r in self.added([values])], [None], values)
        for plan in ('Exchange PPO', 'Commercial PPO', 'Mapleton Automotive PPO', 'Vail Compass PPO'):
            self.assertEqual([r['rate'] for r in self.added([{'plan_name': plan}])], [300.0], plan)

    def test_an_employers_own_plan_or_another_product_is_not_the_company(self):
        rate = lambda **v: [r['rate'] for r in self.added([v])]
        for payer in ('Anthem Employee', 'Anthem Employee HDHP', 'Anthem CU Trust', 'Anthem Pathway', 'Anthem Indemnity',
                      'Anthem City of Colorado Springs Employer Group', 'Not Anthem'):
            self.assertEqual(rate(payer_name=payer, plan_name='HMO/PPO'), [None], payer)
        for plan in ('Employee PPO', 'Employees PPO', 'Employer Group PPO'):
            self.assertEqual(rate(plan_name=plan), [None], plan)
        for payer in ('Anthem', 'ANTHEM BCBS', 'Anthem Blue Cross Blue Shield', 'Anthem Blue Cross and Blue Shield of Colorado',
                      'Anthem Health Plans, Inc.', 'Anthem PPO'):
            self.assertEqual(rate(payer_name=payer, plan_name='HMO/PPO/BP'), [300.0], payer)

    def test_other_companies_names_as_hospitals_write_them(self):
        for insurer, payer, plan, ok in (
                ({'name': 'UnitedHealthcare', 'network': 'Choice PPO'}, 'United Healthcare', 'HMO/POS/PPO', True),
                ({'name': 'UnitedHealthcare', 'network': 'Choice PPO'}, 'UHC', 'PPO', True),
                ({'name': 'Aetna', 'network': 'Choice POS II'}, 'Aetna Healthcare', 'HMO/POS/PPO', True),
                ({'name': 'Aetna', 'network': 'Choice POS II'}, 'Aetna ASA', 'POS', False),
                ({'name': 'Kaiser Permanente', 'network': 'HMO'}, 'Kaiser Permanente', 'HMO', True),
                ({'name': 'Kaiser Permanente', 'network': 'HMO'}, 'Kaiser Public Option', 'HMO', False)):
            words = extract.payer_words_for(insurer)
            got = self.added([{'payer_name': payer, 'plan_name': plan}], words)
            self.assertEqual([r['rate'] is not None for r in got], [ok], (payer, plan))

    def test_different_rates_for_one_plan_and_code_all_come_out_under_one_label(self):
        # build.js leaves such a scan out; it can only do so if it sees every rate.
        got = self.added([{'standard_charge|negotiated_dollar': r} for r in ('245.01', '245.01', '98.77')])
        self.assertEqual(sorted(r['rate'] for r in got), [98.77, 245.01])
        self.assertEqual({(r['code'], r['label']) for r in got}, {('77067', 'Anthem | Blue Example PPO')})

    def test_a_file_without_a_modifiers_column_is_refused(self):
        data = fixture('hospital-tall.csv').replace(b',modifiers,', b',modifier,')
        with self.assertRaisesRegex(extract.UnsupportedLayout, 'modifiers'):
            self.read(data)

    def test_a_table_the_csv_reader_rejects_is_an_unreadable_file(self):
        self.addCleanup(csv.field_size_limit, csv.field_size_limit())   # the limit is Python's, not the reader's
        with unittest.mock.patch.object(extract, 'FIELD_LIMIT', 20):
            with self.assertRaises(extract.UnsupportedLayout):
                self.read(fixture('hospital-tall.csv'))

    def test_wide_layout_is_refused(self):
        with self.assertRaises(extract.UnsupportedLayout):
            self.read(fixture('hospital-wide.csv'))

    def test_anything_else_is_refused(self):
        for data in (b'{"hospital_name": "Made up"}', b'a,b,c\n1,2,3\n', b''):
            with self.assertRaises(extract.UnsupportedLayout):
                self.read(data)


class Registry(unittest.TestCase):
    def test_keeps_radiology_organisations_practising_in_the_seven_counties(self):
        asked = []

        def fetch(url):
            asked.append(url)
            return fixture('registry.json')

        self.assertEqual(extract.reading_group_npis(fetch), {'1000000001', '1000000002'})
        for url in asked:
            self.assertTrue(url.startswith('https://npiregistry.cms.hhs.gov/api/?version=2.1&'), url)
            self.assertIn('state=CO', url)
            self.assertIn('enumeration_type=NPI-2', url)

    def test_reads_every_page(self):
        def answer(n):
            found = json.loads(fixture('registry.json'))['results'][0]
            return {'result_count': n, 'results': [dict(found, number=str(1000000100 + i)) for i in range(n)]}

        def fetch(url):
            return answer(200 if 'skip=0' in url else 1)

        self.assertIn('1000000299', extract.reading_group_npis(fetch))
        with self.assertRaises(RuntimeError):  # more than the registry will hand out
            extract.reading_group_npis(lambda url: answer(200))

    def test_a_refused_query_is_an_error(self):
        with self.assertRaises(RuntimeError):
            extract.reading_group_npis(lambda url: {'Errors': [{'description': 'no'}]})

    def test_the_zip_list(self):
        for zip_code in ('80012', '80202', '80218', '80302', '80020', '80112', '80401', '80601'):
            self.assertIn(zip_code, extract.DENVER_AREA_ZIPS)
        for zip_code in ('80903', '80521', '80631', '81501'):
            self.assertNotIn(zip_code, extract.DENVER_AREA_ZIPS)


class Downloads(unittest.TestCase):
    def test_plain_gzipped_and_zipped_files_read_the_same(self):
        data = fixture('insurer.json')
        half = len(data) // 2
        zipped = io.BytesIO()
        with zipfile.ZipFile(zipped, 'w') as z:
            z.writestr('readme.txt', 'x')
            z.writestr('rates.json', data)
        with tempfile.TemporaryDirectory() as d:
            for body in (data, gzip.compress(data), gzip.compress(data[:half]) + gzip.compress(data[half:]), zipped.getvalue()):
                path = os.path.join(d, 'file')
                with open(path, 'wb') as f:
                    f.write(body)
                with extract.open_download(path) as stream:
                    self.assertEqual(stream.read(), data)
                with extract.open_download(path) as stream:  # the reader goes back to the start
                    self.assertEqual(len(extract.read_insurer_file(stream, NPIS, CODES)[1]), len(EXPECTED))

    def test_braces_in_a_web_address_are_not_expanded(self):
        with unittest.mock.patch.object(extract.subprocess, 'run',
                                        return_value=unittest.mock.Mock(returncode=0)) as run:
            extract.curl_download('https://files.example/a{b}', 'unused')
        self.assertIn('--globoff', run.call_args.args[0])
        self.assertNotIn('--show-error', run.call_args.args[0])  # curl's messages can name the address

    def test_a_cut_download_is_resumed(self):
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, 'file')
            open(path, 'wb').close()
            status = iter([18, 33, 0])
            run = unittest.mock.Mock(side_effect=lambda command: unittest.mock.Mock(returncode=next(status)))
            with unittest.mock.patch.object(extract.subprocess, 'run', run):
                extract.curl_download('https://files.example/x', path)
            command = run.call_args.args[0]
            self.assertEqual(command[command.index('--continue-at') + 1], '-')
            self.assertEqual(run.call_count, 3)
            self.assertFalse(os.path.exists(path))  # the server would not resume, so it started over
            with unittest.mock.patch.object(extract.subprocess, 'run',
                                            return_value=unittest.mock.Mock(returncode=22)):
                with self.assertRaises(extract.DownloadError):
                    extract.curl_download('https://files.example/x', path, tries=2)


class CommandLine(unittest.TestCase):
    FILES = {INSURER_URL: lambda: gzip.compress(fixture('insurer.json')),
             HOSPITAL_URL: lambda: fixture('hospital-tall.csv')}

    def setUp(self):
        self.dir = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.dir)
        self.fetched, self.saved = [], []

    def download(self, url, path):
        self.fetched.append(url)
        self.saved.append(path)
        with open(path, 'wb') as f:
            f.write(self.FILES[url]())

    def fetch(self, url):
        found = json.loads(fixture('registry.json'))['results'][0]
        return {'result_count': 1, 'results': [dict(found, number='3333333333')]}

    def run_tool(self, *more):
        out = os.path.join(self.dir, 'rows.json')
        args = ['--out', out, '--places', os.path.join(FIXTURES, 'places.json'),
                '--networks', os.path.join(FIXTURES, 'networks.json')]
        notices = io.StringIO()
        with contextlib.redirect_stderr(notices):
            extract.main(args + list(more), download=self.download, fetch=self.fetch)
        self.notices = notices.getvalue()
        with open(out, encoding='utf-8') as f:
            return json.load(f)

    def test_writes_the_shape_the_publishing_rules_read(self):
        got = self.run_tool()
        self.assertEqual(list(got), ['today', 'area', 'places', 'insurers', 'rows', 'hospitalRows', 'readingRows',
                                     'skipped', 'warnings'])
        self.assertEqual(got['today'], date.today().isoformat())
        self.assertEqual(got['area'], 'Denver area')
        self.assertEqual(got['places'], json.loads(fixture('places.json')))
        anthem, cigna = got['insurers']
        self.assertEqual(anthem, {'id': 'anthem', 'name': 'Anthem', 'network': 'Blue Example PPO', 'note': '', 'sources': [
            {'id': 'anthem-in', 'title': 'Made-up insurer file', 'date': '2026-12-01',
             'url': 'https://files.example/insurer.json.gz', 'kind': 'insurer'},
            {'id': 'anthem-hosp', 'title': 'Made-up hospital file', 'date': '2026-03-01',
             'url': 'https://files.example/hospital.csv', 'kind': 'hospital'}]})
        self.assertEqual(cigna['note'], 'A made-up note.')
        ours = [{k: v for k, v in r.items() if k not in ('insurer', 'source')} for r in got['rows']]
        self.assertEqual(in_order(ours), in_order(EXPECTED))
        self.assertTrue(all(r['insurer'] == 'anthem' and r['source'] == 'anthem-in' for r in got['rows']))
        self.assertIn({'insurer': 'anthem', 'source': 'anthem-hosp', 'npi': '2222222222', 'code': '77067',
                       'rate': 300.0, 'gross': 900.0, 'label': 'Anthem Blue Cross | Blue Example PPO'},
                      got['hospitalRows'])
        self.assertIn({'insurer': 'cigna', 'source': 'cigna-hosp', 'npi': '2222222222', 'code': '77067',
                       'rate': 303.0, 'gross': 900.0, 'label': 'Cigna | LocalPlus'}, got['hospitalRows'])
        self.assertEqual({r['npi'] for r in got['hospitalRows']}, {'2222222222'})
        self.assertEqual(got['readingRows'], [{'insurer': 'anthem', 'source': 'anthem-in', 'npi': '3333333333',
                                               'code': '77067', 'rate': 41}])
        self.assertEqual(got['warnings'], [])

    def test_reading_rows_are_the_professional_dollar_modifier_26_rows(self):
        got = self.run_tool()  # the group of 3333333333 also has institutional, percent and inpatient rows
        self.assertEqual([r['rate'] for r in got['readingRows']], [41])
        self.assertNotIn('3333333333', {r['npi'] for r in got['rows']})

    def test_the_network_label_in_networks_json_is_applied(self):
        doc = document()
        for ref in doc['provider_references']:
            ref['network_name'] = ['CO PPO'] if ref['provider_group_id'] == 1 else ['CO TRADITIONAL NETWORK']
        self.replace(INSURER_URL, lambda: compact(doc).encode())
        config = json.loads(fixture('networks.json'))
        config[0]['files'][0]['networkLabel'] = 'CO PPO'
        path = os.path.join(self.dir, 'networks.json')
        with open(path, 'w', encoding='utf-8') as f:
            json.dump(config, f)
        got = self.run_tool('--networks', path)
        self.assertNotIn('76642', {r['code'] for r in got['rows']})
        self.assertIn('77067', {r['code'] for r in got['rows']})
        self.assertEqual(got['readingRows'], [])    # their group is on the other network

    def test_the_local_network_is_passed_on(self):
        config = json.loads(fixture('networks.json'))
        config[1]['localNetwork'] = 'Denver–Boulder'
        path = os.path.join(self.dir, 'networks.json')
        with open(path, 'w', encoding='utf-8') as f:
            json.dump(config, f)
        anthem, cigna = self.run_tool('--networks', path)['insurers']
        self.assertEqual(cigna['localNetwork'], 'Denver–Boulder')
        self.assertNotIn('localNetwork', anthem)

    def test_missing_references_are_listed_under_warnings(self):
        doc = document()
        doc['in_network'][0]['negotiated_rates'][0]['provider_references'] = [1, 99]
        self.replace(INSURER_URL, lambda: compact(doc).encode())
        got = self.run_tool()
        self.assertEqual(len(got['warnings']), 1)
        self.assertIn('anthem-in', got['warnings'][0])
        self.assertIn('1 provider reference id', got['warnings'][0])
        self.assertIn(got['warnings'][0], self.notices)

    def test_the_output_may_not_be_inside_the_repository(self):
        for out in (os.path.join(HERE, 'rows.json'), os.path.join(os.path.dirname(extract.HERE), 'rows.json'),
                    os.path.join(extract.HERE, '..', '..', 'rows.json')):
            with self.assertRaisesRegex(SystemExit, 'repository'):
                self.run_tool('--out', out)
            self.assertFalse(os.path.exists(out))
        self.assertEqual(self.fetched, [])

    def test_a_file_with_malformed_data_is_skipped(self):
        doc = document()
        del doc['provider_references'][0]['provider_group_id']
        self.replace(INSURER_URL, lambda: compact(doc).encode())
        self.assertEqual(list(self.skipped(self.run_tool())), ['anthem-in'])

    def test_a_programming_error_is_not_taken_for_a_bad_file(self):
        with unittest.mock.patch.object(extract, 'read_hospital_file', side_effect=KeyError('oops')):
            with self.assertRaises(KeyError):
                self.run_tool()
        self.assertFalse(os.path.exists(os.path.dirname(self.saved[0])))

        def broken(url, path):
            raise TypeError('oops')

        self.download = broken
        with self.assertRaises(TypeError):
            self.run_tool()

    def test_each_file_is_fetched_once_hospitals_first_and_deleted(self):
        self.run_tool()
        self.assertEqual(self.fetched, ['https://files.example/hospital.csv', 'https://files.example/insurer.json.gz'])
        for path in self.saved:
            self.assertFalse(os.path.exists(os.path.dirname(path)), path)

    def test_only_one_insurer(self):
        got = self.run_tool('--only', 'cigna')
        self.assertEqual([i['id'] for i in got['insurers']], ['cigna'])
        self.assertEqual(self.fetched, ['https://files.example/hospital.csv'])

    def test_bad_requests_are_refused_before_anything_is_fetched(self):
        with self.assertRaises(SystemExit):
            self.run_tool('--only', 'nobody')
        with open(os.path.join(self.dir, 'networks.json'), 'w') as f:
            json.dump([{'id': 'a', 'name': 'Anthem', 'network': 'PPO', 'note': '', 'files': [
                {'id': 'h', 'title': 't', 'url': 'https://files.example/hospital.csv', 'kind': 'hospital', 'for': ['nowhere']}]}], f)
        with self.assertRaises(SystemExit):
            self.run_tool('--networks', os.path.join(self.dir, 'networks.json'))
        self.assertEqual(self.fetched, [])

    def replace(self, url, body):
        self.FILES = dict(self.FILES, **{url: body})

    def skipped(self, got):
        self.assertEqual(list(got)[-2:], ['skipped', 'warnings'])
        for entry in got['skipped']:
            self.assertEqual(list(entry), ['source', 'reason'])
            self.assertNotIn('\n', entry['reason'])
        return {entry['source']: entry['reason'] for entry in got['skipped']}

    def test_nothing_is_skipped_when_every_file_reads(self):
        self.assertEqual(self.skipped(self.run_tool()), {})

    def test_a_hospital_file_in_another_layout_is_skipped(self):
        self.replace(HOSPITAL_URL, lambda: fixture('hospital-wide.csv'))
        got = self.run_tool()
        self.assertEqual(sorted(self.skipped(got)), ['anthem-hosp', 'cigna-hosp'])
        self.assertIn('payer_name', self.skipped(got)['anthem-hosp'])
        self.assertEqual(len(got['rows']), len(EXPECTED))
        self.assertEqual(got['hospitalRows'], [])
        self.assertEqual([[(s['id'], s['date']) for s in i['sources']] for i in got['insurers']],
                         [[('anthem-in', '2026-12-01'), ('anthem-hosp', '')], [('cigna-hosp', '')]])
        self.assertEqual(got['insurers'][1]['sources'][0],
                         {'id': 'cigna-hosp', 'title': 'Made-up hospital file', 'date': '', 'url': HOSPITAL_URL,
                          'kind': 'hospital'})
        self.assertFalse(os.path.exists(os.path.dirname(self.saved[0])))
        notices = [line for line in self.notices.splitlines() if line.startswith('Skipped')]
        self.assertEqual(len(notices), 2)
        self.assertIn(HOSPITAL_URL, notices[0])

    def test_a_file_that_cannot_be_downloaded_is_skipped(self):
        def refused():
            raise extract.DownloadError('the download failed\n(curl exit 22)')

        self.replace(INSURER_URL, refused)
        got = self.run_tool()
        self.assertEqual(self.skipped(got), {'anthem-in': 'the download failed (curl exit 22)'})
        self.assertEqual(got['rows'], [])
        self.assertTrue(got['hospitalRows'])

    def test_a_file_without_a_readable_date_is_skipped_and_gives_no_rows(self):
        self.replace(HOSPITAL_URL, lambda: fixture('hospital-tall.csv').replace(b'2026-03-01', b'spring'))
        got = self.run_tool()
        self.assertEqual(sorted(self.skipped(got)), ['anthem-hosp', 'cigna-hosp'])
        self.assertIn('date', self.skipped(got)['cigna-hosp'])
        self.assertEqual(got['hospitalRows'], [])

        doc = document()
        del doc['last_updated_on']
        self.replace(HOSPITAL_URL, lambda: fixture('hospital-tall.csv'))
        self.replace(INSURER_URL, lambda: compact(doc).encode())
        got = self.run_tool()
        self.assertEqual(sorted(self.skipped(got)), ['anthem-in'])
        self.assertEqual((got['rows'], got['readingRows']), ([], []))

    def test_if_no_file_can_be_read_it_fails_and_writes_nothing(self):
        self.replace(HOSPITAL_URL, lambda: fixture('hospital-wide.csv'))
        self.replace(INSURER_URL, lambda: b'not a price file')
        with self.assertRaises(SystemExit) as stopped:
            self.run_tool()
        self.assertNotIn(stopped.exception.code, (0, None))
        self.assertFalse(os.path.exists(os.path.join(self.dir, 'rows.json')))
    @unittest.skipUnless(shutil.which('node'), 'node is not on the path, so build.js cannot be run')
    def test_build_js_accepts_output_with_skipped_files(self):
        unreachable, wide = 'https://files.example/gone.json.gz', 'https://files.example/wide.csv'

        def refused():
            raise extract.DownloadError('the download failed')

        def source(id_, url, kind):
            return {'id': id_, 'title': id_, 'url': url, 'kind': kind, 'for': [] if kind == 'insurer' else ['hospital']}

        self.FILES = dict(self.FILES, **{unreachable: refused, wide: lambda: fixture('hospital-wide.csv')})
        networks = os.path.join(self.dir, 'networks.json')
        with open(networks, 'w', encoding='utf-8') as f:
            json.dump([
                {'id': 'anthem', 'name': 'Anthem', 'network': 'Blue Example PPO', 'note': '', 'files': [
                    source('anthem-in', unreachable, 'insurer'), source('anthem-hosp', HOSPITAL_URL, 'hospital')]},
                {'id': 'cigna', 'name': 'Cigna', 'network': 'LocalPlus', 'note': '', 'files': [
                    source('cigna-in', INSURER_URL, 'insurer'), source('cigna-hosp', wide, 'hospital')]}], f)
        got = self.run_tool('--networks', networks)
        self.assertEqual(sorted(self.skipped(got)), ['anthem-in', 'cigna-hosp'])

        # build.js writes beside itself, so a copy is run; the repository's price file is left alone.
        tool = os.path.join(self.dir, 'tools', 'prices', 'build.js')
        os.makedirs(os.path.dirname(tool))
        shutil.copy(os.path.join(os.path.dirname(HERE), 'build.js'), tool)
        for name in ('withheld.json', 'networks.json'):
            with open(os.path.join(os.path.dirname(tool), name), 'w', encoding='utf-8') as f:
                json.dump([], f)
        built = subprocess.run(['node', tool, os.path.join(self.dir, 'rows.json'), '2026-12-22'],
                               capture_output=True, text=True)
        self.assertEqual(built.returncode, 0, built.stderr)
        printed = subprocess.run(
            ['node', '-e', 'console.log(JSON.stringify(require(process.argv[1])))',
             os.path.join(self.dir, 'prices.js')], capture_output=True, text=True, check=True)
        anthem, cigna = json.loads(printed.stdout)['insurers']
        cells = [cell for place in anthem['prices'].values() for cell in place.values()]
        self.assertEqual(len(cells), 6)
        self.assertTrue(all(list(cell) == ['none'] for cell in cells), cells)
        self.assertIn('lo', cigna['prices']['centre']['screening'])   # the file that was read still counts
        with open(os.path.join(os.path.dirname(tool), 'left-out.json'), encoding='utf-8') as f:
            self.assertEqual(json.load(f)['skipped'], got['skipped'])

    LINK = 'https://signed.example/rates.json.gz?Expires=1&Signature=s3cret=='

    def assert_link_not_written(self, written):
        for part in (self.LINK, 'signed.example', 's3cret'):
            self.assertNotIn(part, written)

    def output(self):
        with open(os.path.join(self.dir, 'rows.json'), encoding='utf-8') as f:
            return f.read()

    def test_a_link_given_for_a_file_is_downloaded_but_never_written(self):
        self.FILES = dict(self.FILES, **{self.LINK: self.FILES[INSURER_URL]})
        got = self.run_tool('--link', 'anthem-in=' + self.LINK)
        self.assertEqual(self.fetched, [HOSPITAL_URL, self.LINK])
        self.assertEqual(got['insurers'][0]['sources'][0]['url'], INSURER_URL)
        self.assertEqual(got['insurers'][0]['sources'][0]['date'], '2026-12-01')
        self.assertEqual(len(got['rows']), len(EXPECTED))
        self.assert_link_not_written(self.output() + self.notices)

    def test_a_link_is_not_written_when_its_file_is_skipped(self):
        def refused():
            raise extract.DownloadError('could not get %s today' % self.LINK)

        for body, reason in ((refused, 'could not get anthem-in today'), (lambda: b'expired', None)):
            self.FILES = dict(self.FILES, **{self.LINK: body})
            got = self.run_tool('--link', 'anthem-in=' + self.LINK)
            self.assertEqual(list(self.skipped(got)), ['anthem-in'])
            if reason:
                self.assertEqual(self.skipped(got)['anthem-in'], reason)
            self.assert_link_not_written(self.output() + self.notices)

    def test_files_that_share_a_public_page_each_take_their_own_link(self):
        page = 'https://insurer.example/files'
        other = 'https://signed.example/other.json.gz'
        networks = os.path.join(self.dir, 'networks.json')
        with open(networks, 'w', encoding='utf-8') as f:
            json.dump([{'id': 'anthem', 'name': 'Anthem', 'network': 'PPO', 'note': '', 'files': [
                {'id': i, 'title': i, 'url': page, 'fileName': 'x.json.gz', 'kind': 'insurer', 'for': []}
                for i in ('one', 'two')]}], f)
        self.FILES = {self.LINK: CommandLine.FILES[INSURER_URL], other: CommandLine.FILES[INSURER_URL]}
        got = self.run_tool('--networks', networks, '--link', 'one=' + self.LINK, '--link', 'two=' + other)
        self.assertEqual(self.fetched, [self.LINK, other])
        self.assertEqual([s['url'] for s in got['insurers'][0]['sources']], [page, page])

    def test_a_link_for_a_file_left_out_by_only_is_accepted(self):
        self.run_tool('--only', 'cigna', '--link', 'anthem-in=' + self.LINK)
        self.assertEqual(self.fetched, [HOSPITAL_URL])

    def test_bad_links_are_refused_without_showing_them_and_before_anything_is_fetched(self):
        cases = (
            (['--link', 'nobody=' + self.LINK], 'nobody'),
            (['--link', 'anthem-in=http://signed.example/s3cret'], 'anthem-in'),
            (['--link', 'anthem-in=ftp://signed.example/s3cret'], 'https'),
            (['--link', 'anthem-in='], 'https'),
            (['--link', self.LINK], '--link'),                  # the id left off
            (['--link', 'anthem-in', self.LINK], '--link'),     # a space for the "="
            (['--lnk', 'anthem-in=' + self.LINK], 'argument'),
        )
        for args, expected in cases:
            shown = io.StringIO()
            with contextlib.redirect_stderr(shown), self.assertRaises(SystemExit) as stopped:
                extract.main(['--out', os.path.join(self.dir, 'rows.json'),
                              '--places', os.path.join(FIXTURES, 'places.json'),
                              '--networks', os.path.join(FIXTURES, 'networks.json')] + args,
                             download=self.download, fetch=self.fetch)
            said = shown.getvalue() + str(stopped.exception)
            self.assertIn(expected, said, args)
            self.assert_link_not_written(said)
        self.assertEqual(self.fetched, [])


if __name__ == '__main__':
    unittest.main()
