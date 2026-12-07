# Product Overview

## Purpose

CrimeSignal is a public-interest platform for exploring **aggregate,
area-level crime patterns** using official public crime-incident data
published by cities. It exists to help residents, journalists,
researchers, and local policymakers understand *what kinds of incidents
are happening, where, and when* — using transparent, explainable,
historical data.

CrimeSignal is **not** a predictive-policing or surveillance tool. It
does not attempt to identify, profile, or score individuals. See
"Safety & Ethics Constraints" below for hard boundaries that apply to
every phase of this project.

## Initial Target User

- A resident or community member who wants to understand recent crime
  patterns in their neighborhood.
- A local journalist or researcher who wants to explore trends across
  categories, time, and geography.
- A civic technologist evaluating the platform as a foundation for
  further public-interest analysis.

Law enforcement operational use, individual risk scoring, or any use
that informs decisions about specific people is explicitly out of
scope (see Non-Goals).

## V1 Scope

V1 is the first data-carrying release, built on top of this bootstrap
phase. **Status: implemented and in production for Chicago** — see the
root [`README.md`](../README.md) and
[`operations/chicago-ingestion.md`](./operations/chicago-ingestion.md).
The seven items below are the original V1 specification, kept here as
the definition of what "V1" means; all seven are done, for Chicago —
the only source integrated so far (see "Future Phases" below for
additional cities). V1:

1. Ingest one city's official public crime dataset. *Done — Chicago's
   "Crimes — 2001 to Present" dataset, via `ChicagoSourceAdapter`.*
2. Preserve the raw records exactly as received, with source
   provenance intact. *Done.*
3. Normalize records into the internal incident schema (see
   [`architecture.md`](./architecture.md)). *Done.*
4. Expose normalized incidents through a read API. *Done
   (`GET /api/incidents`, `GET /api/incidents/aggregate`).*
5. Display incidents on a map. *Done (React + MapLibre GL JS).*
6. Support filtering by date, category, location, and time. *Done.*
7. Show basic historical trends (e.g., counts over time, by category).
   *Done (`GET /api/summary`) — these remain plain reported-incident
   counts, never risk/danger framing; see "Safety & Ethics
   Constraints" below.*

## Explicit Non-Goals

The following are **out of scope for V1** and are not being designed
toward in this bootstrap phase:

- Individual offender profiling.
- Facial recognition or any biometric identification.
- Person-level risk scores of any kind.
- Claims that a specific crime will occur at a specific place or time.
- Opaque machine-learning predictions presented without explanation.
- Forecasting or predictive-policing features of any kind (deferred
  indefinitely; see Future Phases for the narrow, explainable
  alternative that may eventually be considered).
- Authentication/authorization and CI/CD — both still deferred beyond
  what's trivially useful (no user accounts/login exist anywhere in
  the product, and no CI pipeline is configured in this repository).
  Minimal production cloud infrastructure (the FastAPI backend and
  PostgreSQL/PostGIS database hosted on Render) is, however, now in
  place — see the root [`README.md`](../README.md) — so "cloud
  infrastructure" itself is no longer accurately described as
  deferred, only auth and CI/CD are.

## Safety & Ethics Constraints

These constraints are durable and apply to every future phase, not
just V1:

- **No individual targeting.** The platform must never attempt to
  predict which individual will commit a crime, identify likely
  offenders, or produce any output keyed to a specific person.
- **Aggregate only.** All analysis operates on aggregated incident
  data at the level of geography (e.g., neighborhood, district) and
  category (e.g., offense type) — never at the level of an individual
  or household.
- **Explainability first.** Any future risk or trend indicator must be
  traceable to the underlying historical counts and methodology that
  produced it. No black-box scoring.
- **Provenance preserved.** Raw source data is retained unmodified
  alongside normalized data so that any downstream statistic can be
  traced back to its original record and source.
- **Transparency about limitations.** Crime data reflects reported and
  recorded incidents, not the true rate of crime, and is shaped by
  reporting behavior, policing practices, and data-quality differences
  across cities. The product should communicate these limitations
  rather than imply false precision.

## Future Phases

Roughly in order, each contingent on review of the prior phase:

1. **Bootstrap.** Repository scaffolding, architecture docs, and a
   minimal runnable skeleton. *Done.*
2. **Single-city ingestion (V1).** Ingest, normalize, and serve one
   city's public dataset as described above. *Done — Chicago is the
   current production city; see "V1 Scope" above.*
3. **Multi-source normalization.** Extend ingestion and the normalized
   schema to additional cities, hardening the mapping between varied
   source schemas and the internal model. *Not started.* Denver's
   dataset has been researched in depth (see
   [`sources/denver.md`](./sources/denver.md) and
   [`sources/denver-ingestion-design.md`](./sources/denver-ingestion-design.md)),
   but its production adapter remains blocked on an unresolved
   commercial-reuse/licensing question, not on any remaining technical
   unknown; no other city has been evaluated for integration.
4. **Trend detection.** Area-level and category-level historical trend
   analysis (e.g., moving averages, year-over-year comparisons)
   presented with clear methodology. *Not started as its own phase.*
   Note: basic counts-over-time and category-breakdown trends already
   ship as part of V1 (item 7 above, via `GET /api/summary`) — this
   phase refers to the more rigorous, explicitly-documented analytical
   methodology beyond that, which has not been built.
5. **Explainable, aggregate risk indicators.** Area-level and
   category-level statistical indicators derived from aggregate
   historical patterns, published with their methodology and
   limitations. These indicators must remain explainable and must
   never resolve to an individual person. *Not started.*

Forecasting and predictive-policing features are explicitly deferred
and are not assumed to be built even in later phases without separate,
deliberate review of the ethical and legal implications.
