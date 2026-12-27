import base64
import hashlib
import hmac
from dataclasses import dataclass
from urllib.parse import urlencode

from mipyme_etl.alerts import Profile


@dataclass(frozen=True)
class StopLinks:
    # The page that asks before it stops the alerts.
    page: str
    # For the email client's own unsubscribe button.
    one_click: str


def stop_links(profile: Profile, site: str, secret: str) -> StopLinks:
    """The addresses that stop this account's alerts without signing in; the web app reads them (stop-alerts.ts)."""
    link = {"cuenta": profile.account, "firma": signature(profile.account, secret)}
    prefix = "" if profile.lang == "es" else "/en"
    return StopLinks(
        page=f"{site}{prefix}/dejar-alertas?{urlencode(link)}",
        one_click=f"{site}/api/alerts/stop?{urlencode(link | {'idioma': profile.lang})}",
    )


def signature(account: str, secret: str) -> str:
    """What proves the ETL wrote the link; web/src/lib/account/stop-link.ts checks it."""
    digest = hmac.new(secret.encode(), f"unsubscribe:{account}".encode(), hashlib.sha256).digest()
    return base64.urlsafe_b64encode(digest).decode().rstrip("=")
