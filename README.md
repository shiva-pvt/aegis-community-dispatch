# Aegis Community Dispatch

<p align="left">
  <img src="https://img.shields.io/badge/Community_Project-%231-10B981?style=flat-square" alt="Community Project"/>
  <img src="https://img.shields.io/badge/Node.js-20%2B_ESM-339933?style=flat-square&logo=node.js&logoColor=white" alt="Node.js"/>
  <img src="https://img.shields.io/badge/License-MIT-0EA5E9?style=flat-square" alt="MIT License"/>
  <img src="https://img.shields.io/badge/Zero_Dependencies-Verified-8B5CF6?style=flat-square" alt="Zero Dependencies"/>
</p>

**Aegis Community Dispatch** is an open-source, zero-dependency **civic emergency & mutual-aid coordination platform** built for neighborhood response groups, university relief hubs, and local NGOs. It combines deterministic severity triage, great-circle Haversine responder routing, shelter capacity allocation, an immutable audit log, and a live dark-mode Command Center UI.

## Architecture

```mermaid
flowchart TB
  UI["Command Center UI (public/index.html + app.js)"] -->|REST JSON| API["Node.js HTTP Server (src/server.mjs)"]
  API --> Engine["CommunityDispatchEngine (src/dispatchEngine.mjs)"]
  Engine --> Geo["Haversine Geo Solver (src/geo.mjs)"]
  Engine --> Queue["Priority Triage Queue (Severity + Affected Count)"]
  Engine --> Audit["Immutable Audit Trail"]
```

## Key Capabilities

- **Priority Triage Scoring:** Deterministic SLA-backed scoring (`CRITICAL` 10m, `HIGH` 25m, `MEDIUM` 60m, `LOW` 180m) weighted by affected population count.
- **Geospatial Capability Routing:** Matches open incidents to the nearest available volunteer/responder possessing the required capability (`medical`, `power`, `water`, `food`, `rescue`).
- **Shelter Capacity Allocation:** Routes evacuees to the closest shelter with sufficient unallocated bed capacity.
- **Zero-Install Runtime:** Runs cleanly on Node.js 20+ with zero third-party runtime dependencies—critical for offline or low-connectivity relief hubs.

## Quickstart

```bash
git clone https://github.com/shiva-pvt/aegis-community-dispatch.git
cd aegis-community-dispatch
npm test
npm start
# Open http://localhost:4100
```

## API Reference

See [`docs/openapi.yaml`](./docs/openapi.yaml) for the complete OpenAPI 3.1 contract:
- `GET /api/health` — Liveness probe
- `GET /api/state` — Full snapshot (metrics, prioritized incidents, responders, shelters, audit trail)
- `POST /api/incidents` — Create and score a community incident
- `POST /api/incidents/:id/dispatch` — Auto-dispatch nearest capable responder
- `POST /api/incidents/:id/resolve` — Resolve incident and release responder
- `POST /api/shelters/allocate` — Allocate evacuees to nearest shelter with capacity

## Contributing & Community

Contributions are warmly welcomed! Please read [`CONTRIBUTING.md`](./CONTRIBUTING.md), [`CODE_OF_CONDUCT.md`](./CODE_OF_CONDUCT.md), and [`SECURITY.md`](./SECURITY.md).
