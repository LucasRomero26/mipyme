# Oportunidades SECOP MiPymes

Helps Colombian small businesses find and win public contracts from SECOP II open data, and shows citizens where almost no one competes for them. The Spanish label each term carries in the interface is given in quotes.

## Opportunities

**Open process**:
A competitive procurement process on SECOP II whose bid deadline has not passed yet ("contrato abierto").
_Avoid_: tender, opportunity, convocatoria

**Planned purchase**:
An item of an entity's Annual Procurement Plan with a competitive **procurement method**, expected to open from the current month to the end of next year, whose process has not been published yet ("compra que viene", "compra planeada").
_Avoid_: PAA item, upcoming tender

**Procurement method**:
How a process selects its supplier. Only the competitive ones count: minimum amount, abbreviated selection of lower amount, reverse auction, public tender and merit-based selection ("modalidad").
_Avoid_: modality, contract type

**Entity**:
A public body that buys through SECOP II ("entidad"). A national **entity** buys for the whole country: its open processes and planned purchases are shown for any region, and its processes count toward the whole country's competition figures, not a department's or town's.
_Avoid_: agency, buyer, institution

## Classification

**Category**:
A UNSPSC class (6 digits), the level a business searches by when it says what it sells ("rubro").
_Avoid_: rubro in code, product code

**Family**:
A UNSPSC family (4 digits), the fallback level when a **category** has too few contracts.

**Sector**:
A UNSPSC segment (2 digits), the level the citizen view filters by and the unit **planned purchases** are delivered in ("sector").
_Avoid_: segment, industry

## Indicators

**Single-bidder share**:
The share of an **entity**'s, town's or **category**'s awarded competitive processes from 2024 to 2026 that received a bid from only one company ("con una sola empresa").
_Avoid_: competition index, one-offer rate

**Competition level**:
The band a **single-bidder share** falls in: low competition at 45 % or more, some competition from 25 % to under 45 %, high competition under 25 % ("poca / media / mucha competencia").

**Insufficient data**:
The state of any indicator computed from fewer than 5 contracts, shown instead of a figure ("datos insuficientes").

**Pattern to review**:
A **single-bidder share** of 50 % or more over at least 10 contracts, flagged in the citizen view as a reason to look closer, never as an accusation ("patrón para revisar").
_Avoid_: red flag, irregularity, corruption

**Reference price**:
The median awarded value of past processes of the same **category** and **procurement method**, shown with its **usual range** and sample size ("precio de referencia", "típico").

**Usual range**:
The 25th to 75th percentile of the awarded values behind a **reference price** ("lo normal").
_Avoid_: normal price, fair price

**Frequent winner**:
A company (identified by NIT, never a natural person) that won the most contracts of a **family** with an **entity** from 2024 to 2026 ("quién suele ganar").

## Accounts

**Account**:
A MiPyme's sign-in to the app, made of an email address and a password, verified by email before first use ("cuenta"). An **account** holds only its email and one **search profile**.
_Avoid_: user profile, login, registration

**Search profile**:
The one saved search an **account** keeps: a **category**, a region, an amount range and whether to see only low **competition level** ("perfil", "mi perfil").
_Avoid_: saved search, preferences, filters

**My opportunities**:
The search opened with the **search profile** applied, greeting the business with the **open processes** of its profile published in the last 7 days ("mis oportunidades").
_Avoid_: dashboard, feed

**Alert**:
A daily email to an **account** that turned alerts on, listing the **open processes** of its **search profile** that the previous daily load did not have, sent only when there is at least one ("alerta"). Offered as a Pro feature, free during the launch.
_Avoid_: notification, digest, newsletter
