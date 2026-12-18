# Plan contacts are read one item at a time from the open data

A planned purchase's page shows the official its entity names in the annual plan, so a MiPyme can ask about the purchase before it opens. The contacts are personal data that may be shown only on one item's page and never exported in bulk, so they cannot travel in the sector's planned purchases file, and keeping them in the database would store them all in one place. We decided that a server route reads only the contact columns of the one purchase asked for from datos.gov.co, on the server and never from the browser, and keeps the answer in the cache for a day. It answers only for a purchase in its sector's cached planned purchases file, the ones that have a page. Contacts are never kept in the database.

## Consequences

- A planned purchase page makes one request to datos.gov.co the first time it is opened each day; later visits are served from the cache.
- If datos.gov.co is down, the page still shows everything else and offers to retry the contact.
- The route answers for one purchase at a time and only for those in a plan file, so it cannot be used to list contacts outside the app's planned purchases.
- The route sends the datos.gov.co app token only if the deployment has one; today it has none, as each page asks for only one row.
