const mongoose = require("mongoose");

const UserSchema = new mongoose.Schema(
  {
    role: { type: String, enum: ["candidate", "employer"], required: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true },
    firstName: { type: String, required: true },
    lastName: { type: String, required: true },
    emailVerified: { type: Boolean, default: false }, 
    otp: { type: String }, 
    otpExpires: { type: Date },
    savedJobs: [{ type: mongoose.Schema.Types.ObjectId, ref: "JobPost" }],
   lastJobAlertCheck: {
  type: Date,
  default: new Date(), 
}

  },
  { timestamps: true }
);

module.exports = mongoose.model("User", UserSchema);
