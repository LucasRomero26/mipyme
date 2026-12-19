# Alerts are sent by the daily ETL through Amazon SES from mipymes.tech

The backend sends only sign-in email, so alerts need their own sender. The daily load already knows which open processes are new, and it already connects to the database. We decided that after the daily load the ETL reads the profiles that turned alerts on, matches them against the open processes published since the previous load, and sends one email per profile with at least one match through Amazon SES, from an address on the project's own domain, mipymes.tech, verified with DKIM, SPF and DMARC. Each email carries a link that turns alerts off without signing in.

## Consequences

- SES costs about 0.10 USD per 1,000 emails, paid from the account's credits: the only running cost beyond free tiers, reported in the article.
- SES starts in its sandbox, which only delivers to verified addresses; alerts reach any business only once AWS grants production access, which is requested with the domain already verified.
- A gmail.com sender could not pass DMARC through SES, so the project needed its own domain; the domain's DNS is managed at its registrar, not in Route 53, to stay free.
- The ETL's role gains permission to send from that one identity, and a failed send for one profile does not stop the others or fail the load.
- Unsubscribe links are signed, so they work without a session and cannot turn off someone else's alerts by guessing.

## Considered Options

- **Send from the web app's server code:** would need a scheduler the app does not have and full role permissions on the Amplify environment.
- **A third-party email provider:** another account and secret to manage, with the same need for a verified domain.
