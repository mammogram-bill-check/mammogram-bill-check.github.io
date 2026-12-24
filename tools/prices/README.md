# Making the price file

This tool makes `prices.js`, the file behind the published prices in "Before you book".
The site never runs it. It is run by hand, and every run is reviewed before it is merged.

It has two stages:

1. `extract.py` reads the public price files and keeps the few rows the site needs.
2. `build.js` applies the publishing rules to those rows and writes `prices.js`, and
   `left-out.json` with the reason for every missing figure.

## Running it

It needs Python 3 with `ijson`, Node, and `curl`.

    pip install ijson
    python3 -I tools/prices/extract.py --out /tmp/rows.json
    node tools/prices/build.js /tmp/rows.json

`--out` must be outside the repository.

Some insurers give out only a signed link that expires. Keep their public page as the
file's `url` in `networks.json`, and pass the link with `--link <source id>=<link>`,
quoted, once for each such file. The link is used to download and is not written to the
output or the tool's messages.

Add `--only <insurer id>` to read one insurer's files. The largest take hours, so it can
be easier to run each insurer on its own and give `build.js` all the outputs:

    python3 -I tools/prices/extract.py --only anthem --out /tmp/anthem.json
    python3 -I tools/prices/extract.py --only cigna --out /tmp/cigna.json
    node tools/prices/build.js /tmp/anthem.json /tmp/cigna.json ...

List them in the order of `networks.json`, which is the order the site shows. The runs
must have the same date, area and places, or `build.js` stops. Give it every insurer: the
price file holds only the ones it is given.

A date written YYYY-MM-DD as the last argument is used as the build date.

The files are untrusted. Each is downloaded into a new temporary directory outside the
repository, read, and deleted. Keep `-I`, which stops Python from loading code from the
current directory; it also means `ijson` must not be installed with `pip install --user`.
The downloads are large (some are several gigabytes) and one can take more than an hour
to read. Set `TMPDIR` if the usual temporary directory is too small.

## Where the files come from

- **Insurers** publish "Transparency in Coverage" files: the prices agreed with each
  provider, by network, reissued monthly.
- **Hospitals** publish their own price files under the federal hospital price rule.
- **The federal provider registry** (`npiregistry.cms.hhs.gov`) is asked for Colorado
  radiology organizations, to find who bills the reading fee.

The places are listed in `places.json`; each insurer's network and files in
`networks.json`. In `networks.json`, a hospital file's `for` names the places it
covers. An insurer file with an empty `for` is read for every place.

A file's `page` is the publisher's web page that offers the file. The site links that
page, never the file, which can be gigabytes. Give a `page` only after opening it and
seeing that it offers the publisher's price files; without one, the site names the file
and its date with no link. `build.js` reads `page` from `networks.json` each time, so
adding one needs a new build but not a new extract.

Some insurer files hold several networks and mark each provider group with the names of
the networks it belongs to (`network_name`). For such a file, put the wanted name in
`networkLabel`, written as the file writes it (Anthem's is `CO PPO`). Only groups marked
with exactly that name are then read, and a group with no mark is left out. A file that
marks its groups but never uses the name is skipped. In a file that marks nothing, or
with no `networkLabel`, every group is read.

## What is read

- Billing codes 77067, 77063, 77065, 77066, G0279, 76641 and 76642.
- From an insurer's file: negotiated and fee-schedule dollar rates, and percentages.
  Inpatient prices, and rates that are not above zero, are dropped.
  A center's rate counts as an office rate when its place of service list has `11`
  (office) or `CSTM-00` (the schema's code for every place of service).
  Reading fees are the professional rows with modifier 26 for radiology organizations
  whose practice address is in the area.
- From a hospital's file: outpatient facility rows with no modifier. A rate is kept
  when the payer column is the company's name (with nothing beside it but words such as
  "Blue Cross", "Healthcare" or "of Colorado"), the plan column names the network or its
  type (PPO, HMO, POS or EPO), and neither has a word for another line of business
  (Medicare, MA, Advantage, Senior, Medicaid, Health First, CHP, Child Health, Dual,
  DSNP, TRICARE, VA, Veterans, CCN, Work Comp, Workers, Comp, Auto) or for an employer's
  own plan (Employee, Employer). So "Anthem Employee" is not Anthem. Exchange plans are
  kept. A dollar figure given as a percentage, a formula or a daily rate is not a rate; a
  percentage is marked (`percent`) so that the reason can be recorded. Cigna's Open
  Access Plus may be written `OAP`. Other rows give the hospital's list price only. Each
  row keeps its "payer | plan" as `label`, so what was matched can be checked.

Only the CSV layout with one row per payer is read from hospitals.

A file that cannot be downloaded, is in another layout, or has no readable "last
updated" date is skipped. The run prints a line about it, carries on, and lists it
under `skipped` in the output. The run fails only if no file could be read.

`warnings` lists what could not be followed inside a file that was read, such as
provider reference ids that the file uses but does not list. It also names the networks
found when a file holds more than one and no `networkLabel` is set, because every one of
them was then read.

Every configured file is listed under its insurer's `sources`; a skipped one has an
empty date.

Check `skipped` and `warnings` before using the output. Without a hospital's file there
is no list price to check its rates against. Without an insurer's file, that company's
hospital files may not stand in for it, so more of its figures are left out.

## The publishing rules

- Only dollar prices. A percentage of charges is never turned into dollars.
- Only the named network.
- Only rates marked professional or institutional. Kaiser's file marks all of its rates
  "both", which the tool does not read. For some places it gives only a percentage. Where
  it gives dollar rates, most are not marked for Kaiser's Denver–Boulder network, so
  confirm the network before reading them. `localNetwork` in `networks.json` names that
  network for the reason recorded in `left-out.json`; it does not filter anything.
- A 3D add-on is added to its scan only when it is cheaper than the scan. Otherwise it may
  be one flat price, or the price of a 3D scan on its own. Where there are several rates,
  the lowest are compared with each other, and the highest.
- A hospital's figure is its facility fee. An insurer's rate for a hospital is left out
  when it equals the file's scan part (TC) plus its reading part (26), because it then
  includes the reading, and when the same file also gives a percentage of charges for
  that code, because the file does not say which applies.
- Where a hospital's own file gives one plan several different rates for the same code,
  without saying what each is for, none of its rates for that plan is used.
- A hospital's rate may not exceed its own list price for the same scan. This check runs
  only for a hospital whose own file is in `networks.json`: today UCHealth and Denver
  Health, two of the six. Rates for the other four are not checked against a list price.
- An insurer's file may be at most 6 months old and a hospital's at most 12, by the
  "last updated" date inside the file.
- Anything in doubt is left out. A missing figure is acceptable; a wrong one is not.

## Withholding a price

Some figures pass every rule and still look wrong to the person reviewing them. List
those in `withheld.json`, one entry for each insurer, place and scan:

- `insurer` and `place`: the ids in `networks.json` and `places.json`.
- `scan`: `screening`, `diagnostic` or `ultrasound`.
- `reason`: one plain sentence saying what is in doubt.
- `detail`: the raw figures from the file.

`build.js` then shows "Price not published" for that scan and copies the reason into
`left-out.json`. An entry whose insurer, place or scan is not in the build stops it, so
build with every insurer's rows.

To publish one again, first settle the doubt in its `reason` (for example, with the
insurer or the place), then delete the entry and run `build.js` again. The publishing
rules still apply, so a price can stay left out for another reason; `left-out.json` then
says which. Read the list again at every refresh: an entry stays in force, whatever the
new file says, until someone removes it.

## The ZIP code list

`DENVER_AREA_ZIPS` in `extract.py` covers Adams, Arapahoe, Boulder, Broomfield, Denver,
Douglas and Jefferson counties. It was built on 22 December 2026 from the ZIP table in
the PyPI package [`zipcodes`](https://pypi.org/project/zipcodes/1.2.0/), version 1.2.0
(MIT licence): every ZIP code marked active there with state `CO` and one of those seven
counties. It has not been checked against an official source. The package was only used
to make the list; it is not needed to run the tool.
The table gives each ZIP code one county, so a ZIP code that crosses a county line
counts only for the county the table names. It is used only to choose radiology
organizations for the reading fee, not to choose places.
