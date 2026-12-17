# Public traffic never reaches the database

On the Amplify Basic plan the backend gets 100 BCU-hours a month, stays awake (at least 0.5 BCU) for 5 minutes after every request, and pauses until the next month once the allowance runs out. A paused app during judging means disqualification, and the Data API's publishable key is visible in the browser, so anyone could drain the allowance with a loop. We decided that visitors only ever hit the CDN: pages are prerendered, data endpoints are cached with a long `s-maxage`, filtering happens in the browser, and the daily ETL invalidates the cache after each load and then visits the invalidated pages so they are rebuilt while the database is still awake.

The spike showed one bounded exception: the edge cache is kept per CloudFront location, and the origin does not share its rebuilt copy between server instances. So after each invalidation the first visit at every other location gets the previous copy at once and triggers one background rebuild, which wakes the database once for that location. We accept this: visitors never wait, the number of wakes is capped by locations times invalidations, and the estimated worst case (daily data, judges in about ten locations a day) is under 25 % of the monthly allowance. The same happens on a quiet site when the edge evicts a rarely requested copy before it expires: the first visit after a long quiet period at a location renders again and wakes the database once. The ETL alerts at 60 % of either allowance, and data that changes weekly is invalidated weekly.

## Considered Options

- **Browser reads the Data API directly:** simplest, but every visit wakes the backend and the public key makes the allowance an open target.
- **Static SPA with JSON built at deploy time:** zero server compute, but needs a daily redeploy and serves empty HTML to crawlers and the AI scoring system.
- **ETL publishes the data as a file in S3:** no database wake from visitors, but the page opens empty while the browser fetches data from one Region without a CDN, and it adds a public bucket to secure.
- **Daily redeploy with the data baked in:** no wakes either, but it spends the shared build allowance, needs a build service the Lambda cannot be, and a failed deploy would put the live app at risk.
