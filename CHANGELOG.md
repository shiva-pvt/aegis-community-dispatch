# Changelog

## [1.1.0] - 2026-12-12
### Added
- `GET /api/incidents/export.csv` endpoint exporting prioritized community incidents as RFC-4180 CSV for relief field spreadsheets.
- `CommunityDispatchEngine.exportIncidentsCsv()` helper and end-to-end HTTP integration test coverage.
- Updated `docs/openapi.yaml` contract to `1.1.0`.

## [1.0.0] - 2026-12-11
### Added
- Initial release with Haversine responder routing, SLA priority triage, shelter allocation, REST API, and dark-mode Command Center UI.
