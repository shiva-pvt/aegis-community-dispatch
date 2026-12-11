async function fetchState() {
  const res = await fetch("/api/state");
  return res.json();
}

function escapeHtml(text) {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function renderTacticalMap({ incidents, responders, shelters }) {
  const svg = document.getElementById("tactical-map");
  if (!svg) return;
  const pts = [
    ...incidents.map((i) => i.location),
    ...responders.map((r) => r.location),
    ...shelters.map((s) => s.location),
  ];
  const lats = pts.map((p) => p.lat);
  const lons = pts.map((p) => p.lon);
  const minLat = Math.min(...lats) - 0.01;
  const maxLat = Math.max(...lats) + 0.01;
  const minLon = Math.min(...lons) - 0.01;
  const maxLon = Math.max(...lons) + 0.01;

  const project = (loc) => ({
    x: 60 + ((loc.lon - minLon) / Math.max(0.001, maxLon - minLon)) * 680,
    y: 240 - ((loc.lat - minLat) / Math.max(0.001, maxLat - minLat)) * 200,
  });

  const responderById = new Map(responders.map((r) => [r.id, r]));
  const lines = incidents
    .filter((i) => i.status === "DISPATCHED" && i.assignedResponderId && responderById.has(i.assignedResponderId))
    .map((i) => {
      const a = project(responderById.get(i.assignedResponderId).location);
      const b = project(i.location);
      return `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="#38bdf8" stroke-width="2" stroke-dasharray="5 4"/>`;
    })
    .join("");

  const shelterDots = shelters
    .map((s) => {
      const p = project(s.location);
      return `<rect x="${p.x - 6}" y="${p.y - 6}" width="12" height="12" rx="3" fill="#a78bfa"/><text x="${p.x + 10}" y="${p.y + 4}" fill="#cbd5e1" font-size="11">${escapeHtml(s.name)}</text>`;
    })
    .join("");

  const responderDots = responders
    .map((r) => {
      const p = project(r.location);
      return `<circle cx="${p.x}" cy="${p.y}" r="7" fill="${r.available ? "#34d399" : "#fbbf24"}"/><text x="${p.x + 10}" y="${p.y + 4}" fill="#94a3b8" font-size="11">${escapeHtml(r.name)}</text>`;
    })
    .join("");

  const incidentDots = incidents
    .filter((i) => i.status !== "RESOLVED")
    .map((i) => {
      const p = project(i.location);
      const color = i.severity === "CRITICAL" ? "#f87171" : "#fbbf24";
      return `<circle cx="${p.x}" cy="${p.y}" r="13" fill="${color}" fill-opacity="0.18"/><circle cx="${p.x}" cy="${p.y}" r="6" fill="${color}"/><text x="${p.x + 10}" y="${p.y - 6}" fill="#f8fafc" font-size="11" font-weight="700">${escapeHtml(i.title)}</text>`;
    })
    .join("");

  svg.innerHTML = `
    <circle cx="400" cy="140" r="110" fill="none" stroke="#1e293b"/>
    <circle cx="400" cy="140" r="60" fill="none" stroke="#1e293b" stroke-dasharray="4 4"/>
    ${lines}${shelterDots}${responderDots}${incidentDots}
  `;
}

function render(state) {
  const { metrics, incidents, responders, shelters, auditLog } = state;
  renderTacticalMap(state);

  document.getElementById("metrics-grid").innerHTML = [
    ["Open Incidents", metrics.incidentsOpen],
    ["Dispatched", metrics.incidentsDispatched],
    ["Resolved", metrics.incidentsResolved],
    ["Available Responders", `${metrics.respondersAvailable} / ${metrics.respondersTotal}`],
    ["Shelter Utilization", `${metrics.shelterUtilizationPct}%`],
  ]
    .map(
      ([label, val]) =>
        `<div class="metric-card"><div class="metric-label">${label}</div><div class="metric-value">${val}</div></div>`
    )
    .join("");

  document.getElementById("resources-list").innerHTML = [
    ...responders.map(
      (r) => `<div class="row-card">
        <div><strong>${escapeHtml(r.name)}</strong><div class="metric-label">Skills: ${r.capabilities.join(", ")}</div></div>
        <span class="pill ${r.available ? "pill-ok" : "pill-warn"}">${r.available ? "AVAILABLE" : "ON MISSION"}</span>
      </div>`
    ),
    ...shelters.map(
      (s) => `<div class="row-card">
        <div><strong>${escapeHtml(s.name)}</strong><div class="metric-label">${s.occupied} / ${s.capacity} beds occupied</div></div>
        <span class="pill pill-ok">${s.capacity - s.occupied} FREE</span>
      </div>`
    ),
  ].join("");

  document.getElementById("incident-list").innerHTML = incidents
    .map((inc) => {
      const badgeClass = inc.severity === "CRITICAL" ? "pill-crit" : "pill-warn";
      const actionBtn =
        inc.status === "OPEN"
          ? `<button class="btn-primary" data-dispatch="${inc.id}">Auto-Dispatch</button>`
          : inc.status === "DISPATCHED"
          ? `<button class="btn-secondary" data-resolve="${inc.id}">Mark Resolved</button>`
          : `<span class="pill pill-ok">RESOLVED</span>`;
      return `<div class="row-card">
        <div>
          <span class="pill ${badgeClass}">${inc.severity} · Score ${inc.priorityScore}</span>
          <strong> ${escapeHtml(inc.title)}</strong>
          <div class="metric-label">Category: ${escapeHtml(inc.category)} · People: ${inc.affectedPeople} · Status: ${inc.status}</div>
        </div>
        <div>${actionBtn}</div>
      </div>`;
    })
    .join("");

  document.getElementById("audit-list").innerHTML = auditLog
    .map((a) => `<li><code>${a.timestamp}</code> — <strong>${a.action}</strong> ${escapeHtml(JSON.stringify(a.details))}</li>`)
    .join("");
}

async function refresh() {
  render(await fetchState());
}

document.getElementById("incident-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  const res = await fetch("/api/incidents", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      title: fd.get("title"),
      category: fd.get("category"),
      severity: fd.get("severity"),
      affectedPeople: Number(fd.get("affectedPeople")),
      location: { lat: Number(fd.get("lat")), lon: Number(fd.get("lon")) },
    }),
  });
  const feedback = document.getElementById("form-feedback");
  if (res.ok) {
    feedback.textContent = "Incident queued and scored.";
    e.target.reset();
    await refresh();
  } else {
    const err = await res.json();
    feedback.textContent = `Error: ${err.error}`;
  }
});

document.getElementById("incident-list").addEventListener("click", async (e) => {
  const dispatchId = e.target.getAttribute("data-dispatch");
  const resolveId = e.target.getAttribute("data-resolve");
  if (dispatchId) {
    const res = await fetch(`/api/incidents/${encodeURIComponent(dispatchId)}/dispatch`, { method: "POST" });
    const data = await res.json();
    document.getElementById("form-feedback").textContent = data.dispatched
      ? `Dispatched ${data.responder.name} (${data.distanceKm} km away).`
      : data.reason;
    await refresh();
  } else if (resolveId) {
    await fetch(`/api/incidents/${encodeURIComponent(resolveId)}/resolve`, { method: "POST" });
    await refresh();
  }
});

refresh();
