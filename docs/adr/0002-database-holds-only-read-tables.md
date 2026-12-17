# The database holds only the tables the app reads

The Amplify Basic plan caps each backend branch at 1 GiB, and reaching it pauses the backend with no way to resume short of deleting the branch. The 2024–2026 SECOP history can run to millions of rows. We decided that Postgres stores only what the app shows: open processes, current Annual Procurement Plan items and precomputed indicators. The raw history is downloaded and aggregated inside the ETL and never loaded into the database.

## Consequences

- Indicators cannot be recomputed with SQL inside the app; any new indicator means a change to the ETL.
- The ETL keeps no state between runs: it downloads the history it needs again and recomputes. Historical indicators refresh weekly, open processes and plan items daily.
