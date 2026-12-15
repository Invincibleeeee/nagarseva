import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  Scale,
  ShieldCheck,
  GitMerge,
  ArrowUpRight,
  MapPin,
  Building,
  Hospital,
  GraduationCap,
  Zap,
  Train,
  Droplets,
  Lock,
} from "lucide-react";
import { apiRequest } from "../lib/api";
import { PriorityBadge } from "../components/PriorityBadge";

function getPinColor(score, status) {
  if (status === "Citizen Verified" || status === "Resolved") return "#149b70";
  if (score >= 75) return "#d9534f";
  if (score >= 58) return "#e67e22";
  if (score >= 42) return "#2b7de9";
  return "#64748b";
}

function getPoiIcon(type) {
  switch (type) {
    case "hospital":
      return Hospital;
    case "school":
      return GraduationCap;
    case "power_substation":
      return Zap;
    case "transit":
      return Train;
    case "drainage_node":
      return Droplets;
    default:
      return Building;
  }
}

function CivicPulse() {
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedPin, setSelectedPin] = useState(null);
  const [queueMode, setQueueMode] = useState("ewhpi");
  const [ledgerAudit, setLedgerAudit] = useState(null);
  const [auditing, setAuditing] = useState(false);

  useEffect(() => {
    apiRequest("/pulse/overview")
      .then((res) => {
        setOverview(res);
        if (res.mapPins?.length) {
          setSelectedPin(res.mapPins[0]);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const handleAuditLedgers = async () => {
    setAuditing(true);
    try {
      const res = await apiRequest("/pulse/verify-ledgers");
      setLedgerAudit(res);
    } finally {
      setAuditing(false);
    }
  };

  if (loading || !overview) {
    return (
      <section className="section">
        <p>Loading Civic Pulse spatial &amp; equity analytics...</p>
      </section>
    );
  }

  const { summary, wards, pois, mapPins, triageComparison, departmentIntegrity } = overview;

  const displayedQueue =
    queueMode === "ewhpi"
      ? triageComparison
      : [...triageComparison].sort((a, b) => a.fifo_rank - b.fifo_rank);

  // Project lat/lng offsets around ward map_x / map_y cleanly on a 0..100 SVG canvas
  const wardById = new Map(wards.map((w) => [w.id, w]));

  const projectCoord = (item) => {
    const ward = wardById.get(item.ward_id);
    if (!ward) return { x: 50, y: 50 };
    const dx = (Number(item.lng) - Number(ward.center_lng)) * 750;
    const dy = (Number(ward.center_lat) - Number(item.lat)) * 750;
    return {
      x: Math.max(7, Math.min(93, ward.map_x + dx)),
      y: Math.max(8, Math.min(92, ward.map_y + dy)),
    };
  };

  return (
    <section className="pulse-page section">
      <div className="pulse-header">
        <div>
          <span className="eyebrow">URBAN INFORMATICS &amp; TRANSPARENCY HUB</span>
          <h1>Civic Pulse &amp; Equity-Weighted Triage</h1>
          <p>
            Live spatial map of municipal wards, sensitive infrastructure, reporting-bias
            correction, and cryptographic ledger verification.
          </p>
        </div>

        <button
          type="button"
          className="btn btn-primary"
          onClick={handleAuditLedgers}
          disabled={auditing}
        >
          <Lock size={16} />{" "}
          {auditing ? "Verifying Hashes..." : "Verify City-Wide SHA-256 Ledger"}
        </button>
      </div>

      {ledgerAudit && (
        <div
          className={`audit-banner ${
            ledgerAudit.allIntact ? "audit-banner-ok" : "audit-banner-bad"
          }`}
        >
          <ShieldCheck size={22} />
          <div>
            <strong>
              {ledgerAudit.allIntact
                ? `All ${ledgerAudit.intactCount}/${ledgerAudit.complaintsAudited} Ticket Hash Chains Intact`
                : "Ledger Integrity Mismatch Detected"}
            </strong>
            <p>
              Verified {ledgerAudit.totalBlocks} immutable SHA-256 audit blocks across the
              city database with zero tampering.
            </p>
          </div>
        </div>
      )}

      <div className="stats-grid pulse-stats">
        <div className="stat-card">
          <Activity size={24} />
          <h2>{summary.activeCount}</h2>
          <p>Active Civic Hazards</p>
        </div>
        <div className="stat-card">
          <GitMerge size={24} />
          <h2>{summary.duplicatesPrevented}</h2>
          <p>Duplicates Prevented via Clustering</p>
        </div>
        <div className="stat-card">
          <Scale size={24} />
          <h2>{summary.avgPriority}</h2>
          <p>Mean Active EWHPI Score</p>
        </div>
        <div className="stat-card">
          <ShieldCheck size={24} />
          <h2>{summary.resolvedCount}</h2>
          <p>Resolved / Citizen Verified</p>
        </div>
      </div>

      <div className="pulse-map-grid">
        <div className="pulse-map-card">
          <div className="panel-head-row">
            <div>
              <span className="eyebrow">SPATIAL EQUITY OVERLAY</span>
              <h2>City Ward Vulnerability &amp; Hazard Map</h2>
            </div>
            <div className="map-legend">
              <span>
                <i style={{ background: "#d9534f" }} /> Critical (75+)
              </span>
              <span>
                <i style={{ background: "#e67e22" }} /> High (58+)
              </span>
              <span>
                <i style={{ background: "#2b7de9" }} /> Moderate
              </span>
              <span>
                <i style={{ background: "#149b70" }} /> Resolved
              </span>
            </div>
          </div>

          <div className="svg-map-shell">
            <svg viewBox="0 0 100 100" className="civic-svg-map" role="img" aria-label="Ward hazard map">
              <defs>
                <pattern id="grid" width="10" height="10" patternUnits="userSpaceOnUse">
                  <path
                    d="M 10 0 L 0 0 0 10"
                    fill="none"
                    stroke="#dcebe4"
                    strokeWidth="0.3"
                  />
                </pattern>
              </defs>
              <rect width="100" height="100" fill="#f3faf6" />
              <rect width="100" height="100" fill="url(#grid)" />

              {/* Ward vulnerability zones */}
              {wards.map((w) => {
                const radius = 11 + w.svi_index * 5;
                const fillOpacity = 0.08 + w.svi_index * 0.16;
                return (
                  <g key={w.id}>
                    <circle
                      cx={w.map_x}
                      cy={w.map_y}
                      r={radius}
                      fill={`rgba(20, 155, 112, ${fillOpacity})`}
                      stroke="#9cd3be"
                      strokeDasharray="1.2 1.2"
                      strokeWidth="0.35"
                    />
                    <text
                      x={w.map_x}
                      y={w.map_y + radius + 2.4}
                      textAnchor="middle"
                      fontSize="2.3"
                      fill="#456173"
                      fontWeight="700"
                    >
                      {w.code} · {w.name.split(" ")[0]}
                    </text>
                  </g>
                );
              })}

              {/* Sensitive POIs */}
              {pois.map((poi) => {
                const pos = projectCoord(poi);
                return (
                  <g key={`poi-${poi.id}`}>
                    <rect
                      x={pos.x - 1.1}
                      y={pos.y - 1.1}
                      width="2.2"
                      height="2.2"
                      rx="0.4"
                      fill="#16354a"
                      opacity="0.72"
                    >
                      <title>{`${poi.name} (${poi.poi_type})`}</title>
                    </rect>
                  </g>
                );
              })}

              {/* Complaint markers */}
              {mapPins.map((pin) => {
                const pos = projectCoord(pin);
                const color = getPinColor(pin.priority_score, pin.status);
                const isSelected = selectedPin?.id === pin.id;
                return (
                  <g
                    key={pin.id}
                    className="map-pin-node"
                    onClick={() => setSelectedPin(pin)}
                    style={{ cursor: "pointer" }}
                  >
                    {isSelected && (
                      <circle
                        cx={pos.x}
                        cy={pos.y}
                        r="3.8"
                        fill="none"
                        stroke={color}
                        strokeWidth="0.6"
                      />
                    )}
                    <circle
                      cx={pos.x}
                      cy={pos.y}
                      r={isSelected ? "2.4" : "1.9"}
                      fill={color}
                      stroke="#ffffff"
                      strokeWidth="0.55"
                    >
                      <title>{`${pin.ticket_code}: ${pin.title} (EWHPI ${pin.priority_score})`}</title>
                    </circle>
                  </g>
                );
              })}
            </svg>
          </div>

          <p className="map-footnote">
            Shaded rings indicate Ward Social Vulnerability Index (SVI); dark squares mark
            sensitive POIs (hospitals, schools, substations, drains); click any pin to inspect.
          </p>
        </div>

        <aside className="pulse-inspector-card">
          {selectedPin ? (
            <>
              <div className="inspector-top">
                <span className="ticket-code-pill">{selectedPin.ticket_code}</span>
                <PriorityBadge score={selectedPin.priority_score} />
              </div>
              <h3>{selectedPin.title}</h3>
              <p className="inspector-meta">
                <MapPin size={14} /> {selectedPin.ward_code} · {selectedPin.ward_name} —{" "}
                {selectedPin.address}
              </p>
              <p className="inspector-desc">{selectedPin.description}</p>

              <div className="inspector-stats">
                <div>
                  <small>Status</small>
                  <strong>{selectedPin.status}</strong>
                </div>
                <div>
                  <small>Witnesses</small>
                  <strong>{selectedPin.corroboration_count}</strong>
                </div>
                <div>
                  <small>Ward SVI</small>
                  <strong>{Number(selectedPin.svi_index).toFixed(2)}</strong>
                </div>
              </div>

              {selectedPin.priority_breakdown?.nearestPoi && (
                <div className="poi-callout">
                  {(() => {
                    const PoiIcon = getPoiIcon(
                      selectedPin.priority_breakdown.nearestPoi.poi_type
                    );
                    return <PoiIcon size={16} />;
                  })()}
                  <span>
                    Nearest Asset:{" "}
                    <strong>{selectedPin.priority_breakdown.nearestPoi.name}</strong> (
                    {selectedPin.priority_breakdown.nearestPoi.distance_meters}m)
                  </span>
                </div>
              )}

              {selectedPin.priority_breakdown?.explanation && (
                <p className="ewhpi-explanation">
                  {selectedPin.priority_breakdown.explanation}
                </p>
              )}

              <Link
                to={`/track-complaint?ticket=${encodeURIComponent(selectedPin.ticket_code)}`}
                className="btn btn-primary full-btn"
              >
                Inspect Ticket &amp; SHA-256 Ledger <ArrowUpRight size={16} />
              </Link>
            </>
          ) : (
            <p>Click a map marker to inspect its EWHPI calculation.</p>
          )}
        </aside>
      </div>

      {/* FIFO vs EWHPI Queue Simulator */}
      <div className="dashboard-panel">
        <div className="panel-head-row">
          <div>
            <span className="eyebrow">ALGORITHMIC FAIRNESS AUDIT</span>
            <h2>Triage Simulator: Naive FIFO vs. Equity-Weighted EWHPI</h2>
            <p className="panel-sub">
              Compare how traditional first-come queues rank issues versus NagarSeva&apos;s
              hazard + POI + equity model.
            </p>
          </div>
          <div className="filter-pill-row">
            <button
              type="button"
              className={`filter-pill ${queueMode === "ewhpi" ? "filter-pill-active" : ""}`}
              onClick={() => setQueueMode("ewhpi")}
            >
              Sort by EWHPI (Fairness + Risk)
            </button>
            <button
              type="button"
              className={`filter-pill ${queueMode === "fifo" ? "filter-pill-active" : ""}`}
              onClick={() => setQueueMode("fifo")}
            >
              Sort by Naive FIFO (Arrival Time)
            </button>
          </div>
        </div>

        <div className="table-scroll">
          <table className="triage-table">
            <thead>
              <tr>
                <th>{queueMode === "ewhpi" ? "EWHPI Rank" : "FIFO Rank"}</th>
                <th>Rank Shift</th>
                <th>Ticket &amp; Issue</th>
                <th>Ward (SVI / Propensity)</th>
                <th>Witnesses</th>
                <th>EWHPI Score</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {displayedQueue.map((item) => (
                <tr key={item.id}>
                  <td>
                    <strong>
                      #{queueMode === "ewhpi" ? item.ewhpi_rank : item.fifo_rank}
                    </strong>
                  </td>
                  <td>
                    {item.rank_delta > 0 ? (
                      <span className="delta-pill delta-up">
                        ▲ +{item.rank_delta} rescued
                      </span>
                    ) : item.rank_delta < 0 ? (
                      <span className="delta-pill delta-down">
                        ▼ {item.rank_delta}
                      </span>
                    ) : (
                      <span className="delta-pill">—</span>
                    )}
                  </td>
                  <td>
                    <div className="table-ticket-title">
                      <span className="ticket-code-pill">{item.ticket_code}</span>
                      <strong>{item.title}</strong>
                    </div>
                    <small>{item.category}</small>
                  </td>
                  <td>
                    <strong>{item.ward_name}</strong>
                    <small>
                      SVI {Number(item.svi_index).toFixed(2)} · Prop{" "}
                      {Number(item.reporting_propensity).toFixed(2)}
                    </small>
                  </td>
                  <td>{item.corroboration_count}</td>
                  <td>
                    <PriorityBadge score={item.priority_score} />
                  </td>
                  <td>
                    <Link
                      to={`/track-complaint?ticket=${encodeURIComponent(item.ticket_code)}`}
                      className="btn btn-outline btn-sm"
                    >
                      Inspect
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Ward Equity & Department Trust Row */}
      <div className="pulse-bottom-grid">
        <div className="dashboard-panel">
          <span className="eyebrow">REPORTING-BIAS DIAGNOSTIC</span>
          <h2>Ward Vulnerability vs. Reporting Propensity</h2>
          <div className="ward-equity-list">
            {wards.map((w) => (
              <div className="ward-equity-row" key={w.id}>
                <div className="ward-equity-title">
                  <strong>
                    {w.code} · {w.name}
                  </strong>
                  <small>
                    {w.open_reports} open · {w.resolved_reports} resolved · Gap Index{" "}
                    {w.equity_gap_score}
                  </small>
                </div>
                <div className="ward-dual-bars">
                  <div>
                    <span>SVI ({Number(w.svi_index).toFixed(2)})</span>
                    <div className="ewhpi-track">
                      <div
                        className="ewhpi-fill"
                        style={{
                          width: `${Math.round(w.svi_index * 100)}%`,
                          background: "#e67e22",
                        }}
                      />
                    </div>
                  </div>
                  <div>
                    <span>Reporting ({Number(w.reporting_propensity).toFixed(2)})</span>
                    <div className="ewhpi-track">
                      <div
                        className="ewhpi-fill"
                        style={{
                          width: `${Math.round(w.reporting_propensity * 100)}%`,
                          background: "#149b70",
                        }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="dashboard-panel">
          <span className="eyebrow">PROOF-OF-RESOLUTION SCORECARD</span>
          <h2>Department Closure Integrity</h2>
          <div className="dept-trust-list">
            {departmentIntegrity.map((d) => (
              <div className="dept-trust-row" key={d.department}>
                <div>
                  <strong>{d.department}</strong>
                  <small>
                    {d.total} total · {d.citizenVerified} citizen-verified · {d.reopened}{" "}
                    reopened
                  </small>
                </div>
                <div className="dept-trust-score">
                  <strong>{d.closureTrustPct}%</strong>
                  <small>{d.avgRating ? `${d.avgRating}/5 ★` : "Trust Index"}</small>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

export default CivicPulse;
