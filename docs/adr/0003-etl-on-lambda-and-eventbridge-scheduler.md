# The ETL runs on Lambda and EventBridge Scheduler

Amplify Gen 3 has no scheduled jobs, so the daily ETL runs outside the app and writes to Postgres through the backend's relay, which needs AWS credentials. GitHub Actions was the first choice (free for public repos, 6-hour jobs, visible in the repo), but the managed service control policies of an AWS "new experience" project deny `iam:*Provider*`, so GitHub cannot be registered as an OIDC identity provider. The only way left for GitHub Actions would be long-lived IAM user keys in repository secrets, and a leaked key grants admin access to the database. We decided to run the ETL as a Python Lambda function triggered by EventBridge Scheduler in the project's Region, using its execution role's temporary credentials, and to deploy it with AWS SAM.

## Consequences

- Each invocation is capped at 15 minutes. The spike measured one year of awarded competitive processes (about 60,000) downloaded and aggregated in 5 seconds with under 200 MB of memory, so the whole 2024–2026 history fits in one invocation and needs no splitting.
- The function's role is scoped to one backend branch: find it, connect to it, mint the relay token for the Amplify service principal, read the serving deployment and revalidate its cache. No keys exist anywhere.
- GitHub Actions is still used for tests, with no AWS credentials.
