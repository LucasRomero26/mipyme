import re
import unicodedata

UNDEFINED = {"", "no definido", "no aplica"}
DAMAGED = "\ufffd"
# A byte Windows-1252 leaves undefined arrives as a lone surrogate, which no database encoding accepts.
_LONE_SURROGATE = re.compile("[\ud800-\udfff]")


def clean(value: object) -> str | None:
    """Trimmed NFC text, or None for empty and SECOP's "No Definido" placeholders.

    Mis-encoded text is repaired; a character that cannot be is kept as U+FFFD, which the database accepts and the
    name matchers treat as any one letter.
    """
    if value is None:
        return None
    text = unicodedata.normalize("NFC", _LONE_SURROGATE.sub(DAMAGED, _repaired(str(value)))).strip()
    return None if text.casefold() in UNDEFINED else text


def _repaired(text: str) -> str:
    """Text whose UTF-8 bytes were read as Windows-1252, as "BogotÃ¡", put back; anything else unchanged.

    Bytes that Windows-1252 leaves undefined arrive as lone surrogates, so they are turned back into bytes too.
    """
    if "Ã" not in text and "Â" not in text:
        return text
    try:
        return text.encode("cp1252", errors="surrogateescape").decode("utf-8")
    except UnicodeError:
        return text


def match_key(value: str) -> str:
    """Accent-, case- and spacing-insensitive form, for matching SECOP's varying spellings."""
    decomposed = unicodedata.normalize("NFKD", value)
    return re.sub(r"[^a-z0-9]", "", "".join(c for c in decomposed if not unicodedata.combining(c)).lower())
