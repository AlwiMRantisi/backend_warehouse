import "dotenv/config";
import express from "express";
import cors from "cors";
import authRoutes from "./src/routes/auth.routes.js";
import userRoutes from "./src/routes/user.routes.js";
import helmet from "helmet";
import rateLimit from "express-rate-limit";

import categoryRoutes from "./src/routes/category.routes.js";
import brandRoutes from "./src/routes/brand.routes.js";
import locationRoutes from "./src/routes/location.routes.js";
import itemRoutes from "./src/routes/item.routes.js";
import transactionRoutes from "./src/routes/transaction.routes.js";
import requestRoutes from "./src/routes/request.routes.js";
import notificationRoutes from "./src/routes/notification.routes.js";
import signatureRoutes from "./src/routes/signature.routes.js";

const app = express();
const PORT = process.env.PORT || 3001;
const HOST = process.env.HOST || "0.0.0.0";

// CORS
const corsOrigins = (process.env.CORS_ORIGIN || "*")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: corsOrigins.includes("*") ? "*" : corsOrigins,
    methods: ["GET", "POST", "PUT", "DELETE", "PATCH"],
    allowedHeaders: ["Content-Type", "Authorization"],
  }),
);

// Middleware
app.set("trust proxy", 1);
app.use(helmet());
app.use(express.json({ limit: "5mb" }));
// Routes
app.use("/auth", authRoutes);
app.use("/users", userRoutes);
app.use("/categories", categoryRoutes);
app.use("/brands", brandRoutes);
app.use("/locations", locationRoutes);
app.use("/items", itemRoutes);
app.use("/transactions", transactionRoutes);
app.use("/requests", requestRoutes);
app.use("/peminjaman-mitra", requestRoutes);
app.use("/notifications", notificationRoutes);
app.use("/signature-session", signatureRoutes);
app.use("/material-categories", categoryRoutes);
app.use("/material-types", categoryRoutes);

// 404 handler
app.use((req, res) => {
  res
    .status(404)
    .json({
      message: `Route ${req.method} ${req.originalUrl} tidak ditemukan`,
    });
});

// Global error handler
app.use((err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }

  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ message: "Body JSON tidak valid" });
  }

  if (err.code === "P2025") {
    return res.status(404).json({ message: "Data tidak ditemukan" });
  }

  if (err.code === "P2002") {
    return res
      .status(409)
      .json({ message: "Data dengan nilai unik tersebut sudah ada" });
  }

  if (err.code === "P2003") {
    return res
      .status(409)
      .json({ message: "Data masih direferensikan oleh data lain" });
  }

  const status = err.status || err.statusCode || 500;

  if (status >= 500) {
    console.error("Unhandled error:", err);
  }

  res.status(status).json({
    message: status === 500 ? "Internal server error" : err.message,
  });
});

// Start the server
app.listen(PORT, HOST, () => {
  console.log(`Backend Server is running on port ${PORT}`);
});
