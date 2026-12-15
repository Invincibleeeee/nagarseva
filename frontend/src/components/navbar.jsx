import { useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import {
  Building2,
  Menu,
  X,
  LogOut,
  Award,
  Shield,
  LayoutDashboard,
} from "lucide-react";
import { useAuth } from "../context/authStore";

function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = () => {
    logout();
    setMobileOpen(false);
    navigate("/");
  };

  const isOfficer = user && (user.role === "officer" || user.role === "admin");

  return (
    <header className="navbar-wrap">
      <div className="navbar">
        <Link to="/" className="brand" onClick={() => setMobileOpen(false)}>
          <span className="brand-icon">
            <Building2 size={24} />
          </span>
          <span>
            Nagar<span>Seva</span>
            <small>Smart Civic Intelligence</small>
          </span>
        </Link>

        <nav className="nav-links">
          <NavLink to="/" end>
            Home
          </NavLink>
          <NavLink to="/dashboard">Dashboard</NavLink>
          <NavLink to="/civic-pulse">
            Civic Pulse <span className="nav-pill">Live</span>
          </NavLink>
          <NavLink to="/report-issue">Report Issue</NavLink>
          <NavLink to="/track-complaint">Track</NavLink>
        </nav>

        <div className="nav-actions">
          {user ? (
            <div className="user-menu-bar">
              {isOfficer && (
                <Link to="/officer-console" className="officer-nav-chip">
                  <Shield size={13} /> Officer Queue
                </Link>
              )}

              <Link to="/dashboard" className="user-chip" title="Open Dashboard">
                <span className="user-avatar">
                  {user.full_name?.charAt(0).toUpperCase()}
                </span>
                <span className="user-chip-info">
                  <strong>{user.full_name.split(" ")[0]}</strong>
                  <small>
                    <Award size={11} /> {user.civic_points ?? 0} pts
                  </small>
                </span>
              </Link>

              <button
                type="button"
                className="btn btn-danger-soft btn-sm"
                onClick={handleLogout}
                title="Sign out"
              >
                <LogOut size={14} /> Logout
              </button>
            </div>
          ) : (
            <>
              <Link to="/login" className="login-link">
                Login
              </Link>
              <Link to="/register" className="btn btn-primary btn-sm">
                Get Started
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          className="mobile-menu-btn"
          aria-label="Toggle navigation menu"
          onClick={() => setMobileOpen((prev) => !prev)}
        >
          {mobileOpen ? <X size={24} /> : <Menu size={24} />}
        </button>
      </div>

      {mobileOpen && (
        <div className="mobile-drawer">
          <NavLink to="/" end onClick={() => setMobileOpen(false)}>
            Home
          </NavLink>
          <NavLink to="/dashboard" onClick={() => setMobileOpen(false)}>
            <LayoutDashboard size={15} /> Dashboard
          </NavLink>
          <NavLink to="/civic-pulse" onClick={() => setMobileOpen(false)}>
            Civic Pulse Map
          </NavLink>
          <NavLink to="/report-issue" onClick={() => setMobileOpen(false)}>
            Report Issue
          </NavLink>
          <NavLink to="/track-complaint" onClick={() => setMobileOpen(false)}>
            Track Complaint
          </NavLink>
          {isOfficer && (
            <NavLink to="/officer-console" onClick={() => setMobileOpen(false)}>
              <Shield size={15} /> Officer Queue
            </NavLink>
          )}
          {user ? (
            <button
              type="button"
              className="btn btn-danger-soft"
              onClick={handleLogout}
            >
              <LogOut size={15} /> Logout ({user.full_name.split(" ")[0]})
            </button>
          ) : (
            <div className="mobile-auth-row">
              <Link
                to="/login"
                className="btn btn-outline"
                onClick={() => setMobileOpen(false)}
              >
                Login
              </Link>
              <Link
                to="/register"
                className="btn btn-primary"
                onClick={() => setMobileOpen(false)}
              >
                Get Started
              </Link>
            </div>
          )}
        </div>
      )}
    </header>
  );
}

export default Navbar;
