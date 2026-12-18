# English category names are our own translation

Category search must work in English as well as Spanish, whatever language the interface is in. The official UNSPSC codeset is English, but it is downloaded behind an account and its redistribution terms are unclear (the UNSPSC FAQ allows embedding it, while its licence names UNDP as sole owner), and this repository is public. Colombia Compra Eficiente publishes only a Spanish translation. We decided to take the Spanish class names from SECOP open data (CC BY-SA 4.0), translate the classes the app uses into English once, review them and keep the result in the repository, credited to its source.

## Consequences

- Our English names can differ in wording from the official UNSPSC ones; they are meant for search and display, not as a reference codeset.
- New classes that appear in the data have no English name until the file is updated; the ETL reports them and the app falls back to the Spanish name.
