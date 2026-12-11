# ADR-0001: Deterministic Triage & Zero-Dependency Runtime Core

- **Status:** Accepted
- **Date:** 2026-12-12
- **Author:** Gnanashiva K P (`@shiva-pvt`)

## Context
Community mutual-aid hubs and disaster relief clinics frequently operate on degraded networks, older laptops, or air-gapped local servers where installing large dependency trees fails or introduces supply-chain risk.

## Decision
1. **Zero-Dependency Node.js ESM Core:** Implement HTTP routing, Haversine routing, RFC-4180 CSV export, and priority scoring exclusively using built-in Node.js APIs (`node:http`, `node:crypto`, `node:fs/promises`).
2. **Explainable Priority Formula:** Score incidents deterministically via `severity.weight + min(affectedPeople, 50) * 0.5` so human dispatchers can always audit queue ordering without opaque ML weights.

## Consequences
- **Positive:** Instant startup (`<50ms`), zero npm supply-chain CVEs, deterministic unit and HTTP integration testing via `node:test`.
- **Trade-off:** State is in-memory by default; future persistent adapters (SQLite/PostgreSQL) plug in cleanly behind `CommunityDispatchEngine`.
