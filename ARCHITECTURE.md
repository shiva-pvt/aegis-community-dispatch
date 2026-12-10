# Architecture — Aegis Community Dispatch

## Design Goals
1. **Offline & Low-Resource Reliability:** Zero external npm dependencies eliminate supply-chain breakage during emergency deployments.
2. **Deterministic Triage:** Incident priority is reproducible (`severity.weight + min(affectedPeople, 50) * 0.5`) so field operators understand why an incident sits at the top of the queue.
3. **Traceable Dispatch:** Every state mutation appends an immutable audit event with ISO-8601 UTC timestamp and UUID.

## Module Boundaries
- `src/geo.mjs`: Pure coordinate validation and Haversine distance calculation (`6371.0088 km` mean Earth radius).
- `src/dispatchEngine.mjs`: In-memory domain state, responder/shelter registries, greedy nearest-capable dispatch, and metrics aggregation.
- `src/server.mjs`: HTTP API router and traversal-safe static file server for `public/`.
