# Oportunidades SECOP MiPymes

A web app that helps Colombian small and medium businesses (MiPymes) find and win public contracts using open data from SECOP II.

**Live app:** <https://mipyme.amplify.app> (Spanish) · <https://mipyme.amplify.app/en> (English)

**Uptime:** [status page](https://stats.uptimerobot.com/ujs5yCHmPa), checked every 5 minutes.

Built for the AWS "Amplify Your Ideas" hackathon, Commercial Potential category.

## What it does

It brings together three things that are not available in one place today:

1. **Open processes** in a business's category, still accepting bids, with their deadline, amount, procurement method and a link to SECOP.
2. **Planned purchases** from public entities' Annual Procurement Plans (PAA): what they intend to buy in the coming months, before the process opens.
3. **The single-bidder share**, showing where almost nobody bids. About 4 in 10 competitive contracts awarded in SECOP II from 2024 to 2026 had a single bidder: a risk for the State and an opportunity for small businesses.

More small businesses competing means healthier public procurement.

### For businesses

- **Search** by category in plain words (matched to UNSPSC codes), region and amount range.
- **Results** with open processes and planned purchases side by side, and a map of Colombia with bubbles per town: size is the number of open processes, colour is how little competition there is.
- **Open process detail:** a reference price for the category and procurement method (the median and usual range of awarded amounts, with sample size and years), the single-bidder share of the buying entity and of the category, frequent winners, and a link to the process documents.
- **Planned purchase detail:** the entity's plan item, with the procurement contact shown only on that page. The contact is read from datos.gov.co when the page is first requested and cached for a day ([ADR 0007](docs/adr/0007-plan-contacts-read-per-item.md)); it is never stored in bulk.
- **Account** (optional): a business signs up with its email, verifies it and saves one search profile. My opportunities opens the search with that profile applied and says how many were published in the last week. It can delete the account and its profile at any time.
- **Email alerts** (optional, a Pro feature free during the launch): once switched on in the profile, one email each morning, only when open processes new to the data match it. Every email has a link that stops them without signing in.

### For citizens, watchdogs and journalists

- **Citizen view** (`/ciudadana`): the single-bidder share and median number of bidders by department and town, compared with the country, filtered by sector and procurement method.
- A **ranking** of towns and entities with search, sorting, per-year and per-method breakdowns, a neutral "pattern to review" note (50 % or more single-bidder contracts over at least 10 contracts), and a CSV download of the aggregates.

The whole interface is bilingual (Spanish by default, English at `/en`); SECOP's own data (entity names, process descriptions) is shown as published.

## Architecture

```
  datos.gov.co (SECOP II, Socrata API)
              │  daily 5:00 and Sundays 4:00, Bogotá time
              ▼
  EventBridge Scheduler ──► AWS Lambda ETL (Python 3.13, arm64, SAM)
                              │ downloads, cleans and aggregates
                              │ loads small precomputed tables
                              │ emails the alerts ──► Amazon SES ──► Businesses with alerts on
                              ▼
                      Amplify managed PostgreSQL
                              │ read only when a page is rebuilt
                              ▼
  Visitors ──► Amplify hosting CDN ──► Next.js 16 (App Router, ISR)
               (pages and data files cached; the ETL revalidates them after each load)
```

- **Public traffic never reaches the database** ([ADR 0001](docs/adr/0001-public-traffic-never-reaches-the-database.md)). Pages are prerendered and data endpoints are cached files that the browser filters. The ETL invalidates the cache after each load and warms it while the database is still awake, so visitors don't wake it. This keeps the app inside the Amplify free plan's compute allowance, which would otherwise pause the backend.
- **Accounts use the backend's own sign-in** ([ADR 0008](docs/adr/0008-signed-in-businesses-reach-the-database.md)): only account actions reach the database: signing up, verifying the email, signing in, resetting the password, reading or saving the profile, stopping the alerts and deleting the account. The opportunities of a signed-in business are filtered in the browser from the same cached files as everyone's.
- **The daily load sends the alerts** through Amazon SES ([ADR 0009](docs/adr/0009-alerts-sent-by-the-etl-through-ses.md)), comparing the processes it loads with the previous load's, because SECOP's publication dates arrive days late. The link that stops them is signed, and works in the page and in the email client's own unsubscribe button (RFC 8058).
- **The database holds only read tables** ([ADR 0002](docs/adr/0002-database-holds-only-read-tables.md)): every table is rebuilt by the ETL, except the search profiles, which each account writes for itself under row level security and loses when it deletes itself ([ADR 0008](docs/adr/0008-signed-in-businesses-reach-the-database.md)); schema changes are migrations in [`migrations/`](migrations).
- **The ETL runs outside Amplify** on Lambda and EventBridge Scheduler ([ADR 0003](docs/adr/0003-etl-on-lambda-and-eventbridge-scheduler.md)). The daily load refreshes open processes, planned purchases, the category catalogue and the landing figures. The Sunday load recomputes the 2024–2026 history: single-bidder shares, reference prices, frequent winners and the citizen counts. After every load, failed ones included, it checks the plan's usage and logs a `USAGE ALERT` at 60 % or more of the storage or compute allowance. With `AlertEmail` set, CloudWatch alarms email that alert and any failed load.
- Other decisions are in [`docs/adr/`](docs/adr), the domain vocabulary in [`GLOSSARY.md`](GLOSSARY.md) and the project log (measurements, problems and their fixes) in [`docs/bitacora.md`](docs/bitacora.md).

| Folder | Contents |
|---|---|
| [`web/`](web) | Next.js app: pages, cached data endpoints, map, translations, unit and Playwright tests |
| [`etl/`](etl) | Python ETL: downloads, cleaning rules, indicators, load and cache revalidation; SAM template |
| [`migrations/`](migrations) | PostgreSQL schema for the Amplify backend |

## Data and source

Fuente: Colombia Compra Eficiente – SECOP II, [datos.gov.co](https://www.datos.gov.co). Data licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

| Dataset | Used for |
|---|---|
| [`p6dx-8zbt`](https://www.datos.gov.co/resource/p6dx-8zbt) SECOP II – Procesos de Contratación | Open processes, single-bidder share |
| [`9sue-ezhx`](https://www.datos.gov.co/resource/9sue-ezhx) SECOP II – PAA Detalle | Planned purchases; the contact of one item, read live on its page |
| [`b6m4-qgqv`](https://www.datos.gov.co/resource/b6m4-qgqv) SECOP II – PAA Encabezado | Planned purchases' entity and location |
| [`jbjy-vk9h`](https://www.datos.gov.co/resource/jbjy-vk9h) SECOP II – Contratos Electrónicos | Reference prices, frequent winners |

Scope: the whole country; competitive procurement methods only (minimum amount, abbreviated selection of lower amount, reverse auction, public tender and merit-based selection); history from 2024 to 2026.

The ETL normalises UNSPSC codes and procurement method spellings, drops duplicate rows and impossible amounts, uses medians and percentiles rather than means, and marks indicators with fewer than 5 contracts as insufficient data. It never downloads personal data such as identity documents or bank accounts, and asks the API only for the columns it needs.

**Accounts** keep only an email, a password (stored hashed), the search profile and the date of the last alert sent. Row level security hides the profile from every other account. Deleting the account deletes all of it. The [privacy policy](https://mipyme.amplify.app/privacidad) says so in plain words.

The results map places towns with MinSalud's Divipola town list ([datos.gov.co](https://www.datos.gov.co/resource/pqwj-3fi4), CC BY-SA 4.0) and draws department outlines simplified from [Natural Earth](https://www.naturalearthdata.com) (public domain) by `etl/scripts/build_department_shapes.py`.

The landing's illustrations (`web/public/img/persona.webp` and `contrato.webp`) were generated by the author with Google Gemini (Nano Banana) for this project.

## Running it

### Web app, with sample data

Needs Node.js 24. The fixtures in `web/tests/fixtures/data` stand in for the database, so no AWS account is needed.

```sh
cd web
npm ci
DATA_FIXTURES=tests/fixtures/data npm run dev
```

Checks: `npm run lint`, `npm run typecheck`, `npm test` (Vitest), and after `DATA_FIXTURES=tests/fixtures/data npm run build`, `npm run test:e2e` (Playwright in an installed Chrome, desktop and phone, both languages). CI runs the same on every push.

### ETL

Needs Python 3.13 and [uv](https://docs.astral.sh/uv/).

```sh
cd etl
uv sync --locked
uv run ruff check && uv run ruff format --check && uv run pytest
```

A daily load from your machine against a deployed backend branch reads `DATOS_GOV_APP_TOKEN` (a free [datos.gov.co app token](https://dev.socrata.com/docs/app-tokens.html)) from the environment and uses your AWS credentials: `uv run mipyme-etl --env preview --branch <branch>`. The weekly load runs in the deployed function; start it without waiting, so the CLI does not retry it:

```sh
aws lambda invoke --function-name mipyme-etl-preview --invocation-type Event \
  --payload '{"load": "weekly"}' --cli-binary-format raw-in-base64-out out.json
```

After a load, `uv run python -m mipyme_etl.check_deployed --env <env> --branch <branch>` checks that a burst of public visits leaves the database asleep.

### Deploying

- **App:** the Amplify app (built as `web/amplify.jsonc` describes) tracks `mvp` in its preview environment and `main` in production, so a push deploys and a merge into `main` releases. Git deployments of a subfolder don't send `backend.auth`, so the sign-in settings are stored once on each environment: `aws amplifygen3 env edit --env <env> --auth-config <file>` with that block of `web/amplify.jsonc`; the next deployment applies them. Each deployment applies `migrations/` to its environment's database.
- **ETL:** `bash etl/build.sh` packages the function for Linux arm64, then from `etl/`:

  ```sh
  sam deploy --stack-name mipyme-etl-production --resolve-s3 --capabilities CAPABILITY_IAM --region us-east-2 \
    --parameter-overrides EnvironmentName=production BranchName=production DatosGovAppToken=<token> \
      UnsubscribeSecret=<secret> AlertEmail=<optional>
  ```

  `--resolve-s3` lets SAM create its own bucket for the package. Production's backend branch is always `production`; preview's is named after its git branch. The schedules run only in production. The daily load also emails the alerts, so Amazon SES must have the domain `mipymes.tech` verified in the same region. `UnsubscribeSecret` (32 random characters or more) signs the link that stops them; the web app needs the same value: `printf %s "$SECRET" | aws amplifygen3 var set UNSUBSCRIBE_SECRET --secret -e production`, then a deployment.

## Limitations

- **Eligibility requirements** (experience, financial capacity) are in each process's PDF documents, not in the open data. The app does not say whether a business qualifies; it links to the documents.
- **Location is the buying entity's**, not where the work is done. National entities buy for the whole country: their open processes and planned purchases appear for every region but stay off the map, and the citizen view shows them only at country level, marked as national.
- **Planned purchases** give only the expected month, and most 2027 plans are published in January.
- **Competition figures** come only from awarded competitive contracts, since an open process has no bidders yet. Indicators with fewer than 5 contracts show "insufficient data".
- **A "pattern to review" is not an accusation**: a single bidder has many possible explanations, which the documents of each process help to understand.
- SECOP data has errors (broken characters, impossible amounts, missing towns); the ETL corrects what it can and leaves the rest as published.

## Cost

Everything but the email alerts runs at 0 USD: Amplify on the free Basic plan, and Lambda, EventBridge Scheduler and CloudWatch Logs within their free tiers. The alerts cost about 0.10 USD per 1,000 emails sent through Amazon SES ([ADR 0009](docs/adr/0009-alerts-sent-by-the-etl-through-ses.md)).

## License

[MIT](LICENSE)
