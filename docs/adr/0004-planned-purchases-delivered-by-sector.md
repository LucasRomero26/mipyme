# Planned purchases are delivered by sector

By February 2027, once entities publish their 2027 plans, there can be more than 100,000 planned purchases, too many for one cached file filtered in the browser (ADR 0001). We decided to deliver them as one cached file per UNSPSC sector (57 of them, the largest about 21,000 items a year, about 400 KB compressed), loaded when the user picks a category. An item listed under several codes appears in every sector it touches. Open processes, a few hundred to a few thousand at a time, stay in a single file.

## Considered Options

- **One file for every planned purchase:** several megabytes compressed on every search, far too heavy on a phone.
- **One file per department:** small for most regions, but "whole country" with a category, the most common search for a supplier, would download all 33 files.
- **A search endpoint that queries the database:** each new combination of filters would miss the cache and wake the database, which ADR 0001 rules out.

## Consequences

- The planned-purchases tab needs a chosen category; free-text search without one only covers open processes.
- Indicators that the detail page needs per category (reference prices, category competition, frequent winners) are delivered in the same per-sector files.
