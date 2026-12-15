import crypto from "node:crypto";
import express from "express";
import bcrypt from "bcryptjs";
import rateLimit from "express-rate-limit";
import { getOne, query } from "../db/index.js";
import { requireAuth, sanitizeUser, signAuthToken } from "../middleware/auth.js";

const router = express.Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many authentication attempts. Please wait a few minutes.",
  },
});

export function validatePasswordStrength(password = "") {
  const errors = [];
  if (password.length < 8) errors.push("at least 8 characters");
  if (!/[A-Z]/.test(password)) errors.push("an uppercase letter");
  if (!/[a-z]/.test(password)) errors.push("a lowercase letter");
  if (!/[0-9]/.test(password)) errors.push("a number");
  if (!/[^A-Za-z0-9]/.test(password)) errors.push("a special character");

  return {
    valid: errors.length === 0,
    message:
      errors.length === 0
        ? "Strong password"
        : `Password must include ${errors.join(", ")}.`,
  };
}

router.get("/wards", async (_req, res, next) => {
  try {
    const wards = await query(
      `SELECT id, code, name, zone, population, svi_index, reporting_propensity,
              center_lat, center_lng, map_x, map_y, sla_target_hours
       FROM wards ORDER BY code ASC`
    );
    res.json({ success: true, wards });
  } catch (err) {
    next(err);
  }
});

router.post("/register", authLimiter, async (req, res, next) => {
  try {
    const fullName = String(req.body.full_name || "").trim();
    const email = String(req.body.email || "").trim().toLowerCase();
    const mobile = String(req.body.mobile || "").replace(/\s+/g, "").trim();
    const password = String(req.body.password || "");
    const wardId = req.body.ward_id ? Number(req.body.ward_id) : 1;

    if (fullName.length < 2) {
      return res.status(400).json({ success: false, message: "Please enter your full name." });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ success: false, message: "Please enter a valid email address." });
    }
    if (!/^[+]?[0-9]{10,14}$/.test(mobile)) {
      return res.status(400).json({ success: false, message: "Please enter a valid 10-digit mobile number." });
    }

    const strength = validatePasswordStrength(password);
    if (!strength.valid) {
      return res.status(400).json({ success: false, message: strength.message });
    }

    const existing = await getOne("SELECT id FROM users WHERE email = $1", [email]);
    if (existing) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists. Please log in instead.",
      });
    }

    const ward = await getOne("SELECT id FROM wards WHERE id = $1", [wardId]);
    const resolvedWardId = ward ? ward.id : 1;
    const passwordHash = await bcrypt.hash(password, 12);

    const created = await getOne(
      `INSERT INTO users (full_name, email, mobile, password_hash, role, ward_id, civic_points)
       VALUES ($1, $2, $3, $4, 'citizen', $5, 25)
       RETURNING id`,
      [fullName, email, mobile, passwordHash, resolvedWardId]
    );

    const user = await getOne(
      `SELECT u.*, w.name AS ward_name, w.code AS ward_code, w.zone AS ward_zone
       FROM users u
       LEFT JOIN wards w ON w.id = u.ward_id
       WHERE u.id = $1`,
      [created.id]
    );

    const token = signAuthToken(user);
    res.status(201).json({
      success: true,
      message: "Account created successfully! Welcome to NagarSeva.",
      token,
      user: sanitizeUser(user),
    });
  } catch (err) {
    next(err);
  }
});

router.post("/login", authLimiter, async (req, res, next) => {
  try {
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: "Email and password are required.",
      });
    }

    const user = await getOne(
      `SELECT u.*, w.name AS ward_name, w.code AS ward_code, w.zone AS ward_zone
       FROM users u
       LEFT JOIN wards w ON w.id = u.ward_id
       WHERE u.email = $1`,
      [email]
    );

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password.",
      });
    }

    const matches = await bcrypt.compare(password, user.password_hash);
    if (!matches) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password.",
      });
    }

    const token = signAuthToken(user);
    res.json({
      success: true,
      message: `Welcome back, ${user.full_name}!`,
      token,
      user: sanitizeUser(user),
    });
  } catch (err) {
    next(err);
  }
});

router.get("/me", requireAuth, async (req, res, next) => {
  try {
    const counts = await getOne(
      `SELECT
         COUNT(*) AS total,
         SUM(CASE WHEN status IN ('Pending','Verified','Assigned','In Progress','Reopened') THEN 1 ELSE 0 END) AS active,
         SUM(CASE WHEN status IN ('Resolved','Citizen Verified') THEN 1 ELSE 0 END) AS resolved
       FROM complaints WHERE user_id = $1`,
      [req.user.id]
    );

    res.json({
      success: true,
      user: req.user,
      stats: {
        total: Number(counts?.total || 0),
        active: Number(counts?.active || 0),
        resolved: Number(counts?.resolved || 0),
      },
    });
  } catch (err) {
    next(err);
  }
});

router.patch("/profile", requireAuth, async (req, res, next) => {
  try {
    const fullName = String(req.body.full_name || req.user.full_name).trim();
    const mobile = String(req.body.mobile || req.user.mobile).trim();
    const wardId = req.body.ward_id ? Number(req.body.ward_id) : req.user.ward_id;

    if (fullName.length < 2) {
      return res.status(400).json({ success: false, message: "Full name is too short." });
    }
    if (!/^[+]?[0-9]{10,14}$/.test(mobile)) {
      return res.status(400).json({ success: false, message: "Invalid mobile number." });
    }

    await query(
      `UPDATE users SET full_name = $1, mobile = $2, ward_id = $3, updated_at = $4 WHERE id = $5`,
      [fullName, mobile, wardId, new Date().toISOString(), req.user.id]
    );

    const updated = await getOne(
      `SELECT u.*, w.name AS ward_name, w.code AS ward_code, w.zone AS ward_zone
       FROM users u LEFT JOIN wards w ON w.id = u.ward_id WHERE u.id = $1`,
      [req.user.id]
    );

    res.json({
      success: true,
      message: "Profile updated.",
      user: sanitizeUser(updated),
    });
  } catch (err) {
    next(err);
  }
});

router.post("/change-password", requireAuth, async (req, res, next) => {
  try {
    const currentPassword = String(req.body.current_password || "");
    const newPassword = String(req.body.new_password || "");

    const user = await getOne("SELECT id, password_hash FROM users WHERE id = $1", [req.user.id]);
    const validCurrent = await bcrypt.compare(currentPassword, user.password_hash);
    if (!validCurrent) {
      return res.status(400).json({ success: false, message: "Current password is incorrect." });
    }

    const strength = validatePasswordStrength(newPassword);
    if (!strength.valid) {
      return res.status(400).json({ success: false, message: strength.message });
    }

    const nextHash = await bcrypt.hash(newPassword, 12);
    await query("UPDATE users SET password_hash = $1, updated_at = $2 WHERE id = $3", [
      nextHash,
      new Date().toISOString(),
      req.user.id,
    ]);

    res.json({ success: true, message: "Password updated securely." });
  } catch (err) {
    next(err);
  }
});

router.post("/forgot-password", authLimiter, async (req, res, next) => {
  try {
    const email = String(req.body.email || "").trim().toLowerCase();
    if (!email) {
      return res.status(400).json({ success: false, message: "Please provide your registered email." });
    }

    const user = await getOne("SELECT id, email, full_name FROM users WHERE email = $1", [email]);
    if (!user) {
      return res.json({
        success: true,
        message: "If an account exists for that email, a 6-digit recovery code has been issued.",
      });
    }

    const resetCode = String(crypto.randomInt(100000, 999999));
    const tokenHash = crypto.createHash("sha256").update(resetCode).digest("hex");
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

    await query(
      `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES ($1, $2, $3)`,
      [user.id, tokenHash, expiresAt]
    );

    const isDev = process.env.NODE_ENV !== "production";
    res.json({
      success: true,
      message: "Recovery code generated (valid for 15 minutes).",
      ...(isDev ? { demoResetCode: resetCode } : {}),
    });
  } catch (err) {
    next(err);
  }
});

router.post("/reset-password", authLimiter, async (req, res, next) => {
  try {
    const email = String(req.body.email || "").trim().toLowerCase();
    const code = String(req.body.code || "").trim();
    const newPassword = String(req.body.new_password || "");

    const strength = validatePasswordStrength(newPassword);
    if (!strength.valid) {
      return res.status(400).json({ success: false, message: strength.message });
    }

    const user = await getOne("SELECT id FROM users WHERE email = $1", [email]);
    if (!user) {
      return res.status(400).json({ success: false, message: "Invalid email or recovery code." });
    }

    const tokenHash = crypto.createHash("sha256").update(code).digest("hex");
    const tokenRow = await getOne(
      `SELECT * FROM password_reset_tokens
       WHERE user_id = $1 AND token_hash = $2 AND used_at IS NULL
       ORDER BY id DESC LIMIT 1`,
      [user.id, tokenHash]
    );

    if (!tokenRow || new Date(tokenRow.expires_at).getTime() < Date.now()) {
      return res.status(400).json({
        success: false,
        message: "Recovery code is invalid or expired. Please request a new one.",
      });
    }

    const nextHash = await bcrypt.hash(newPassword, 12);
    const nowIso = new Date().toISOString();

    await query("UPDATE users SET password_hash = $1, updated_at = $2 WHERE id = $3", [
      nextHash,
      nowIso,
      user.id,
    ]);
    await query("UPDATE password_reset_tokens SET used_at = $1 WHERE id = $2", [
      nowIso,
      tokenRow.id,
    ]);

    res.json({
      success: true,
      message: "Password reset complete! You can now log in with your new password.",
    });
  } catch (err) {
    next(err);
  }
});

export default router;
