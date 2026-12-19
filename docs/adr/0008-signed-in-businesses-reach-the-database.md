# Signed-in businesses reach the database, anonymous visitors still never do

Saving a search profile and signing in need the backend's own sign-in and a table of profiles, so a signed-in business necessarily wakes the database, which ADR 0001 kept away from every visitor. We decided that only these actions touch the backend: signing up, verifying the email, signing in, resetting a password, reading and saving the search profile, and deleting the account. Results, detail pages and the greeting of my opportunities keep coming from the cached files, filtered in the browser, so a signed-in visit costs one profile read and nothing more. Anonymous visitors still only hit the CDN. Profiles live in a table of their own, readable and writable only by their account under row level security, which narrows ADR 0002's rule that the database holds only read tables.

## Consequences

- Each sign-in or profile save may wake the database once, about 0.065 BCU-hours. Judges and early users fit easily in the 100 BCU-hours a month.
- The Basic plan's managed firewall has no rate limiting, and the publishable key is public, so a loop of sign-in requests could drain the allowance. Email verification keeps bot accounts from doing more than that, and the ETL's usage alert at 60 % gives warning. If the allowance ran out, the backend would pause until the next month: sign-in and the daily loads would stop, but the cached site would stay live and show its data as out of date.
- The app's own pages call the backend from the browser with the publishable key, so the environment's URLs must stay among the backend's trusted origins.
- Profiles and accounts are personal data: an account keeps only its email and profile, and deleting the account deletes both.

## Considered Options

- **Keep the profile in the browser only (local storage):** no database at all, but no alerts, since the ETL could not know who wants what, and the profile is lost on another device.
- **The managed sign-in page:** quickest, but generic in look and would take the business out of the app's design.
