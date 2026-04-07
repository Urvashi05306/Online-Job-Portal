require("dotenv").config();

const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const path = require("path");

// Import routes
const resumeRoutes = require("./routes/resumeRoutes");
const applicationRoutes = require("./routes/applicationRoutes");

const authRoutes = require("./routes/auth");
const profileRoutes = require("./routes/profile");
const jobRoutes = require("./routes/job");
const candidateRoutes = require("./routes/candidateProfile"); // or candidateRoutes.js

const fs = require("fs");
const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// Static files
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

// MongoDB connection
if (!process.env.MONGO_URI) {
  console.error("❌ MONGO_URI missing in .env");
  process.exit(1);
}

mongoose
  .connect(process.env.MONGO_URI)
  .then(() => console.log("✅ MongoDB connected"))
  .catch((err) => {
    console.error("❌ MongoDB connection error:", err);
    process.exit(1);
  });

// Routes
app.use("/api/auth", authRoutes);              // login/register
app.use("/api/profile", profileRoutes);        // user profile
app.use("/api/jobs", jobRoutes);               // job postings
app.use("/api/candidates", candidateRoutes);   // candidate profile
app.use("/api/applications", applicationRoutes);
app.use("/api", resumeRoutes);         // resume upload
const messageRoutes = require("./routes/messageRoutes");
app.use("/api/messages", messageRoutes);


// Server
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`🚀 Server running on port ${PORT}`));


console.log("✅ GEMINI API Key Loaded:", process.env.GEMINI_API_KEY ? "YES" : "NO");

