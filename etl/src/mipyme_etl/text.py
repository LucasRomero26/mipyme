import re
import unicodedata

UNDEFINED = {"", "no definido", "no aplica"}


def clean(value: object) -> str | None:
    """Trimmed NFC text, or None for empty and SECOP's "No Definido" placeholders. Damaged characters are kept."""
    if value is None:
        return None
    text = unicodedata.normalize("NFC", str(value)).strip()
    return None if text.casefold() in UNDEFINED else text


def match_key(value: str) -> str:
    """Accent-, case- and spacing-insensitive form, for matching SECOP's varying spellings."""
    decomposed = unicodedata.normalize("NFKD", value)
    return re.sub(r"[^a-z0-9]", "", "".join(c for c in decomposed if not unicodedata.combining(c)).lower())
