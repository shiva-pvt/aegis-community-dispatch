import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { CommunityDispatchEngine } from "./dispatchEngine.mjs";

const PUBLIC_DIR = resolve(fileURLToPath(new URL("../public", import.meta.url)));

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
};

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}

async function readJsonBody(req) {
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString("utf-8").trim();
  return raw ? JSON.parse(raw) : {};
}

export function createDispatchServer({ engine = new CommunityDispatchEngine({ seedDemoData: true }) } = {}) {
  return http.createServer(async (req, res) => {
    const url = new URL(req.url || "/", "http://localhost");
    const { pathname } = url;

    try {
      if (req.method === "GET" && pathname === "/api/health") {
        return sendJson(res, 200, { status: "ok", service: "aegis-community-dispatch" });
      }
      if (req.method === "GET" && pathname === "/api/state") {
        return sendJson(res, 200, engine.getSnapshot());
      }
      if (req.method === "GET" && pathname === "/api/metrics") {
        return sendJson(res, 200, engine.getMetrics());
      }
      if (req.method === "GET" && pathname === "/api/responders") {
        const availableParam = url.searchParams.get("available");
        let responders = [...engine.responders.values()];
        if (availableParam === "true" || availableParam === "false") {
          const wantAvailable = availableParam === "true";
          responders = responders.filter((r) => r.available === wantAvailable);
        }
        return sendJson(res, 200, { responders });
      }
      if (req.method === "GET" && pathname === "/api/incidents/export.csv") {
        res.writeHead(200, {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": "attachment; filename=\"aegis-incidents.csv\"",
        });
        return res.end(engine.exportIncidentsCsv());
      }
      const incidentDetailMatch = pathname.match(/^\/api\/incidents\/([^/]+)$/);
      if (req.method === "GET" && incidentDetailMatch) {
        const incident = engine.incidents.get(decodeURIComponent(incidentDetailMatch[1]));
        if (!incident) {
          return sendJson(res, 404, { error: "Incident not found" });
        }
        return sendJson(res, 200, incident);
      }
      if (req.method === "POST" && pathname === "/api/incidents") {
        const body = await readJsonBody(req);
        const incident = engine.createIncident(body);
        return sendJson(res, 201, incident);
      }
      const dispatchMatch = pathname.match(/^\/api\/incidents\/([^/]+)\/dispatch$/);
      if (req.method === "POST" && dispatchMatch) {
        const result = engine.dispatchBestResponder(decodeURIComponent(dispatchMatch[1]));
        return sendJson(res, result.dispatched ? 200 : 409, result);
      }
      const resolveMatch = pathname.match(/^\/api\/incidents\/([^/]+)\/resolve$/);
      if (req.method === "POST" && resolveMatch) {
        const incident = engine.resolveIncident(decodeURIComponent(resolveMatch[1]));
        return sendJson(res, 200, incident);
      }
      if (req.method === "POST" && pathname === "/api/shelters/allocate") {
        const body = await readJsonBody(req);
        const result = engine.allocateNearestShelter(body.location, body.peopleCount);
        return sendJson(res, result.allocated ? 200 : 409, result);
      }

      if (req.method === "GET") {
        const safePath = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
        const target = resolve(join(PUBLIC_DIR, safePath));
        if (!target.startsWith(PUBLIC_DIR)) {
          return sendJson(res, 403, { error: "Forbidden" });
        }
        try {
          const content = await readFile(target);
          const mime = MIME_TYPES[extname(target)] || "application/octet-stream";
          res.writeHead(200, { "Content-Type": mime });
          return res.end(content);
        } catch {
          return sendJson(res, 404, { error: "Not found" });
        }
      }

      return sendJson(res, 405, { error: "Method not allowed" });
    } catch (error) {
      return sendJson(res, 400, { error: error.message });
    }
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 4100);
  const server = createDispatchServer();
  server.listen(port, () => {
    console.log(`Aegis Community Dispatch running at http://localhost:${port}`);
  });
}
