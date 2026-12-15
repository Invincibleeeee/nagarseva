import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Building2,
  User,
  Mail,
  Lock,
  Phone,
  MapPin,
  Eye,
  EyeOff,
  Check,
  X,
  AlertCircle,
} from "lucide-react";
import { useAuth } from "../context/authStore";
import { apiRequest } from "../lib/api";

function getPasswordChecks(password) {
  return [
    { label: "8+ characters", ok: password.length >= 8 },
    { label: "Uppercase (A-Z)", ok: /[A-Z]/.test(password) },
    { label: "Lowercase (a-z)", ok: /[a-z]/.test(password) },
    { label: "Number (0-9)", ok: /[0-9]/.test(password) },
    { label: "Symbol (!@#$...)", ok: /[^A-Za-z0-9]/.test(password) },
  ];
}

function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [wards, setWards] = useState([]);
  const [form, setForm] = useState({
    full_name: "",
    email: "",
    mobile: "",
    ward_id: "1",
    password: "",
    confirmPassword: "",
  });
  const [showPass, setShowPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    apiRequest("/auth/wards")
      .then((res) => {
        if (res.wards?.length) {
          setWards(res.wards);
          setForm((prev) => ({ ...prev, ward_id: String(res.wards[0].id) }));
        }
      })
      .catch(() => {});
  }, []);

  const checks = useMemo(() => getPasswordChecks(form.password), [form.password]);
  const passedCount = checks.filter((c) => c.ok).length;
  const strengthLabel =
    passedCount <= 2 ? "Weak" : passedCount <= 4 ? "Fair" : "Strong";
  const strengthColor =
    passedCount <= 2 ? "#d9534f" : passedCount <= 4 ? "#e67e22" : "#149b70";

  const handleChange = (e) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (passedCount < 5) {
      setError("Please satisfy all password strength requirements before continuing.");
      return;
    }
    if (form.password !== form.confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      await register({
        full_name: form.full_name,
        email: form.email,
        mobile: form.mobile,
        ward_id: Number(form.ward_id),
        password: form.password,
      });
      navigate("/dashboard", { replace: true });
    } catch (err) {
      setError(err.message || "Registration failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="auth-section">
      <div className="auth-card auth-card-wide">
        <div className="auth-logo">
          <Building2 size={32} />
        </div>

        <h2>Create Citizen Account</h2>
        <p>Join NagarSeva, earn civic trust points, and hold local services accountable.</p>

        {error && (
          <div className="alert-banner alert-error">
            <AlertCircle size={17} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <label htmlFor="reg-name">Full Name</label>
          <div className="input-group">
            <User size={18} />
            <input
              id="reg-name"
              name="full_name"
              type="text"
              value={form.full_name}
              onChange={handleChange}
              placeholder="Enter your full name"
              required
            />
          </div>

          <label htmlFor="reg-email">Email Address</label>
          <div className="input-group">
            <Mail size={18} />
            <input
              id="reg-email"
              name="email"
              type="email"
              value={form.email}
              onChange={handleChange}
              placeholder="you@example.com"
              required
            />
          </div>

          <div className="two-col-fields">
            <div>
              <label htmlFor="reg-mobile">Mobile Number</label>
              <div className="input-group">
                <Phone size={18} />
                <input
                  id="reg-mobile"
                  name="mobile"
                  type="tel"
                  value={form.mobile}
                  onChange={handleChange}
                  placeholder="10-digit mobile"
                  required
                />
              </div>
            </div>

            <div>
              <label htmlFor="reg-ward">Home Municipal Ward</label>
              <div className="input-group">
                <MapPin size={18} />
                <select
                  id="reg-ward"
                  name="ward_id"
                  value={form.ward_id}
                  onChange={handleChange}
                >
                  {wards.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.code} · {w.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <label htmlFor="reg-password">Password</label>
          <div className="input-group">
            <Lock size={18} />
            <input
              id="reg-password"
              name="password"
              type={showPass ? "text" : "password"}
              value={form.password}
              onChange={handleChange}
              placeholder="Create a strong password"
              required
            />
            <button
              type="button"
              className="icon-toggle-btn"
              onClick={() => setShowPass((v) => !v)}
              aria-label={showPass ? "Hide password" : "Show password"}
            >
              {showPass ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </div>

          {form.password.length > 0 && (
            <div className="password-meter-box">
              <div className="strength-bar-row">
                <div className="strength-track">
                  <div
                    className="strength-fill"
                    style={{
                      width: `${(passedCount / 5) * 100}%`,
                      background: strengthColor,
                    }}
                  />
                </div>
                <span style={{ color: strengthColor }}>{strengthLabel}</span>
              </div>
              <div className="password-rules-grid">
                {checks.map((rule) => (
                  <span
                    key={rule.label}
                    className={`rule-chip ${rule.ok ? "rule-ok" : "rule-pending"}`}
                  >
                    {rule.ok ? <Check size={12} /> : <X size={12} />} {rule.label}
                  </span>
                ))}
              </div>
            </div>
          )}

          <label htmlFor="reg-confirm">Confirm Password</label>
          <div className="input-group">
            <Lock size={18} />
            <input
              id="reg-confirm"
              name="confirmPassword"
              type={showPass ? "text" : "password"}
              value={form.confirmPassword}
              onChange={handleChange}
              placeholder="Re-enter your password"
              required
            />
          </div>
          {form.confirmPassword && form.password !== form.confirmPassword && (
            <small className="field-error-hint">Passwords do not match yet.</small>
          )}

          <button className="btn btn-primary full-btn" type="submit" disabled={submitting}>
            {submitting ? "Creating Account..." : "Create Account (+25 Civic Pts)"}
          </button>
        </form>

        <p className="auth-bottom">
          Already registered? <Link to="/login">Sign In</Link>
        </p>
      </div>
    </section>
  );
}

export default Register;
