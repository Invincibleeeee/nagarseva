import fs from "node:fs";
import express from "express";
import { getOne, query } from "../db/index.js";
import { optionalAuth, requireAuth, requireRole } from "../middleware/auth.js";
import { uploadComplaintPhoto, uploadResolutionPhoto } from "../middleware/upload.js";
import {
  buildTriageComparison,
  calculateEWHPI,
  computeImageSignature,
  DEPARTMENT_BY_CATEGORY,
  findSimilarComplaints,
  haversineMeters,
} from "../services/civicIntelligence.js";
import { appendLedgerEntry, verifyComplaintLedger } from "../services/civicLedger.js";

const router = express.Router();

const ACTIVE_STATUSES = ["Pending", "Verified", "Assigned", "In Progress", "Reopened"];

function parseBreakdown(raw) {
  if (!raw) return {};
  if (typeof raw === "object") return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

function hydrateComplaint(row) {
  if (!row) return null;
  return {
    ...row,
    priority_breakdown: parseBreakdown(row.priority_breakdown),
  };
}

async function resolveWardAndPois(wardId, lat, lng) {
  const wards = await query("SELECT * FROM wards ORDER BY id ASC");
  let ward = wards.find((w) => Number(w.id) === Number(wardId)) || null;

  if (!ward && Number.isFinite(Number(lat)) && Number.isFinite(Number(lng))) {
    let bestDist = Infinity;
    for (const candidate of wards) {
      const dist = haversineMeters(
        Number(lat),
        Number(lng),
        Number(candidate.center_lat),
        Number(candidate.center_lng)
      );
      if (dist < bestDist) {
        bestDist = dist;
        ward = candidate;
      }
    }
  }

  if (!ward) ward = wards[0];
  const pois = await query("SELECT * FROM sensitive_pois");
  return { ward, pois };
}

router.post("/check-duplicates", requireAuth, async (req, res, next) => {
  try {
    const { title = "", description = "", category = "", lat, lng, ward_id } = req.body;
    const openComplaints = await query(
      `SELECT id, ticket_code, ward_id, title, category, description, address, lat, lng,
              status, corroboration_count, priority_score, image_dhash, created_at
       FROM complaints
       WHERE status IN ('Pending','Verified','Assigned','In Progress','Reopened')`
    );

    const matches = findSimilarComplaints({
      openComplaints,
      title,
      description,
      category,
      lat: lat !== undefined && lat !== "" ? Number(lat) : undefined,
      lng: lng !== undefined && lng !== "" ? Number(lng) : undefined,
      wardId: ward_id ? Number(ward_id) : undefined,
    });

    res.json({ success: true, matches });
  } catch (err) {
    next(err);
  }
});

router.post("/estimate-priority", async (req, res, next) => {
  try {
    const {
      category = "Other",
      title = "",
      description = "",
      severity_reported = "medium",
      ward_id,
      lat,
      lng,
    } = req.body;

    const { ward, pois } = await resolveWardAndPois(ward_id, lat, lng);
    const resolvedLat = lat !== undefined && lat !== "" ? Number(lat) : ward.center_lat;
    const resolvedLng = lng !== undefined && lng !== "" ? Number(lng) : ward.center_lng;

    const ewhpi = calculateEWHPI({
      category,
      title,
      description,
      severityReported: severity_reported,
      corroborationCount: 1,
      ward,
      pois,
      lat: resolvedLat,
      lng: resolvedLng,
    });

    res.json({
      success: true,
      ward: {
        id: ward.id,
        name: ward.name,
        code: ward.code,
        svi_index: ward.svi_index,
        reporting_propensity: ward.reporting_propensity,
      },
      ewhpi,
    });
  } catch (err) {
    next(err);
  }
});

router.get("/mine", requireAuth, async (req, res, next) => {
  try {
    const rows = await query(
      `SELECT c.*, w.name AS ward_name, w.code AS ward_code, w.zone AS ward_zone,
              w.svi_index, w.reporting_propensity
       FROM complaints c
       JOIN wards w ON w.id = c.ward_id
       WHERE c.user_id = $1
          OR c.id IN (SELECT complaint_id FROM corroborations WHERE user_id = $2)
       ORDER BY c.created_at DESC`,
      [req.user.id, req.user.id]
    );

    const complaints = rows.map(hydrateComplaint);
    const stats = {
      total: complaints.length,
      pending: complaints.filter((c) => ["Pending", "Verified", "Reopened"].includes(c.status)).length,
      inProgress: complaints.filter((c) => ["Assigned", "In Progress"].includes(c.status)).length,
      resolved: complaints.filter((c) => ["Resolved", "Citizen Verified"].includes(c.status)).length,
    };

    res.json({ success: true, complaints, stats });
  } catch (err) {
    next(err);
  }
});

router.get("/track/:ticketCode", async (req, res, next) => {
  try {
    const code = String(req.params.ticketCode || "").trim().toUpperCase();
    const complaint = await getOne(
      `SELECT c.*, w.name AS ward_name, w.code AS ward_code, w.zone AS ward_zone,
              w.svi_index, w.reporting_propensity, w.sla_target_hours,
              u.full_name AS reporter_name,
              o.full_name AS assigned_officer_name
       FROM complaints c
       JOIN wards w ON w.id = c.ward_id
       JOIN users u ON u.id = c.user_id
       LEFT JOIN users o ON o.id = c.assigned_officer_id
       WHERE UPPER(c.ticket_code) = $1`,
      [code]
    );

    if (!complaint) {
      return res.status(404).json({
        success: false,
        message: `No complaint found with Ticket ID "${code}". Try e.g. NS-2026-0001.`,
      });
    }

    const ledger = await verifyComplaintLedger(complaint.id);
    const corroborations = await query(
      `SELECT cb.id, cb.note, cb.created_at, u.full_name AS witness_name
       FROM corroborations cb
       JOIN users u ON u.id = cb.user_id
       WHERE cb.complaint_id = $1
       ORDER BY cb.created_at DESC`,
      [complaint.id]
    );

    res.json({
      success: true,
      complaint: hydrateComplaint(complaint),
      ledger,
      corroborations,
    });
  } catch (err) {
    next(err);
  }
});

router.get("/", optionalAuth, async (req, res, next) => {
  try {
    const { status, category, ward_id, search, sort = "ewhpi" } = req.query;
    const conditions = [];
    const params = [];

    if (status && status !== "all") {
      params.push(status);
      conditions.push(`c.status = $${params.length}`);
    }
    if (category && category !== "all") {
      params.push(category);
      conditions.push(`c.category = $${params.length}`);
    }
    if (ward_id && ward_id !== "all") {
      params.push(Number(ward_id));
      conditions.push(`c.ward_id = $${params.length}`);
    }
    if (search && String(search).trim()) {
      const term = `%${String(search).trim().toLowerCase()}%`;
      params.push(term, term, term);
      const n = params.length;
      conditions.push(
        `(LOWER(c.ticket_code) LIKE $${n - 2} OR LOWER(c.title) LIKE $${n - 1} OR LOWER(c.address) LIKE $${n})`
      );
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
    let orderClause = "ORDER BY c.priority_score DESC, c.created_at ASC";
    if (sort === "fifo") orderClause = "ORDER BY c.created_at ASC";
    if (sort === "newest") orderClause = "ORDER BY c.created_at DESC";

    const rows = await query(
      `SELECT c.*, w.name AS ward_name, w.code AS ward_code, w.zone AS ward_zone,
              w.svi_index, w.reporting_propensity, w.map_x, w.map_y,
              u.full_name AS reporter_name
       FROM complaints c
       JOIN wards w ON w.id = c.ward_id
       JOIN users u ON u.id = c.user_id
       ${whereClause}
       ${orderClause}`,
      params
    );

    const hydrated = rows.map(hydrateComplaint);
    const activeOnly = hydrated.filter((c) => ACTIVE_STATUSES.includes(c.status));
    const comparisonMap = new Map(
      buildTriageComparison(activeOnly).map((item) => [item.id, item])
    );

    const enriched = hydrated.map((item) => {
      const cmp = comparisonMap.get(item.id);
      return cmp
        ? {
            ...item,
            ewhpi_rank: cmp.ewhpi_rank,
            fifo_rank: cmp.fifo_rank,
            rank_delta: cmp.rank_delta,
          }
        : item;
    });

    res.json({ success: true, complaints: enriched });
  } catch (err) {
    next(err);
  }
});

router.post(
  "/",
  requireAuth,
  uploadComplaintPhoto.single("photo"),
  async (req, res, next) => {
    try {
      const title = String(req.body.title || "").trim();
      const category = String(req.body.category || "Other").trim();
      const description = String(req.body.description || "").trim();
      const address = String(req.body.address || "").trim();
      const severityReported = String(req.body.severity_reported || "medium").toLowerCase();
      const wardId = req.body.ward_id ? Number(req.body.ward_id) : req.user.ward_id;
      const latInput = req.body.lat !== undefined && req.body.lat !== "" ? Number(req.body.lat) : null;
      const lngInput = req.body.lng !== undefined && req.body.lng !== "" ? Number(req.body.lng) : null;

      if (title.length < 5 || description.length < 10 || address.length < 4) {
        return res.status(400).json({
          success: false,
          message: "Please provide a clear title (5+ chars), description (10+ chars), and address.",
        });
      }

      const { ward, pois } = await resolveWardAndPois(wardId, latInput, lngInput);
      const jitterLat = (Math.random() - 0.5) * 0.004;
      const jitterLng = (Math.random() - 0.5) * 0.004;
      const lat = Number.isFinite(latInput) ? latInput : Number((ward.center_lat + jitterLat).toFixed(5));
      const lng = Number.isFinite(lngInput) ? lngInput : Number((ward.center_lng + jitterLng).toFixed(5));

      let photoUrl = null;
      let imageDhash = null;
      if (req.file) {
        photoUrl = `/uploads/complaints/${req.file.filename}`;
        try {
          const buf = fs.readFileSync(req.file.path);
          imageDhash = computeImageSignature(buf);
        } catch {
          imageDhash = null;
        }
      }

      const nowIso = new Date().toISOString();
      const ewhpi = calculateEWHPI({
        category,
        title,
        description,
        severityReported,
        corroborationCount: 1,
        createdAt: nowIso,
        ward,
        pois,
        lat,
        lng,
      });

      const dept = DEPARTMENT_BY_CATEGORY[category] || "General Civic Cell";
      const slaDeadline = new Date(
        Date.now() + (ward.sla_target_hours || 48) * 3600 * 1000
      ).toISOString();

      const countRow = await getOne("SELECT COUNT(*) AS count FROM complaints");
      const seq = Number(countRow?.count || 0) + 1;
      const ticketCode = `NS-${new Date().getFullYear()}-${String(seq).padStart(4, "0")}`;

      const created = await getOne(
        `INSERT INTO complaints
          (ticket_code, user_id, ward_id, title, category, description, address, lat, lng,
           photo_url, image_dhash, severity_reported, status, assigned_department, sla_deadline,
           corroboration_count, priority_score, priority_breakdown, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'Pending',$13,$14,1,$15,$16,$17,$18)
         RETURNING *`,
        [
          ticketCode,
          req.user.id,
          ward.id,
          title,
          category,
          description,
          address,
          lat,
          lng,
          photoUrl,
          imageDhash,
          severityReported,
          dept,
          slaDeadline,
          ewhpi.priorityScore,
          JSON.stringify(ewhpi),
          nowIso,
          nowIso,
        ]
      );

      await query("UPDATE users SET civic_points = civic_points + 15 WHERE id = $1", [
        req.user.id,
      ]);

      const ledgerEntry = await appendLedgerEntry({
        complaintId: created.id,
        eventType: "SUBMITTED",
        fromStatus: null,
        toStatus: "Pending",
        actorId: req.user.id,
        actorName: req.user.full_name,
        actorRole: req.user.role,
        details: `Filed in ${ward.name} (${dept}). Initial EWHPI Score: ${ewhpi.priorityScore}/100 (${ewhpi.band}).`,
        createdAt: nowIso,
      });

      res.status(201).json({
        success: true,
        message: `Complaint submitted! Ticket ID: ${ticketCode}`,
        complaint: {
          ...hydrateComplaint(created),
          ward_name: ward.name,
          ward_code: ward.code,
        },
        ledgerEntry,
      });
    } catch (err) {
      next(err);
    }
  }
);

router.post("/:id/corroborate", requireAuth, async (req, res, next) => {
  try {
    const complaintId = Number(req.params.id);
    const note = String(req.body.note || "Verified issue on site.").trim();

    const complaint = await getOne("SELECT * FROM complaints WHERE id = $1", [complaintId]);
    if (!complaint) {
      return res.status(404).json({ success: false, message: "Complaint not found." });
    }
    if (!ACTIVE_STATUSES.includes(complaint.status)) {
      return res.status(400).json({
        success: false,
        message: "Resolved complaints cannot be corroborated; reopen if the issue persists.",
      });
    }
    if (Number(complaint.user_id) === Number(req.user.id)) {
      return res.status(400).json({
        success: false,
        message: "You are the original reporter of this issue.",
      });
    }

    const existing = await getOne(
      "SELECT id FROM corroborations WHERE complaint_id = $1 AND user_id = $2",
      [complaintId, req.user.id]
    );
    if (existing) {
      return res.status(409).json({
        success: false,
        message: "You have already corroborated this issue.",
      });
    }

    const nowIso = new Date().toISOString();
    await query(
      `INSERT INTO corroborations (complaint_id, user_id, note, lat, lng, created_at)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        complaintId,
        req.user.id,
        note,
        req.body.lat ? Number(req.body.lat) : null,
        req.body.lng ? Number(req.body.lng) : null,
        nowIso,
      ]
    );

    const newCount = Number(complaint.corroboration_count || 1) + 1;
    const { ward, pois } = await resolveWardAndPois(
      complaint.ward_id,
      complaint.lat,
      complaint.lng
    );

    const ewhpi = calculateEWHPI({
      category: complaint.category,
      title: complaint.title,
      description: complaint.description,
      severityReported: complaint.severity_reported,
      corroborationCount: newCount,
      createdAt: complaint.created_at,
      ward,
      pois,
      lat: complaint.lat,
      lng: complaint.lng,
    });

    const updated = await getOne(
      `UPDATE complaints
       SET corroboration_count = $1, priority_score = $2, priority_breakdown = $3, updated_at = $4
       WHERE id = $5 RETURNING *`,
      [newCount, ewhpi.priorityScore, JSON.stringify(ewhpi), nowIso, complaintId]
    );

    await query("UPDATE users SET civic_points = civic_points + 10 WHERE id = $1", [
      req.user.id,
    ]);

    await appendLedgerEntry({
      complaintId,
      eventType: "CORROBORATED",
      fromStatus: complaint.status,
      toStatus: complaint.status,
      actorId: req.user.id,
      actorName: req.user.full_name,
      actorRole: req.user.role,
      details: `Citizen corroborated cluster (+1). Count=${newCount}; EWHPI recalculated to ${ewhpi.priorityScore}/100. Note: "${note}"`,
      createdAt: nowIso,
    });

    res.json({
      success: true,
      message: `Corroborated ${complaint.ticket_code}! Priority recalculated to ${ewhpi.priorityScore}/100.`,
      complaint: hydrateComplaint(updated),
    });
  } catch (err) {
    next(err);
  }
});

router.patch(
  "/:id/status",
  requireAuth,
  requireRole("officer", "admin"),
  uploadResolutionPhoto.single("resolution_photo"),
  async (req, res, next) => {
    try {
      const complaintId = Number(req.params.id);
      const nextStatus = String(req.body.status || "").trim();
      const notes = String(req.body.notes || "").trim();

      const allowed = ["Verified", "Assigned", "In Progress", "Resolved"];
      if (!allowed.includes(nextStatus)) {
        return res.status(400).json({
          success: false,
          message: `Status must be one of: ${allowed.join(", ")}.`,
        });
      }

      const existing = await getOne("SELECT * FROM complaints WHERE id = $1", [complaintId]);
      if (!existing) {
        return res.status(404).json({ success: false, message: "Complaint not found." });
      }

      const nowIso = new Date().toISOString();
      const resolutionPhotoUrl = req.file
        ? `/uploads/resolutions/${req.file.filename}`
        : existing.resolution_photo_url;
      const resolutionNotes =
        nextStatus === "Resolved"
          ? notes || existing.resolution_notes || "Field repair completed by municipal crew."
          : existing.resolution_notes;
      const resolvedAt = nextStatus === "Resolved" ? nowIso : existing.resolved_at;

      const updated = await getOne(
        `UPDATE complaints
         SET status = $1,
             assigned_officer_id = COALESCE(assigned_officer_id, $2),
             resolution_notes = $3,
             resolution_photo_url = $4,
             resolved_at = $5,
             updated_at = $6
         WHERE id = $7
         RETURNING *`,
        [
          nextStatus,
          req.user.id,
          resolutionNotes,
          resolutionPhotoUrl,
          resolvedAt,
          nowIso,
          complaintId,
        ]
      );

      const eventMap = {
        Verified: "FIELD_VERIFIED",
        Assigned: "TRIAGE_ASSIGNED",
        "In Progress": "WORK_STARTED",
        Resolved: "RESOLVED",
      };

      await appendLedgerEntry({
        complaintId,
        eventType: eventMap[nextStatus],
        fromStatus: existing.status,
        toStatus: nextStatus,
        actorId: req.user.id,
        actorName: req.user.full_name,
        actorRole: req.user.role,
        details:
          notes ||
          `Officer transitioned status from ${existing.status} to ${nextStatus}.`,
        createdAt: nowIso,
      });

      res.json({
        success: true,
        message: `Ticket ${existing.ticket_code} updated to ${nextStatus}.`,
        complaint: hydrateComplaint(updated),
      });
    } catch (err) {
      next(err);
    }
  }
);

router.post("/:id/verify-resolution", requireAuth, async (req, res, next) => {
  try {
    const complaintId = Number(req.params.id);
    const { action, rating = 5, feedback = "" } = req.body;

    const existing = await getOne("SELECT * FROM complaints WHERE id = $1", [complaintId]);
    if (!existing) {
      return res.status(404).json({ success: false, message: "Complaint not found." });
    }

    const isOwner = Number(existing.user_id) === Number(req.user.id);
    const isAdmin = req.user.role === "admin";
    const isCorroborator = await getOne(
      "SELECT id FROM corroborations WHERE complaint_id = $1 AND user_id = $2",
      [complaintId, req.user.id]
    );

    if (!isOwner && !isCorroborator && !isAdmin) {
      return res.status(403).json({
        success: false,
        message: "Only the reporter or a verified witness can confirm or dispute resolution.",
      });
    }

    if (existing.status !== "Resolved") {
      return res.status(400).json({
        success: false,
        message: "Ticket must be in 'Resolved' state for citizen closure verification.",
      });
    }

    const nowIso = new Date().toISOString();

    if (action === "confirm") {
      const safeRating = Math.min(5, Math.max(1, Number(rating) || 5));
      const updated = await getOne(
        `UPDATE complaints
         SET status = 'Citizen Verified',
             citizen_rating = $1,
             citizen_feedback = $2,
             citizen_verified_at = $3,
             updated_at = $4
         WHERE id = $5
         RETURNING *`,
        [
          safeRating,
          String(feedback || "Physical repair confirmed by citizen.").trim(),
          nowIso,
          nowIso,
          complaintId,
        ]
      );

      await query("UPDATE users SET civic_points = civic_points + 20 WHERE id = $1", [
        req.user.id,
      ]);

      await appendLedgerEntry({
        complaintId,
        eventType: "CITIZEN_VERIFIED",
        fromStatus: "Resolved",
        toStatus: "Citizen Verified",
        actorId: req.user.id,
        actorName: req.user.full_name,
        actorRole: req.user.role,
        details: `Citizen verified physical resolution (${safeRating}/5). ${feedback}`.trim(),
        createdAt: nowIso,
      });

      return res.json({
        success: true,
        message: "Thank you! Resolution verified and sealed on the civic ledger.",
        complaint: hydrateComplaint(updated),
      });
    }

    if (action === "reopen") {
      const reason = String(feedback || "").trim();
      if (reason.length < 5) {
        return res.status(400).json({
          success: false,
          message: "Please provide a brief reason why the issue is not resolved.",
        });
      }

      const boostedScore = Math.min(100, Number((existing.priority_score + 12).toFixed(1)));
      const updated = await getOne(
        `UPDATE complaints
         SET status = 'Reopened',
             priority_score = $1,
             citizen_feedback = $2,
             updated_at = $3
         WHERE id = $4
         RETURNING *`,
        [boostedScore, reason, nowIso, complaintId]
      );

      await appendLedgerEntry({
        complaintId,
        eventType: "DISPUTED_REOPENED",
        fromStatus: "Resolved",
        toStatus: "Reopened",
        actorId: req.user.id,
        actorName: req.user.full_name,
        actorRole: req.user.role,
        details: `Citizen disputed premature closure & reopened ticket (+12 priority boost). Reason: "${reason}"`,
        createdAt: nowIso,
      });

      return res.json({
        success: true,
        message: "Ticket reopened and escalated in the officer triage queue.",
        complaint: hydrateComplaint(updated),
      });
    }

    return res.status(400).json({
      success: false,
      message: "Action must be 'confirm' or 'reopen'.",
    });
  } catch (err) {
    next(err);
  }
});

router.patch("/:id/cancel", requireAuth, async (req, res, next) => {
  try {
    const complaintId = Number(req.params.id);
    const reason = String(req.body.reason || "Withdrawn by reporting citizen.").trim();

    const existing = await getOne("SELECT * FROM complaints WHERE id = $1", [complaintId]);
    if (!existing) {
      return res.status(404).json({ success: false, message: "Complaint not found." });
    }

    const isOwner = Number(existing.user_id) === Number(req.user.id);
    const isAdmin = req.user.role === "admin";
    if (!isOwner && !isAdmin) {
      return res.status(403).json({
        success: false,
        message: "Only the reporting citizen can cancel this complaint.",
      });
    }

    if (existing.status !== "Pending") {
      return res.status(400).json({
        success: false,
        message: `Cannot cancel a complaint once it is "${existing.status}".`,
      });
    }

    const nowIso = new Date().toISOString();
    const updated = await getOne(
      `UPDATE complaints
       SET status = 'Cancelled',
           citizen_feedback = $1,
           updated_at = $2
       WHERE id = $3
       RETURNING *`,
      [reason, nowIso, complaintId]
    );

    await appendLedgerEntry({
      complaintId,
      eventType: "WITHDRAWN",
      fromStatus: "Pending",
      toStatus: "Cancelled",
      actorId: req.user.id,
      actorName: req.user.full_name,
      actorRole: req.user.role,
      details: `Citizen cancelled pending complaint. Reason: "${reason}"`,
      createdAt: nowIso,
    });

    res.json({
      success: true,
      message: `Complaint ${existing.ticket_code} has been cancelled.`,
      complaint: hydrateComplaint(updated),
    });
  } catch (err) {
    next(err);
  }
});

export default router;
