import express from "express";
import { query } from "../db/index.js";
import { buildTriageComparison } from "../services/civicIntelligence.js";
import { verifyComplaintLedger } from "../services/civicLedger.js";

const router = express.Router();

const ACTIVE_STATUSES = ["Pending", "Verified", "Assigned", "In Progress", "Reopened"];

router.get("/overview", async (_req, res, next) => {
  try {
    const wards = await query("SELECT * FROM wards ORDER BY code ASC");
    const pois = await query("SELECT * FROM sensitive_pois");
    const complaintsRaw = await query(
      `SELECT c.*, w.name AS ward_name, w.code AS ward_code, w.zone AS ward_zone,
              w.svi_index, w.reporting_propensity, w.map_x, w.map_y
       FROM complaints c
       JOIN wards w ON w.id = c.ward_id
       ORDER BY c.priority_score DESC`
    );

    const complaints = complaintsRaw.map((c) => ({
      ...c,
      priority_breakdown: (() => {
        try {
          return JSON.parse(c.priority_breakdown || "{}");
        } catch {
          return {};
        }
      })(),
    }));

    const activeComplaints = complaints.filter((c) => ACTIVE_STATUSES.includes(c.status));
    const triageComparison = buildTriageComparison(activeComplaints);

    const wardStats = wards.map((w) => {
      const wardComplaints = complaints.filter((c) => Number(c.ward_id) === Number(w.id));
      const open = wardComplaints.filter((c) => ACTIVE_STATUSES.includes(c.status));
      const resolved = wardComplaints.filter((c) =>
        ["Resolved", "Citizen Verified"].includes(c.status)
      );
      const avgPriority =
        open.length > 0
          ? Number(
              (open.reduce((sum, item) => sum + Number(item.priority_score), 0) / open.length).toFixed(
                1
              )
            )
          : 0;

      const per10kReports = Number(((wardComplaints.length / w.population) * 100000).toFixed(2));
      const equityGapScore = Number(
        (w.svi_index * (1 - w.reporting_propensity) * 100).toFixed(1)
      );

      return {
        ...w,
        total_reports: wardComplaints.length,
        open_reports: open.length,
        resolved_reports: resolved.length,
        avg_priority: avgPriority,
        per_100k_reports: per10kReports,
        equity_gap_score: equityGapScore,
      };
    });

    const deptMap = new Map();
    for (const c of complaints) {
      const dept = c.assigned_department || "General Civic Cell";
      if (!deptMap.has(dept)) {
        deptMap.set(dept, {
          department: dept,
          total: 0,
          open: 0,
          resolved: 0,
          citizenVerified: 0,
          reopened: 0,
          ratingSum: 0,
          ratingCount: 0,
        });
      }
      const d = deptMap.get(dept);
      d.total++;
      if (ACTIVE_STATUSES.includes(c.status)) d.open++;
      if (["Resolved", "Citizen Verified"].includes(c.status)) d.resolved++;
      if (c.status === "Citizen Verified") d.citizenVerified++;
      if (c.status === "Reopened") d.reopened++;
      if (c.citizen_rating) {
        d.ratingSum += Number(c.citizen_rating);
        d.ratingCount++;
      }
    }

    const departmentIntegrity = Array.from(deptMap.values()).map((d) => ({
      department: d.department,
      total: d.total,
      open: d.open,
      resolved: d.resolved,
      citizenVerified: d.citizenVerified,
      reopened: d.reopened,
      avgRating: d.ratingCount ? Number((d.ratingSum / d.ratingCount).toFixed(1)) : null,
      closureTrustPct:
        d.resolved + d.reopened > 0
          ? Math.round(((d.resolved - d.reopened * 0.5) / (d.resolved + d.reopened)) * 100)
          : 100,
    }));

    const totalCorroborations = complaints.reduce(
      (sum, c) => sum + Math.max(0, Number(c.corroboration_count || 1) - 1),
      0
    );

    const resolvedComplaints = complaints.filter((c) =>
      ["Resolved", "Citizen Verified"].includes(c.status)
    );

    res.json({
      success: true,
      summary: {
        totalComplaints: complaints.length,
        activeCount: activeComplaints.length,
        resolvedCount: resolvedComplaints.length,
        duplicatesPrevented: totalCorroborations,
        avgPriority: activeComplaints.length
          ? Number(
              (
                activeComplaints.reduce((s, c) => s + Number(c.priority_score), 0) /
                activeComplaints.length
              ).toFixed(1)
            )
          : 0,
      },
      wards: wardStats,
      pois,
      mapPins: complaints,
      triageComparison,
      departmentIntegrity,
    });
  } catch (err) {
    next(err);
  }
});

router.get("/verify-ledgers", async (_req, res, next) => {
  try {
    const complaints = await query("SELECT id, ticket_code FROM complaints ORDER BY id ASC");
    let intactCount = 0;
    let totalBlocks = 0;
    const results = [];

    for (const c of complaints) {
      const check = await verifyComplaintLedger(c.id);
      totalBlocks += check.entryCount;
      if (check.valid) intactCount++;
      results.push({
        ticket_code: c.ticket_code,
        valid: check.valid,
        blocks: check.entryCount,
        headHash: check.headHash,
      });
    }

    res.json({
      success: true,
      allIntact: intactCount === complaints.length,
      complaintsAudited: complaints.length,
      intactCount,
      totalBlocks,
      results,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
