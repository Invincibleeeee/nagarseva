import bcrypt from "bcryptjs";
import { getOne, query } from "./index.js";
import { calculateEWHPI, DEPARTMENT_BY_CATEGORY } from "../services/civicIntelligence.js";
import { appendLedgerEntry } from "../services/civicLedger.js";

const WARDS_SEED = [
  {
    code: "W-01",
    name: "Indiranagar Central",
    zone: "Central",
    population: 68000,
    svi_index: 0.24,
    reporting_propensity: 0.92,
    center_lat: 28.6315,
    center_lng: 77.2167,
    map_x: 48,
    map_y: 44,
    sla_target_hours: 48,
  },
  {
    code: "W-02",
    name: "Seemapuri Colony",
    zone: "East",
    population: 94000,
    svi_index: 0.88,
    reporting_propensity: 0.28,
    center_lat: 28.6685,
    center_lng: 77.3145,
    map_x: 82,
    map_y: 28,
    sla_target_hours: 36,
  },
  {
    code: "W-03",
    name: "Civil Lines",
    zone: "North",
    population: 52000,
    svi_index: 0.21,
    reporting_propensity: 0.89,
    center_lat: 28.6795,
    center_lng: 77.224,
    map_x: 50,
    map_y: 18,
    sla_target_hours: 48,
  },
  {
    code: "W-04",
    name: "Sangam Vihar",
    zone: "South",
    population: 112000,
    svi_index: 0.85,
    reporting_propensity: 0.31,
    center_lat: 28.5045,
    center_lng: 77.239,
    map_x: 58,
    map_y: 82,
    sla_target_hours: 36,
  },
  {
    code: "W-05",
    name: "Rajouri Market",
    zone: "West",
    population: 76000,
    svi_index: 0.42,
    reporting_propensity: 0.74,
    center_lat: 28.642,
    center_lng: 77.122,
    map_x: 18,
    map_y: 48,
    sla_target_hours: 48,
  },
  {
    code: "W-06",
    name: "Okhla Industrial",
    zone: "South-East",
    population: 81000,
    svi_index: 0.72,
    reporting_propensity: 0.41,
    center_lat: 28.545,
    center_lng: 77.273,
    map_x: 76,
    map_y: 72,
    sla_target_hours: 36,
  },
  {
    code: "W-07",
    name: "Model Town",
    zone: "North-West",
    population: 61000,
    svi_index: 0.3,
    reporting_propensity: 0.81,
    center_lat: 28.702,
    center_lng: 77.185,
    map_x: 32,
    map_y: 22,
    sla_target_hours: 48,
  },
  {
    code: "W-08",
    name: "Jahangirpuri Block",
    zone: "North",
    population: 98000,
    svi_index: 0.82,
    reporting_propensity: 0.34,
    center_lat: 28.726,
    center_lng: 77.163,
    map_x: 24,
    map_y: 14,
    sla_target_hours: 36,
  },
];

const POIS_SEED = [
  { wardCode: "W-01", name: "Metro Rajiv Chowk Hub", poi_type: "transit", lat: 28.6328, lng: 77.2197, criticality_weight: 1.05 },
  { wardCode: "W-02", name: "GTB Public Hospital", poi_type: "hospital", lat: 28.6692, lng: 77.313, criticality_weight: 1.25 },
  { wardCode: "W-02", name: "Seemapuri Govt Girls School", poi_type: "school", lat: 28.6674, lng: 77.3158, criticality_weight: 1.2 },
  { wardCode: "W-03", name: "North Grid 66kV Substation", poi_type: "power_substation", lat: 28.6805, lng: 77.2255, criticality_weight: 1.2 },
  { wardCode: "W-04", name: "Sangam Primary Health Center", poi_type: "hospital", lat: 28.5054, lng: 77.2398, criticality_weight: 1.25 },
  { wardCode: "W-04", name: "Tughlaqabad Trunk Drain", poi_type: "drainage_node", lat: 28.5032, lng: 77.2375, criticality_weight: 1.15 },
  { wardCode: "W-05", name: "Rajouri Community School", poi_type: "school", lat: 28.643, lng: 77.1232, criticality_weight: 1.15 },
  { wardCode: "W-06", name: "Okhla ESI Hospital", poi_type: "hospital", lat: 28.5462, lng: 77.2742, criticality_weight: 1.25 },
  { wardCode: "W-06", name: "Okhla Phase-II Substation", poi_type: "power_substation", lat: 28.5441, lng: 77.2718, criticality_weight: 1.2 },
  { wardCode: "W-07", name: "Model Town Metro Station", poi_type: "transit", lat: 28.7028, lng: 77.1862, criticality_weight: 1.0 },
  { wardCode: "W-08", name: "Babu Jagjivan Ram Hospital", poi_type: "hospital", lat: 28.7255, lng: 77.1642, criticality_weight: 1.25 },
  { wardCode: "W-08", name: "Jahangirpuri Sarvodaya Vidyalaya", poi_type: "school", lat: 28.7272, lng: 77.1621, criticality_weight: 1.2 },
];

export async function seedIfEmpty() {
  const existingWards = await getOne("SELECT COUNT(*) AS count FROM wards");
  if (Number(existingWards?.count || 0) > 0) {
    return;
  }

  console.log("[Seed] Populating NagarSeva wards, POIs, demo accounts, and civic ledger...");

  const wardIdByCode = new Map();
  for (const w of WARDS_SEED) {
    const row = await getOne(
      `INSERT INTO wards (code, name, zone, population, svi_index, reporting_propensity, center_lat, center_lng, map_x, map_y, sla_target_hours)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
       RETURNING *`,
      [
        w.code,
        w.name,
        w.zone,
        w.population,
        w.svi_index,
        w.reporting_propensity,
        w.center_lat,
        w.center_lng,
        w.map_x,
        w.map_y,
        w.sla_target_hours,
      ]
    );
    wardIdByCode.set(w.code, row);
  }

  const allPois = [];
  for (const p of POIS_SEED) {
    const ward = wardIdByCode.get(p.wardCode);
    const poi = await getOne(
      `INSERT INTO sensitive_pois (ward_id, name, poi_type, lat, lng, criticality_weight)
       VALUES ($1,$2,$3,$4,$5,$6)
       RETURNING *`,
      [ward.id, p.name, p.poi_type, p.lat, p.lng, p.criticality_weight]
    );
    allPois.push(poi);
  }

  const citizenPass = await bcrypt.hash("Citizen@123", 10);
  const officerPass = await bcrypt.hash("Officer@123", 10);
  const adminPass = await bcrypt.hash("Admin@123", 10);

  const aarav = await getOne(
    `INSERT INTO users (full_name, email, mobile, password_hash, role, ward_id, civic_points)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    ["Aarav Sharma", "aarav@nagarseva.in", "9876543210", citizenPass, "citizen", wardIdByCode.get("W-02").id, 140]
  );

  const priya = await getOne(
    `INSERT INTO users (full_name, email, mobile, password_hash, role, ward_id, civic_points)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    ["Priya Nair", "priya@nagarseva.in", "9876501234", citizenPass, "citizen", wardIdByCode.get("W-01").id, 95]
  );

  const rohan = await getOne(
    `INSERT INTO users (full_name, email, mobile, password_hash, role, ward_id, civic_points)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    ["Rohan Verma", "rohan@nagarseva.in", "9811122233", citizenPass, "citizen", wardIdByCode.get("W-04").id, 110]
  );

  const officer = await getOne(
    `INSERT INTO users (full_name, email, mobile, password_hash, role, ward_id, department, civic_points)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
    ["Vikram Deshmukh", "officer@nagarseva.in", "9810004500", officerPass, "officer", wardIdByCode.get("W-01").id, "Public Works & Civic Ops", 320]
  );

  await getOne(
    `INSERT INTO users (full_name, email, mobile, password_hash, role, ward_id, department, civic_points)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
    ["Dr. Meera Iyer", "admin@nagarseva.in", "9810009900", adminPass, "admin", wardIdByCode.get("W-01").id, "Commissioner Cell", 500]
  );

  const now = Date.now();
  const hoursAgo = (h) => new Date(now - h * 3600 * 1000).toISOString();
  const hoursAhead = (h) => new Date(now + h * 3600 * 1000).toISOString();

  const sampleComplaints = [
    {
      ticket_code: "NS-2026-0001",
      user: aarav,
      wardCode: "W-02",
      title: "Burst main water pipe flooding school gate & GTB road",
      category: "Water Leakage",
      description:
        "Main pipe leakage right outside Seemapuri Govt Girls School gate causing knee-deep waterlogging and traffic hazard near GTB Public Hospital entrance.",
      address: "Gate 2, Seemapuri Main Road, Ward 02",
      lat: 28.6681,
      lng: 77.3149,
      severity_reported: "critical",
      status: "In Progress",
      corroboration_count: 5,
      created_at: hoursAgo(14),
      assigned_officer_id: officer.id,
      ledgerSteps: [
        { eventType: "SUBMITTED", fromStatus: null, toStatus: "Pending", actor: aarav, details: "Initial citizen complaint filed with GPS coordinates.", offsetHours: 14 },
        { eventType: "CORROBORATED", fromStatus: "Pending", toStatus: "Pending", actor: rohan, details: "4 nearby residents corroborated spatial cluster within 120m.", offsetHours: 11 },
        { eventType: "TRIAGE_ASSIGNED", fromStatus: "Pending", toStatus: "Assigned", actor: officer, details: "EWHPI Priority Critical — fast-tracked to Water Supply & Jal Board emergency crew.", offsetHours: 9 },
        { eventType: "WORK_STARTED", fromStatus: "Assigned", toStatus: "In Progress", actor: officer, details: "Valve isolation and pipe collar replacement crew arrived on site.", offsetHours: 3 },
      ],
    },
    {
      ticket_code: "NS-2026-0002",
      user: rohan,
      wardCode: "W-04",
      title: "Sparking overhead cable & broken streetlight near health center",
      category: "Power & Safety",
      description:
        "Exposed live wire sparking after light rain next to Sangam Primary Health Center entry lane; entire stretch dark at night.",
      address: "Block C Lane 4, Sangam Vihar",
      lat: 28.5051,
      lng: 77.2395,
      severity_reported: "critical",
      status: "Pending",
      corroboration_count: 3,
      created_at: hoursAgo(6),
      assigned_officer_id: null,
      ledgerSteps: [
        { eventType: "SUBMITTED", fromStatus: null, toStatus: "Pending", actor: rohan, details: "High-risk electrical hazard reported outside Primary Health Center.", offsetHours: 6 },
      ],
    },
    {
      ticket_code: "NS-2026-0003",
      user: priya,
      wardCode: "W-01",
      title: "Faded pedestrian zebra crossing & small kerb chip",
      category: "Potholes",
      description:
        "Minor surface asphalt wear near Connaught outer circle footpath kerb.",
      address: "Block B Outer Circle, Indiranagar Central",
      lat: 28.6319,
      lng: 77.2165,
      severity_reported: "low",
      status: "Pending",
      corroboration_count: 1,
      created_at: hoursAgo(26),
      assigned_officer_id: null,
      ledgerSteps: [
        { eventType: "SUBMITTED", fromStatus: null, toStatus: "Pending", actor: priya, details: "Filed cosmetic road wear report in Central Ward.", offsetHours: 26 },
      ],
    },
    {
      ticket_code: "NS-2026-0004",
      user: rohan,
      wardCode: "W-06",
      title: "Blocked stormwater drain overflowing near Okhla ESI Hospital",
      category: "Drainage",
      description:
        "Silt and plastic debris blocking trunk storm drain causing sewage backflow outside Okhla ESI Hospital emergency ramp.",
      address: "ESI Hospital Link Road, Okhla Phase II",
      lat: 28.5458,
      lng: 77.2738,
      severity_reported: "high",
      status: "Assigned",
      corroboration_count: 4,
      created_at: hoursAgo(18),
      assigned_officer_id: officer.id,
      ledgerSteps: [
        { eventType: "SUBMITTED", fromStatus: null, toStatus: "Pending", actor: rohan, details: "Drainage blockage reported near Okhla ESI Hospital.", offsetHours: 18 },
        { eventType: "TRIAGE_ASSIGNED", fromStatus: "Pending", toStatus: "Assigned", actor: officer, details: "Jetting suction unit dispatched for priority desilting.", offsetHours: 7 },
      ],
    },
    {
      ticket_code: "NS-2026-0005",
      user: aarav,
      wardCode: "W-08",
      title: "Deep crater pothole on hospital ambulance approach road",
      category: "Potholes",
      description:
        "2-foot deep water-filled pothole slowing ambulances approaching Babu Jagjivan Ram Hospital.",
      address: "Jahangirpuri Main Block A Road",
      lat: 28.7257,
      lng: 77.1639,
      severity_reported: "high",
      status: "Pending",
      corroboration_count: 2,
      created_at: hoursAgo(10),
      assigned_officer_id: null,
      ledgerSteps: [
        { eventType: "SUBMITTED", fromStatus: null, toStatus: "Pending", actor: aarav, details: "Reported dangerous pothole on ambulance corridor.", offsetHours: 10 },
      ],
    },
    {
      ticket_code: "NS-2026-0006",
      user: priya,
      wardCode: "W-05",
      title: "Overflowing garbage compactor bin near school bus stop",
      category: "Garbage",
      description:
        "Uncollected municipal waste spilling onto footpath beside Rajouri Community School bus bay.",
      address: "Main Market Road, Rajouri",
      lat: 28.6428,
      lng: 77.123,
      severity_reported: "medium",
      status: "Resolved",
      corroboration_count: 3,
      created_at: hoursAgo(38),
      assigned_officer_id: officer.id,
      resolution_notes: "Compactor cleared, bin sanitized with lime wash, and morning pickup frequency doubled.",
      resolved_at: hoursAgo(4),
      ledgerSteps: [
        { eventType: "SUBMITTED", fromStatus: null, toStatus: "Pending", actor: priya, details: "Garbage overflow near school bus stop reported.", offsetHours: 38 },
        { eventType: "TRIAGE_ASSIGNED", fromStatus: "Pending", toStatus: "Assigned", actor: officer, details: "Assigned to Solid Waste morning tipper route.", offsetHours: 24 },
        { eventType: "RESOLVED", fromStatus: "Assigned", toStatus: "Resolved", actor: officer, details: "Waste cleared and area sanitized; awaiting citizen closure confirmation.", offsetHours: 4 },
      ],
    },
    {
      ticket_code: "NS-2026-0007",
      user: aarav,
      wardCode: "W-03",
      title: "5 consecutive LED streetlights out near North Substation",
      category: "Streetlights",
      description:
        "Feeder line trip left 250m stretch dark along the 66kV substation boundary wall.",
      address: "Substation Road, Civil Lines",
      lat: 28.6801,
      lng: 77.225,
      severity_reported: "medium",
      status: "Citizen Verified",
      corroboration_count: 2,
      created_at: hoursAgo(52),
      assigned_officer_id: officer.id,
      resolution_notes: "Replaced faulty feeder contactor relay and restored all 5 LED poles.",
      resolved_at: hoursAgo(12),
      citizen_rating: 5,
      citizen_feedback: "All 5 lights working brightly since last night. Great response!",
      citizen_verified_at: hoursAgo(5),
      ledgerSteps: [
        { eventType: "SUBMITTED", fromStatus: null, toStatus: "Pending", actor: aarav, details: "Streetlight outage logged.", offsetHours: 52 },
        { eventType: "TRIAGE_ASSIGNED", fromStatus: "Pending", toStatus: "Assigned", actor: officer, details: "Electrical ladder van assigned.", offsetHours: 30 },
        { eventType: "RESOLVED", fromStatus: "Assigned", toStatus: "Resolved", actor: officer, details: "Feeder relay replaced and tested at 230V.", offsetHours: 12 },
        { eventType: "CITIZEN_VERIFIED", fromStatus: "Resolved", toStatus: "Citizen Verified", actor: aarav, details: "Citizen confirmed physical repair (5/5 rating).", offsetHours: 5 },
      ],
    },
    {
      ticket_code: "NS-2026-0008",
      user: priya,
      wardCode: "W-07",
      title: "Broken park bench & stray litter near metro exit",
      category: "Garbage",
      description:
        "Weekend litter accumulation around park corner 150m from Model Town Metro.",
      address: "Gate 3 Park Edge, Model Town",
      lat: 28.7024,
      lng: 77.1858,
      severity_reported: "low",
      status: "Pending",
      corroboration_count: 1,
      created_at: hoursAgo(22),
      assigned_officer_id: null,
      ledgerSteps: [
        { eventType: "SUBMITTED", fromStatus: null, toStatus: "Pending", actor: priya, details: "Park litter report filed.", offsetHours: 22 },
      ],
    },
  ];

  for (const item of sampleComplaints) {
    const ward = wardIdByCode.get(item.wardCode);
    const ewhpi = calculateEWHPI({
      category: item.category,
      title: item.title,
      description: item.description,
      severityReported: item.severity_reported,
      corroborationCount: item.corroboration_count,
      createdAt: item.created_at,
      ward,
      pois: allPois,
      lat: item.lat,
      lng: item.lng,
    });

    const dept = DEPARTMENT_BY_CATEGORY[item.category] || "General Civic Cell";
    const inserted = await getOne(
      `INSERT INTO complaints
        (ticket_code, user_id, ward_id, title, category, description, address, lat, lng,
         severity_reported, status, assigned_department, assigned_officer_id, sla_deadline,
         corroboration_count, priority_score, priority_breakdown, resolution_notes, resolved_at,
         citizen_rating, citizen_feedback, citizen_verified_at, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24)
       RETURNING *`,
      [
        item.ticket_code,
        item.user.id,
        ward.id,
        item.title,
        item.category,
        item.description,
        item.address,
        item.lat,
        item.lng,
        item.severity_reported,
        item.status,
        dept,
        item.assigned_officer_id,
        hoursAhead(ward.sla_target_hours - 12),
        item.corroboration_count,
        ewhpi.priorityScore,
        JSON.stringify(ewhpi),
        item.resolution_notes || null,
        item.resolved_at || null,
        item.citizen_rating || null,
        item.citizen_feedback || null,
        item.citizen_verified_at || null,
        item.created_at,
        item.created_at,
      ]
    );

    for (const step of item.ledgerSteps) {
      await appendLedgerEntry({
        complaintId: inserted.id,
        eventType: step.eventType,
        fromStatus: step.fromStatus,
        toStatus: step.toStatus,
        actorId: step.actor.id,
        actorName: step.actor.full_name,
        actorRole: step.actor.role,
        details: step.details,
        createdAt: hoursAgo(step.offsetHours),
      });
    }
  }

  console.log("[Seed] Seeded 8 wards, 12 POIs, 5 users, and 8 hash-chained complaints.");
}
