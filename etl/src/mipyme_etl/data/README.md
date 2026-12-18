# Reference data

- `unspsc_es.csv`: Spanish names of the UNSPSC sectors (2 digits), families (4) and classes (6) used in Colombian
  public procurement. Source: Colombia Compra Eficiente – SECOP I, datos.gov.co (datasets `qddk-cgux` and
  `f789-7hwg`), licensed CC BY-SA 4.0. Regenerate with `scripts/fetch_unspsc_names.py`.
- `unspsc_en.csv`: our English translation of those names (ADR 0005), for every class that appears in SECOP II
  processes or planned purchases, and for their families and sectors. As an adaptation of the file above it is shared
  under the same licence, CC BY-SA 4.0.
- `synonyms.csv`: words people use for a class that its official name lacks, in Spanish and English, written for this
  project and shared under CC BY-SA 4.0 too.
