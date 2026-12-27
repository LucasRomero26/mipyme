from collections.abc import Callable

import boto3
from botocore.config import Config
from botocore.exceptions import ClientError

from mipyme_etl.alerts import Alert, Email

# The function's role may send from this address alone (template.yaml).
SENDER = "Oportunidades MiPymes <alertas@mipymes.tech>"
# A slow answer must not use up the load's time, and trying again after one could send the same alert twice.
_CONFIG = Config(connect_timeout=5, read_timeout=10, retries={"total_max_attempts": 1})


def send(to: str, email: Email) -> None:
    """Sends one alert through Amazon SES, which must have the sender's domain verified (ADR 0009)."""

    def content(data: str) -> dict:
        return {"Data": data, "Charset": "UTF-8"}

    boto3.client("sesv2", config=_CONFIG).send_email(
        FromEmailAddress=SENDER,
        Destination={"ToAddresses": [to]},
        Content={
            "Simple": {
                "Subject": content(email.subject),
                "Body": {"Text": content(email.text), "Html": content(email.html)},
                # Both headers together make the email client's unsubscribe button work in one click (RFC 8058).
                "Headers": [
                    {"Name": "List-Unsubscribe", "Value": f"<{email.unsubscribe_url}>"},
                    {"Name": "List-Unsubscribe-Post", "Value": "List-Unsubscribe=One-Click"},
                ],
            }
        },
    )


def deliver(
    alerts: list[Alert],
    write: Callable[[Alert], Email],
    send: Callable[[str, Email], None],
    record: Callable[[str], None],
) -> dict:
    """Sends each alert and records the accounts it reached. One failure is logged and counted, never raised."""
    sent = 0
    for alert in alerts:
        account = alert.profile.account
        try:
            send(alert.profile.email, write(alert))
        except Exception as error:
            print(f"Alert not sent to account {account}: {_reason(error)}")
            continue
        sent += 1
        try:
            record(account)
        except Exception as error:
            print(f"Alert sent to account {account} but not recorded: {_reason(error)}")
    return {"matched": len(alerts), "sent": sent, "failed": len(alerts) - sent}


def _reason(error: Exception) -> str:
    """What went wrong without the error's message, which can name the business's email address."""
    return error.response["Error"]["Code"] if isinstance(error, ClientError) else type(error).__name__
