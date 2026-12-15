import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Shield,
  CheckCircle2,
  AlertCircle,
  Search,
  Upload,
  ArrowRight,
  Lock,
} from "lucide-react";
import { useAuth } from "../context/authStore";
import { apiRequest } from "../lib/api";
import { EwhpiBreakdownCard, PriorityBadge } from "../components/PriorityBadge";

const TRANSITION_OPTIONS = ["Verified", "Assigned", "In Progress", "Resolved"];

function OfficerConsole() {
  const { user, loading: authLoading } = useAuth();
  const [complaints, setComplaints] = useState([]);
  const [loading, setLoading] = useState(true);
  const [sort, setSort] = useState("ewhpi");
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");

  const [selected, setSelected] = useState(null);
  const [nextStatus, setNextStatus] = useState("Assigned");
  const [notes, setNotes] = useState("");
  const [resolutionPhoto, setResolutionPhoto] = useState(null);
  const [saving, setSaving] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState("");
  const [feedbackErr, setFeedbackErr] = useState("");

  const loadQueue = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ sort });
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (search.trim()) params.set("search", search.trim());
      const res = await apiRequest(`/complaints?${params.toString()}`);
      setComplaints(res.complaints || []);
      if (res.complaints?.length) {
        setSelected((prev) =>
          prev
            ? res.complaints.find((item) => item.id === prev.id) || res.complaints[0]
            : res.complaints[0]
        );
      } else {
        setSelected(null);
      }
    } finally {
      setLoading(false);
    }
  }, [sort, statusFilter, search]);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({ sort });
    if (statusFilter !== "all") params.set("status", statusFilter);
    if (search.trim()) params.set("search", search.trim());
    apiRequest(`/complaints?${params.toString()}`)
      .then((res) => {
        if (!active) return;
        setComplaints(res.complaints || []);
        if (res.complaints?.length) {
          setSelected((prev) =>
            prev
              ? res.complaints.find((item) => item.id === prev.id) || res.complaints[0]
              : res.complaints[0]
          );
        } else {
          setSelected(null);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [sort, statusFilter, search]);

  const isOfficer = user && (user.role === "officer" || user.role === "admin");

  if (authLoading) {
    return (
      <section className="section">
        <p>Loading Municipal Officer Console...</p>
      </section>
    );
  }

  if (!isOfficer) {
    return (
      <section className="section">
        <div className="auth-gate-banner">
          <div>
            <h2>Municipal Officer Authorization Required</h2>
            <p>
              Sign in with an Officer or Commissioner Admin account (or click &ldquo;Demo
              Municipal Officer&rdquo; on the Login page) to manage the triage queue.
            </p>
          </div>
          <Link to="/login" state={{ from: "/officer-console" }} className="btn btn-primary">
            Sign In as Officer <ArrowRight size={16} />
          </Link>
        </div>
      </section>
    );
  }

  const handleUpdateStatus = async (e) => {
    e.preventDefault();
    if (!selected) return;
    setSaving(true);
    setFeedbackErr("");
    setFeedbackMsg("");
    try {
      const payload = new FormData();
      payload.append("status", nextStatus);
      payload.append("notes", notes);
      if (resolutionPhoto) payload.append("resolution_photo", resolutionPhoto);

      const res = await apiRequest(`/complaints/${selected.id}/status`, {
        method: "PATCH",
        body: payload,
      });
      setFeedbackMsg(`${res.message} Appended new SHA-256 block to Civic Ledger.`);
      setNotes("");
      setResolutionPhoto(null);
      await loadQueue();
    } catch (err) {
      setFeedbackErr(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="officer-page section">
      <div className="dashboard-heading">
        <div>
          <span className="eyebrow">
            <Shield size={13} /> MUNICIPAL OPERATIONS · {user.department || "CIVIC OPS"}
          </span>
          <h1>Officer EWHPI Triage Console</h1>
          <p>
            Work queue ordered by Equity-Weighted Hazard Priority Index. Every action
            creates a verifiable SHA-256 ledger block.
          </p>
        </div>

        <Link to="/civic-pulse" className="btn btn-outline">
          View City Pulse Map
        </Link>
      </div>

      <div className="officer-toolbar">
        <div className="input-group officer-search">
          <Search size={17} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search ticket ID, title, or address..."
          />
        </div>

        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="all">All Statuses</option>
          <option value="Pending">Pending</option>
          <option value="Reopened">Reopened (Disputed)</option>
          <option value="Verified">Verified</option>
          <option value="Assigned">Assigned</option>
          <option value="In Progress">In Progress</option>
          <option value="Resolved">Resolved</option>
          <option value="Citizen Verified">Citizen Verified</option>
        </select>

        <select value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="ewhpi">Sort: EWHPI Priority (Recommended)</option>
          <option value="fifo">Sort: FIFO Arrival Order</option>
          <option value="newest">Sort: Newest First</option>
        </select>
      </div>

      <div className="officer-grid">
        <div className="officer-queue-list">
          {loading ? (
            <p className="panel-loading">Loading prioritized queue...</p>
          ) : complaints.length === 0 ? (
            <p className="panel-loading">No complaints match your filters.</p>
          ) : (
            complaints.map((c) => (
              <button
                type="button"
                key={c.id}
                className={`queue-item-card ${
                  selected?.id === c.id ? "queue-item-selected" : ""
                }`}
                onClick={() => {
                  setSelected(c);
                  setFeedbackMsg("");
                  setFeedbackErr("");
                }}
              >
                <div className="queue-item-top">
                  <span className="ticket-code-pill">{c.ticket_code}</span>
                  <PriorityBadge score={c.priority_score} />
                </div>
                <h4>{c.title}</h4>
                <div className="queue-item-meta">
                  <span
                    className={`status-pill status-${c.status
                      .toLowerCase()
                      .replace(/\s+/g, "-")}`}
                  >
                    {c.status}
                  </span>
                  <span>
                    {c.ward_name} · {c.corroboration_count} witnesses
                  </span>
                  {c.rank_delta > 0 && (
                    <span className="delta-pill delta-up">▲ +{c.rank_delta}</span>
                  )}
                </div>
              </button>
            ))
          )}
        </div>

        <div className="officer-detail-pane">
          {selected ? (
            <>
              <div className="detail-panel">
                <div className="detail-top-row">
                  <div>
                    <span className="ticket-code-pill">{selected.ticket_code}</span>
                    <span
                      className={`status-pill status-${selected.status
                        .toLowerCase()
                        .replace(/\s+/g, "-")}`}
                    >
                      {selected.status}
                    </span>
                  </div>
                  <Link
                    to={`/track-complaint?ticket=${encodeURIComponent(
                      selected.ticket_code
                    )}`}
                    className="btn btn-outline btn-sm"
                  >
                    View Full Ledger <ArrowRight size={14} />
                  </Link>
                </div>

                <h2>{selected.title}</h2>
                <p className="detail-desc">{selected.description}</p>
                <p className="inspector-meta">
                  {selected.ward_code} {selected.ward_name} · {selected.address} · Wing:{" "}
                  <strong>{selected.assigned_department}</strong>
                </p>

                {feedbackMsg && (
                  <div className="alert-banner alert-success">
                    <CheckCircle2 size={16} />
                    <span>{feedbackMsg}</span>
                  </div>
                )}
                {feedbackErr && (
                  <div className="alert-banner alert-error">
                    <AlertCircle size={16} />
                    <span>{feedbackErr}</span>
                  </div>
                )}

                <form className="officer-action-form" onSubmit={handleUpdateStatus}>
                  <h3>
                    <Lock size={16} /> Append Field Dispatch / Resolution Block
                  </h3>
                  <div className="two-col-fields">
                    <div>
                      <label>New Status</label>
                      <select
                        value={nextStatus}
                        onChange={(e) => setNextStatus(e.target.value)}
                      >
                        {TRANSITION_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label>Resolution Proof Photo (Optional)</label>
                      <label className="file-upload-btn">
                        <Upload size={15} />{" "}
                        {resolutionPhoto ? resolutionPhoto.name : "Attach After-Photo"}
                        <input
                          type="file"
                          accept="image/*"
                          hidden
                          onChange={(e) =>
                            setResolutionPhoto(e.target.files?.[0] || null)
                          }
                        />
                      </label>
                    </div>
                  </div>

                  <label>Dispatch / Resolution Notes</label>
                  <textarea
                    rows="3"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Document crew assignment, repair details, or inspection findings..."
                    required
                  />

                  <button className="btn btn-primary" type="submit" disabled={saving}>
                    {saving
                      ? "Hashing & Saving..."
                      : `Update Status to "${nextStatus}"`}
                  </button>
                </form>
              </div>

              <EwhpiBreakdownCard
                breakdownData={selected.priority_breakdown}
                score={selected.priority_score}
              />
            </>
          ) : (
            <div className="detail-panel">
              <p>Select a complaint from the queue to inspect and dispatch.</p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

export default OfficerConsole;
