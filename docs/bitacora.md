# Project log

Short record of decisions, findings, problems and costs. Raw material for the hackathon article.

## 2026-12-16 to 2026-12-17: technical spike

Goal: before writing the real app, prove on the Amplify Basic plan (us-east-2) that the architecture works and fits the free allowances. The throwaway code lives on the `spike` branch; the decisions live in `docs/adr/`.

### Measurements

| What | Result |
|---|---|
| Deploy of a Next.js app with backend | First deploy 54 s, later deploys 28–42 s |
| Sample loaded | 20,929 competitive processes (60 days, all 5 methods) |
| Storage per process (with indexes) | About 775 B; table 16.2 MB, database 25 MB (8.8 MB of it is the platform's baseline) |
| Extrapolated database size | About 150 MB: 15 % of the 1 GiB per branch |
| Load from the developer machine through the relay | 30 s (download 15 s, `TRUNCATE` + `COPY` about 10 s) |
| Load from Lambda (512 MB) | 12–31 s, at most 192 MB of memory |
| One year of awarded processes (about 60,000), download and aggregation | 5.3 s, 175 MB: the whole history fits in one Lambda run |
| BCU-hours per database wake | About 0.06–0.07 |
| BCU-hours used in the whole spike | 0.64 of 100 |
| Projected BCU-hours per month | About 4 in a quiet month, about 23 in the worst case estimated for judging (under 25 %) |
| 200 public visits with the database asleep | 200 of 200 served by the edge cache |
| Public page payload | 8.5 MB HTML, 4.15 MB JSON (510 KB gzip) with all 20,929 rows |

### How "Last used" and BCU-hours behave

- Amplify samples the database every 5 minutes while it is awake and stops about 10 minutes after the last activity: that is the sign it went to sleep.
- "Last used" is rounded up to the next 5 minutes. Control-plane calls (reading the branch's usage) do not count as use.
- BCU-hours lag by tens of minutes to hours: they stayed at 0.0 for the first hour of tests. Never tie one reading to one action.

### Findings ("aha" moments)

- **The database can live without visitors.** Pages are prerendered, the data endpoint has a 7-day `s-maxage`, and the ETL revalidates the cache by tag after each load. Visitors are served by CloudFront and never open a database connection.
- **The edge cache is per location.** After a revalidation, the first visit at each CloudFront location gets the previous copy at once and triggers a background rebuild, which wakes the database once for that location. The ETL now visits the pages itself after revalidating, so the location nearest to the Lambda is rebuilt while the database is still awake. Accepted as a bounded cost (ADR 0001).
- **Quiet sites lose their edge copies.** After 16 hours without visits from Bogotá, CloudFront had evicted both pages although they were meant to live 7 days; the next visit rendered again. On a low-traffic site, a visit after a long quiet period can wake the database.
- **No keys anywhere.** The ETL connects through the Postgres relay with a short-lived token minted from the Lambda's role (`signin:CreateOAuth2Token`), and revalidates the cache with the same role. The signed Data API as `service_role` also works as a fallback write path.
- **Lambda instead of GitHub Actions.** The project's managed policies deny creating OIDC identity providers, so GitHub could only use long-lived keys (ADR 0003).
- **The real number confirms the story.** On one year of data, the median entity had a single bidder in 40.7 % of its awarded competitive processes.

### Problems and fixes

- **`force-static` pages ignore tag revalidation** on Amplify: switched to ISR (`revalidate = 604800`), and revalidation took effect in about 13 s.
- **Migrations rejected after a branch switch** (`MIGRATION_FAILED`, checksum mismatch): Git on Windows rewrote them with CRLF. Fixed with `.gitattributes` (`*.sql text eol=lf`, also `*.sh`).
- **TLS to the relay from Python failed** with `sslrootcert=system`: the libpq bundled with psycopg-binary cannot see the OS trust store. Using the `certifi` CA file keeps `verify-full`.
- **psycopg-binary has no `manylinux2014` wheel for arm64**, only `manylinux_2_28`, which the Lambda Python 3.13 runtime accepts. The package is built on Windows with `uv pip install --python-platform aarch64-manylinux_2_28`, without Docker.
- **boto3 with an `aws login` session** needs `botocore[crt]` locally (not in Lambda).
- **curl on Windows mangled accented SoQL values**: all datos.gov.co queries moved to Python.
- **Source data quality:** descriptions are cut at 500 characters, about 3 % of process links point to the SECOP login page, about 3.6 % of processes have no city.

### Costs

- Amplify Basic plan: 0 USD (no overages exist on Basic).
- Lambda, EventBridge Scheduler, CloudWatch Logs, CloudFormation, S3 (SAM artifacts, 23 MB): month to date, Lambda 0.0000012 USD offset by a data transfer credit; everything else 0.
- Cost Explorer API requests cost 0.01 USD each: three were made (about 0.03 USD, covered by credits). Read billing in the console instead.
- **Net cost of the spike: 0 USD.**

## 2026-12-18: MVP, first real data

- **The processes dataset can fall behind.** On 18 December, `p6dx-8zbt` had been refreshed the day before, yet its newest publication was from 10 December, and publications had dropped from about 6,000 a day to a handful since 5 December. The contracts dataset was up to date (16 December). With short offer windows, almost every *mínima cuantía* (the MiPyme's typical process) had already closed by the time it reached the open data: only 1 of the 262 open competitive processes was a *mínima cuantía*. The ETL now records the newest publication it sees, alongside its own load time.
- **A third of open processes link to SECOP's login page.** 128 of 353 rows with a future deadline had a `urlproceso` pointing to the login screen instead of the opportunity detail. For those the app keeps the process reference to offer a SECOP search.
- **Next.js keeps `unstable_cache` results between builds** (`.next/cache/fetch-cache`). A build without data cached "no data", and the next build with data reused it. The Amplify build command now deletes that folder first, so a deployment never prerenders an older load.
- **Git deploys of a monorepo app ran no migrations.** With the app in `web/` (root directory `web`), every git deployment reported its migrations as succeeded and applied nothing: the service only reads a `migrations/` folder at the root of what it receives, which for a git deploy is the repository. The first table only existed because one CLI deploy run from inside `web/` had applied it before its build failed. Setting `backend.migrationsDir` (to `web/migrations` or `migrations`) changed nothing. Moving `migrations/` to the repository root fixed it. Then git deploys refused both files with `checksum_mismatch`: they had been applied from Windows with CRLF line endings, and a git deploy reads the stored blob (LF), ignoring `eol` attributes. Migrations are now stored byte for byte (`-text` in `.gitattributes`), so every deploy sees the exact bytes that were applied.
- **A deployed-check miss is the per-location edge cache, not a leak.** 199 of 200 visits were edge hits; the one miss came from a location the ETL had not warmed, and the background rebuild woke the database once, as ADR 0001 expects. The check now warms its own location before it waits for the database to sleep. The `MonthlyBackendCapacityUnitHours` figure read 0.0 right after a load, so only `LastUsedAt` is trusted for this test.
- **SECOP II has category codes but no names.** The Spanish names come from SECOP I (`qddk-cgux` and `f789-7hwg`), whose processes carry the sector, family and class names. Grouping a whole SECOP I dataset times out, so a script groups it one upload year at a time (a few minutes) and its output is kept in the repository, like the English translation (ADR 0005), instead of being fetched every day. SECOP I names 2,830 of the 2,940 classes in the planned purchases. A class it never named borrows its family's name, and the daily run lists those classes so the names can be regenerated.
- **A prettier run is not a no-op here.** The repository has no formatter configuration and is written to 120 columns by hand, so `prettier --write` rewraps dozens of files. Format only new code, by hand or with `--print-width 120`, and never the whole tree.
- **Town names from SECOP and from Divipola differ in small ways** ("Tumaco" for "San Andrés De Tumaco", "Bogotá" inside Cundinamarca). The ETL renames each town to MinSalud's Divipola name: an exact match first, then the department's only town, then the only town whose name contains the spelling as whole words. After those rules, 1 of 1,123 towns stays unplaced each week: Bogotá filed under Cundinamarca.
- **The plan detail has no place, but its header does.** `b6m4-qgqv` names the department and town of the entity behind each plan (`departamento_paa`, `municipio_paa`), joined by `id_paa_encabezado`. Its text arrives mis-encoded ("BogotÃ¡", "DIRECCIÃ“N", some bytes as lone surrogates), so `clean` now repairs UTF-8 read as Windows-1252. About 6 % of planned purchases (257 of 3,978 on 18 December) come from a plan with no place and are shown only for the whole country.
- **Few planned purchases exist in December.** From December 2026 to December 2027 there were 3,978 competitive items with no process yet, half of them expected in January, in 56 sectors (services, sector 80, holds 2,325). Most 2027 plans are published in January, so the per-sector files will grow through the judging period.
- **A route built on its first request reads its data at run time.** The browser tests start `next start` without the build's environment, so the per-sector files came back empty until the test server got `DATA_FIXTURES` too. A request made before that fix was cached on disk in `.next`, which needed a clean build.
- **A build can run before the migration it needs.** Amplify builds a deployment, then applies its migrations, so a page prerendered at build time sees the old schema. A new table already read as "no data yet"; a new column (`42703`) now does too, and the open-processes file reads the detail-only columns in a separate query, so the search keeps working while the publication day and duration are missing for one load.
- **Competition by category means the 6-digit class.** SECOP gives each process an 8-digit commodity code, but the app searches by class, so the nationwide figures are grouped by the first six digits. Grouping by commodity at first left most cards with "insufficient data"; both code reviews caught it.
- **SECOP's site refuses scripted visits.** An Azure firewall answers 403 to `curl`, so the public search address (`/Public/Tendering/ContractNoticeManagement/Index`) still has to be checked in a browser.
- **The detail page leaves out the process description.** Descriptions run to about 200 characters each and would nearly double the open-processes file every search downloads (about 90 KB more compressed), so the detail shows the name, reference and a link to SECOP instead.
- **Awarded values need a floor as well as caps.** Among 188,787 awarded competitive processes of 2024 to 2026, at least 1 % of merit contests were awarded for 1 peso, a placeholder rather than a price. Values under 100,000 pesos are now dropped like those above each method's cap, for base prices and planned values too. Half of the 5,397 category and method pairs have the 5 contracts a reference price needs; the rest fall back to the family, then to "insufficient data".
- **A NIT does not always mean a company.** In the electronic contracts (`jbjy-vk9h`), about 4,000 of the 160,021 competitive contracts signed with a "NIT" supplier from 2024 to 2026 went to natural persons who trade: their NIT is their cédula, 7, 8 or 10 digits starting with 1, under names like a person's. Company NITs have 9 digits and start with 8 or 9, sometimes with the check digit attached. The weekly download now asks datos.gov.co only for that shape, so persons' documents never reach the ETL (154,837 contracts remain; the rest include about 1,200 consortia with no document), and the core checks it again. Both code reviews caught the risk before the first load. The procurement method spellings in this dataset match the processes dataset's, and its entity codes are the same.

## 2026-12-19: Production launch

- **Production's backend branch is always named `production`**, not after the git branch it deploys (`main`). The production ETL stack writes to that branch, and the template refuses any other name for production.
- **Only production loads on a schedule.** EventBridge Scheduler runs the daily load at 5:00 and the weekly recompute on Sundays at 4:00, Bogotá time (no daylight saving, so the two never overlap within the 15-minute cap). Preview's schedules exist but stay disabled, so its database sleeps between tests.
- **A failed load is not retried.** Scheduler invokes Lambda asynchronously, and Lambda retries an asynchronous call twice by default: each attempt would wake the database and download everything again. Retries are off in both, the next scheduled run recovers, and a failed load still checks the plan's usage before it fails.
- **First production loads:** the weekly load took 123 s (188,787 awarded processes, 154,837 contracts, 121,906 citizen counts) and the daily load 125 s (835 open processes, 4,102 planned purchases). Storage stood at 0.9 % of the Basic plan's allowance.
- **The deployed check passed on production at the second run.** The first run, while the uptime monitors were being created, saw 200 edge hits but a later `LastUsedAt`: most likely the monitors' first visits from new edge locations, each rebuilding a page once (ADR 0001's bounded exception), though the 5 % access-log sample could not show it. Rerun with the monitors' locations warm, the burst left the database asleep and the month's BCU-hours at 0.28.
- **SECOP's public search sits behind a reCAPTCHA.** In a browser, `/Public/Tendering/ContractNoticeManagement/Index` needs no login, but it first shows a Google reCAPTCHA and then returns to the search ("Buscar Proceso de Contratación"). That is why the detail copies the process reference before it opens the search.

## 2026-12-19: Accounts

- **Git deploys of the app in `web/` never send its sign-in settings.** As with migrations, a git deployment reads `amplify.jsonc` `backend.auth` only at the repository root, so the preview backend kept the defaults (`appName` "App", no email verification) after the first deploy with sign-up on. `GET /auth/methods` showed it before anyone signed up. The settings are now stored on each environment with `env edit --auth-config`, which a deployment applies when it brings no `backend.auth`; the copy in `web/amplify.jsonc` stays for the local stack.
- **An unpinned build tool broke a deploy that had not changed.** The build ran `npx @aws-amplifygen3/adapter-nextjs`, which fetched the newest version each time. 1.1.1, released on December 21, adds one routing rule that lists every prerendered page in a single expression, and Amplify refused it: "Routing rules contain 1 rule(s) the edge would not serve: routingRules.routes[40].path", under the misleading code `OUTPUT_DIRECTORY_NOT_FOUND`. Building with both versions and comparing their `deployment-manifest.json` showed the extra rule at that index. The adapter is now a dev dependency pinned to 1.1.0; the site stayed up on the previous deployment throughout.
- **A dead password-reset link never reaches the app.** Tried on the local stack: the emailed link opens the backend first, and an expired or used one stops at the backend's own "Sign-in failed" page, in English, which cannot be replaced without the app's own SMTP. The "check your email" screen says so and offers another link, and the app's page explains a link that dies while it is open. The reset answers without a session, so the page signs in with the new password; the address travels in the link's fragment, which the redirect keeps and browsers never send to a server.
- **The verification link confirms the email without signing in.** The backend redirects to the app with no session code, and `backend.auth` refuses `emailVerification.autoSignInAfterVerification`, so the business lands on the sign-in card. The deployed backend does the same: a real sign-up on production ended there on December 27.
- **A signed-in user can't delete itself from the browser client.** The backend offers user deletion only to its owner's signed requests, so the app has one server route, `DELETE /api/account`: it checks the caller's token against the backend's public keys and deletes only the account the token names. The profile goes with it through the foreign key's cascade.
- **"Published today" would always have said zero.** The greeting of my opportunities was to count the processes published today, but datos.gov.co runs days behind: the load of December 26 held nothing published after December 23. It counts the last 7 days instead.
- **Anonymous visits still never reach the backend.** The header asks the backend for a session only when the browser kept one (`mipyme-auth:session` in local storage) or the page was opened from an emailed link; everyone else is signed out without even loading the sign-in SDK (ADR 0008).
- **An alert announces what the previous load did not have, not what was published yesterday.** Publication dates arrive days late, so the daily load compares the new process ids with the ones it is about to replace. The first load of a database has nothing to compare with and announces nothing, instead of everything.
- **The link that stops alerts asks first.** Mail scanners open every link in an email, so opening it changes nothing: the page's button, or the email client's own unsubscribe button (RFC 8058), sends the POST that does. The ETL signs the link with a secret it shares with the web app, and both test suites check the same signature, computed with openssl.
- **Without the shared secret, alerts stop instead of going out with a dead link.** The ETL sends none and reports the error, and the web answers 503 to a stop request. The web gets the secret first, because it reads it only from its next deployment on; the ETL gets it afterwards, so no email carries a link the web cannot check.
- **A finished deployment could stay unseen for an hour.** Amplify serves plain prerendered pages with `max-age=3600`, so a browser that had opened one kept showing the previous version, even through a fresh click on an emailed link. Those pages now ask browsers to check on every visit and keep their copy only at the edge, which each deployment purges; pages that read data keep the long edge cache of ADR 0001.
- **The alerts are the only running cost.** Amazon SES charges about 0.10 USD per 1,000 emails, so 100 businesses getting one every day would cost about 0.30 USD a month, paid from the credits of the AWS account. Everything else stays within free plans.

## 2026-12-27: Accounts and alerts launch

- **Production got its sign-in settings and the alerts' secret before the code that needs them.** Both are stored on the environment and wait for the next deployment, so one push to `main` turned everything on at once: the migration, sign-up with email verification and the stop links. The ETL followed, once the web could check the links it signs.
- **Anonymous visits still leave the database asleep.** On production, 200 visits caused no server run, no backend request and no database use.
- **The first run of that check failed, and the logs could not say why.** `LastUsedAt` moved although all 200 visits were edge hits, and a 5 % access-log sample did not show the cause. The CloudWatch metrics count every request: the server ran once at 2:37 and once at 2:52 a.m., Bogotá time, and the only request of that second minute fits the uptime monitors' 5-minute rhythm. Most likely, since a deployment empties the edge cache, a monitor's first visit from another location rebuilt a page once (ADR 0001's bounded exception). Read `ComputeInvocations` and `BackendRequests` before blaming a visitor.
- **No alert went out on the first two mornings because the source had nothing new.** Both daily loads ran without errors and counted 0 new processes: SECOP's open data held nothing published after December 23, 3:13 p.m., although the dataset itself was refreshed on December 28.
- **A person walked the whole path on production:** sign-up, email verification, profile, an alert that reached the inbox within a minute (sent by hand with the daily load's own code, since there was nothing new to announce), its stop link, which turned the alerts off, and deleting the account, which left no account or profile behind. An alert sent by the scheduled load itself is still to be seen.

## How the `aws-amplify` skill was used

The Agent Toolkit for AWS and its skills were installed on December 15, before the first line of code. The dates, times (Bogotá) and files below come from the histories of the development sessions. The session in `docs/evidencia/01-agent-toolkit-aws-amplify.md` noticed that the log did not record this yet, so this section was added after it.

| When | What the skill was asked | What came out of it |
| --- | --- | --- |
| Dec 15, 4:42 a.m. | Free-plan limits, writing to the managed Postgres from outside Amplify, supported frameworks | The spike's plan; ADRs 0001 to 0003 (`3fa3c65`) |
| Dec 16, 5:19 p.m. | What Gen 3 offers, how the backend pauses and where an external ETL fits | The same ADRs |
| Dec 18, 1:17 a.m. | Create the app, `amplify.jsonc` and git deploys of `web/` to preview | `013fbe3` |
| Dec 18, 2:36 a.m. | Review question: default grants, row level security and the roles that connect | `849ef80`, the first migration |
| Dec 19, 4:08 a.m. | Launch production from `main`, watch the quotas and check that visits leave the database asleep | Production launch (`43d7866`, `47549f3`) |
| Dec 19, 4:14 p.m. | What the managed sign-in offers, whether it sends the app's own emails, and its database use | The decisions on accounts and alerts (`924d723`), `63ea8bc` |
| Dec 26, 7:43 p.m. | Password reset with the app's own pages | `f754dc0` |

- **The skill's reference files were read during the work too, not only when it was loaded.** Among them, `backend-migrations-create.md` and `backend-auth-grants-rls.md` for the tables, `core-git.md` and `core-env.md` for the deploys, `isr-cache.md` for the cache, and `core-var.md` for the alerts' secret.
- **Two things came from testing, not from the skill:** the migrations folder at the repository root and the sign-in settings stored on each environment, both needed because the app lives in `web/`.

## 2026-12-28: Content security policy

- **The policy is fixed and allows inline scripts.** The skill recommends the header, and Next.js recommends a nonce per visit, but a nonce means rendering every page on the server, which ADR 0001 rules out. Every other origin is refused except the backend that signs people in, so a script from another site does not load; an injected inline script still would.
