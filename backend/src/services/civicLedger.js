import crypto from "node:crypto";
import { getOne, query } from "../db/index.js";

function computeEntryHash({
  prevHash,
  complaintId,
  eventType,
  fromStatus,
  toStatus,
  actorId,
  details,
  createdAt,
}) {
  const payload = [
    prevHash,
    String(complaintId),
    eventType || "",
    fromStatus || "",
    toStatus || "",
    String(actorId ?? "system"),
    details || "",
    createdAt,
  ].join("|");
  return crypto.createHash("sha256").update(payload).digest("hex");
}

export async function appendLedgerEntry({
  complaintId,
  eventType,
  fromStatus = null,
  toStatus = null,
  actorId = null,
  actorName = "System",
  actorRole = "system",
  details = "",
  createdAt = new Date().toISOString(),
}) {
  const lastEntry = await getOne(
    `SELECT entry_hash FROM civic_ledger WHERE complaint_id = $1 ORDER BY id DESC LIMIT 1`,
    [complaintId]
  );
  const prevHash = lastEntry ? lastEntry.entry_hash : "GENESIS";
  const entryHash = computeEntryHash({
    prevHash,
    complaintId,
    eventType,
    fromStatus,
    toStatus,
    actorId,
    details,
    createdAt,
  });

  const inserted = await getOne(
    `INSERT INTO civic_ledger
      (complaint_id, event_type, from_status, to_status, actor_id, actor_name, actor_role, details, prev_hash, entry_hash, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
     RETURNING *`,
    [
      complaintId,
      eventType,
      fromStatus,
      toStatus,
      actorId,
      actorName,
      actorRole,
      details,
      prevHash,
      entryHash,
      createdAt,
    ]
  );

  return inserted;
}

export async function verifyComplaintLedger(complaintId) {
  const entries = await query(
    `SELECT * FROM civic_ledger WHERE complaint_id = $1 ORDER BY id ASC`,
    [complaintId]
  );

  let expectedPrev = "GENESIS";
  let valid = true;
  const verifiedEntries = [];

  for (const entry of entries) {
    const recomputed = computeEntryHash({
      prevHash: expectedPrev,
      complaintId: entry.complaint_id,
      eventType: entry.event_type,
      fromStatus: entry.from_status,
      toStatus: entry.to_status,
      actorId: entry.actor_id,
      details: entry.details,
      createdAt: entry.created_at,
    });

    const linkOk = entry.prev_hash === expectedPrev;
    const hashOk = entry.entry_hash === recomputed;
    if (!linkOk || !hashOk) {
      valid = false;
    }

    verifiedEntries.push({
      ...entry,
      verified: linkOk && hashOk,
    });
    expectedPrev = entry.entry_hash;
  }

  return {
    valid,
    entryCount: entries.length,
    genesisHash: entries[0]?.entry_hash || null,
    headHash: entries[entries.length - 1]?.entry_hash || null,
    entries: verifiedEntries,
  };
}
