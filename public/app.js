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

function render(state) {
  const { metrics, incidents, responders, shelters, auditLog } = state;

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
