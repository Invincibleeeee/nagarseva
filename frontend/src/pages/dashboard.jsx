import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ClipboardList,
  Clock,
  CheckCircle,
  AlertCircle,
  PlusCircle,
  Award,
  KeyRound,
  ArrowRight,
  MapPin,
  Shield,
  UserCheck,
  XCircle,
  Activity,
  Search,
  CheckCircle2,
  X,
} from "lucide-react";
import { useAuth } from "../context/authStore";
import { apiRequest } from "../lib/api";
import { PriorityBadge } from "../components/PriorityBadge";

function Dashboard() {
  const { user, loading: authLoading, login } = useAuth();
  const navigate = useNavigate();

  const [complaints, setComplaints] = useState([]);
  const [stats, setStats] = useState({ total: 0, pending: 0, inProgress: 0, resolved: 0 });
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [demoBusy, setDemoBusy] = useState(false);
  const [bannerMsg, setBannerMsg] = useState("");
  const [bannerErr, setBannerErr] = useState("");

  // Change password modal
  const [pwdModal, setPwdModal] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [pwdMsg, setPwdMsg] = useState("");
  const [pwdErr, setPwdErr] = useState("");
  const [pwdBusy, setPwdBusy] = useState(false);

  // Cancel complaint confirmation modal
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelBusy, setCancelBusy] = useState(false);

  useEffect(() => {
    if (!user) return undefined;
    let active = true;
    Promise.resolve().then(() => {
      if (active) setLoading(true);
    });
    apiRequest("/complaints/mine")
      .then((res) => {
        if (!active) return;
        setComplaints(res.complaints || []);
        setStats(res.stats || { total: 0, pending: 0, inProgress: 0, resolved: 0 });
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user]);

  const reloadMine = async () => {
    const res = await apiRequest("/complaints/mine");
    setComplaints(res.complaints || []);
    setStats(res.stats || { total: 0, pending: 0, inProgress: 0, resolved: 0 });
  };

  const handleQuickDemo = async (email, password, destination) => {
    setDemoBusy(true);
    try {
      await login(email, password);
      if (destination) navigate(destination);
    } finally {
      setDemoBusy(false);
    }
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    setPwdErr("");
    setPwdMsg("");
    setPwdBusy(true);
    try {
      const res = await apiRequest("/auth/change-password", {
        method: "POST",
        body: JSON.stringify({
          current_password: currentPassword,
          new_password: newPassword,
        }),
      });
      setPwdMsg(res.message);
      setCurrentPassword("");
      setNewPassword("");
      setTimeout(() => setPwdModal(false), 1100);
    } catch (err) {
      setPwdErr(err.message);
    } finally {
      setPwdBusy(false);
    }
  };

  const handleConfirmCancel = async (e) => {
    e.preventDefault();
    if (!cancelTarget) return;
    setCancelBusy(true);
    setBannerErr("");
    setBannerMsg("");
    try {
      const res = await apiRequest(`/complaints/${cancelTarget.id}/cancel`, {
        method: "PATCH",
        body: JSON.stringify({
          reason: cancelReason.trim() || "Cancelled by citizen from dashboard.",
        }),
      });
      setBannerMsg(res.message);
      setCancelTarget(null);
      setCancelReason("");
      await reloadMine();
    } catch (err) {
      setBannerErr(err.message);
    } finally {
      setCancelBusy(false);
    }
  };

  if (authLoading) {
    return (
      <section className="dashboard section">
        <div className="container-inner">
          <p>Loading your dashboard...</p>
        </div>
      </section>
    );
  }

  if (!user) {
    return (
      <section className="dashboard section">
        <div className="container-inner">
          <div className="dash-guest-card">
            <span className="eyebrow">CITIZEN &amp; OFFICER WORKSPACE</span>
            <h1>Welcome to Your NagarSeva Dashboard</h1>
            <p>
              Sign in with your account or launch a 1-click demo session right here to
              view tickets, file issues, and verify SHA-256 resolutions.
            </p>

            <div className="dash-guest-actions">
              <button
                type="button"
                className="btn btn-primary"
                disabled={demoBusy}
                onClick={() => handleQuickDemo("aarav@nagarseva.in", "Citizen@123")}
              >
                <UserCheck size={17} /> 1-Click Demo Citizen
              </button>

              <button
                type="button"
                className="btn btn-outline"
                disabled={demoBusy}
                onClick={() =>
                  handleQuickDemo("officer@nagarseva.in", "Officer@123", "/officer-console")
                }
              >
                <Shield size={17} /> 1-Click Demo Officer
              </button>

              <Link to="/login" className="btn btn-ghost">
                Manual Login / Sign Up <ArrowRight size={16} />
              </Link>
            </div>
          </div>
        </div>
      </section>
    );
  }

  const statCards = [
    { title: "Total Tickets", value: stats.total, icon: ClipboardList },
    { title: "Pending Review", value: stats.pending, icon: Clock },
    { title: "In Progress", value: stats.inProgress, icon: AlertCircle },
    { title: "Resolved", value: stats.resolved, icon: CheckCircle },
  ];

  const filtered = complaints.filter((c) => {
    const matchesTab =
      filter === "all"
        ? true
        : filter === "active"
        ? ["Pending", "Verified", "Assigned", "In Progress", "Reopened"].includes(
            c.status
          )
        : filter === "resolved"
        ? ["Resolved", "Citizen Verified"].includes(c.status)
        : c.status === "Cancelled";

    const q = searchTerm.trim().toLowerCase();
    const matchesSearch =
      !q ||
      c.ticket_code.toLowerCase().includes(q) ||
      c.title.toLowerCase().includes(q) ||
      c.address.toLowerCase().includes(q);

    return matchesTab && matchesSearch;
  });

  return (
    <section className="dashboard section">
      <div className="container-inner">
        <div className="dashboard-heading">
          <div>
            <span className="eyebrow">
              {user.role.toUpperCase()} DASHBOARD · {user.ward_code || "W-01"}{" "}
              {user.ward_name || ""}
            </span>
            <h1>Hello, {user.full_name}</h1>
            <p>Track your active reports, verify closures, or manage account security.</p>
          </div>

          <div className="dash-header-actions">
            <div className="civic-points-pill">
              <Award size={18} />
              <div>
                <strong>{user.civic_points ?? 0}</strong>
                <small>Civic Pts</small>
              </div>
            </div>

            <Link to="/report-issue" className="btn btn-primary">
              <PlusCircle size={17} /> Report Issue
            </Link>
          </div>
        </div>

        {bannerMsg && (
          <div className="alert-banner alert-success">
            <CheckCircle2 size={16} />
            <span>{bannerMsg}</span>
          </div>
        )}
        {bannerErr && (
          <div className="alert-banner alert-error">
            <AlertCircle size={16} />
            <span>{bannerErr}</span>
          </div>
        )}

        <div className="stats-grid">
          {statCards.map((item) => {
            const Icon = item.icon;
            return (
              <div className="stat-card" key={item.title}>
                <Icon size={23} />
                <h2>{String(item.value).padStart(2, "0")}</h2>
                <p>{item.title}</p>
              </div>
            );
          })}
        </div>

        <div className="dash-two-col">
          {/* Left: Complaints List */}
          <div className="dashboard-panel dash-main-panel">
            <div className="panel-head-row">
              <h2>My Civic Complaints</h2>
              <div className="filter-pill-row">
                {[
                  { id: "all", label: "All" },
                  { id: "active", label: "Active" },
                  { id: "resolved", label: "Resolved" },
                  { id: "cancelled", label: "Cancelled" },
                ].map((tab) => (
                  <button
                    type="button"
                    key={tab.id}
                    className={`filter-pill ${
                      filter === tab.id ? "filter-pill-active" : ""
                    }`}
                    onClick={() => setFilter(tab.id)}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="input-group dash-search-bar">
              <Search size={16} />
              <input
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Filter by ticket ID, title, or street..."
              />
            </div>

            {loading ? (
              <p className="panel-loading">Loading complaints...</p>
            ) : filtered.length === 0 ? (
              <div className="empty-state">
                <MapPin size={38} />
                <h3>No Complaints in This View</h3>
                <p>Submit a new civic issue or switch filter tabs above.</p>
                <Link to="/report-issue" className="btn btn-primary btn-sm">
                  Report an Issue
                </Link>
              </div>
            ) : (
              <div className="complaint-list">
                {filtered.map((c) => (
                  <div className="complaint-row-card" key={c.id}>
                    <div className="complaint-row-main">
                      <div className="complaint-row-badges">
                        <span className="ticket-code-pill">{c.ticket_code}</span>
                        <span
                          className={`status-pill status-${c.status
                            .toLowerCase()
                            .replace(/\s+/g, "-")}`}
                        >
                          {c.status}
                        </span>
                        <PriorityBadge score={c.priority_score} />
                      </div>
                      <h3>{c.title}</h3>
                      <p className="complaint-row-meta">
                        {c.category} · {c.ward_name} · {c.corroboration_count} witness(es)
                      </p>
                    </div>

                    <div className="complaint-row-actions">
                      {c.status === "Pending" && (
                        <button
                          type="button"
                          className="btn btn-danger-soft btn-sm"
                          onClick={() => {
                            setCancelTarget(c);
                            setCancelReason("");
                          }}
                          title="Cancel this pending complaint"
                        >
                          <XCircle size={14} /> Cancel
                        </button>
                      )}
                      <Link
                        to={`/track-complaint?ticket=${encodeURIComponent(c.ticket_code)}`}
                        className="btn btn-outline btn-sm"
                      >
                        {c.status === "Resolved" ? "Verify Closure" : "Track"}{" "}
                        <ArrowRight size={14} />
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Right: Clean Profile & Quick Links Sidebar */}
          <aside className="dash-sidebar">
            <div className="dashboard-panel dash-side-card">
              <span className="eyebrow">ACCOUNT PROFILE</span>
              <h3>{user.full_name}</h3>
              <div className="profile-kv-list">
                <div>
                  <small>Email</small>
                  <strong>{user.email}</strong>
                </div>
                <div>
                  <small>Mobile</small>
                  <strong>{user.mobile}</strong>
                </div>
                <div>
                  <small>Home Ward</small>
                  <strong>
                    {user.ward_code} · {user.ward_name}
                  </strong>
                </div>
                <div>
                  <small>Role</small>
                  <strong style={{ textTransform: "capitalize" }}>{user.role}</strong>
                </div>
              </div>

              <button
                type="button"
                className="btn btn-outline full-btn"
                onClick={() => {
                  setPwdErr("");
                  setPwdMsg("");
                  setPwdModal(true);
                }}
              >
                <KeyRound size={15} /> Change Password
              </button>
            </div>

            <div className="dashboard-panel dash-side-card">
              <span className="eyebrow">QUICK NAVIGATION</span>
              <h3>Civic Shortcuts</h3>
              <div className="quick-nav-stack">
                <Link to="/civic-pulse" className="quick-nav-link">
                  <Activity size={16} /> Civic Pulse &amp; Equity Map
                  <ArrowRight size={14} />
                </Link>
                <Link to="/track-complaint" className="quick-nav-link">
                  <Search size={16} /> Verify SHA-256 Ledger
                  <ArrowRight size={14} />
                </Link>
                {(user.role === "officer" || user.role === "admin") && (
                  <Link to="/officer-console" className="quick-nav-link">
                    <Shield size={16} /> Officer Triage Queue
                    <ArrowRight size={14} />
                  </Link>
                )}
              </div>
            </div>
          </aside>
        </div>
      </div>

      {/* Change Password Modal */}
      {pwdModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-card">
            <div className="modal-head">
              <div className="modal-title-wrap">
                <KeyRound size={20} />
                <h3>Change Account Password</h3>
              </div>
              <button
                type="button"
                className="modal-close-red"
                aria-label="Close modal"
                onClick={() => setPwdModal(false)}
              >
                <X size={16} />
              </button>
            </div>

            {pwdErr && (
              <div className="alert-banner alert-error">
                <AlertCircle size={16} />
                <span>{pwdErr}</span>
              </div>
            )}
            {pwdMsg && (
              <div className="alert-banner alert-success">
                <CheckCircle2 size={16} />
                <span>{pwdMsg}</span>
              </div>
            )}

            <form onSubmit={handlePasswordChange}>
              <label>Current Password</label>
              <div className="input-group">
                <input
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Enter current password"
                  required
                />
              </div>

              <label>New Strong Password</label>
              <div className="input-group">
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="8+ chars, upper, lower, number, symbol"
                  required
                />
              </div>

              <div className="modal-btn-row">
                <button
                  type="button"
                  className="btn btn-danger-soft"
                  onClick={() => setPwdModal(false)}
                >
                  Cancel
                </button>
                <button className="btn btn-primary" type="submit" disabled={pwdBusy}>
                  {pwdBusy ? "Saving..." : "Update Password"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Cancel Complaint Confirmation Modal */}
      {cancelTarget && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-card">
            <div className="modal-head">
              <div className="modal-title-wrap" style={{ color: "#dc2626" }}>
                <XCircle size={20} />
                <h3>Cancel Complaint {cancelTarget.ticket_code}?</h3>
              </div>
              <button
                type="button"
                className="modal-close-red"
                aria-label="Close modal"
                onClick={() => setCancelTarget(null)}
              >
                <X size={16} />
              </button>
            </div>

            <p className="modal-sub">
              This will mark <strong>{cancelTarget.title}</strong> as Cancelled and append a{" "}
              <code>WITHDRAWN</code> entry to the SHA-256 ledger.
            </p>

            <form onSubmit={handleConfirmCancel}>
              <label>Reason for Cancellation (Optional)</label>
              <textarea
                rows="3"
                className="modal-textarea"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="e.g., Issue already resolved locally or filed by mistake..."
              />

              <div className="modal-btn-row">
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setCancelTarget(null)}
                >
                  Keep Ticket
                </button>
                <button
                  type="submit"
                  className="btn btn-danger"
                  disabled={cancelBusy}
                >
                  {cancelBusy ? "Cancelling..." : "Yes, Cancel Ticket"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}

export default Dashboard;
