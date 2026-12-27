import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import env from "./config/env.js";
import { errorHandler, notFound } from "./middlewares/error.middleware.js";
import adminRoutes from "./routes/admin.route.js";
import authRoutes from "./routes/auth.route.js";
import complaintRoutes from "./routes/complaint.route.js";
import healthRoutes from "./routes/health.route.js";
import prisma from "./config/prisma.js";

const app = express();

// CORS configuration
app.use(
  cors({
    origin: env.FRONTEND_URL,
    credentials: true,
  }),
);

app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Root endpoint
app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Welcome to VoiceDesk BD API",
  });
});

app.use("/api/health", healthRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/admin", adminRoutes);

app.get("/api/departments", async (_req, res) => {
  const rows = await prisma.department.findMany({ where: { isActive: true } });
  res.json({
    success: true,
    data: rows.map((row) => ({
      department_id: String(row.departmentId),
      name: row.departmentName,
      description: row.description,
      contact_info: row.contactPhone,
    })),
  });
});
app.use("/api/complaints", complaintRoutes);
// 404 handler
app.use(notFound);

app.use(errorHandler);

export default app;
