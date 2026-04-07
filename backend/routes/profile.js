const express = require("express");
const multer = require("multer");
const path = require("path");
const Profile = require("../models/EmployerProfile");
const auth = require("../middleware/auth");

const router = express.Router();

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, "uploads/"),
  filename: (req, file, cb) => cb(null, Date.now() + path.extname(file.originalname)),
});
const upload = multer({ storage });

router.post("/save", auth, upload.single("logo"), async (req, res) => {
  try {
    const profileData = req.body;

    if (req.file) {
      profileData.logo = `/uploads/${req.file.filename}`;
    }

    const updatedProfile = await Profile.findOneAndUpdate(
      { userId: req.user.id }, 
      { ...profileData, userId: req.user.id, email: req.user.email },
      { new: true, upsert: true, runValidators: true }
    );

    res.json({
      message: "Profile saved successfully",
      profile: updatedProfile,
      id: updatedProfile._id,
    });
  } catch (err) {
    console.error(err);
    res.status(400).json({ error: err.message || "Validation error" });
  }
});

router.get("/", async (req, res) => {
  try {
    const profile = await Profile.findOne({ email: req.query.email || "employer@fakeuser.com" });
    res.status(200).json(profile);
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

router.get("/me", auth, async (req, res) => {
  try {
    const profile = await Profile.findOne({ userId: req.user.id });
    if (!profile) {
      return res.status(404).json({ message: "Profile not found" });
    }
    res.json(profile);
  } catch (err) {
    console.error("Error fetching profile:", err);
    res.status(500).json({ message: "Server error" });
  }
});

router.get("/:id", async (req, res) => {
  try {
    const profile = await Profile.findById(req.params.id);
    if (!profile) {
      return res.status(404).json({ message: "Profile not found" });
    }
    res.json(profile);
  } catch (err) {
    console.error("Error fetching profile:", err);
    res.status(500).json({ message: "Server error" });
  }
});

router.get("/profile-by-user/:userId", async (req, res) => {
  try {
    const profile = await Profile.findOne({ userId: req.params.userId });
    if (!profile) {
      return res.status(404).json({ message: "Profile not found" });
    }
    res.json(profile);
  } catch (err) {
    console.error("Error fetching profile:", err);
    res.status(500).json({ message: "Server error" });
  }
});

module.exports = router;
