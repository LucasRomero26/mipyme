# Oportunidades SECOP MiPymes

A web app that helps Colombian small and medium businesses (MiPymes) find and win public contracts using open data from SECOP II.

It brings together three things that are not available in one place today:

1. **Open tenders** in a business's sector, with their bidding deadlines.
2. **Planned purchases** from public entities' Annual Procurement Plans (PAA), months before the tender opens.
3. **A competition index** showing where almost nobody bids. Many competitive tenders in SECOP II end up with a single bidder: a risk for the State and an opportunity for small businesses.

More small businesses competing means healthier public procurement.

## Status

Early development for the AWS "Amplify Your Ideas" hackathon (Commercial Potential category).

## Stack

- AWS Amplify (hosting, managed PostgreSQL, auth)
- A daily ETL that loads precomputed data from datos.gov.co

## Data source

Fuente: Colombia Compra Eficiente – SECOP II, [datos.gov.co](https://www.datos.gov.co). Data licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

The results map places towns with MinSalud's Divipola town list ([datos.gov.co](https://www.datos.gov.co/resource/pqwj-3fi4), CC BY-SA 4.0) and draws department outlines simplified from [Natural Earth](https://www.naturalearthdata.com) (public domain) by `etl/scripts/build_department_shapes.py`.

## License

[MIT](LICENSE)
