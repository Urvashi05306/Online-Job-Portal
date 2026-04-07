const mongoose = require("mongoose");

const resumeSchema = new mongoose.Schema({
  candidateId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },
  filePath: { type: String, required: true },
  originalName: { type: String, required: true },
  parsedData: { type: Object },
  uploadedAt: { type: Date, default: Date.now },
});

module.exports = mongoose.model("Resume", resumeSchema);
