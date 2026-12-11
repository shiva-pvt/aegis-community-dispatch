# Changelog

## [1.2.0] - 2026-12-12
### Added
- Live **SVG Geospatial Tactical Dispatch Radar** plotting incidents, responders, shelters, and active dispatch vectors in the Command Center UI.
- Production non-root `Dockerfile` with `/api/health` container `HEALTHCHECK`.
- Architecture Decision Record (`docs/adr/0001-deterministic-triage-and-zero-dep-core.md`) and architecture preview graphic.

## [1.1.0] - 2026-12-12
### Added
- `GET /api/incidents/export.csv` endpoint exporting prioritized community incidents as RFC-4180 CSV for relief field spreadsheets.
- `CommunityDispatchEngine.exportIncidentsCsv()` helper and end-to-end HTTP integration test coverage.
- Updated `docs/openapi.yaml` contract to `1.1.0`.

## [1.0.0] - 2026-12-11
### Added
- Initial release with Haversine responder routing, SLA priority triage, shelter allocation, REST API, and dark-mode Command Center UI.
