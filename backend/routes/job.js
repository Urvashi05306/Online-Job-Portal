const express = require("express");
const router = express.Router();
const auth = require("../middleware/auth");
const JobPost = require("../models/JobPost");
const Application = require("../models/Application"); 
const User = require("../models/User"); 
const mongoose = require("mongoose");

router.post("/", auth, async (req, res) => {
  try {
    const jobCount = await JobPost.countDocuments({ userId: req.user.id });
    if (jobCount >= 10) {
      return res.status(400).json({
        message: "You have exceeded your free limit of 10 jobs. Please upgrade your package.",
      });
    }

    const employerProfile = await require("../models/EmployerProfile").findOne({ userId: req.user.id });
    if (!employerProfile) {
      return res.status(400).json({ message: "Please create an employer profile before posting jobs" });
    }

    const job = new JobPost({
      ...req.body,
      userId: req.user.id,
      employerProfileId: employerProfile._id,
    });

    await job.save();
    res.status(201).json({ message: "Job created successfully", job });
  } catch (err) {
    console.error("Job create error:", err);
    res.status(500).json({ message: "Server error" });
  }
});



router.get("/", auth, async (req, res) => {
  try {
    const jobs = await JobPost.find({ userId: req.user.id }).sort({ createdAt: -1 });
    res.status(200).json(jobs);
  } catch (err) {
    console.error("Get jobs error:", err);
    res.status(500).json({ message: "Server error" });
  }
});


router.get("/alerts/:userId", async (req, res) => {
  try {
    const user = await User.findById(req.params.userId);
    if (!user) return res.status(404).json({ message: "User not found" });


    if (!user.lastJobAlertCheck) {
      user.lastJobAlertCheck = new Date();
      await user.save();
      return res.json({ count: 0 });
    }


    const newJobsCount = await JobPost.countDocuments({
      status: "published",
      createdAt: { $gt: user.lastJobAlertCheck },
    });

    res.json({ count: newJobsCount });
  } catch (err) {
    console.error("Job alert count error:", err);
    res.status(500).json({ message: "Server error" });
  }
});


router.get("/public/:id", async (req, res) => {
  try {
    const { id } = req.params;
    

    if (!id || id === "undefined") {
      return res.status(400).json({ message: "Invalid job ID" });
    }
    
    const job = await JobPost.findById(id).populate("employerProfileId");
    if (!job) return res.status(404).json({ message: "Job not found" });
    
    res.json(job);
  } catch (err) {
    console.error("Get public job error:", err);
    res.status(500).json({ message: "Server error" });
  }
});


router.post("/alerts/reset/:userId", async (req, res) => {
  try {
    const user = await User.findById(req.params.userId);
    if (!user) return res.status(404).json({ message: "User not found" });

    user.lastJobAlertCheck = new Date();
    await user.save();

    res.json({ message: "Job alerts reset successfully" });
  } catch (err) {
    console.error("Job alert reset error:", err);
    res.status(500).json({ message: "Server error" });
  }
});




router.get("/all", async (req, res) => {
  try {
    const jobs = await JobPost.find({ status: "published" })
      .populate("employerProfileId", "employerName logo about website email phone companySize founded categories") // ✅ full profile details
      .sort({ createdAt: -1 });

    res.status(200).json(jobs);
  } catch (err) {
    console.error("Get all jobs error:", err);
    res.status(500).json({ message: "Server error" });
  }
});


router.put("/:id", auth, async (req, res) => {
  try {
    const { id } = req.params;
    
    if (!id || id === "undefined" || id.length !== 24 || !/^[0-9a-fA-F]+$/.test(id)) {
      return res.status(400).json({ message: "Invalid job ID" });
    }
    
    const job = await JobPost.findOneAndUpdate(
      { _id: id, userId: req.user.id },
      req.body,
      { new: true }
    );
    if (!job) return res.status(404).json({ message: "Job not found" });
    res.json(job);
  } catch (err) {
    console.error("Update job error:", err);
    res.status(500).json({ message: "Server error" });
  }
});

router.delete("/:id", auth, async (req, res) => {
  try {
    const jobId = req.params.id;

    if (!jobId || jobId === "undefined" || jobId.length !== 24 || !/^[0-9a-fA-F]+$/.test(jobId)) {
      return res.status(400).json({ message: "Invalid job ID" });
    }

    const job = await JobPost.findOne({ _id: jobId, userId: req.user.id });
    if (!job) {
      return res.status(404).json({ message: "Job not found or you don't have permission to delete it" });
    }

    await Application.deleteMany({ jobId: jobId });

    await User.updateMany(
      { savedJobs: jobId },
      { $pull: { savedJobs: jobId } }
    );

    await User.updateMany(
      { 
        $or: [
          { hiddenJobs: jobId },
          { permanentlyDeletedJobs: jobId }
        ]
      },
      { 
        $pull: { 
          hiddenJobs: jobId,
          permanentlyDeletedJobs: jobId
        }
      }
    );

    await JobPost.findByIdAndDelete(jobId);

    res.json({ message: "Job and all references deleted successfully" });
  } catch (err) {
    console.error("Error deleting job:", err);
    
    if (err.name === 'CastError') {
      return res.status(400).json({ message: "Invalid job ID format" });
    }
    
    res.status(500).json({ 
      message: "Failed to delete job",
      error: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
});



router.patch("/:id/toggle-lock", auth, async (req, res) => {
  try {
    const { id } = req.params;
    
    if (!id || id === "undefined" || id.length !== 24 || !/^[0-9a-fA-F]+$/.test(id)) {
      return res.status(400).json({ message: "Invalid job ID" });
    }
    
    const job = await JobPost.findOne({ _id: id, userId: req.user.id });
    if (!job) return res.status(404).json({ message: "Job not found" });
    job.status = job.status === "published" ? "locked" : "published";
    await job.save();
    res.json({ message: "Job status updated", job });
  } catch (err) {
    console.error("Toggle lock error:", err);
    res.status(500).json({ message: "Server error" });
  }
});

router.get("/:id", auth, async (req, res) => {
  try {
    const { id } = req.params;
    
    if (!id || id === "undefined" || id.length !== 24 || !/^[0-9a-fA-F]+$/.test(id)) {
      return res.status(400).json({ message: "Invalid job ID" });
    }
    
    const job = await JobPost.findOne({ _id: id, userId: req.user.id });
    if (!job) return res.status(404).json({ message: "Job not found" });
    res.json(job);
  } catch (err) {
    console.error("Get job details error:", err);
    res.status(500).json({ message: "Server error" });
  }
});

module.exports = router;
