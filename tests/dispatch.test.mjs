import test from "node:test";
import assert from "node:assert/strict";
import { estimateEtaMinutes, haversineKm } from "../src/geo.mjs";
import { CommunityDispatchEngine } from "../src/dispatchEngine.mjs";
import { createDispatchServer } from "../src/server.mjs";

test("haversineKm computes accurate non-zero distance and validates bounds", () => {
  const d = haversineKm({ lat: 17.385, lon: 78.4867 }, { lat: 17.435, lon: 78.445 });
  assert.ok(d > 6.5 && d < 7.5, `Expected ~7.1km, got ${d}`);
  assert.throws(() => haversineKm({ lat: 95, lon: 0 }, { lat: 0, lon: 0 }), RangeError);
  assert.equal(estimateEtaMinutes({ lat: 17.385, lon: 78.4867 }, { lat: 17.385, lon: 78.4867 }), 0);
  assert.ok(estimateEtaMinutes({ lat: 17.385, lon: 78.4867 }, { lat: 17.435, lon: 78.445 }, 35) >= 10);
});

test("CommunityDispatchEngine prioritizes CRITICAL incidents and matches nearest capable responder", () => {
  const engine = new CommunityDispatchEngine();
  engine.registerResponder({
    id: "r-far",
    name: "Far Med",
    capabilities: ["medical"],
    location: { lat: 17.5, lon: 78.6 },
  });
  engine.registerResponder({
    id: "r-near",
    name: "Near Med",
    capabilities: ["medical"],
    location: { lat: 17.386, lon: 78.487 },
  });

  const low = engine.createIncident({
    title: "Routine check",
    category: "medical",
    severity: "LOW",
    location: { lat: 17.385, lon: 78.486 },
  });
  const crit = engine.createIncident({
    title: "Cardiac emergency",
    category: "medical",
    severity: "CRITICAL",
    location: { lat: 17.385, lon: 78.486 },
    affectedPeople: 2,
  });

  const queue = engine.getPrioritizedQueue();
  assert.equal(queue[0].id, crit.id);
  assert.equal(queue[1].id, low.id);

  const dispatch = engine.dispatchBestResponder(crit.id);
  assert.equal(dispatch.dispatched, true);
  assert.equal(dispatch.responder.id, "r-near");

  engine.resolveIncident(crit.id);
  assert.equal(engine.responders.get("r-near").available, true);
});

test("allocateNearestShelter selects closest shelter with sufficient capacity", () => {
  const engine = new CommunityDispatchEngine({ seedDemoData: true });
  const alloc = engine.allocateNearestShelter({ lat: 17.39, lon: 78.481 }, 10);
  assert.equal(alloc.allocated, true);
  assert.equal(alloc.shelter.id, "shl-central");
  assert.equal(alloc.remainingCapacity, 68);
});

test("HTTP server serves API state and dispatches incidents end-to-end", async () => {
  const server = createDispatchServer();
  await new Promise((resolve) => server.listen(0, resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    const health = await fetch(`${base}/api/health`).then((r) => r.json());
    assert.equal(health.status, "ok");

    const created = await fetch(`${base}/api/incidents`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "Shelter Water Delivery",
        category: "water",
        severity: "HIGH",
        affectedPeople: 12,
        location: { lat: 17.41, lon: 78.45 },
      }),
    }).then((r) => r.json());

    assert.equal(created.status, "OPEN");
    const dispatched = await fetch(`${base}/api/incidents/${created.id}/dispatch`, {
      method: "POST",
    }).then((r) => r.json());
    assert.equal(dispatched.dispatched, true);

    const csvRes = await fetch(`${base}/api/incidents/export.csv`);
    assert.equal(csvRes.status, 200);
    const csvText = await csvRes.text();
    assert.match(csvText, /^id,title,category,severity,priorityScore,status/);
    assert.match(csvText, /Shelter Water Delivery/);

    const fetchedRes = await fetch(`${base}/api/incidents/${created.id}`);
    assert.equal(fetchedRes.status, 200);
    const fetched = await fetchedRes.json();
    assert.equal(fetched.id, created.id);
    assert.equal(fetched.title, "Shelter Water Delivery");

    const missingRes = await fetch(`${base}/api/incidents/nonexistent-id`);
    assert.equal(missingRes.status, 404);
    const missing = await missingRes.json();
    assert.equal(missing.error, "Incident not found");

    const busyRes = await fetch(`${base}/api/responders?available=false`);
    assert.equal(busyRes.status, 200);
    const busy = await busyRes.json();
    assert.equal(busy.responders.length, 1);
    assert.equal(busy.responders[0].available, false);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
