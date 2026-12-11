import { randomUUID } from "node:crypto";
import { assertValidCoordinate, haversineKm } from "./geo.mjs";

export const SEVERITY_CONFIG = Object.freeze({
  CRITICAL: { weight: 100, slaMinutes: 10 },
  HIGH: { weight: 70, slaMinutes: 25 },
  MEDIUM: { weight: 40, slaMinutes: 60 },
  LOW: { weight: 15, slaMinutes: 180 },
});

/**
 * Deterministic community mutual-aid & emergency dispatch engine.
 */
export class CommunityDispatchEngine {
  constructor({ seedDemoData = false } = {}) {
    this.incidents = new Map();
    this.responders = new Map();
    this.shelters = new Map();
    this.auditLog = [];
    if (seedDemoData) {
      this.#seedDefaults();
    }
  }

  #recordAudit(action, details) {
    this.auditLog.unshift({
      id: randomUUID(),
      timestamp: new Date().toISOString(),
      action,
      details,
    });
    if (this.auditLog.length > 200) {
      this.auditLog.length = 200;
    }
  }

  #seedDefaults() {
    this.registerResponder({
      id: "resp-med-01",
      name: "Civic Med Team Alpha",
      capabilities: ["medical", "rescue", "triage"],
      location: { lat: 17.385, lon: 78.4867 },
      available: true,
    });
    this.registerResponder({
      id: "resp-log-02",
      name: "Neighborhood Relief Van 2",
      capabilities: ["food", "water", "power", "shelter"],
      location: { lat: 17.4126, lon: 78.4482 },
      available: true,
    });
    this.registerResponder({
      id: "resp-tech-03",
      name: "Grid & Comms Volunteer Unit",
      capabilities: ["power", "comms", "rescue"],
      location: { lat: 17.3616, lon: 78.4747 },
      available: true,
    });

    this.registerShelter({
      id: "shl-central",
      name: "Central Community Hall",
      location: { lat: 17.392, lon: 78.48 },
      capacity: 120,
      occupied: 42,
      supplies: ["water", "food", "medical"],
    });
    this.registerShelter({
      id: "shl-north",
      name: "North Campus Relief Hub",
      location: { lat: 17.435, lon: 78.445 },
      capacity: 80,
      occupied: 65,
      supplies: ["power", "water"],
    });

    this.createIncident({
      title: "Dialysis Backup Power Request",
      category: "power",
      severity: "CRITICAL",
      location: { lat: 17.389, lon: 78.481 },
      affectedPeople: 4,
      notes: "Community clinic requires portable generator within 10 mins.",
    });
    this.createIncident({
      title: "Clean Water & Infant Kit Delivery",
      category: "water",
      severity: "HIGH",
      location: { lat: 17.419, lon: 78.452 },
      affectedPeople: 18,
      notes: "Ward 14 community center temporary distribution point.",
    });
  }

  registerResponder({ id = randomUUID(), name, capabilities, location, available = true }) {
    if (!name || !Array.isArray(capabilities) || capabilities.length === 0) {
      throw new Error("Responder requires non-empty name and capabilities");
    }
    assertValidCoordinate(location, "responder location");
    const responder = {
      id,
      name,
      capabilities: [...new Set(capabilities.map((c) => String(c).toLowerCase().trim()))],
      location: { lat: location.lat, lon: location.lon },
      available: Boolean(available),
      assignedIncidentId: null,
    };
    this.responders.set(id, responder);
    this.#recordAudit("RESPONDER_REGISTERED", { responderId: id, name });
    return responder;
  }

  registerShelter({ id = randomUUID(), name, location, capacity, occupied = 0, supplies = [] }) {
    assertValidCoordinate(location, "shelter location");
    if (!Number.isInteger(capacity) || capacity <= 0) {
      throw new RangeError("Shelter capacity must be a positive integer");
    }
    if (!Number.isInteger(occupied) || occupied < 0 || occupied > capacity) {
      throw new RangeError("Shelter occupied count must be between 0 and capacity");
    }
    const shelter = {
      id,
      name,
      location: { lat: location.lat, lon: location.lon },
      capacity,
      occupied,
      supplies: [...new Set(supplies.map((s) => String(s).toLowerCase().trim()))],
    };
    this.shelters.set(id, shelter);
    this.#recordAudit("SHELTER_REGISTERED", { shelterId: id, capacity });
    return shelter;
  }

  createIncident({
    id = randomUUID(),
    title,
    category,
    severity = "MEDIUM",
    location,
    affectedPeople = 1,
    notes = "",
    createdAt = new Date().toISOString(),
  }) {
    if (!title || !category) {
      throw new Error("Incident requires title and category");
    }
    const normalizedSeverity = String(severity).toUpperCase();
    if (!SEVERITY_CONFIG[normalizedSeverity]) {
      throw new Error(`Unsupported severity: ${severity}`);
    }
    assertValidCoordinate(location, "incident location");
    if (!Number.isFinite(affectedPeople) || affectedPeople < 1) {
      throw new RangeError("affectedPeople must be >= 1");
    }

    const { weight, slaMinutes } = SEVERITY_CONFIG[normalizedSeverity];
    const priorityScore = Number((weight + Math.min(affectedPeople, 50) * 0.5).toFixed(2));

    const incident = {
      id,
      title: String(title).trim(),
      category: String(category).toLowerCase().trim(),
      severity: normalizedSeverity,
      priorityScore,
      slaMinutes,
      location: { lat: location.lat, lon: location.lon },
      affectedPeople,
      notes: String(notes),
      status: "OPEN",
      assignedResponderId: null,
      createdAt,
    };
    this.incidents.set(id, incident);
    this.#recordAudit("INCIDENT_CREATED", { incidentId: id, severity: normalizedSeverity, priorityScore });
    return incident;
  }

  /**
   * Lists open and active incidents ordered by highest priority score first.
   */
  getPrioritizedQueue() {
    return [...this.incidents.values()].sort((a, b) => {
      if (a.status !== b.status) {
        return a.status === "OPEN" ? -1 : 1;
      }
      if (b.priorityScore !== a.priorityScore) {
        return b.priorityScore - a.priorityScore;
      }
      return a.createdAt.localeCompare(b.createdAt);
    });
  }

  /**
   * Matches the best available responder by capability match and minimum distance.
   */
  dispatchBestResponder(incidentId) {
    const incident = this.incidents.get(incidentId);
    if (!incident) {
      throw new Error(`Incident not found: ${incidentId}`);
    }
    if (incident.status !== "OPEN") {
      throw new Error(`Incident ${incidentId} is already ${incident.status}`);
    }

    const candidates = [...this.responders.values()]
      .filter((r) => r.available && r.capabilities.includes(incident.category))
      .map((r) => ({
        responder: r,
        distanceKm: haversineKm(r.location, incident.location),
      }))
      .sort((a, b) => a.distanceKm - b.distanceKm);

    if (candidates.length === 0) {
      return { dispatched: false, reason: `No available responder with capability '${incident.category}'` };
    }

    const chosen = candidates[0];
    chosen.responder.available = false;
    chosen.responder.assignedIncidentId = incident.id;
    incident.status = "DISPATCHED";
    incident.assignedResponderId = chosen.responder.id;

    this.#recordAudit("RESPONDER_DISPATCHED", {
      incidentId: incident.id,
      responderId: chosen.responder.id,
      distanceKm: chosen.distanceKm,
    });

    return {
      dispatched: true,
      incident,
      responder: chosen.responder,
      distanceKm: chosen.distanceKm,
    };
  }

  /**
   * Resolves an incident and frees its responder back into the community pool.
   */
  resolveIncident(incidentId) {
    const incident = this.incidents.get(incidentId);
    if (!incident) {
      throw new Error(`Incident not found: ${incidentId}`);
    }
    if (incident.assignedResponderId) {
      const responder = this.responders.get(incident.assignedResponderId);
      if (responder) {
        responder.available = true;
        responder.assignedIncidentId = null;
      }
    }
    incident.status = "RESOLVED";
    this.#recordAudit("INCIDENT_RESOLVED", { incidentId: incident.id });
    return incident;
  }

  /**
   * Finds nearest shelter with enough remaining bed capacity and allocates seats.
   */
  allocateNearestShelter(location, peopleCount) {
    assertValidCoordinate(location, "evacuee location");
    if (!Number.isInteger(peopleCount) || peopleCount <= 0) {
      throw new RangeError("peopleCount must be a positive integer");
    }

    const candidates = [...this.shelters.values()]
      .filter((s) => s.capacity - s.occupied >= peopleCount)
      .map((s) => ({
        shelter: s,
        distanceKm: haversineKm(location, s.location),
      }))
      .sort((a, b) => a.distanceKm - b.distanceKm);

    if (candidates.length === 0) {
      return { allocated: false, reason: "No shelter has sufficient remaining capacity" };
    }

    const chosen = candidates[0];
    chosen.shelter.occupied += peopleCount;
    this.#recordAudit("SHELTER_ALLOCATED", {
      shelterId: chosen.shelter.id,
      peopleCount,
      remainingCapacity: chosen.shelter.capacity - chosen.shelter.occupied,
    });

    return {
      allocated: true,
      shelter: chosen.shelter,
      distanceKm: chosen.distanceKm,
      remainingCapacity: chosen.shelter.capacity - chosen.shelter.occupied,
    };
  }

  getMetrics() {
    const incidents = [...this.incidents.values()];
    const responders = [...this.responders.values()];
    const shelters = [...this.shelters.values()];
    const totalShelterCapacity = shelters.reduce((sum, s) => sum + s.capacity, 0);
    const totalShelterOccupied = shelters.reduce((sum, s) => sum + s.occupied, 0);

    return {
      incidentsTotal: incidents.length,
      incidentsOpen: incidents.filter((i) => i.status === "OPEN").length,
      incidentsDispatched: incidents.filter((i) => i.status === "DISPATCHED").length,
      incidentsResolved: incidents.filter((i) => i.status === "RESOLVED").length,
      respondersAvailable: responders.filter((r) => r.available).length,
      respondersTotal: responders.length,
      shelterUtilizationPct:
        totalShelterCapacity === 0
          ? 0
          : Number(((totalShelterOccupied / totalShelterCapacity) * 100).toFixed(1)),
    };
  }

  getSnapshot() {
    return {
      metrics: this.getMetrics(),
      incidents: this.getPrioritizedQueue(),
      responders: [...this.responders.values()],
      shelters: [...this.shelters.values()],
      auditLog: this.auditLog.slice(0, 25),
    };
  }

  /**
   * Exports prioritized incidents as RFC-4180 CSV for field relief spreadsheets.
   */
  exportIncidentsCsv() {
    const escapeCsv = (val) => {
      const str = String(val ?? "");
      return /[",\r\n]/.test(str) ? `"${str.replaceAll('"', '""')}"` : str;
    };
    const header = ["id", "title", "category", "severity", "priorityScore", "status", "affectedPeople", "assignedResponderId", "createdAt"];
    const rows = this.getPrioritizedQueue().map((inc) =>
      [inc.id, inc.title, inc.category, inc.severity, inc.priorityScore, inc.status, inc.affectedPeople, inc.assignedResponderId || "", inc.createdAt]
        .map(escapeCsv)
        .join(",")
    );
    return [header.join(","), ...rows].join("\n");
  }
}
