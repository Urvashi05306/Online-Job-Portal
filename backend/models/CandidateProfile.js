const mongoose = require("mongoose");

const CandidateProfileSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, unique: true },
  profilePhoto: { type: String, default: "" },
  fullName: { type: String, required: true },
  phone: { type: String, required: true },
  email: { type: String, required: true },
  experience: { type: String },
  age: { type: Number },
  languages: [{ type: String }],
  categories: { type: String },
  social: {
    linkedIn: { type: String },
    github: { type: String }
  },
  country: { type: String },

  savedJobs: [{ type: mongoose.Schema.Types.ObjectId, ref: "Job", default: [] }],
  appliedJobs: [{ type: mongoose.Schema.Types.ObjectId, ref: "Job", default: [] }],
  hiddenJobs: [{ type: mongoose.Schema.Types.ObjectId, ref: "Job", default: [] }],
  permanentlyDeletedJobs: [{ type: mongoose.Schema.Types.ObjectId, ref: "Job", default: [] }]
}, { timestamps: true });



module.exports = mongoose.model("CandidateProfile", CandidateProfileSchema);
