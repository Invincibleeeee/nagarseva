import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  MapPin,
  ShieldCheck,
  Clock,
  Scale,
  GitMerge,
  Lock,
  Activity,
  Sparkles,
  Users,
  ArrowUpRight,
  CheckCircle2,
  Radar,
  ListOrdered,
  LayoutDashboard,
} from "lucide-react";
import { apiRequest } from "../lib/api";
import { PriorityBadge } from "../components/PriorityBadge";

const RESEARCH_PILLARS = [
  {
    badge: "URBAN EQUITY MODEL",
    title: "Equity-Weighted Priority (EWHPI)",
    description:
      "Corrects 311 socio-economic reporting bias using hazard cascade risk, school/hospital proximity, witness corroboration, and ward vulnerability.",
    icon: Scale,
    cta: "Compare FIFO vs. EWHPI",
    to: "/civic-pulse",
  },
  {
    badge: "SPATIAL CLUSTERING",
    title: "Haversine Duplicate Guard",
    description:
      "Detects matching active issues within 350m using GPS distance, text similarity, and image signatures—merging duplicates into +1 crowd witnesses.",
    icon: GitMerge,
    cta: "Test Duplicate Guard",
    to: "/report-issue",
  },
  {
    badge: "CRYPTOGRAPHIC AUDIT",
    title: "SHA-256 Proof-of-Resolution",
    description:
      "Every status change appends a SHA-256 hash-chained block. Closures stay provisional until citizens verify physical repair or dispute & reopen.",
    icon: Lock,
    cta: "Inspect Live Ledger",
    to: "/track-complaint?ticket=NS-2026-0001",
  },
];

function getPinColor(score, status) {
  if (status === "Citizen Verified" || status === "Resolved") return "#149b70";
  if (score >= 75) return "#dc2626";
  if (score >= 58) return "#ea580c";
  if (score >= 42) return "#2563eb";
  return "#64748b";
}

function Home() {
  const [overview, setOverview] = useState(null);
  const [ledgerAudit, setLedgerAudit] = useState(null);
  const [heroTab, setHeroTab] = useState("radar");
  const [selectedPinId, setSelectedPinId] = useState(null);
  const [feedFilter, setFeedFilter] = useState("all");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiRequest("/pulse/overview").catch(() => null),
      apiRequest("/pulse/verify-ledgers").catch(() => null),
    ])
      .then(([ov, led]) => {
        if (!active) return;
        if (ov) {
          setOverview(ov);
          if (ov.mapPins?.length) setSelectedPinId(ov.mapPins[0].id);
        }
        if (led) setLedgerAudit(led);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const summary = overview?.summary;
  const wards = useMemo(() => overview?.wards || [], [overview]);
  const pois = useMemo(() => overview?.pois || [], [overview]);
  const mapPins = useMemo(() => overview?.mapPins || [], [overview]);
  const triageQueue = useMemo(() => overview?.triageComparison || [], [overview]);

  const wardById = useMemo(() => new Map(wards.map((w) => [w.id, w])), [wards]);

  const selectedPin = useMemo(
    () => mapPins.find((p) => p.id === selectedPinId) || mapPins[0] || null,
    [mapPins, selectedPinId]
  );

  const filteredTickets = useMemo(() => {
    if (feedFilter === "critical") {
      return mapPins.filter((c) => Number(c.priority_score) >= 58).slice(0, 6);
    }
    if (feedFilter === "resolved") {
      return mapPins
        .filter((c) => ["Resolved", "Citizen Verified"].includes(c.status))
        .slice(0, 6);
    }
    if (feedFilter !== "all") {
      return mapPins.filter((c) => c.category === feedFilter).slice(0, 6);
    }
    return mapPins.slice(0, 6);
  }, [mapPins, feedFilter]);

  const categoriesPresent = useMemo(() => {
    const counts = new Map();
    for (const c of mapPins) {
      counts.set(c.category, (counts.get(c.category) || 0) + 1);
    }
    return Array.from(counts.entries());
  }, [mapPins]);

  const projectCoord = (item) => {
    const ward = wardById.get(item.ward_id);
    if (!ward) return { x: 50, y: 50 };
    const dx = (Number(item.lng) - Number(ward.center_lng)) * 750;
    const dy = (Number(ward.center_lat) - Number(item.lat)) * 750;
    return {
      x: Math.max(8, Math.min(92, ward.map_x + dx)),
      y: Math.max(9, Math.min(91, ward.map_y + dy)),
    };
  };

  return (
    <>
      {/* 1. HERO SECTION */}
      <section className="hero hero-upgraded">
        <div className="container-inner hero-inner-grid">
          <div className="hero-content">
            <div className="hero-badge-row">
              <span className="hero-live-pill">
                <span className="live-dot-pulse" /> LIVE CIVIC INTELLIGENCE
              </span>
              {ledgerAudit && (
                <span className="hero-ledger-pill">
                  <Lock size={12} /> {ledgerAudit.totalBlocks} SHA-256 Blocks Verified
                </span>
              )}
            </div>

            <h1>
              Your City, Your Voice.
              <span> Prioritized With Equity.</span>
            </h1>

            <p>
              NagarSeva replaces blind first-come complaint queues with{" "}
              <strong>Equity-Weighted Hazard Triage</strong>,{" "}
              <strong>Spatial Duplicate Clustering</strong>, and a{" "}
              <strong>SHA-256 Proof-of-Resolution Ledger</strong>.
            </p>

            <div className="hero-actions">
              <Link to="/dashboard" className="btn btn-primary btn-glow">
                <LayoutDashboard size={18} /> Open Dashboard
              </Link>

              <Link to="/civic-pulse" className="btn btn-outline">
                <Activity size={17} /> Civic Pulse Map
              </Link>

              <Link to="/report-issue" className="btn btn-ghost">
                Report Issue <ArrowRight size={16} />
              </Link>
            </div>

            <div className="hero-features">
              <span>
                <ShieldCheck size={16} /> SHA-256 Audit Chain
              </span>
              <span>
                <MapPin size={16} /> School &amp; Hospital Proximity
              </span>
              <span>
                <Clock size={16} /> Citizen Closure Verification
              </span>
            </div>
          </div>

          {/* LIVE INTERACTIVE COMMAND WIDGET */}
          <div className="hero-visual">
            <div className="command-card">
              <div className="command-card-top">
                <div className="command-title">
                  <span className="live-dot-pulse" />
                  <div>
                    <strong>City Telemetry Console</strong>
                    <small>
                      {wards.length
                        ? `${wards.length} Wards · ${pois.length} Sensitive POIs`
                        : "Connecting to database..."}
                    </small>
                  </div>
                </div>

                <div className="command-tabs">
                  <button
                    type="button"
                    className={`cmd-tab ${heroTab === "radar" ? "cmd-tab-active" : ""}`}
                    onClick={() => setHeroTab("radar")}
                  >
                    <Radar size={13} /> Radar
                  </button>
                  <button
                    type="button"
                    className={`cmd-tab ${heroTab === "queue" ? "cmd-tab-active" : ""}`}
                    onClick={() => setHeroTab("queue")}
                  >
                    <ListOrdered size={13} /> Triage
                  </button>
                </div>
              </div>

              {heroTab === "radar" ? (
                <div className="command-radar-body">
                  <div className="hero-svg-shell">
                    <svg
                      viewBox="0 0 100 100"
                      className="hero-radar-svg"
                      role="img"
                      aria-label="Live city ward hazard radar"
                    >
                      <defs>
                        <radialGradient id="radarGlow" cx="50%" cy="50%" r="50%">
                          <stop offset="0%" stopColor="rgba(20, 155, 112, 0.16)" />
                          <stop offset="100%" stopColor="rgba(16, 40, 56, 0.0)" />
                        </radialGradient>
                        <pattern
                          id="heroGrid"
                          width="10"
                          height="10"
                          patternUnits="userSpaceOnUse"
                        >
                          <path
                            d="M 10 0 L 0 0 0 10"
                            fill="none"
                            stroke="rgba(148, 198, 177, 0.22)"
                            strokeWidth="0.3"
                          />
                        </pattern>
                      </defs>

                      <rect width="100" height="100" fill="#0f2938" />
                      <rect width="100" height="100" fill="url(#heroGrid)" />
                      <circle cx="50" cy="50" r="44" fill="url(#radarGlow)" />

                      {wards.map((w) => (
                        <g key={w.id}>
                          <circle
                            cx={w.map_x}
                            cy={w.map_y}
                            r={8 + w.svi_index * 4}
                            fill={`rgba(20, 155, 112, ${0.08 + w.svi_index * 0.12})`}
                            stroke="rgba(85, 214, 165, 0.35)"
                            strokeWidth="0.3"
                          />
                          <text
                            x={w.map_x}
                            y={w.map_y + 13}
                            textAnchor="middle"
                            fontSize="2.3"
                            fill="#94b8c7"
                            fontWeight="600"
                          >
                            {w.code}
                          </text>
                        </g>
                      ))}

                      {pois.map((poi) => {
                        const pos = projectCoord(poi);
                        return (
                          <rect
                            key={`hpoi-${poi.id}`}
                            x={pos.x - 0.9}
                            y={pos.y - 0.9}
                            width="1.8"
                            height="1.8"
                            rx="0.3"
                            fill="#fbbf24"
                            opacity="0.82"
                          >
                            <title>{poi.name}</title>
                          </rect>
                        );
                      })}

                      {mapPins.map((pin) => {
                        const pos = projectCoord(pin);
                        const color = getPinColor(pin.priority_score, pin.status);
                        const isSel = selectedPin?.id === pin.id;
                        return (
                          <g
                            key={`hpin-${pin.id}`}
                            onClick={() => setSelectedPinId(pin.id)}
                            style={{ cursor: "pointer" }}
                          >
                            {isSel && (
                              <circle
                                cx={pos.x}
                                cy={pos.y}
                                r="4.2"
                                fill="none"
                                stroke="#ffffff"
                                strokeWidth="0.5"
                              />
                            )}
                            <circle
                              cx={pos.x}
                              cy={pos.y}
                              r={isSel ? "2.4" : "1.8"}
                              fill={color}
                              stroke="#ffffff"
                              strokeWidth="0.5"
                            >
                              <title>{`${pin.ticket_code}: ${pin.title}`}</title>
                            </circle>
                          </g>
                        );
                      })}
                    </svg>
                  </div>

                  {selectedPin && (
                    <Link
                      to={`/track-complaint?ticket=${encodeURIComponent(
                        selectedPin.ticket_code
                      )}`}
                      className="radar-selected-bar"
                    >
                      <div>
                        <div className="radar-sel-top">
                          <span className="ticket-code-pill">{selectedPin.ticket_code}</span>
                          <PriorityBadge score={selectedPin.priority_score} />
                        </div>
                        <strong>{selectedPin.title}</strong>
                        <small>
                          {selectedPin.ward_name} · {selectedPin.corroboration_count} witnesses
                        </small>
                      </div>
                      <ArrowUpRight size={18} />
                    </Link>
                  )}
                </div>
              ) : (
                <div className="command-queue-list">
                  {triageQueue.slice(0, 4).map((item) => (
                    <Link
                      key={item.id}
                      to={`/track-complaint?ticket=${encodeURIComponent(item.ticket_code)}`}
                      className="cmd-queue-item"
                    >
                      <div className="cmd-queue-top">
                        <span className="ticket-code-pill">
                          #{item.ewhpi_rank} · {item.ticket_code}
                        </span>
                        {item.rank_delta > 0 && (
                          <span className="delta-pill delta-up">▲ +{item.rank_delta}</span>
                        )}
                        <PriorityBadge score={item.priority_score} />
                      </div>
                      <strong>{item.title}</strong>
                      <small>
                        {item.ward_name} · {item.corroboration_count} witnesses · {item.status}
                      </small>
                    </Link>
                  ))}
                </div>
              )}

              <div className="command-telemetry-bar">
                <div>
                  <strong>{loading ? "—" : summary?.activeCount ?? 0}</strong>
                  <small>Active</small>
                </div>
                <div>
                  <strong>{loading ? "—" : summary?.duplicatesPrevented ?? 0}</strong>
                  <small>Clustered</small>
                </div>
                <div>
                  <strong>{loading ? "—" : summary?.avgPriority ?? 0}</strong>
                  <small>Mean EWHPI</small>
                </div>
                <div>
                  <strong>{loading ? "—" : summary?.resolvedCount ?? 0}</strong>
                  <small>Resolved</small>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. TELEMETRY STRIP */}
      <section className="telemetry-strip">
        <div className="container-inner telemetry-strip-inner">
          <div className="telemetry-item">
            <Activity size={18} />
            <span>
              <strong>{loading ? "..." : summary?.totalComplaints ?? 0}</strong> Total Tracked
              Issues
            </span>
          </div>
          <div className="telemetry-item">
            <GitMerge size={18} />
            <span>
              <strong>{loading ? "..." : summary?.duplicatesPrevented ?? 0}</strong>{" "}
              Duplicates Prevented
            </span>
          </div>
          <div className="telemetry-item">
            <ShieldCheck size={18} />
            <span>
              <strong>
                {ledgerAudit
                  ? `${ledgerAudit.intactCount}/${ledgerAudit.complaintsAudited}`
                  : "..."}
              </strong>{" "}
              SHA-256 Chains Intact
            </span>
          </div>
          <div className="telemetry-item">
            <Sparkles size={18} />
            <span>
              <strong>{wards.length || "..."}</strong> Equity-Indexed Wards
            </span>
          </div>
        </div>
      </section>

      {/* 3. THREE RESEARCH PILLARS */}
      <section className="section research-section">
        <div className="container-inner">
          <div className="section-heading">
            <span className="eyebrow">WHY NAGARSEVA STANDS OUT</span>
            <h2>Three Research-Backed Civic Mechanisms</h2>
            <p>
              Every priority score, spatial cluster merge, and SHA-256 block is live and
              auditable.
            </p>
          </div>

          <div className="research-grid">
            {RESEARCH_PILLARS.map((pillar) => {
              const Icon = pillar.icon;
              return (
                <div className="research-card" key={pillar.title}>
                  <div className="research-card-top">
                    <div className="service-icon">
                      <Icon size={24} />
                    </div>
                    <span className="eyebrow">{pillar.badge}</span>
                  </div>
                  <h3>{pillar.title}</h3>
                  <p>{pillar.description}</p>
                  <Link to={pillar.to} className="research-link">
                    {pillar.cta} <ArrowRight size={15} />
                  </Link>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 4. UNIFIED LIVE CIVIC FEED & CATEGORY EXPLORER */}
      <section className="section live-feed-section">
        <div className="container-inner">
          <div className="panel-head-row">
            <div>
              <span className="eyebrow">LIVE DATABASE STREAM</span>
              <h2 className="live-feed-heading">Active Issues &amp; Category Explorer</h2>
              <p className="panel-sub">
                Filter real tickets from the database or click any card to inspect its
                SHA-256 audit chain.
              </p>
            </div>

            <Link to="/report-issue" className="btn btn-primary btn-sm">
              Report New Issue <ArrowRight size={15} />
            </Link>
          </div>

          <div className="filter-pill-row home-filter-bar">
            <button
              type="button"
              className={`filter-pill ${feedFilter === "all" ? "filter-pill-active" : ""}`}
              onClick={() => setFeedFilter("all")}
            >
              All ({mapPins.length})
            </button>
            <button
              type="button"
              className={`filter-pill ${
                feedFilter === "critical" ? "filter-pill-active" : ""
              }`}
              onClick={() => setFeedFilter("critical")}
            >
              High / Critical
            </button>
            <button
              type="button"
              className={`filter-pill ${
                feedFilter === "resolved" ? "filter-pill-active" : ""
              }`}
              onClick={() => setFeedFilter("resolved")}
            >
              Resolved
            </button>
            {categoriesPresent.map(([cat, count]) => (
              <button
                type="button"
                key={cat}
                className={`filter-pill ${feedFilter === cat ? "filter-pill-active" : ""}`}
                onClick={() => setFeedFilter(cat)}
              >
                {cat} ({count})
              </button>
            ))}
          </div>

          <div className="live-ticket-grid">
            {filteredTickets.map((ticket) => (
              <Link
                key={ticket.id}
                to={`/track-complaint?ticket=${encodeURIComponent(ticket.ticket_code)}`}
                className="live-ticket-card"
              >
                <div className="live-ticket-top">
                  <span className="ticket-code-pill">{ticket.ticket_code}</span>
                  <span
                    className={`status-pill status-${ticket.status
                      .toLowerCase()
                      .replace(/\s+/g, "-")}`}
                  >
                    {ticket.status}
                  </span>
                </div>

                <h3>{ticket.title}</h3>
                <p className="live-ticket-desc">{ticket.description}</p>

                <div className="live-ticket-meta">
                  <span>
                    <MapPin size={13} /> {ticket.ward_name}
                  </span>
                  <span>
                    <Users size={13} /> {ticket.corroboration_count} witnesses
                  </span>
                </div>

                <div className="live-ticket-foot">
                  <PriorityBadge score={ticket.priority_score} />
                  <span className="inspect-link-text">
                    Verify Ledger <ArrowUpRight size={14} />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* 5. CTA */}
      <section className="cta-section">
        <div className="cta-pill">
          <CheckCircle2 size={15} /> Ready for Live Practical Demonstration
        </div>
        <h2>Open Your Dashboard or Launch 1-Click Judge Demo</h2>
        <p>
          Test Citizen reporting, duplicate corroboration, Officer triage, and SHA-256
          closure verification in seconds.
        </p>
        <div className="cta-btn-row">
          <Link to="/dashboard" className="btn btn-white">
            Open Dashboard <ArrowRight size={18} />
          </Link>
          <Link to="/civic-pulse" className="btn btn-outline-white">
            Explore Civic Pulse Map
          </Link>
        </div>
      </section>
    </>
  );
}

export default Home;
