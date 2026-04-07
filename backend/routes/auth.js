const express = require("express");
const bcrypt = require("bcryptjs");
const nodemailer = require("nodemailer");
const User = require("../models/User");
const router = express.Router();
const jwt = require("jsonwebtoken");
const JobPost = require("../models/JobPost")
let otpStore = {}; 

router.post("/signup", async (req, res) => {
  try {
    const { role, email, password, firstName, lastName } = req.body;

    if (!role || !email || !password || !firstName || !lastName) {
      return res.status(400).json({ message: "All fields are required" });
    }

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ message: "Email already registered" });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const newUser = new User({
      role,
      email,
      password: hashedPassword,
      firstName,
      lastName,
    });

    await newUser.save();

    res.status(201).json({ message: "Signup successful", userId: newUser._id });
  } catch (error) {
    console.error("Signup error:", error);
    res.status(500).json({ message: "Server error" });
  }
});

const transporter = nodemailer.createTransport({
  host: "smtp.gmail.com",
  port: 465,
  secure: true,
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ email });
    if (!user)
      return res.status(400).json({ message: "Invalid email or password" });

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch)
      return res.status(400).json({ message: "Invalid email or password" });

    if (user.emailVerified) {
      const token = jwt.sign(
        { id: user._id, email: user.email },
        process.env.JWT_SECRET,
        { expiresIn: "1h" }
      );

      return res.status(200).json({
        message: "Login successful",
        verified: true,
        role: user.role,
        token,
        userId: user._id,
        firstName: user.firstName,
      });
    }

    // generate 6-digit OTP, store with expiry (5 minutes)
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    otpStore[email] = { code: otp, expiresAt: Date.now() + 5 * 60 * 1000 };

    try {
      await transporter.sendMail({
        from: process.env.EMAIL_USER,
        to: email,
        subject: "Your OTP code",
        text: `Your OTP code is: ${otp}. It expires in 5 minutes.`,
      });
    } catch (emailErr) {
      console.error("Error sending OTP email:", emailErr);
      return res.status(500).json({ message: "Failed to send OTP email" });
    }

    return res.status(200).json({
      message: "OTP sent",
      verified: false,
      email,
      role: user.role,
      userId: user._id,
      firstName: user.firstName,
    });
  } catch (err) {
    console.error("Login error:", err);
    res.status(500).json({ message: "Server error" });
  }
});


router.post("/verify-otp", async (req, res) => {
  try {
    const { email, otp } = req.body;
    const user = await User.findOne({ email });
    const record = otpStore[email];
    if (!record) {
      return res.status(400).json({ message: "No OTP requested for this email" });
    }

    if (Date.now() > record.expiresAt) {
      delete otpStore[email];
      return res.status(400).json({ message: "OTP expired" });
    }

    if (record.code != otp) {
      return res.status(400).json({ message: "Invalid OTP" });
    }

    await User.updateOne({ email }, { emailVerified: true });
    delete otpStore[email];

    const token = jwt.sign({ id: user._id, email: user.email }, process.env.JWT_SECRET, { expiresIn: "1h" });

    return res.status(200).json({
      message: "Email verified successfully",
      verified: true,
      role: user.role,
      token,
      userId: user._id,
      firstName: user.firstName,
    });
  } catch (err) {
    console.error("Verify OTP error:", err);
    res.status(500).json({ message: "Server error" });
  }
});


router.get("/saved-jobs/:userId/count", async (req, res) => {
  try {
    const user = await User.findById(req.params.userId);
    if (!user) return res.status(404).json({ message: "User not found" });

    const count = user.savedJobs ? user.savedJobs.length : 0;
    res.json({ count });
  } catch (err) {
    console.error("Saved jobs count error:", err);
    res.status(500).json({ message: "Server error" });
  }
});


router.post("/save-job", async (req, res) => {
  try {
    const { userId, jobId } = req.body;

    const user = await User.findById(userId);
    if (!user) return res.status(404).json({ message: "User not found" });

    if (!user.savedJobs.includes(jobId)) {
      user.savedJobs.push(jobId);
      await user.save();
    }

    res.json({ message: "Job saved", savedJobs: user.savedJobs });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});


router.post("/unsave-job", async (req, res) => {
  try {
    const { userId, jobId } = req.body;

    const user = await User.findById(userId);
    if (!user) return res.status(404).json({ message: "User not found" });

    user.savedJobs = user.savedJobs.filter(
      (savedId) => savedId.toString() !== jobId
    );
    await user.save();

    res.json({ message: "Job removed", savedJobs: user.savedJobs });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

router.get("/saved-jobs/:userId", async (req, res) => {
  try {
    const user = await User.findById(req.params.userId);
    if (!user) return res.status(404).json({ message: "User not found" });

    res.json({ savedJobs: user.savedJobs || [] });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});


router.post("/change-password", async (req, res) => {
  try {
    const { email, currentPassword, newPassword } = req.body;

    if (!email || !currentPassword || !newPassword) {
      return res.status(400).json({ message: "All fields are required" });
    }


    const user = await User.findOne({ email });
    if (!user) {
      return res.status(400).json({ message: "User not found" });
    }


    const isMatch = await bcrypt.compare(currentPassword, user.password);
    if (!isMatch) {
      return res.status(400).json({ message: "Current password is incorrect" });
    }


    const hashedPassword = await bcrypt.hash(newPassword, 10);


    user.password = hashedPassword;
    await user.save();

    res.json({ message: "Password changed successfully" });
  } catch (error) {
    console.error("Change password error:", error);
    res.status(500).json({ message: "Server error" });
  }
});

// Reset password without current password (for "forgot password" flow)
router.post("/reset-password", async (req, res) => {
  try {
    const { email, newPassword } = req.body;

    if (!email || !newPassword) {
      return res.status(400).json({ message: "Email and new password are required" });
    }

    const user = await User.findOne({ email });
    if (!user) return res.status(404).json({ message: "User not found" });

    const hashedPassword = await bcrypt.hash(newPassword, 10);
    user.password = hashedPassword;
    await user.save();

    return res.json({ message: "Password reset successfully" });
  } catch (err) {
    console.error("Reset password error:", err);
    res.status(500).json({ message: "Server error" });
  }
});

module.exports = router;
