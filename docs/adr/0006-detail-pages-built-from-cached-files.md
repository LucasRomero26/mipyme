# Detail pages are built from the cached files

Every open process and planned purchase has its own shareable page, and crawlers may visit thousands of them. Rendering each page on the server with its own database query would wake the database for every first visit at every edge location, which ADR 0001 rules out. We decided that the server renders only the page shell, without touching the database, and the browser fills it from the same cached files the search already uses: open processes or the sector's planned purchases, the entity indicators, and the sector's indicators.

## Consequences

- Opening a detail page never wakes the database, however many pages are visited.
- The page title and social preview are generic until the browser loads the data.
