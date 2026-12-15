import jwt from "jsonwebtoken";
import { getOne } from "../db/index.js";

const JWT_SECRET = process.env.JWT_SECRET || "nagarseva_dev_jwt_secret_2026_civic_pulse_key";
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || "7d";

export function signAuthToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      role: user.role,
    },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES_IN }
  );
}

export function sanitizeUser(user) {
  if (!user) return null;
  const { password_hash, ...safe } = user;
  return safe;
}

async function resolveUserFromHeader(req) {
  const header = req.headers.authorization || "";
  if (!header.startsWith("Bearer ")) return null;
  const token = header.slice(7).trim();
  if (!token) return null;

  const decoded = jwt.verify(token, JWT_SECRET);
  const user = await getOne(
    `SELECT u.*, w.name AS ward_name, w.code AS ward_code, w.zone AS ward_zone
     FROM users u
     LEFT JOIN wards w ON w.id = u.ward_id
     WHERE u.id = $1`,
    [decoded.sub]
  );
  return sanitizeUser(user);
}

export async function requireAuth(req, res, next) {
  try {
    const user = await resolveUserFromHeader(req);
    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Authentication required. Please log in to continue.",
      });
    }
    req.user = user;
    next();
  } catch {
    return res.status(401).json({
      success: false,
      message: "Your session has expired or is invalid. Please log in again.",
    });
  }
}

export async function optionalAuth(req, res, next) {
  try {
    req.user = await resolveUserFromHeader(req);
  } catch {
    req.user = null;
  }
  next();
}

export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: "Insufficient permissions for this municipal action.",
      });
    }
    next();
  };
}
