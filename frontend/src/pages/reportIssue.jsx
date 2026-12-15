import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  Camera,
  MapPin,
  Send,
  Navigation,
  GitMerge,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  ArrowRight,
  Lock,
} from "lucide-react";
import { useAuth } from "../context/authStore";
import { apiRequest } from "../lib/api";
import { EwhpiBreakdownCard, PriorityBadge } from "../components/PriorityBadge";

function ReportIssue() {
  const { user, refreshUser } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [wards, setWards] = useState([]);
  const [form, setForm] = useState({
    title: "",
    category: searchParams.get("category") || "",
    severity_reported: "medium",
    description: "",
    ward_id: "",
    address: "",
    lat: "",
    lng: "",
  });

  const [image, setImage] = useState(null);
  const [imagePreview, setImagePreview] = useState("");
  const [locating, setLocating] = useState(false);

  const [duplicates, setDuplicates] = useState([]);
  const [ewhpiPreview, setEwhpiPreview] = useState(null);
  const [corroboratingId, setCorroboratingId] = useState(null);
  const [corroboratedResult, setCorroboratedResult] = useState(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [createdResult, setCreatedResult] = useState(null);

  useEffect(() => {
    apiRequest("/auth/wards")
      .then((res) => {
        setWards(res.wards || []);
        if (res.wards?.length) {
          const defaultWard =
            res.wards.find((w) => Number(w.id) === Number(user?.ward_id)) || res.wards[0];
          setForm((prev) => ({
            ...prev,
            ward_id: prev.ward_id || String(defaultWard.id),
            lat: prev.lat || String(defaultWard.center_lat),
            lng: prev.lng || String(defaultWard.center_lng),
          }));
        }
      })
      .catch(() => {});
  }, [user]);

  // Live EWHPI estimate preview
  useEffect(() => {
    if (!form.category || !form.ward_id) return;
    const timer = setTimeout(() => {
      apiRequest("/complaints/estimate-priority", {
        method: "POST",
        body: JSON.stringify({
          category: form.category,
          title: form.title,
          description: form.description,
          severity_reported: form.severity_reported,
          ward_id: Number(form.ward_id),
          lat: form.lat ? Number(form.lat) : undefined,
          lng: form.lng ? Number(form.lng) : undefined,
        }),
      })
        .then((res) => setEwhpiPreview(res.ewhpi))
        .catch(() => {});
    }, 350);
    return () => clearTimeout(timer);
  }, [
    form.category,
    form.title,
    form.description,
    form.severity_reported,
    form.ward_id,
    form.lat,
    form.lng,
  ]);

  // Live spatial-temporal duplicate clustering check
  useEffect(() => {
    if (!user || !form.category || form.title.trim().length < 4) {
      return undefined;
    }
    const timer = setTimeout(() => {
      apiRequest("/complaints/check-duplicates", {
        method: "POST",
        body: JSON.stringify({
          title: form.title,
          description: form.description,
          category: form.category,
          ward_id: form.ward_id ? Number(form.ward_id) : undefined,
          lat: form.lat ? Number(form.lat) : undefined,
          lng: form.lng ? Number(form.lng) : undefined,
        }),
      })
        .then((res) => setDuplicates(res.matches || []))
        .catch(() => {});
    }, 450);
    return () => clearTimeout(timer);
  }, [user, form.category, form.title, form.description, form.ward_id, form.lat, form.lng]);

  const visibleDuplicates =
    user && form.category && form.title.trim().length >= 4 ? duplicates : [];

  const handleChange = (e) => {
    const { name, value } = e.target;
    if (name === "ward_id") {
      const selected = wards.find((w) => String(w.id) === String(value));
      setForm((prev) => ({
        ...prev,
        ward_id: value,
        lat: selected ? String(selected.center_lat) : prev.lat,
        lng: selected ? String(selected.center_lng) : prev.lng,
      }));
      return;
    }
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleUseGps = () => {
    if (!navigator.geolocation) {
      setError("Geolocation is not supported by your browser.");
      return;
    }
    setLocating(true);
    setError("");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setForm((prev) => ({
          ...prev,
          lat: pos.coords.latitude.toFixed(5),
          lng: pos.coords.longitude.toFixed(5),
        }));
        setLocating(false);
      },
      () => {
        setError("Could not read browser GPS permission. Coordinates remain set to ward center.");
        setLocating(false);
      },
      { timeout: 6000 }
    );
  };

  const handlePhotoChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) {
      setImage(null);
      setImagePreview("");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("Please select an image smaller than 5 MB.");
      return;
    }
    setImage(file);
    setImagePreview(URL.createObjectURL(file));
  };

  const handleCorroborateExisting = async (dup) => {
    setCorroboratingId(dup.id);
    setError("");
    try {
      const res = await apiRequest(`/complaints/${dup.id}/corroborate`, {
        method: "POST",
        body: JSON.stringify({
          note: form.description || `Confirmed "${form.title}" at ${form.address || dup.address}`,
          lat: form.lat ? Number(form.lat) : undefined,
          lng: form.lng ? Number(form.lng) : undefined,
        }),
      });
      setCorroboratedResult(res);
      await refreshUser();
    } catch (err) {
      setError(err.message);
    } finally {
      setCorroboratingId(null);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const payload = new FormData();
      payload.append("title", form.title);
      payload.append("category", form.category);
      payload.append("severity_reported", form.severity_reported);
      payload.append("description", form.description);
      payload.append("ward_id", form.ward_id);
      payload.append("address", form.address);
      if (form.lat) payload.append("lat", form.lat);
      if (form.lng) payload.append("lng", form.lng);
      if (image) payload.append("photo", image);

      const res = await apiRequest("/complaints", {
        method: "POST",
        body: payload,
      });
      setCreatedResult(res);
      await refreshUser();
    } catch (err) {
      setError(err.message || "Failed to submit complaint.");
    } finally {
      setSubmitting(false);
    }
  };

  if (createdResult) {
    const c = createdResult.complaint;
    return (
      <section className="report-section section">
        <div className="receipt-card">
          <div className="receipt-badge">
            <CheckCircle2 size={36} />
          </div>
          <span className="eyebrow">CIVIC LEDGER RECORDED · +15 CIVIC POINTS</span>
          <h2>Complaint Submitted Successfully</h2>
          <p className="receipt-ticket">
            Ticket ID: <strong>{c.ticket_code}</strong>
          </p>
          <p className="receipt-sub">
            Auto-routed to <strong>{c.assigned_department}</strong> in{" "}
            <strong>{c.ward_name}</strong>
          </p>

          <EwhpiBreakdownCard breakdownData={c.priority_breakdown} score={c.priority_score} />

          {createdResult.ledgerEntry && (
            <div className="hash-receipt-box">
              <Lock size={15} />
              <div>
                <small>SHA-256 Genesis Block Hash</small>
                <code>{createdResult.ledgerEntry.entry_hash}</code>
              </div>
            </div>
          )}

          <div className="receipt-actions">
            <Link
              to={`/track-complaint?ticket=${encodeURIComponent(c.ticket_code)}`}
              className="btn btn-primary"
            >
              Track &amp; Verify Ledger <ArrowRight size={17} />
            </Link>
            <Link to="/dashboard" className="btn btn-outline">
              Go to My Dashboard
            </Link>
          </div>
        </div>
      </section>
    );
  }

  if (corroboratedResult) {
    const c = corroboratedResult.complaint;
    return (
      <section className="report-section section">
        <div className="receipt-card">
          <div className="receipt-badge">
            <GitMerge size={36} />
          </div>
          <span className="eyebrow">DUPLICATE PREVENTED · +10 CIVIC POINTS</span>
          <h2>Cluster Corroborated!</h2>
          <p className="receipt-sub">{corroboratedResult.message}</p>
          <p className="receipt-ticket">
            Merged into Ticket <strong>{c.ticket_code}</strong> · Witnesses:{" "}
            <strong>{c.corroboration_count}</strong>
          </p>
          <div className="receipt-actions">
            <Link
              to={`/track-complaint?ticket=${encodeURIComponent(c.ticket_code)}`}
              className="btn btn-primary"
            >
              View Clustered Ticket <ArrowRight size={17} />
            </Link>
            <Link to="/civic-pulse" className="btn btn-outline">
              View on Civic Pulse Map
            </Link>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="report-section section">
      <div className="section-heading">
        <span className="eyebrow">SPATIAL CLUSTERING &amp; EQUITY TRIAGE</span>
        <h1>Report a Civic Issue</h1>
        <p>
          NagarSeva checks nearby active clusters in real time and calculates an explainable
          EWHPI priority score.
        </p>
      </div>

      {!user && (
        <div className="auth-gate-banner">
          <div>
            <strong>Sign in required to file or corroborate a complaint</strong>
            <p>
              Use your Citizen account or try the 1-click Demo Citizen login to submit reports
              and earn Civic Points.
            </p>
          </div>
          <Link to="/login" state={{ from: "/report-issue" }} className="btn btn-primary">
            Sign In / Demo Login <ArrowRight size={16} />
          </Link>
        </div>
      )}

      <div className="report-layout">
        <form className="report-card" onSubmit={handleSubmit}>
          {error && (
            <div className="alert-banner alert-error">
              <AlertCircle size={17} />
              <span>{error}</span>
            </div>
          )}

          <label htmlFor="rep-title">Issue Title</label>
          <input
            id="rep-title"
            name="title"
            value={form.title}
            onChange={handleChange}
            placeholder="e.g. Burst main water pipe outside school gate"
            required
          />

          <div className="two-col-fields">
            <div>
              <label htmlFor="rep-cat">Issue Category</label>
              <select
                id="rep-cat"
                name="category"
                value={form.category}
                onChange={handleChange}
                required
              >
                <option value="">Select category</option>
                <option value="Potholes">Road &amp; Potholes</option>
                <option value="Garbage">Garbage Management</option>
                <option value="Streetlights">Streetlight Issues</option>
                <option value="Water Leakage">Water Leakage</option>
                <option value="Drainage">Stormwater &amp; Drainage</option>
                <option value="Power & Safety">Power &amp; Live Wire Safety</option>
                <option value="Other">Other Civic Issues</option>
              </select>
            </div>

            <div>
              <label htmlFor="rep-sev">Observed Severity</label>
              <select
                id="rep-sev"
                name="severity_reported"
                value={form.severity_reported}
                onChange={handleChange}
              >
                <option value="low">Low (Cosmetic / Minor)</option>
                <option value="medium">Medium (Disruptive)</option>
                <option value="high">High (Safety / Traffic Risk)</option>
                <option value="critical">Critical (Immediate Hazard)</option>
              </select>
            </div>
          </div>

          <label htmlFor="rep-desc">Problem Description</label>
          <textarea
            id="rep-desc"
            name="description"
            value={form.description}
            onChange={handleChange}
            placeholder="Describe severity, nearby landmarks (e.g., school, hospital, transformer), and impact..."
            rows="4"
            required
          />

          <div className="two-col-fields">
            <div>
              <label htmlFor="rep-ward">Municipal Ward</label>
              <select
                id="rep-ward"
                name="ward_id"
                value={form.ward_id}
                onChange={handleChange}
                required
              >
                {wards.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.code} · {w.name} ({w.zone})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label>GPS Coordinates</label>
              <div className="gps-row">
                <input
                  name="lat"
                  value={form.lat}
                  onChange={handleChange}
                  placeholder="Lat"
                  aria-label="Latitude"
                />
                <input
                  name="lng"
                  value={form.lng}
                  onChange={handleChange}
                  placeholder="Lng"
                  aria-label="Longitude"
                />
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={handleUseGps}
                  disabled={locating}
                  title="Capture GPS coordinates"
                >
                  <Navigation size={15} /> {locating ? "..." : "GPS"}
                </button>
              </div>
            </div>
          </div>

          <label htmlFor="rep-addr">Street Address / Landmark</label>
          <div className="input-group">
            <MapPin size={18} />
            <input
              id="rep-addr"
              name="address"
              value={form.address}
              onChange={handleChange}
              placeholder="Enter street address or nearest landmark"
              required
            />
          </div>

          <label>Upload Issue Photo (Optional · Max 5MB)</label>
          <div className="upload-area">
            <Camera size={28} />
            <p>Upload visual evidence (hashed for duplicate detection)</p>
            <input type="file" accept="image/*" onChange={handlePhotoChange} />
            {imagePreview && (
              <div className="upload-preview-wrap">
                <img src={imagePreview} alt="Complaint preview" className="upload-preview-img" />
                <small>{image?.name}</small>
              </div>
            )}
          </div>

          <div className="form-action-row">
            <button
              type="button"
              className="btn btn-danger-soft"
              onClick={() => navigate("/dashboard")}
            >
              Cancel
            </button>
            <button
              className="btn btn-primary"
              type="submit"
              disabled={submitting || !user}
            >
              <Send size={18} /> {submitting ? "Submitting..." : "Submit Verified Report"}
            </button>
          </div>
        </form>

        <aside className="report-intelligence-sidebar">
          {visibleDuplicates.length > 0 && (
            <div className="duplicate-guard-card">
              <div className="dup-header">
                <GitMerge size={20} />
                <div>
                  <span className="eyebrow">DUPLICATE CLUSTER DETECTED</span>
                  <h3>Similar Active Issue Nearby</h3>
                </div>
              </div>
              <p className="dup-sub">
                Corroborating adds weight to the existing work order and earns{" "}
                <strong>+10 Civic Points</strong> instead of fragmenting municipal queues.
              </p>

              {visibleDuplicates.map((dup) => (
                <div className="dup-item" key={dup.id}>
                  <div className="dup-item-top">
                    <strong>{dup.ticket_code}</strong>
                    <span className="match-pill">{dup.similarity_percent}% Match</span>
                  </div>
                  <p className="dup-title">{dup.title}</p>
                  <div className="dup-reasons">
                    {dup.reasons.map((r) => (
                      <span key={r} className="meta-chip">
                        {r}
                      </span>
                    ))}
                    <span className="meta-chip">{dup.corroboration_count} witnesses</span>
                  </div>
                  <div className="dup-actions">
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={corroboratingId === dup.id}
                      onClick={() => handleCorroborateExisting(dup)}
                    >
                      {corroboratingId === dup.id
                        ? "Merging..."
                        : "Corroborate Instead (+1)"}
                    </button>
                    <Link
                      to={`/track-complaint?ticket=${encodeURIComponent(dup.ticket_code)}`}
                      className="btn btn-outline btn-sm"
                    >
                      Inspect
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="live-ewhpi-card">
            <div className="live-ewhpi-head">
              <Sparkles size={18} />
              <span>Live EWHPI Pre-Flight Estimator</span>
              {ewhpiPreview && <PriorityBadge score={ewhpiPreview.priorityScore} />}
            </div>
            {ewhpiPreview ? (
              <EwhpiBreakdownCard
                breakdownData={ewhpiPreview}
                score={ewhpiPreview.priorityScore}
              />
            ) : (
              <p className="sidebar-hint">
                Select a category and municipal ward to preview how NagarSeva&apos;s
                Equity-Weighted Hazard Priority Index scores your report in real time.
              </p>
            )}
          </div>
        </aside>
      </div>
    </section>
  );
}

export default ReportIssue;
