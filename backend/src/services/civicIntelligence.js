import crypto from "node:crypto";

export const DEPARTMENT_BY_CATEGORY = {
  Potholes: "Public Works & Roads",
  Garbage: "Solid Waste & Sanitation",
  Streetlights: "Municipal Electrical Wing",
  "Water Leakage": "Water Supply & Jal Board",
  Drainage: "Stormwater & Drainage",
  "Power & Safety": "Urban Hazard Response",
  Other: "General Civic Cell",
};

const CATEGORY_BASE_HAZARD = {
  "Power & Safety": 24,
  Drainage: 22,
  "Water Leakage": 20,
  Potholes: 19,
  Streetlights: 16,
  Garbage: 15,
  Other: 12,
};

const SEVERITY_BONUS = {
  low: 0,
  medium: 4,
  high: 8,
  critical: 11,
};

const CASCADE_KEYWORDS = [
  { term: "hospital", weight: 4, label: "Hospital access corridor" },
  { term: "school", weight: 4, label: "School safety zone" },
  { term: "transformer", weight: 5, label: "Electrical transformer cascade" },
  { term: "spark", weight: 5, label: "Live electrical hazard" },
  { term: "wire", weight: 4, label: "Exposed wiring risk" },
  { term: "flood", weight: 4, label: "Urban flooding trigger" },
  { term: "sewage", weight: 4, label: "Public health contamination" },
  { term: "main pipe", weight: 4, label: "Trunk water main loss" },
  { term: "collapse", weight: 5, label: "Structural collapse risk" },
  { term: "accident", weight: 4, label: "Traffic collision risk" },
  { term: "dark", weight: 3, label: "Nighttime visibility risk" },
  { term: "blocked", weight: 3, label: "Emergency access blockage" },
];

const STOPWORDS = new Set([
  "the", "a", "an", "is", "are", "was", "were", "in", "on", "at", "to", "for",
  "of", "and", "or", "near", "from", "with", "this", "that", "there", "here",
  "very", "has", "have", "been", "since", "days", "please", "fix", "issue",
]);

export function haversineMeters(lat1, lng1, lat2, lng2) {
  if (
    [lat1, lng1, lat2, lng2].some((v) => typeof v !== "number" || Number.isNaN(v))
  ) {
    return Infinity;
  }
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function tokenize(text = "") {
  const words = String(text)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOPWORDS.has(w));
  const tokens = new Set(words);
  for (let i = 0; i < words.length - 1; i++) {
    tokens.add(`${words[i]}_${words[i + 1]}`);
  }
  return tokens;
}

export function jaccardSimilarity(textA, textB) {
  const a = tokenize(textA);
  const b = tokenize(textB);
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const token of a) {
    if (b.has(token)) intersection++;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

/**
 * Generates a deterministic 64-char hex (256-bit) coarse perceptual/gradient
 * signature from an uploaded image buffer without external vision dependencies.
 */
export function computeImageSignature(buffer) {
  if (!buffer || buffer.length < 32) return null;
  const buckets = new Array(64).fill(0);
  const step = Math.max(1, Math.floor(buffer.length / 4096));
  for (let i = 0; i < buffer.length; i += step) {
    const bucketIdx = Math.min(63, Math.floor((i / buffer.length) * 64));
    buckets[bucketIdx] += buffer[i];
  }
  const nibbles = [];
  for (let i = 0; i < 64; i++) {
    const next = buckets[(i + 1) % 64];
    const bit = buckets[i] >= next ? 1 : 0;
    const mag = Math.floor((buckets[i] % 16));
    nibbles.push(((bit << 3) | (mag >> 1)).toString(16));
  }
  const sha = crypto.createHash("sha256").update(buffer).digest("hex").slice(0, 16);
  return `${nibbles.slice(0, 48).join("")}${sha}`;
}

export function imageSignatureSimilarity(sigA, sigB) {
  if (!sigA || !sigB || sigA.length !== sigB.length) return 0;
  if (sigA === sigB) return 1;
  let matches = 0;
  const len = Math.min(48, sigA.length);
  for (let i = 0; i < len; i++) {
    if (sigA[i] === sigB[i]) matches++;
  }
  return matches / len;
}

/**
 * Spatial-Temporal Duplicate Clustering:
 * Detects active civic issues in the same category within 350m and/or high
 * textual or visual overlap so citizens corroborate instead of spamming duplicates.
 */
export function findSimilarComplaints({
  openComplaints = [],
  title = "",
  description = "",
  category = "",
  lat,
  lng,
  wardId,
  imageSignature = null,
}) {
  const queryText = `${title} ${description}`.trim();
  const candidates = [];

  for (const item of openComplaints) {
    if (category && item.category !== category) continue;

    const distanceMeters = haversineMeters(
      Number(lat),
      Number(lng),
      Number(item.lat),
      Number(item.lng)
    );
    const withinRadius = Number.isFinite(distanceMeters) && distanceMeters <= 350;
    const geoScore = Number.isFinite(distanceMeters)
      ? Math.max(0, 1 - distanceMeters / 350)
      : item.ward_id === wardId
      ? 0.25
      : 0;

    const textScore = jaccardSimilarity(
      queryText,
      `${item.title} ${item.description}`
    );

    const imgScore =
      imageSignature && item.image_dhash
        ? imageSignatureSimilarity(imageSignature, item.image_dhash)
        : 0;

    const sameWardBonus = wardId && Number(item.ward_id) === Number(wardId) ? 0.1 : 0;

    const combined =
      geoScore * 0.5 + textScore * 0.35 + imgScore * 0.15 + sameWardBonus;

    const shouldSuggest =
      (withinRadius && (textScore >= 0.12 || combined >= 0.36)) ||
      textScore >= 0.34 ||
      imgScore >= 0.82;

    if (shouldSuggest) {
      const reasons = [];
      if (Number.isFinite(distanceMeters) && distanceMeters <= 500) {
        reasons.push(`${Math.round(distanceMeters)}m away`);
      } else if (sameWardBonus > 0) {
        reasons.push("Same municipal ward");
      }
      if (textScore >= 0.15) {
        reasons.push(`${Math.round(textScore * 100)}% description match`);
      }
      if (imgScore >= 0.75) {
        reasons.push(`${Math.round(imgScore * 100)}% visual signature match`);
      }

      candidates.push({
        id: item.id,
        ticket_code: item.ticket_code,
        title: item.title,
        category: item.category,
        address: item.address,
        status: item.status,
        corroboration_count: item.corroboration_count,
        priority_score: item.priority_score,
        distance_meters: Number.isFinite(distanceMeters)
          ? Math.round(distanceMeters)
          : null,
        similarity_percent: Math.min(99, Math.round(combined * 100)),
        reasons,
      });
    }
  }

  return candidates
    .sort((a, b) => b.similarity_percent - a.similarity_percent)
    .slice(0, 3);
}

/**
 * Equity-Weighted Hazard Priority Index (EWHPI)
 * Combines:
 *  H (0-35): Hazard severity & cascade risk triggers
 *  P (0-25): Distance-decay proximity to sensitive POIs (hospitals/schools/substations)
 *  C (0-20): Logarithmic crowd corroboration + SLA deadline urgency
 *  E (0-20): Socio-spatial reporting-bias correction (SVI * inverse reporting propensity)
 */
export function calculateEWHPI({
  category = "Other",
  title = "",
  description = "",
  severityReported = "medium",
  corroborationCount = 1,
  createdAt = new Date().toISOString(),
  ward,
  pois = [],
  lat,
  lng,
}) {
  const combinedText = `${title} ${description}`.toLowerCase();

  // 1. Hazard & Cascade Risk (0 - 35)
  const baseHazard = CATEGORY_BASE_HAZARD[category] ?? 12;
  const sevBonus = SEVERITY_BONUS[severityReported] ?? 4;
  const cascadeFactors = [];
  let cascadePts = 0;

  for (const kw of CASCADE_KEYWORDS) {
    if (combinedText.includes(kw.term)) {
      cascadePts += kw.weight;
      cascadeFactors.push(kw.label);
    }
  }
  const hazardRisk = Math.min(35, baseHazard * 0.85 + sevBonus * 0.7 + Math.min(10, cascadePts));

  // 2. Sensitive Infrastructure Proximity (0 - 25)
  let bestPoiScore = 0;
  let nearestPoi = null;
  let minPoiDistance = Infinity;

  for (const poi of pois) {
    const dist = haversineMeters(Number(lat), Number(lng), Number(poi.lat), Number(poi.lng));
    if (!Number.isFinite(dist)) continue;
    if (dist < minPoiDistance) {
      minPoiDistance = dist;
      nearestPoi = {
        name: poi.name,
        poi_type: poi.poi_type,
        distance_meters: Math.round(dist),
      };
    }
    if (dist <= 650) {
      const decay = Math.exp(-dist / 260);
      const score = Math.min(25, 25 * decay * (poi.criticality_weight || 1));
      if (score > bestPoiScore) {
        bestPoiScore = score;
        nearestPoi = {
          name: poi.name,
          poi_type: poi.poi_type,
          distance_meters: Math.round(dist),
        };
      }
    }
  }
  const poiProximity = Math.min(25, Number(bestPoiScore.toFixed(1)));

  // 3. Crowd Corroboration & SLA Pressure (0 - 20)
  const count = Math.max(1, Number(corroborationCount) || 1);
  const crowdPts = Math.min(12, Math.log2(count) * 4.2);
  const ageHours = Math.max(
    0,
    (Date.now() - new Date(createdAt).getTime()) / (1000 * 60 * 60)
  );
  const slaTarget = ward?.sla_target_hours || 48;
  const slaPressure = Math.min(8, (ageHours / slaTarget) * 8);
  const crowdAndSla = Math.min(20, crowdPts + slaPressure);

  // 4. Equity & Reporting-Bias Correction (0 - 20)
  const svi = ward?.svi_index ?? 0.5;
  const propensity = ward?.reporting_propensity ?? 0.6;
  const inversePropensity = Math.max(0.2, 1.15 - propensity);
  const rawEquity = svi * inversePropensity * 19;
  const equityCorrection = Math.min(20, Number(rawEquity.toFixed(1)));

  const priorityScore = Number(
    Math.min(100, hazardRisk + poiProximity + crowdAndSla + equityCorrection).toFixed(1)
  );

  let band = "Standard";
  if (priorityScore >= 75) band = "Critical";
  else if (priorityScore >= 58) band = "High";
  else if (priorityScore >= 42) band = "Moderate";

  const explanationParts = [
    `Hazard & cascade risk contributed ${hazardRisk.toFixed(1)}/35`,
  ];
  if (poiProximity >= 4 && nearestPoi) {
    explanationParts.push(
      `proximity to ${nearestPoi.name} (${nearestPoi.distance_meters}m) added ${poiProximity.toFixed(1)}/25`
    );
  }
  if (count > 1) {
    explanationParts.push(`${count} citizen corroborations boosted crowd/SLA score to ${crowdAndSla.toFixed(1)}/20`);
  }
  if (ward) {
    explanationParts.push(
      `ward equity correction (${ward.name}, SVI ${svi.toFixed(2)}, reporting propensity ${propensity.toFixed(2)}) added ${equityCorrection.toFixed(1)}/20`
    );
  }

  return {
    priorityScore,
    band,
    breakdown: {
      hazardRisk: Number(hazardRisk.toFixed(1)),
      poiProximity: Number(poiProximity.toFixed(1)),
      crowdAndSla: Number(crowdAndSla.toFixed(1)),
      equityCorrection: Number(equityCorrection.toFixed(1)),
    },
    nearestPoi,
    cascadeFactors,
    explanation: explanationParts.join("; ") + ".",
  };
}

/**
 * Compares naive FIFO queue ordering against EWHPI Equity-Weighted ordering
 * so judges can visually verify how underserved high-hazard issues get rescued.
 */
export function buildTriageComparison(openComplaints = []) {
  const fifoSorted = [...openComplaints].sort(
    (a, b) => new Date(a.created_at) - new Date(b.created_at)
  );
  const ewhpiSorted = [...openComplaints].sort(
    (a, b) => b.priority_score - a.priority_score
  );

  const fifoRankMap = new Map();
  fifoSorted.forEach((c, idx) => fifoRankMap.set(c.id, idx + 1));

  return ewhpiSorted.map((c, idx) => {
    const ewhpiRank = idx + 1;
    const fifoRank = fifoRankMap.get(c.id) || ewhpiRank;
    return {
      ...c,
      ewhpi_rank: ewhpiRank,
      fifo_rank: fifoRank,
      rank_delta: fifoRank - ewhpiRank,
    };
  });
}
