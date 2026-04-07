const express = require("express");
const multer = require("multer");
const path = require("path");
const CandidateProfile = require("../models/CandidateProfile");
const auth = require("../middleware/auth");
const Resume = require("../models/Resume");


const router = express.Router();

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, "uploads/"),
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, 'profile-' + uniqueSuffix + path.extname(file.originalname));
  },
});

const upload = multer({ 
  storage,
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed!'), false);
    }
  },
  limits: {
    fileSize: 5 * 1024 * 1024 
  }
});

router.post("/save", auth, upload.single("profilePhoto"), async (req, res) => {
  try {
    let profileData = { ...req.body };


    if (req.file) {
      profileData.profilePhoto = `/uploads/${req.file.filename}`;
    } else if (profileData.profilePhoto === 'null' || profileData.profilePhoto === null) {

      delete profileData.profilePhoto;
    }

    
    if (typeof profileData.languages === 'string') {
      profileData.languages = profileData.languages.split(',').map(lang => lang.trim()).filter(lang => lang);
    }

    
    if (typeof profileData.social === 'string') {
      try {
        profileData.social = JSON.parse(profileData.social);
      } catch (e) {
    
        console.log('Social data parsing failed, using as is');
      }
    }

    
    if (profileData.age) {
      profileData.age = parseInt(profileData.age);
    }

    const updatedProfile = await CandidateProfile.findOneAndUpdate(
      { userId: req.user.id },
      { 
        ...profileData, 
        userId: req.user.id, 
        email: req.user.email 
      },
      { 
        new: true, 
        upsert: true, 
        runValidators: true,
        setDefaultsOnInsert: true
      }
    );

    res.json({ 
      message: "Profile saved successfully", 
      profile: updatedProfile 
    });
  } catch (err) {
    console.error("Save profile error:", err);
    
    if (err.name === 'ValidationError') {
      const errors = Object.values(err.errors).map(e => e.message);
      return res.status(400).json({ 
        error: "Validation failed", 
        details: errors 
      });
    }
    
    res.status(500).json({ 
      error: err.message || "Server error during profile save" 
    });
  }
});


router.get("/me", auth, async (req, res) => {
  try {
    const profile = await CandidateProfile.findOne({ userId: req.user.id });
    if (!profile) {
      return res.status(404).json({ message: "Profile not found" });
    }

    res.json({
      ...profile.toObject(),
      hiddenJobs: profile.hiddenJobs || [],
      permanentlyDeletedJobs: profile.permanentlyDeletedJobs || []
    });
  } catch (err) {
    console.error("Get profile error:", err);
    res.status(500).json({ message: "Server error" });
  }
});


router.get("/:id", async (req, res) => {
  try {
    let profile = await CandidateProfile.findById(req.params.id);
    if (!profile) {
      profile = await CandidateProfile.findOne({ userId: req.params.id });
    }
    if (!profile) return res.status(404).json({ message: "Candidate not found" });
    

    let resumeData = null;
    const candidateIdForResume = profile.userId || profile._id;
    
    try {
      const resumeRes = await Resume.findOne({ candidateId: candidateIdForResume });
      if (resumeRes) {
        resumeData = {
          _id: resumeRes._id,
          candidateId: resumeRes.candidateId,
          parsedData: resumeRes.parsedData || {},
          uploadedAt: resumeRes.uploadedAt
        };
      }
    } catch (resumeErr) {
      console.log("No resume data found:", resumeErr.message);
    }
    
    res.json({
      ...profile.toObject(),
      resumeData: resumeData 
    });
  } catch (err) {
    console.error("Error fetching candidate:", err);
    res.status(500).json({ message: "Server error" });
  }
});


router.patch("/hide-job/:jobId", auth, async (req, res) => {
  try {
    const { jobId } = req.params;
    

    if (!jobId || jobId === "undefined") {
      return res.status(400).json({ message: "Invalid job ID" });
    }
    
    const profile = await CandidateProfile.findOneAndUpdate(
      { userId: req.user.id },
      { $addToSet: { hiddenJobs: jobId } },
      { new: true }
    );
    
    if (!profile) {
      return res.status(404).json({ message: "Candidate profile not found" });
    }
    
    res.json({ 
      message: "Job hidden successfully", 
      hiddenJobs: profile.hiddenJobs || [] 
    });
  } catch (err) {
    console.error("Hide job error:", err);
    res.status(500).json({ message: "Server error" });
  }
});


router.patch("/restore-hidden", auth, async (req, res) => {
  try {
    const profile = await CandidateProfile.findOneAndUpdate(
      { userId: req.user.id },
      { $set: { hiddenJobs: [] } },
      { new: true }
    );
    res.json({ message: "Hidden jobs restored", hiddenJobs: [] });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});


router.patch("/permanent-delete", auth, async (req, res) => {
  try {

    const currentProfile = await CandidateProfile.findOne({ userId: req.user.id });
    if (!currentProfile) {
      return res.status(404).json({ message: "Profile not found" });
    }

    const profile = await CandidateProfile.findOneAndUpdate(
      { userId: req.user.id },
      {
        $push: { permanentlyDeletedJobs: { $each: currentProfile.hiddenJobs || [] } },
        $set: { hiddenJobs: [] }
      },
      { new: true }
    );
    
    res.json({ 
      message: "Jobs permanently deleted", 
      permanentlyDeletedJobs: profile.permanentlyDeletedJobs 
    });
  } catch (err) {
    console.error("Permanent delete error:", err);
    res.status(500).json({ message: "Server error" });
  }
});


router.get("/", async (req, res) => {
  try {
    const candidates = await CandidateProfile.find().select(
      "fullName email location categories experience profilePhoto resumeUrl userId"
    );

    if (!candidates || candidates.length === 0) {
      return res.status(404).json({ message: "No candidates found" });
    }

    res.json(candidates);
  } catch (err) {
    console.error("Error fetching candidates:", err);
    res.status(500).json({ message: "Server error fetching candidates" });
  }
});


module.exports = router;
