# Country Confidence Briefs generator

Builds the 12 First Class Pass country brief lesson blocks for ThriveCart Learn,
plus the Airtable import for the Resource Finder. Both come from one source file,
so the published lessons and the searchable index cannot drift apart.

## Run it

    cd scripts/country-briefs
    node build.js

Outputs land in `out/`:

| File | What it is |
|---|---|
| `<country>.txt` | one Learn HTML block, ready to paste |
| `briefs-blocks.html` | copy-paste page with a button per country (copied to repo root) |
| `preview-all.html` | all 12 rendered, for eyeballing |
| `airtable-import.csv` | Resource Finder records |

After running, copy `out/briefs-blocks.html` to the repo root and commit.

## Edit content

Everything lives in `briefs-data.js`. Never hand-edit the generated blocks:
the next build overwrites them.

Per country: `slug`, `name`, `flag`, `reviewer {name, brand, url, photo, date}`,
`before[]`, `beforeMore[]`, `once[]`, `onceMore[]`, `entryLead`, optional
`entryNote`, `entryMore[]`, `extraGov`.

Each `before`/`once` entry is `['Bold lead.', 'Rest of the sentence.']`.
Links inside body text are raw HTML and are passed through.

## Design

`brief.css` holds all styling, scoped under `.ccb-` so nothing leaks into the
Learn theme. Brand blue, gold and ink are CSS variables at the top.

## Government entry links

`build.js` holds the URL patterns for the five governments, verified 11 Dec 2026.
All five take the same country slug. New Zealand's page carries safety advisories
only and no entry requirements, so its row gets a standing footnote.

## Reusing for a future summit

Replace the array in `briefs-data.js` and rebuild. Template, CSS and government
link logic need no changes as long as the destinations are countries with slugs
the five government sites recognise.
