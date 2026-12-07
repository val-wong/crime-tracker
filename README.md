# CrimeSignal

**CrimeSignal** is a public-interest web app for exploring **aggregate,
area-level public crime data**. It ingests a city's official
open-data crime feed, normalizes it into a consistent schema, and
serves it through an interactive map and dashboard — with date,
category, and neighborhood filters, grid-based incident aggregation,
summary/trend metrics, and plain-language dataset-transparency
information.

**Live site:** [getcrimesignal.com](https://getcrimesignal.com)

> **CrimeSignal visualizes *reported*, historical public crime data.
> It does not predict individual criminal behavior, identify or
> profile any person, and does not produce danger, risk, or safety
> scores for any place or person.** See
> [`docs/product.md`](docs/product.md) for the full set of safety and
> ethics constraints this project holds itself to.

---

## Screenshots

![CrimeSignal map dashboard](docs/screenshots/crime-signal-dashboard.png)

![CrimeSignal contact form](docs/screenshots/crime-signal-contact.png)

---

## Why I Built This

Large public crime datasets exist — most big cities publish one — but
they're usually a raw CSV/API export aimed at analysts, not something
a resident, journalist, or local researcher can actually explore. I
wanted to see what it would take to turn one of these datasets into a
real, responsive, filterable map/dashboard, end to end: fetching and
normalizing live data from a city's own API, designing a schema that
stays honest about what the source actually knows (exact vs.
block-level coordinates, one-offense-per-record vs. multi-offense
incidents), and making the result fast enough to use at full scale —
Chicago's dataset alone is on the order of 8.6 million historical
records.

It's also a deliberate exercise in **engineering restraint**: no
predictive scoring, no individual profiling, nothing dressed up as
more precise than the underlying data supports. The interesting
problems turned out to be about data integrity, geospatial query
performance, and transparency — not about adding features for their
own sake.

## Key Features

- **Interactive geospatial visualization** — a [MapLibre GL
  JS](https://maplibre.org/) map (lazy-loaded so the rest of the
  dashboard is interactive first) rendering reported incidents, backed
  by two purpose-built API query strategies: precise bounding-box
  incident queries at close zoom, grid-cell aggregation at wide/medium
  zoom (see [`docs/map-aggregation.md`](docs/map-aggregation.md)).
- **Date, category, and neighborhood filters** — shared consistently
  across the map, summary cards, and trend charts, and persisted in
  the URL so a filtered view is bookmarkable/shareable.
- **Incident aggregation** — grid-based clustering with a
  representative (mean-coordinate) centroid per cell, backed by a
  precomputed PostgreSQL materialized-view rollup for the two widest
  zoom tiers (see [`docs/rollup-design.md`](docs/rollup-design.md)).
- **Summary & trend metrics** — reported-incident counts,
  period-over-period percent change, category breakdown, top
  neighborhoods, and week/month time-series trends — always phrased as
  counts, never as risk or danger measures.
- **Public dataset status & transparency** — a dedicated endpoint and
  UI panel showing data coverage dates, population completeness
  (full vs. partial), and a plain-language "About this data" explainer
  with the source's own required attribution text.
- **Ingestion & reconciliation pipeline** — a source-agnostic
  framework (raw/normalized separation, fingerprint-based change
  detection, soft-deletion confirmation, a mass-disappearance
  plausibility safeguard, checkpointed transactions) with a real
  production adapter for Chicago's official open dataset (see
  [`docs/ingestion-framework.md`](docs/ingestion-framework.md)).
- **Contact / feedback workflow** — a form on the live site that
  relays submissions by email via [Resend](https://resend.com)'s HTTP
  API.
- **Responsive, accessible production UI** — keyboard-navigable
  dialogs, focus trapping, ARIA roles/labels on interactive controls,
  and a layout that adapts down to phone width.

## Architecture

```
Public data source
  -> ingestion / normalization
  -> FastAPI
  -> PostgreSQL / PostGIS
  -> React / TypeScript / MapLibre frontend
```

Raw source data and normalized data are kept strictly separate, so
every normalized incident stays traceable back to an unmodified source
record — see [`docs/architecture.md`](docs/architecture.md) for the
full data-flow explanation.

The Contact/feedback workflow is a separate, much simpler path — it
never touches the database:

```
Contact form -> FastAPI -> Resend -> crimesignal@proton.me
```

## Tech Stack

**Frontend**
- React 18 + TypeScript, built with Vite
- [MapLibre GL JS](https://maplibre.org/) (open-source, BSD-licensed —
  no paid map-provider lock-in) on a CARTO "Positron" vector basemap
  (OpenStreetMap data)
- Plain CSS (CSS variables for light/dark, no CSS framework)
- `fetch`-based API client, no additional HTTP library

**Backend**
- Python + [FastAPI](https://fastapi.tiangolo.com/), served by Uvicorn
- Pydantic v2 / `pydantic-settings` for request/response schemas and
  environment-variable configuration
- SQLAlchemy 2.0 (ORM) + Alembic (migrations)
- `httpx` for outbound HTTP (both the Chicago Socrata API and Resend's
  email API)

**Data / Database**
- PostgreSQL + [PostGIS](https://postgis.net/) (spatial types/indexes
  for bounding-box and grid queries)
- A precomputed materialized-view rollup table for wide-zoom
  aggregation ([`docs/rollup-design.md`](docs/rollup-design.md))
- External source: Chicago's Socrata open-data API (SODA), plus its
  published IUCR offense-code reference table

**Infrastructure**
- [Render](https://render.com) for production hosting
- Docker Compose for local PostgreSQL/PostGIS
- All configuration/secrets via environment variables
  (`pydantic-settings` on the backend, Vite env vars on the frontend)
  — nothing production-sensitive is committed to the repo
- [Resend](https://resend.com) for transactional email (contact form)
- Cloudflare Web Analytics on the production frontend

**Testing / Tooling**
- Backend: `pytest` (run against a real PostgreSQL/PostGIS instance,
  not SQLite), `ruff` (lint), `black` (format)
- Frontend: `vitest` + `@testing-library/react`, `eslint`, `prettier`

## Engineering Highlights

A few of the more substantial problems this project involved, all
documented in more depth under [`docs/`](docs/):

- **Geospatial aggregation.** Grid-cell clustering with a
  *representative* coordinate per cell. An earlier version placed
  cells at their geometric center, which rendered some aggregate
  markers offshore in Lake Michigan even though every contributing
  incident was on land — fixed by using the mean coordinate of each
  cell's actual incidents instead, which can never fall outside the
  range of the points it averages (see
  [`docs/rollup-design.md`](docs/rollup-design.md#representative-coordinate-shoreline-fix)).

- **Normalization with provenance.** Incidents/offenses are normalized
  into a stable internal schema, but every record still traces back to
  an immutable raw source version — raw and normalized data are never
  overwritten in place (see
  [`docs/architecture.md`](docs/architecture.md)).

- **Reconciliation & idempotency.** Change detection uses a
  deterministic fingerprint hash over a canonical field set, so
  re-fetching unchanged records never creates spurious new versions.
  Soft-deletion requires several consecutive *complete* runs missing a
  record before it's treated as removed — and a plausibility safeguard
  blocks deletion inference entirely if a run's record count drops
  implausibly, a real failure mode Chicago's own open-data team
  publicly documented in 2016 (a publishing bug briefly reduced their
  8.6M-row dataset to 722 rows in an otherwise "successful" fetch —
  see [`docs/sources/chicago.md`](docs/sources/chicago.md#5-deletion-behavior)).

- **Checkpointed, crash-safe ingestion.** A full reconciliation run
  against Chicago's complete dataset runs for hours; it's checkpointed
  roughly every 10,000 records (5 batches of 2,000, by default) rather
  than held in one multi-hour transaction — the earlier single-
  transaction design was measured staying open for a run's entire
  ~3h44m duration — so a crash now loses at most one checkpoint's
  progress instead of the entire run (see
  [`docs/reconciliation-transactions.md`](docs/reconciliation-transactions.md)).

- **Database rollups & measured performance work.** A PostgreSQL
  materialized-view rollup cut citywide aggregate map queries from
  10–22 seconds (a full-table scan over ~8.6M rows) down to
  consistently under 35ms — a 500x+ improvement, measured directly
  against the real dataset (see
  [`docs/performance-validation.md`](docs/performance-validation.md)
  and [`docs/rollup-design.md`](docs/rollup-design.md)). Separately, a
  mis-ordered sort index was found via `EXPLAIN ANALYZE` and fixed,
  turning a plain unfiltered incident query from a full sequential
  scan into a sub-millisecond backward index scan.

- **API design.** Two purpose-built endpoints
  (`/api/incidents`, `/api/incidents/aggregate`) share one filter
  vocabulary; the aggregate endpoint snaps bounding boxes to a grid
  before caching so ordinary map-panning actually hits the cache; list
  pagination uses a capped count query to avoid a pathological
  `COUNT(*)` cost on a wide, unfiltered request (see
  [`docs/map-aggregation.md`](docs/map-aggregation.md)).

- **Production deployment.** FastAPI + PostgreSQL/PostGIS deployed on
  Render; all configuration (database URL, CORS origins, API
  credentials) comes from environment variables, never hard-coded or
  committed.

- **Automated testing.** 27 backend test modules (`pytest`, run
  against a real PostgreSQL/PostGIS database so PostGIS/JSONB behavior
  is exercised faithfully, not approximated with SQLite) and 10
  frontend test files (`vitest` + React Testing Library) covering
  ingestion/reconciliation correctness, API behavior, filter state,
  and UI flows including the Contact form's validation and
  success/failure states.

- **Email integration.** The Contact form is relayed through Resend's
  HTTPS API (not SMTP) with the visitor's address set as `Reply-To`,
  user-supplied content HTML-escaped before being sent, and provider
  errors/credentials never surfaced to the client — a failure returns
  one generic message regardless of cause.

## Data Source, Privacy & Transparency

**Current data source:** the City of Chicago's official **["Crimes —
2001 to Present"](https://data.cityofchicago.org)** open dataset,
published via Chicago's Socrata API and maintained by the Chicago
Police Department. It covers roughly **8.6 million** reported-incident
records from 2001 to the present, fetched directly from Chicago's own
API by a dedicated production adapter — see
[`docs/sources/chicago.md`](docs/sources/chicago.md) for the full
source investigation (identifier stability, timestamp semantics,
deletion behavior, licensing) and
[`docs/sources/chicago-ingestion-design.md`](docs/sources/chicago-ingestion-design.md)
for the ingestion design built from it.

**Locations are generalized, not exact.** Chicago's own field
documentation states that published coordinates are *"shifted from the
actual location for partial redaction but falls on the same block"* —
applied to every row. CrimeSignal carries this through explicitly: the
normalized schema tags every incident's location precision (e.g.
`block`, `approximate`), surfaces it in the incident-detail view, and
the aggregate map view renders each cluster at the average coordinate
of its actual contributing incidents rather than an arbitrary
grid-cell midpoint, specifically so clusters don't visually drift into
places (like open water) no incident in them actually occurred.

**Required attribution.** Chicago's Terms of Use require this exact
sentence to appear on any site serving a derivative application built
on this data, and CrimeSignal renders it verbatim in its "About this
data" panel and dataset-status API response:

> "This site provides applications using data that has been modified
> for use from its original source, www.cityofchicago.org, the
> official website of the City of Chicago. The City of Chicago makes
> no claims as to the content, accuracy, timeliness, or completeness
> of any of the data provided at this site. The data provided at this
> site is subject to change at any time. It is understood that the
> data provided at this site is being used at one's own risk."

**Reported crime is not all crime.** The app's own "About this data"
panel states plainly that these are incidents *reported to and
recorded by* police — not a complete account of crime — and that
figures reflect the data as most recently ingested, since source
records can be updated, corrected, or reclassified after first
publication.

## Contact

Have a question, a data correction, or a collaboration idea? Use the
**Contact** form on the live site:
[getcrimesignal.com](https://getcrimesignal.com) — it's reachable from
the header on every page. Submissions are relayed server-side to the
CrimeSignal inbox via Resend; no credentials, API keys, or other
implementation details are ever exposed to the browser, and a delivery
failure shows a generic message rather than provider-specific detail.

## Development / Local Setup

### Database (PostgreSQL + PostGIS)

```bash
docker compose up -d
```

Starts Postgres/PostGIS on **host port 5433** (not the default 5432,
to avoid colliding with any other local Postgres instance). The
database and user (`crime_tracker`/`crime_tracker`) are created
automatically by the container; running the test suite (below) creates
the separate `crime_tracker_test` database itself the first time it
runs.

### Backend

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements-dev.txt
alembic upgrade head
uvicorn app.main:app --reload
```

The API serves at `http://localhost:8000`. Check `GET /health` and
`GET /api/incidents` (returns an empty collection until Chicago data
is actually ingested — nothing is seeded automatically; see
[`docs/operations/chicago-ingestion.md`](docs/operations/chicago-ingestion.md)
for the ingestion commands).

Run backend tests and checks (needs the database running — see above;
the test suite creates and migrates its own `crime_tracker_test`
database automatically):

```bash
cd backend
source .venv/bin/activate
pytest
ruff check .
black --check .
```

To reset your local development database (drops all local data — safe
because it only ever targets the docker-compose-managed
container/volume for this project):

```bash
docker compose down -v
docker compose up -d
cd backend && source .venv/bin/activate && alembic upgrade head
```

### Chicago ingestion

Real production commands (never invoked automatically by app startup)
— see
[`docs/operations/chicago-ingestion.md`](docs/operations/chicago-ingestion.md)
for full detail, environment variables, and recovery guidance:

```bash
cd backend && source .venv/bin/activate
python -m app.cli bootstrap-chicago         # one-time: create/configure the Source row
python -m app.cli refresh-iucr              # refresh the IUCR reference table
python -m app.cli smoke-ingest-chicago       # small bounded ingest to verify things work
python -m app.cli incremental-ingest-chicago # fetch only records changed since last watermark
python -m app.cli full-reconcile-chicago --confirm  # full census (long-running; see docs)
python -m app.cli refresh-rollup             # refresh the incident_grid_rollup materialized view
```

There is no scheduler wired up for any of these yet — routine
ingestion is run manually or via an operator-managed cron trigger, not
automatically by the application (see "Roadmap" below).

### Frontend

```bash
cd frontend
npm install
npm run dev
```

The dashboard serves at `http://localhost:5173` and expects the
backend at `http://127.0.0.1:8000` (see `.env.example` /
`VITE_API_BASE_URL`).

Run frontend tests and checks:

```bash
cd frontend
npm test
npm run lint
npm run format
npm run build
```

If `node`/`npm` aren't installed locally, run the same commands via
the `node:20-slim` Docker image:

```bash
cd frontend
docker run --rm -v "$(pwd)":/app -w /app node:20-slim npm install
docker run --rm -v "$(pwd)":/app -w /app node:20-slim npm test
```

### Environment Variables

Copy the root `.env.example` to `.env` and adjust as needed:

```bash
cp .env.example .env
```

`DATABASE_URL` points at the docker-compose Postgres/PostGIS instance
by default (port 5433). `TEST_DATABASE_URL` and
`REMOVAL_CONFIRMATION_RUNS` are also read by the backend, as is the
optional `CHICAGO_APP_TOKEN` (anonymous access works without one; see
[`docs/operations/chicago-ingestion.md`](docs/operations/chicago-ingestion.md)).
The Contact form reads `RESEND_API_KEY` (required for it to actually
send mail — the endpoint fails cleanly with a 503 without one),
`CONTACT_RECIPIENT_EMAIL` (destination inbox), and
`CONTACT_SENDER_EMAIL` (verified "From" address) — see the comments in
`.env.example` for the safe local defaults. **Never commit a real API
key or `.env` file** — `.gitignore` already excludes `.env`/`.env.*`
(keeping `.env.example`).

## Testing

- **Backend:** 27 `pytest` modules under `backend/tests/`, run against
  a real local PostgreSQL/PostGIS instance rather than SQLite (so
  PostGIS geography types and JSONB behavior are exercised faithfully,
  not approximated) — covering ingestion/reconciliation correctness
  (fingerprinting, soft-deletion, the mass-disappearance plausibility
  safeguard, checkpointed transactions), rollup-vs-raw aggregate
  correctness, API filter behavior, and the Contact-email service
  (via `httpx.MockTransport`, no real network calls).

  ```bash
  cd backend && source .venv/bin/activate
  pytest
  ```

- **Frontend:** 10 `vitest` + `@testing-library/react` files under
  `frontend/src/`, covering filter state, date-range validation,
  summary/trend rendering, and the Contact modal's full flow (field
  validation, submit-in-flight disabling, success and failure states).

  ```bash
  cd frontend && npm test
  ```

## Project Structure

```
backend/
  app/
    adapters/       SourceAdapter interface + the production Chicago adapter
    api/            FastAPI routers (incidents, summary, status, categories, contact)
    models/         SQLAlchemy ORM models
    repositories/    Query/persistence logic
    services/        Ingestion, reconciliation, rollup, plausibility, email
    schemas/         Pydantic request/response models
    cli.py           Operator commands (ingestion, rollup refresh)
  alembic/           Database migrations
  tests/             pytest suite (27 modules)

frontend/
  src/
    api/             Typed API client
    components/      Map, filters, summary/trend cards, status banner, contact modal
    hooks/, utils/   Filter-state URL sync, date/validation helpers
  (vitest + React Testing Library tests alongside their components)

docs/                Architecture, ingestion, performance, and data-source documentation
docker-compose.yml   Local PostgreSQL/PostGIS
scripts/             Per-source ingestion scaffolding and research tooling
data/                Gitignored raw/processed data directories
```

## Roadmap

The following are **future work — not implemented yet**:

- **CrimeSignal Live** — a near-real-time incident pipeline. Today, all
  ingestion is an operator-triggered batch process (manual or cron);
  no scheduler or live/streaming pipeline exists yet.
- **Additional jurisdictions/data sources** — Denver's official open
  dataset has already been researched in depth (see
  [`docs/sources/denver.md`](docs/sources/denver.md) and
  [`docs/sources/denver-ingestion-design.md`](docs/sources/denver-ingestion-design.md)),
  but production ingestion remains disabled pending resolution of its
  commercial-reuse/licensing status. No other city has been evaluated.
- **Event correlation** between live agency alerts/scanner-style feeds
  and official historical records.
- **Improved incident timelines** — richer per-incident/per-case
  history than the current detail panel provides.
- **Optional alerting/notifications** for area- or category-level
  activity.

Multi-source normalization, historical trend-detection methodology,
and any future *explainable, aggregate* (never individual-level) risk
indicator are also tracked as longer-term phases in
[`docs/product.md`](docs/product.md) — none of them are built yet.

## Product & Safety Principles

- **No individual profiling, ever.** No offender identification, no
  person-level risk scores, no claim that a specific crime will occur
  at a specific place or time.
- **Aggregate only.** All analysis operates on area-level and
  category-level historical counts — never on an individual or
  household.
- **Explainability over opacity.** Any future trend/risk indicator
  must be traceable to the underlying counts and methodology that
  produced it — no black-box predictions.
- **Provenance preserved.** Raw source data is retained unmodified
  alongside normalized data, so any statistic can be traced back to
  its original record and source.
- **Transparency about limitations.** The product states plainly that
  crime data reflects reported, recorded incidents — not the true rate
  of crime — shaped by reporting behavior and data-quality differences
  across sources, rather than implying false precision.

Full detail: [`docs/product.md`](docs/product.md).

## Disclaimer

CrimeSignal is an independent, personal software project. It is **not
affiliated with, operated by, or endorsed by** the Chicago Police
Department, the City of Chicago, or any other government agency. All
underlying data is drawn from a public, official open-data source
published by that source's own agency; CrimeSignal does not generate,
verify, or guarantee the accuracy of the underlying records. Crime
data can and does change over time as official records are corrected,
reclassified, or updated at the source — figures shown reflect the
data as most recently ingested, not necessarily the current state of
any official record.
