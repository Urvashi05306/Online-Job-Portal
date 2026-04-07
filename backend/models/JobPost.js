const mongoose = require("mongoose");

const JobPostSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true }, 
    employerProfileId: { type: mongoose.Schema.Types.ObjectId, ref: "EmployerProfile", required:true }, 
    jobTitle: { type: String, required: true },
    jobDescription: { type: String, required: true },
    location: { type: String, required: true },
    startDate: { type: Date, required: true },
    salary: { type: String },
    experience: { type: String, required: true },
    applyBy: { type: Date, required: true },
    responsibilities: { type: String, required: true },
    skills: { type: String, required: true },
    whoCanApply: { type: String },
    otherRequirements: { type: String },
    annualCTC: { type: String },
    perks: { type: String },
    openings: { type: Number },
    status: { type: String, enum: ["published", "locked"], default: "published" },
    applicants: { type: Number, default: 0 },
  },
  { timestamps: true }
);

module.exports = mongoose.model("JobPost", JobPostSchema);
