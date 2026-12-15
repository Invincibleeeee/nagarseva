import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  Building2,
  Mail,
  Lock,
  Eye,
  EyeOff,
  AlertCircle,
  CheckCircle2,
  KeyRound,
  UserCheck,
  Shield,
  X,
} from "lucide-react";
import { useAuth } from "../context/authStore";
import { apiRequest } from "../lib/api";

function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from || "/dashboard";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  // Password recovery modal state
  const [forgotOpen, setForgotOpen] = useState(false);
  const [resetStep, setResetStep] = useState(1);
  const [resetEmail, setResetEmail] = useState("");
  const [resetCode, setResetCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [demoCodeHint, setDemoCodeHint] = useState("");
  const [resetMsg, setResetMsg] = useState("");
  const [resetErr, setResetErr] = useState("");
  const [resetBusy, setResetBusy] = useState(false);

  const performLogin = async (loginEmail, loginPass, targetOverride) => {
    setError("");
    setSubmitting(true);
    try {
      const data = await login(loginEmail, loginPass);
      if (targetOverride) {
        navigate(targetOverride, { replace: true });
      } else if (data.user.role === "officer" || data.user.role === "admin") {
        navigate("/officer-console", { replace: true });
      } else {
        navigate(redirectTo, { replace: true });
      }
    } catch (err) {
      setError(err.message || "Unable to login. Please verify your credentials.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    performLogin(email, password);
  };

  const handleRequestReset = async (e) => {
    e.preventDefault();
    setResetErr("");
    setResetMsg("");
    setDemoCodeHint("");
    setResetBusy(true);
    try {
      const data = await apiRequest("/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email: resetEmail }),
      });
      setResetMsg(data.message);
      if (data.demoResetCode) {
        setDemoCodeHint(data.demoResetCode);
        setResetCode(data.demoResetCode);
      }
      setResetStep(2);
    } catch (err) {
      setResetErr(err.message);
    } finally {
      setResetBusy(false);
    }
  };

  const handleConfirmReset = async (e) => {
    e.preventDefault();
    setResetErr("");
    setResetMsg("");
    setResetBusy(true);
    try {
      const data = await apiRequest("/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({
          email: resetEmail,
          code: resetCode,
          new_password: newPassword,
        }),
      });
      setResetMsg(data.message);
      setEmail(resetEmail);
      setPassword("");
      setTimeout(() => {
        setForgotOpen(false);
        setResetStep(1);
      }, 1400);
    } catch (err) {
      setResetErr(err.message);
    } finally {
      setResetBusy(false);
    }
  };

  return (
    <section className="auth-section">
      <div className="auth-card auth-card-wide">
        <div className="auth-logo">
          <Building2 size={32} />
        </div>

        <h2>Welcome Back</h2>
        <p>Sign in to report issues, corroborate local hazards, and verify resolutions.</p>

        {error && (
          <div className="alert-banner alert-error">
            <AlertCircle size={17} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <label htmlFor="login-email">Email Address</label>
          <div className="input-group">
            <Mail size={18} />
            <input
              id="login-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              autoComplete="email"
              required
            />
          </div>

          <div className="label-row">
            <label htmlFor="login-password">Password</label>
            <button
              type="button"
              className="text-link-btn"
              onClick={() => {
                setResetEmail(email);
                setResetErr("");
                setResetMsg("");
                setResetStep(1);
                setForgotOpen(true);
              }}
            >
              Forgot password?
            </button>
          </div>
          <div className="input-group">
            <Lock size={18} />
            <input
              id="login-password"
              type={showPass ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              autoComplete="current-password"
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

          <button className="btn btn-primary full-btn" type="submit" disabled={submitting}>
            {submitting ? "Signing in..." : "Sign In"}
          </button>
        </form>

        <div className="demo-access-box">
          <span className="eyebrow">1-CLICK JUDGE DEMO ACCESS</span>
          <div className="demo-btn-grid">
            <button
              type="button"
              className="demo-role-btn"
              disabled={submitting}
              onClick={() => {
                setEmail("aarav@nagarseva.in");
                setPassword("Citizen@123");
                performLogin("aarav@nagarseva.in", "Citizen@123", "/dashboard");
              }}
            >
              <UserCheck size={16} />
              <div>
                <strong>Demo Citizen</strong>
                <small>aarav@nagarseva.in</small>
              </div>
            </button>

            <button
              type="button"
              className="demo-role-btn demo-role-officer"
              disabled={submitting}
              onClick={() => {
                setEmail("officer@nagarseva.in");
                setPassword("Officer@123");
                performLogin("officer@nagarseva.in", "Officer@123", "/officer-console");
              }}
            >
              <Shield size={16} />
              <div>
                <strong>Demo Municipal Officer</strong>
                <small>officer@nagarseva.in</small>
              </div>
            </button>
          </div>
        </div>

        <p className="auth-bottom">
          Don&apos;t have an account? <Link to="/register">Create Citizen Account</Link>
        </p>
      </div>

      {forgotOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-card">
            <div className="modal-head">
              <div className="modal-title-wrap">
                <KeyRound size={20} />
                <h3>Reset Password</h3>
              </div>
              <button
                type="button"
                className="modal-close-red"
                aria-label="Close modal"
                onClick={() => setForgotOpen(false)}
              >
                <X size={16} />
              </button>
            </div>

            {resetErr && (
              <div className="alert-banner alert-error">
                <AlertCircle size={16} />
                <span>{resetErr}</span>
              </div>
            )}
            {resetMsg && (
              <div className="alert-banner alert-success">
                <CheckCircle2 size={16} />
                <span>{resetMsg}</span>
              </div>
            )}

            {resetStep === 1 ? (
              <form onSubmit={handleRequestReset}>
                <p className="modal-sub">
                  Enter your registered email to receive a 6-digit recovery code.
                </p>
                <label>Registered Email</label>
                <div className="input-group">
                  <Mail size={17} />
                  <input
                    type="email"
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    placeholder="you@example.com"
                    required
                  />
                </div>
                <div className="modal-btn-row">
                  <button
                    type="button"
                    className="btn btn-danger-soft"
                    onClick={() => setForgotOpen(false)}
                  >
                    Cancel
                  </button>
                  <button className="btn btn-primary" type="submit" disabled={resetBusy}>
                    {resetBusy ? "Issuing code..." : "Get Recovery Code"}
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleConfirmReset}>
                {demoCodeHint && (
                  <div className="demo-code-banner">
                    Demo Mode Recovery Code: <strong>{demoCodeHint}</strong>
                  </div>
                )}
                <label>6-Digit Recovery Code</label>
                <div className="input-group">
                  <KeyRound size={17} />
                  <input
                    type="text"
                    value={resetCode}
                    onChange={(e) => setResetCode(e.target.value)}
                    placeholder="Enter 6-digit code"
                    required
                  />
                </div>

                <label>New Strong Password</label>
                <div className="input-group">
                  <Lock size={17} />
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Min 8 chars, upper, lower, number, symbol"
                    required
                  />
                </div>

                <div className="modal-btn-row">
                  <button
                    type="button"
                    className="btn btn-danger-soft"
                    onClick={() => setForgotOpen(false)}
                  >
                    Cancel
                  </button>
                  <button className="btn btn-primary" type="submit" disabled={resetBusy}>
                    {resetBusy ? "Updating..." : "Update Password"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

export default Login;
