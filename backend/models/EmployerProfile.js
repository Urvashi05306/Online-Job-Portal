const mongoose = require("mongoose");

const EmployerProfileSchema = new mongoose.Schema(
  {
   
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true, 
    },

    logo: { type: String }, 

    employerName: {
      type: String,
      required: [true, "Employer name is required"],
      minlength: 2,
      maxlength: 100,
    },

    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true,
      match: [/^\S+@\S+\.\S+$/, "Please enter a valid email"],
    },

    phone: {
      type: String,
      match: [/^[0-9\s\-\+]{7,15}$/, "Invalid phone number"],
    },

    website: {
      type: String,
      match: [/^(https?:\/\/)?([\w-]+(\.[\w-]+)+)([\/\w-]*)*$/, "Invalid website URL"],
    },

    founded: { type: String },

    companySize: {
      type: String,
      enum: ["1-10", "10-50", "50-100", "100-500", "500+"], 
    },

    categories: { type: String },

    introVideo: {
      type: String,
      match: [/^https?:\/\/.+/, "Invalid video URL"],
    },

    about: { type: String },
  },
  { timestamps: true }
);

module.exports = mongoose.model("EmployerProfile", EmployerProfileSchema);
