# The ETL runs on Lambda and EventBridge Scheduler

Amplify Gen 3 has no scheduled jobs, so the daily ETL runs outside the app and writes to Postgres through the backend's relay, which needs AWS credentials. GitHub Actions was the first choice (free for public repos, 6-hour jobs, visible in the repo), but the managed service control policies of an AWS "new experience" project deny `iam:*Provider*`, so GitHub cannot be registered as an OIDC identity provider. The only way left for GitHub Actions would be long-lived IAM user keys in repository secrets, and a leaked key grants admin access to the database. We decided to run the ETL as a Python Lambda function triggered by EventBridge Scheduler in the project's Region, using its execution role's temporary credentials, and to deploy it with AWS SAM.

## Consequences

- Each invocation is capped at 15 minutes, so history downloads are split across several invocations and the initial backfill runs once from a developer machine.
- GitHub Actions is still used for tests, with no AWS credentials.
