import { useCallback, useEffect, useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import {
  Search,
  ClipboardList,
  ShieldCheck,
  AlertCircle,
  MapPin,
  Users,
  CheckCircle2,
  RotateCcw,
  Lock,
  Star,
  ThumbsUp,
} from "lucide-react";
import { useAuth } from "../context/authStore";
import { apiRequest, resolveAssetUrl } from "../lib/api";
import { EwhpiBreakdownCard, PriorityBadge } from "../components/PriorityBadge";

const SAMPLE_TICKETS = [
  "NS-2026-0001",
  "NS-2026-0002",
  "NS-2026-0006",
  "NS-2026-0007",
];

function TrackComplaint() {
  const { user, refreshUser } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTicket = searchParams.get("ticket") || "";

  const [ticketInput, setTicketInput] = useState(initialTicket);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [data, setData] = useState(null);

  const [corroborateNote, setCorroborateNote] = useState("");
  const [actionMsg, setActionMsg] = useState("");
  const [actionErr, setActionErr] = useState("");
  const [busyAction, setBusyAction] = useState(false);

  const [verifyRating, setVerifyRating] = useState(5);
  const [verifyFeedback, setVerifyFeedback] = useState("");

  const fetchTicket = useCallback(async (code) => {
    const clean = String(code || "").trim();
    if (!clean) return;
    setLoading(true);
    setError("");
    setActionMsg("");
    setActionErr("");
    try {
      const res = await apiRequest(`/complaints/track/${encodeURIComponent(clean)}`);
      setData(res);
    } catch (err) {
      setData(null);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!initialTicket) return undefined;
    let active = true;
    apiRequest(`/complaints/track/${encodeURIComponent(initialTicket.trim())}`)
      .then((res) => {
        if (active) {
          setError("");
          setData(res);
        }
      })
      .catch((err) => {
        if (active) {
          setData(null);
          setError(err.message);
        }
      });
    return () => {
      active = false;
    };
  }, [initialTicket]);

  const handleSearch = (e) => {
    e.preventDefault();
    if (!ticketInput.trim()) return;
    setSearchParams({ ticket: ticketInput.trim().toUpperCase() });
    fetchTicket(ticketInput);
  };

  const handleSampleClick = (code) => {
    setTicketInput(code);
    setSearchParams({ ticket: code });
    fetchTicket(code);
  };

  const handleCorroborate = async () => {
    if (!data?.complaint) return;
    setBusyAction(true);
    setActionErr("");
    setActionMsg("");
    try {
      const res = await apiRequest(`/complaints/${data.complaint.id}/corroborate`, {
        method: "POST",
        body: JSON.stringify({
          note: corroborateNote || "Confirmed hazard still active at this location.",
        }),
      });
      setActionMsg(res.message);
      setCorroborateNote("");
      await fetchTicket(data.complaint.ticket_code);
      await refreshUser();
    } catch (err) {
      setActionErr(err.message);
    } finally {
      setBusyAction(false);
    }
  };

  const handleVerifyResolution = async (action) => {
    if (!data?.complaint) return;
    setBusyAction(true);
    setActionErr("");
    setActionMsg("");
    try {
      const res = await apiRequest(
        `/complaints/${data.complaint.id}/verify-resolution`,
        {
          method: "POST",
          body: JSON.stringify({
            action,
            rating: verifyRating,
            feedback: verifyFeedback,
          }),
        }
      );
      setActionMsg(res.message);
      setVerifyFeedback("");
      await fetchTicket(data.complaint.ticket_code);
      await refreshUser();
    } catch (err) {
      setActionErr(err.message);
    } finally {
      setBusyAction(false);
    }
  };

  const c = data?.complaint;
  const ledger = data?.ledger;

  return (
    <section className="track-page section">
      <div className="track-search-card">
        <div className="track-search-head">
          <ClipboardList size={38} />
          <div>
            <span className="eyebrow">TAMPER-EVIDENT CIVIC TRACKER</span>
            <h1>Track &amp; Audit Any Complaint</h1>
            <p>
              Inspect live department status, EWHPI priority breakdown, and verify the
              SHA-256 hash chain.
            </p>
          </div>
        </div>

        <form className="track-form-row" onSubmit={handleSearch}>
          <input
            value={ticketInput}
            onChange={(e) => setTicketInput(e.target.value)}
            placeholder="Enter Complaint ID (e.g. NS-2026-0001)"
            required
          />
          <button className="btn btn-primary" type="submit" disabled={loading}>
            <Search size={18} /> {loading ? "Searching..." : "Track Ticket"}
          </button>
        </form>

        <div className="sample-ticket-row">
          <span>Quick Demo Tickets:</span>
          {SAMPLE_TICKETS.map((code) => (
            <button
              type="button"
              key={code}
              className={`sample-chip ${
                c?.ticket_code === code ? "sample-chip-active" : ""
              }`}
              onClick={() => handleSampleClick(code)}
            >
              {code}
            </button>
          ))}
        </div>

        {error && (
          <div className="alert-banner alert-error">
            <AlertCircle size={17} />
            <span>{error}</span>
          </div>
        )}
      </div>

      {c && (
        <div className="track-detail-grid">
          <div className="track-main-col">
            <div className="detail-panel">
              <div className="detail-top-row">
                <div>
                  <span className="ticket-code-pill">{c.ticket_code}</span>
                  <span
                    className={`status-pill status-${c.status
                      .toLowerCase()
                      .replace(/\s+/g, "-")}`}
                  >
                    {c.status}
                  </span>
                </div>
                <PriorityBadge score={c.priority_score} />
              </div>

              <h2>{c.title}</h2>
              <p className="detail-desc">{c.description}</p>

              <div className="detail-meta-grid">
                <div>
                  <small>Category &amp; Wing</small>
                  <strong>
                    {c.category} · {c.assigned_department}
                  </strong>
                </div>
                <div>
                  <small>Municipal Ward</small>
                  <strong>
                    {c.ward_code} · {c.ward_name} ({c.ward_zone})
                  </strong>
                </div>
                <div>
                  <small>Address / Coordinates</small>
                  <strong>
                    <MapPin size={14} /> {c.address} ({Number(c.lat).toFixed(4)},{" "}
                    {Number(c.lng).toFixed(4)})
                  </strong>
                </div>
                <div>
                  <small>Corroborating Witnesses</small>
                  <strong>
                    <Users size={14} /> {c.corroboration_count} citizen(s)
                  </strong>
                </div>
              </div>

              {(c.photo_url || c.resolution_photo_url) && (
                <div className="evidence-photo-grid">
                  {c.photo_url && (
                    <div className="evidence-box">
                      <small>Reported Evidence Photo</small>
                      <img src={resolveAssetUrl(c.photo_url)} alt="Reported issue" />
                    </div>
                  )}
                  {c.resolution_photo_url && (
                    <div className="evidence-box">
                      <small>Municipal Resolution Proof</small>
                      <img
                        src={resolveAssetUrl(c.resolution_photo_url)}
                        alt="Resolution proof"
                      />
                    </div>
                  )}
                </div>
              )}

              {c.resolution_notes && (
                <div className="resolution-note-box">
                  <strong>Officer Resolution Note:</strong>
                  <p>{c.resolution_notes}</p>
                </div>
              )}

              {c.citizen_feedback && (
                <div className="citizen-feedback-box">
                  <strong>
                    Citizen Verification ({c.citizen_rating ? `${c.citizen_rating}/5 ★` : "Disputed"}):
                  </strong>
                  <p>{c.citizen_feedback}</p>
                </div>
              )}

              {actionMsg && (
                <div className="alert-banner alert-success">
                  <CheckCircle2 size={16} />
                  <span>{actionMsg}</span>
                </div>
              )}
              {actionErr && (
                <div className="alert-banner alert-error">
                  <AlertCircle size={16} />
                  <span>{actionErr}</span>
                </div>
              )}

              {/* Citizen corroboration box for active complaints */}
              {["Pending", "Verified", "Assigned", "In Progress", "Reopened"].includes(
                c.status
              ) && (
                <div className="action-subpanel">
                  <h4>Witnessed This Hazard Too?</h4>
                  <p>
                    Corroborating raises EWHPI priority mathematically without creating a
                    duplicate work order.
                  </p>
                  {user ? (
                    <div className="corroborate-row">
                      <input
                        value={corroborateNote}
                        onChange={(e) => setCorroborateNote(e.target.value)}
                        placeholder="Optional observation (e.g., water still leaking this morning)"
                      />
                      <button
                        type="button"
                        className="btn btn-primary"
                        disabled={busyAction}
                        onClick={handleCorroborate}
                      >
                        <ThumbsUp size={16} /> Corroborate (+1)
                      </button>
                    </div>
                  ) : (
                    <Link to="/login" className="btn btn-outline btn-sm">
                      Sign in to Corroborate
                    </Link>
                  )}
                </div>
              )}

              {/* Citizen Proof-of-Resolution Verification Loop */}
              {c.status === "Resolved" && (
                <div className="verify-loop-box">
                  <span className="eyebrow">PROOF-OF-RESOLUTION LOOP</span>
                  <h4>Has This Issue Actually Been Fixed on the Ground?</h4>
                  <p>
                    Municipal closure remains provisional until verified. Confirm physical
                    repair or dispute &amp; reopen with automatic priority escalation.
                  </p>

                  {user ? (
                    <>
                      <div className="rating-row">
                        <span>Quality Rating:</span>
                        {[1, 2, 3, 4, 5].map((star) => (
                          <button
                            type="button"
                            key={star}
                            className={`star-btn ${verifyRating >= star ? "star-on" : ""}`}
                            onClick={() => setVerifyRating(star)}
                          >
                            <Star size={16} />
                          </button>
                        ))}
                      </div>
                      <textarea
                        rows="2"
                        value={verifyFeedback}
                        onChange={(e) => setVerifyFeedback(e.target.value)}
                        placeholder="Share verification feedback (required if disputing/reopening)..."
                      />
                      <div className="verify-btn-row">
                        <button
                          type="button"
                          className="btn btn-primary"
                          disabled={busyAction}
                          onClick={() => handleVerifyResolution("confirm")}
                        >
                          <CheckCircle2 size={16} /> Confirm Resolution (+20 pts)
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger"
                          disabled={busyAction}
                          onClick={() => handleVerifyResolution("reopen")}
                        >
                          <RotateCcw size={16} /> Dispute &amp; Reopen (+12 Priority)
                        </button>
                      </div>
                    </>
                  ) : (
                    <Link to="/login" className="btn btn-primary btn-sm">
                      Sign in to Verify or Dispute Resolution
                    </Link>
                  )}
                </div>
              )}
            </div>

            <EwhpiBreakdownCard
              breakdownData={c.priority_breakdown}
              score={c.priority_score}
            />
          </div>

          <aside className="track-ledger-col">
            <div className="ledger-panel">
              <div className="ledger-head">
                <div>
                  <span className="eyebrow">IMMUTABLE AUDIT CHAIN</span>
                  <h3>SHA-256 Civic Ledger</h3>
                </div>
                <span
                  className={`integrity-pill ${
                    ledger?.valid ? "integrity-ok" : "integrity-bad"
                  }`}
                >
                  <ShieldCheck size={15} />
                  {ledger?.valid ? "Chain Verified" : "Tamper Alert"}
                </span>
              </div>

              <p className="ledger-summary">
                {ledger?.entryCount || 0} cryptographic blocks linked from{" "}
                <code>GENESIS</code>.
              </p>

              <div className="ledger-timeline">
                {(ledger?.entries || []).map((entry, idx) => (
                  <div className="ledger-block" key={entry.id}>
                    <div className="ledger-dot" />
                    <div className="ledger-block-body">
                      <div className="ledger-block-top">
                        <strong>
                          #{idx + 1} · {entry.event_type}
                        </strong>
                        <small>{new Date(entry.created_at).toLocaleString()}</small>
                      </div>
                      <p className="ledger-actor">
                        Actor: {entry.actor_name} ({entry.actor_role})
                        {entry.to_status && ` → ${entry.to_status}`}
                      </p>
                      <p className="ledger-details">{entry.details}</p>
                      <div className="ledger-hash-meta">
                        <span>
                          <Lock size={11} /> Hash:{" "}
                          <code>{entry.entry_hash.slice(0, 18)}...</code>
                        </span>
                        <span className="hash-ok-tag">
                          {entry.verified ? "✓ SHA-256 OK" : "✗ Mismatch"}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </aside>
        </div>
      )}
    </section>
  );
}

export default TrackComplaint;
