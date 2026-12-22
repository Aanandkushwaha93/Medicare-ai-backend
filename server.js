import express from "express";
import { MongoClient } from "mongodb";
import dotenv from "dotenv";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import cors from "cors";

dotenv.config();

const app = express();
const port = Number(process.env.PORT) || 2300;
const databaseName = process.env.DATABASE_NAME || "medicare";
const mongoUri = process.env.MONGODB_URI || process.env.DB_NAME;
const client = mongoUri ? new MongoClient(mongoUri) : null;
let database;

const allowedOrigins = [
  process.env.FRONTEND_URL || "http://localhost:5173",
  process.env.FRONTEND_PREVIEW_URL || "",
]
  .flatMap((origins) => origins.split(","))
  .map((origin) => origin.trim())
  .filter(Boolean);

const isNetlifyDeployPreview = /^https:\/\/deploy-preview-\d+--medicare-ai-frontend\.netlify\.app$/;

app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin) || isNetlifyDeployPreview.test(origin)) {
      return callback(null, true);
    }
    return callback(null, false);
  },
}));
app.use(express.json({ limit: "1mb" }));

function getDatabase() {
  if (!database) throw new Error("Database is not connected");
  return database;
}

function safeUser(user) {
  if (!user) return null;
  const { password, ...publicUser } = user;
  return publicUser;
}

function requireAuth(req, res, next) {
  const token = req.headers.authorization?.replace(/^Bearer\s+/i, "");
  if (!token || !process.env.JWT_SECRET) {
    return res.status(401).json({ success: false, message: "Authentication required" });
  }
  try {
    req.auth = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({ success: false, message: "Invalid or expired session" });
  }
}

app.get("/api/health", (_req, res) => {
  res.status(200).json({ success: true, database: Boolean(database) });
});

app.all(["/api/forgot-password", "/api/verify-otp", "/api/reset-password"], (_req, res) => {
  return res.status(501).json({ success: false, message: "Password reset is not configured. Set up and verify an email delivery service first." });
});

app.post("/register", async (req, res) => {
  try {
    const { name, email, password } = req.body || {};
    if (!name?.trim() || !email?.trim() || !password) {
      return res.status(400).json({ success: false, message: "Name, email, and password are required" });
    }
    if (password.length < 6) {
      return res.status(400).json({ success: false, message: "Password must be at least 6 characters" });
    }
    const users = getDatabase().collection("users");
    const normalizedEmail = email.trim().toLowerCase();
    if (await users.findOne({ email: normalizedEmail })) {
      return res.status(409).json({ success: false, message: "Email already registered" });
    }
    const user = { name: name.trim(), email: normalizedEmail, password: await bcrypt.hash(password, 10), createdAt: new Date() };
    const { insertedId } = await users.insertOne(user);
    return res.status(201).json({ success: true, message: "Registration successfully completed", user: { id: insertedId, name: user.name, email: user.email } });
  } catch (error) {
    console.error("Registration failed:", error.message);
    return res.status(500).json({ success: false, message: "Registration failed" });
  }
});

app.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) return res.status(400).json({ success: false, message: "Email and password are required" });
    if (!process.env.JWT_SECRET) throw new Error("JWT_SECRET is not configured");
    const user = await getDatabase().collection("users").findOne({ email: email.trim().toLowerCase() });
    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({ success: false, message: "Invalid email or password" });
    }
    const token = jwt.sign({ sub: user._id.toString(), email: user.email }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || "1d" });
    return res.json({ success: true, message: "Logged in successfully", token, user: safeUser(user) });
  } catch (error) {
    console.error("Login failed:", error.message);
    return res.status(500).json({ success: false, message: "Login failed" });
  }
});

app.get("/api/patients", requireAuth, async (_req, res) => {
  try { return res.json({ success: true, patients: await getDatabase().collection("patient").find({}).sort({ createdAt: -1 }).toArray() }); }
  catch (error) { console.error("Fetch patients failed:", error.message); return res.status(500).json({ success: false, message: "Failed to fetch patients" }); }
});

app.post("/api/patients", requireAuth, async (req, res) => {
  try {
    const patient = { ...req.body, createdAt: new Date() };
    const { insertedId } = await getDatabase().collection("patient").insertOne(patient);
    return res.status(201).json({ success: true, message: "Patient added successfully", patient: { ...patient, _id: insertedId } });
  } catch (error) { console.error("Add patient failed:", error.message); return res.status(500).json({ success: false, message: "Failed to add patient" }); }
});

app.get("/api/doctors", requireAuth, async (_req, res) => {
  try { return res.json({ success: true, doctors: await getDatabase().collection("doctor").find({}).sort({ createdAt: -1 }).toArray() }); }
  catch (error) { console.error("Fetch doctors failed:", error.message); return res.status(500).json({ success: false, message: "Failed to fetch doctors" }); }
});

app.post("/api/doctors", requireAuth, async (req, res) => {
  try {
    const doctor = { ...req.body, createdAt: new Date() };
    const { insertedId } = await getDatabase().collection("doctor").insertOne(doctor);
    return res.status(201).json({ success: true, message: "Doctor added successfully", doctor: { ...doctor, _id: insertedId } });
  } catch (error) { console.error("Add doctor failed:", error.message); return res.status(500).json({ success: false, message: "Failed to add doctor" }); }
});

app.get("/api/appointment", requireAuth, async (_req, res) => {
  try { return res.json({ success: true, appointments: await getDatabase().collection("appointment").find({}).sort({ createdAt: -1 }).toArray() }); }
  catch (error) { console.error("Fetch appointments failed:", error.message); return res.status(500).json({ success: false, message: "Failed to fetch appointments" }); }
});

app.post("/api/appointment", requireAuth, async (req, res) => {
  try {
    const { patientId, doctorId, date, time, type, reason = "" } = req.body || {};
    if (!patientId || !doctorId || !date || !time || !type) return res.status(400).json({ success: false, message: "Please provide all required fields" });
    const appointment = { patientId, doctorId, date, time, type, reason, status: "Pending", createdAt: new Date() };
    const { insertedId } = await getDatabase().collection("appointment").insertOne(appointment);
    return res.status(201).json({ success: true, message: "Appointment booked successfully", appointment: { ...appointment, _id: insertedId } });
  } catch (error) { console.error("Book appointment failed:", error.message); return res.status(500).json({ success: false, message: "Failed to book appointment" }); }
});

app.get("/api/get-prescription", requireAuth, async (_req, res) => {
  try {
    const prescriptions = await getDatabase().collection("add-prescription").find({}).sort({ createdAt: -1 }).toArray();
    return res.json({ success: true, message: "Prescriptions fetched successfully", total: prescriptions.length, prescriptions });
  } catch (error) { console.error("Fetch prescriptions failed:", error.message); return res.status(500).json({ success: false, message: "Failed to fetch prescriptions" }); }
});

app.post("/api/add-prescription", requireAuth, async (req, res) => {
  try {
    const prescription = { ...req.body, status: req.body.status || "Issued", createdAt: new Date() };
    const { insertedId } = await getDatabase().collection("add-prescription").insertOne(prescription);
    return res.status(201).json({ success: true, message: "Prescription added successfully", prescription: { ...prescription, _id: insertedId } });
  } catch (error) { console.error("Add prescription failed:", error.message); return res.status(500).json({ success: false, message: "Failed to add prescription" }); }
});

async function start() {
  if (!mongoUri) throw new Error("Set MONGODB_URI (or the existing DB_NAME variable) in the backend .env file");
  if (!process.env.JWT_SECRET) throw new Error("Set JWT_SECRET in the backend .env file");
  await client.connect();
  database = client.db(databaseName);
  app.listen(port, () => console.log(`Medicare API listening on port ${port}`));
}

start().catch(async (error) => {
  console.error("Backend startup failed:", error.message);
  if (client) await client.close().catch(() => {});
  process.exitCode = 1;
});
