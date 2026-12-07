import dotenv from "dotenv";
dotenv.config({ path: [".env.local", ".env"], quiet: true });

import express from "express";
import cors from "cors";
import mongoose from "mongoose";
import errorHandler from "./middleware/errorHandler.js";
import connectDB from "./config/db.js";

import authRoutes from "./routes/authRoutes.js";
import documentRoutes from "./routes/documentRoutes.js";
import flashcardRoutes from "./routes/flashcardRoutes.js";
import aiRoutes from "./routes/aiRoutes.js";
import quizRoutes from "./routes/quizRoutes.js";
import progressRoutes from "./routes/progressRoutes.js";
import libraryRoutes from "./routes/libraryRoutes.js";
import reviewRoutes from "./routes/reviewRoutes.js";
import prepRoutes from "./routes/prepRoutes.js";
import adminRoutes from "./routes/adminRoutes.js";
import protect from "./middleware/auth.js";
import { getUsage } from "./middleware/quota.js";

const app = express();

// Vercel sits in front of the app; trust its proxy so req.ip is the real client IP (rate limiting)
app.set("trust proxy", 1);

// CORS configuration (supports comma-separated FRONTEND_URLS)
const allowedOrigins = (process.env.FRONTEND_URLS || "*")
  .split(",")
  .map((origin) => origin.trim().replace(/\/$/, ""))
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true); // Allow curl / server-to-server
      if (allowedOrigins.includes("*")) return callback(null, true);
      return callback(null, allowedOrigins.includes(origin));
    },
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Timezone"],
    // Every API call sends Authorization, so browsers ask permission first (a preflight). Let them
    // remember the answer (Chrome caps this at 2 hours) instead of repeating it on almost every call:
    // without this each request costs an extra round trip
    maxAge: 86400,
  })
);
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));

// Health check: reports whether the database is reachable
app.get("/health", async (req, res) => {
  try {
    await connectDB();
    res.status(200).json({ status: "ok", database: "connected" });
  } catch (error) {
    res.status(503).json({ status: "error", database: "unavailable", error: error.message });
  }
});

app.get("/", (req, res) => {
  res.json({ name: "AI Learning Assistant API", status: "ok" });
});

// Ensure the database is connected before any API route runs
app.use("/api", async (req, res, next) => {
  try {
    await connectDB();
    next();
  } catch (error) {
    res.status(503).json({
      success: false,
      error: "Database unavailable. Please try again shortly.",
      message: "Database unavailable. Please try again shortly.",
      statusCode: 503,
    });
  }
});

app.use("/api/auth", authRoutes);
app.use("/api/documents", documentRoutes);
app.use("/api/flashcards", flashcardRoutes);
app.use("/api/ai", aiRoutes);
app.use("/api/quizzes", quizRoutes);
app.use("/api/progress", progressRoutes);
app.use("/api/library", libraryRoutes);
app.use("/api/review", reviewRoutes);
app.use("/api/prep", prepRoutes);
app.use("/api/admin", adminRoutes);
app.get("/api/usage", protect, getUsage);

// 404 Handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: "Route not found",
    message: "Route not found",
    statusCode: 404,
  });
});

app.use(errorHandler);

// Local development: start a server. On Vercel the exported app is used directly.
if (!process.env.VERCEL && !process.env.VITEST) {
  const PORT = process.env.PORT || 5000;
  app.listen(PORT, () => {
    console.log(`Server running in ${process.env.NODE_ENV || "development"} mode on port ${PORT}`);
    connectDB().catch(() => {});
  });
}

process.on("unhandledRejection", (err) => {
  console.error("Unhandled rejection:", err?.message || err);
});

mongoose.set("strictQuery", true);

export default app;
