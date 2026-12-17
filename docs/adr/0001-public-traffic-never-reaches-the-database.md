# Public traffic never reaches the database

On the Amplify Basic plan the backend gets 100 BCU-hours a month, stays awake (at least 0.5 BCU) for 5 minutes after every request, and pauses until the next month once the allowance runs out. A paused app during judging means disqualification, and the Data API's publishable key is visible in the browser, so anyone could drain the allowance with a loop. We decided that visitors only ever hit the CDN: pages are prerendered, data endpoints are cached with a long `s-maxage`, filtering happens in the browser, and the daily ETL invalidates the cache after each load. The database is touched only by the ETL and by the first render after an invalidation.

## Considered Options

- **Browser reads the Data API directly:** simplest, but every visit wakes the backend and the public key makes the allowance an open target.
- **Static SPA with JSON built at deploy time:** zero server compute, but needs a daily redeploy and serves empty HTML to crawlers and the AI scoring system.
