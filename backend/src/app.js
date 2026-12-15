import "dotenv/config";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";

import { checkDbHealth } from "./db/index.js";
import authRoutes from "./routes/authRoutes.js";
import complaintRoutes from "./routes/complaintRoutes.js";
import pulseRoutes from "./routes/pulseRoutes.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();

// Security middleware (allow cross-origin images for local frontend preview)
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
  })
);

// Frontend connection
const allowedOrigins = (process.env.CLIENT_URL || "http://localhost:5173")
  .split(",")
  .map((o) => o.trim());

app.use(
  cors({
    origin: (origin, cb) => {
      if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
      return cb(null, true);
    },
    credentials: true,
  })
);

// Body parsing
app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true }));

// Logger
app.use(morgan("dev"));

// Static uploads
app.use("/uploads", express.static(path.resolve(__dirname, "../uploads")));

// Root API
app.get("/", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "Welcome to NagarSeva Civic Intelligence API",
    project: "NagarSeva",
    status: "Running",
  });
});

// Health check with live DB verification
app.get("/api/health", async (_req, res) => {
  const db = await checkDbHealth();
  res.status(db.healthy ? 200 : 503).json({
    success: db.healthy,
    message: db.healthy
      ? `NagarSeva API is healthy (${db.dialect})`
      : "Database connection unavailable",
    db,
  });
});

// Domain routes
app.use("/api/auth", authRoutes);
app.use("/api/complaints", complaintRoutes);
app.use("/api/pulse", pulseRoutes);

// 404 fallback
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
});

// Global error handler
app.use((err, _req, res, _next) => {
  console.error("[API Error]", err);
  if (err.code === "LIMIT_FILE_SIZE") {
    return res.status(400).json({
      success: false,
      message: "Uploaded image exceeds the 5 MB limit.",
    });
  }
  res.status(err.status || 500).json({
    success: false,
    message: err.message || "Internal server error",
  });
});

export default app;
