import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Building2, ShieldCheck } from "lucide-react";
import { apiRequest } from "../lib/api";

function Footer() {
  const [health, setHealth] = useState(null);

  useEffect(() => {
    apiRequest("/health")
      .then((res) => setHealth(res))
      .catch(() => setHealth(null));
  }, []);

  return (
    <footer className="footer">
      <div className="footer-brand-col">
        <div className="footer-brand-row">
          <Building2 size={22} />
          <h3>NagarSeva</h3>
        </div>
        <p>
          Equity-Weighted Civic Triage, Spatial Duplicate Clustering &amp; SHA-256
          Proof-of-Resolution Platform.
        </p>

        <div className="footer-status-pill">
          <span
            className={`status-dot-sm ${
              health?.success ? "dot-online" : "dot-offline"
            }`}
          />
          <ShieldCheck size={14} />
          <span>
            {health?.success
              ? `API Connected · DB: ${health.db?.dialect?.toUpperCase() || "READY"}`
              : "API Checking..."}
          </span>
        </div>
      </div>

      <div className="footer-links-col">
        <div className="footer-links">
          <Link to="/">Home</Link>
          <Link to="/civic-pulse">Civic Pulse</Link>
          <Link to="/report-issue">Report Issue</Link>
          <Link to="/track-complaint">Track Complaint</Link>
          <Link to="/officer-console">Officer Console</Link>
          <Link to="/login">Login</Link>
        </div>
      </div>

      <p className="copyright">
        © {new Date().getFullYear()} NagarSeva Civic Intelligence. All live metrics powered
        by backend telemetry.
      </p>
    </footer>
  );
}

export default Footer;
