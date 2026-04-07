const express = require("express");
const multer = require("multer");
const path = require("path");
const Application = require("../models/Application");
const JobPost = require("../models/JobPost"); 
const CandidateProfile = require("../models/CandidateProfile");
const auth = require("../middleware/auth");
const router = express.Router();
const fs = require("fs"); 

const buildCandidateName = (candidateUser, candidateProfile) => {
  if (candidateProfile?.fullName) return candidateProfile.fullName;
  if (candidateUser?.fullName) return candidateUser.fullName;

  const joinedName = [candidateUser?.firstName, candidateUser?.lastName]
    .filter(Boolean)
    .join(" ")
    .trim();

  return joinedName || candidateUser?.email || "Unknown Candidate";
};

const enrichApplicationsWithCandidateProfiles = async (applications) => {
  const candidateIds = applications
    .map((app) => app?.candidateId?._id || app?.candidateId)
    .filter(Boolean)
    .map((id) => id.toString());

  if (!candidateIds.length) {
    return applications;
  }

  const profiles = await CandidateProfile.find({ userId: { $in: candidateIds } }).select(
    "userId fullName phone experience categories profilePhoto"
  );

  const profileByUserId = new Map(
    profiles.map((profile) => [profile.userId.toString(), profile.toObject()])
  );

  return applications.map((app) => {
    const appObj = app.toObject ? app.toObject() : app;
    const candidateUser = appObj.candidateId;
    const candidateUserId = (candidateUser?._id || candidateUser || "").toString();
    const candidateProfile = profileByUserId.get(candidateUserId);

    if (!candidateUser) {
      return appObj;
    }

    return {
      ...appObj,
      candidateId: {
        ...candidateUser,
        fullName: buildCandidateName(candidateUser, candidateProfile),
        phone: candidateProfile?.phone || candidateUser?.phone || "",
        experience: candidateProfile?.experience || candidateUser?.experience || "",
        categories: candidateProfile?.categories || candidateUser?.categories || "",
        profilePhoto: candidateProfile?.profilePhoto || candidateUser?.profilePhoto || "",
      },
    };
  });
};

const resumeStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, 'uploads/resumes/');
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, 'resume-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({
  storage: resumeStorage,
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'application/pdf') {
      cb(null, true);
    } else {
      cb(new Error('Only PDF files are allowed'), false);
    }
  },
  limits: {
    fileSize: 5 * 1024 * 1024 
  }
});

router.post("/apply", auth, upload.single('resume'), async (req, res) => {
  try {
    console.log("Request body:", req.body);
    console.log("Request file:", req.file);

    const { jobId, candidateId, coverLetter } = req.body;

    if (!jobId || !candidateId) {
      return res.status(400).json({ 
        message: "jobId and candidateId are required" 
      });
    }

    const existingApplication = await Application.findOne({
      jobId,
      candidateId
    });

    if (existingApplication) {
      return res.status(400).json({ message: "Already applied to this job" });
    }

    const application = new Application({
      jobId,
      candidateId,
      resumePath: req.file ? req.file.path : null,
      coverLetter: coverLetter || "",
      status: "applied",
      appliedAt: new Date()
    });

    await application.save();

    await application.populate("jobId", "jobTitle employerProfileId");
    await application.populate("candidateId", "firstName lastName email");

    console.log("Application created successfully:", {
      id: application._id,
      jobId: application.jobId,
      candidateId: application.candidateId,
      status: application.status
    });

    res.status(201).json({
      message: "Application submitted successfully",
      application
    });
  } catch (error) {
    console.error("Application error:", error);
    
    if (error instanceof multer.MulterError) {
      if (error.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ message: "File too large. Maximum size is 5MB" });
      }
    }
    
    res.status(500).json({ message: "Server error" });
  }
});

router.get("/user/:userId/count", async (req, res) => {
  try {
    const { userId } = req.params;

    const count = await Application.countDocuments({ candidateId: userId });
    
    res.json({ count });
  } catch (error) {
    console.error("Get user application count error:", error);
    res.status(500).json({ message: "Server error" });
  }
});

router.get("/my/count", auth, async (req, res) => {
  try {
    const userId = req.user.id;

    const count = await Application.countDocuments({ candidateId: userId });
    
    res.json({ count });
  } catch (error) {
    console.error("Get my application count error:", error);
    res.status(500).json({ message: "Server error" });
  }
});



router.get("/resume/:applicationId", auth, async (req, res) => {
  try {
    const { applicationId } = req.params;


    const application = await Application.findById(applicationId);
    if (!application) {
      return res.status(404).json({ message: "Application not found" });
    }


    if (!application.resumePath) {
      return res.status(404).json({ message: "Resume not found" });
    }


    const resumePath = path.join(__dirname, '..', application.resumePath);


    if (!fs.existsSync(resumePath)) {
      return res.status(404).json({ message: "Resume file not found on server" });
    }


    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${path.basename(resumePath)}"`);


    const fileStream = fs.createReadStream(resumePath);
    fileStream.pipe(res);

  } catch (error) {
    console.error("Download resume error:", error);
    res.status(500).json({ message: "Server error" });
  }
});


router.get("/job/:jobId", auth, async (req, res) => {
  try {
    const { jobId } = req.params;
    
    console.log("=== APPLICATIONS API CALLED ===");
    console.log("Job ID:", jobId);
    console.log("User ID:", req.user.id);
    

    if (!jobId || jobId === "undefined" || jobId.length !== 24 || !/^[0-9a-fA-F]+$/.test(jobId)) {
      console.log("Invalid job ID format");
      return res.status(400).json({ message: "Invalid job ID" });
    }
    

    const job = await JobPost.findOne({ _id: jobId, userId: req.user.id });
    if (!job) {
      console.log("Job not found or access denied");
      return res.status(404).json({ message: "Job not found or access denied" });
    }
    
    console.log("Job found:", job.jobTitle);
    
    const applications = await Application.find({ jobId })
      .populate("candidateId", "firstName lastName email")
      .sort({ appliedAt: -1 });

    const enrichedApplications = await enrichApplicationsWithCandidateProfiles(applications);

    console.log(`Found ${applications.length} applications for job ${jobId}`);
    console.log("Applications:", applications);
    
    res.json(enrichedApplications);
  } catch (error) {
    console.error("Get applications error:", error);
    res.status(500).json({ message: "Server error" });
  }
});


router.get("/employer/shortlisted-count", auth, async (req, res) => {
  try {

    const employerJobs = await JobPost.find({ userId: req.user.id }).select("_id");

    if (!employerJobs.length) {
      return res.json({ totalShortlisted: 0 });
    }

    const jobIds = employerJobs.map(job => job._id);


    const totalShortlisted = await Application.countDocuments({
      jobId: { $in: jobIds },
      status: "shortlisted",
    });

    res.json({ totalShortlisted });
  } catch (error) {
    console.error("Error fetching shortlisted count:", error);
    res.status(500).json({ message: "Server error" });
  }
});


router.patch("/:id/status", auth, async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;


    const validStatuses = ["applied", "viewed", "shortlisted", "accepted", "rejected"];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ message: "Invalid status" });
    }

    const application = await Application.findByIdAndUpdate(
      id,
      { status },
      { new: true }
    );

    if (!application) {
      return res.status(404).json({ message: "Application not found" });
    }

    res.json({
      message: "Application status updated",
      application
    });
  } catch (error) {
    console.error("Update application status error:", error);
    res.status(500).json({ message: "Server error" });
  }
});


router.get("/employer/shortlisted", auth, async (req, res) => {
  try {

    const employerJobs = await JobPost.find({ userId: req.user.id });
    const jobIds = employerJobs.map(job => job._id);
    

    const shortlistedApplications = await Application.find({
      jobId: { $in: jobIds },
      status: "shortlisted"
    })
    .populate("candidateId", "firstName lastName email")
    .populate("jobId", "jobTitle")
    .sort({ appliedAt: -1 });

    const enrichedShortlisted = await enrichApplicationsWithCandidateProfiles(shortlistedApplications);

    res.json(enrichedShortlisted);
  } catch (error) {
    console.error("Get shortlisted applications error:", error);
    res.status(500).json({ message: "Server error" });
  }
});

router.get("/job/:jobId/count", auth, async (req, res) => {
  try {
    const { jobId } = req.params;

    if (!jobId || jobId === "undefined" || jobId.length !== 24 || !/^[0-9a-fA-F]+$/.test(jobId)) {
      return res.status(400).json({ message: "Invalid job ID" });
    }


    const job = await JobPost.findOne({ _id: jobId, userId: req.user.id });
    if (!job) {
      return res.status(404).json({ message: "Job not found or access denied" });
    }


    const count = await Application.countDocuments({ jobId });

    res.json({ count });
  } catch (error) {
    console.error("Get application count error:", error);
    res.status(500).json({ message: "Server error" });
  }
});



router.get("/user/:userId", async (req, res) => {
  try {
    const { userId } = req.params;

    const applications = await Application.find({ candidateId: userId })
      .populate({
        path: "jobId",
        populate: {
          path: "employerProfileId",
          select: "employerName logo"
        }
      })
      .sort({ appliedAt: -1 });

    res.json(applications);
  } catch (error) {
    console.error("Get user applications error:", error);
    res.status(500).json({ message: "Server error" });
  }
});


router.patch("/:id/status", auth, async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    const application = await Application.findByIdAndUpdate(
      id,
      { status },
      { new: true }
    );

    if (!application) {
      return res.status(404).json({ message: "Application not found" });
    }

    res.json({
      message: "Application status updated",
      application
    });
  } catch (error) {
    console.error("Update application status error:", error);
    res.status(500).json({ message: "Server error" });
  }
});


router.get("/employer/total-count", auth, async (req, res) => {
  try {

    const employerJobs = await JobPost.find({ userId: req.user.id }).select("_id");

    if (!employerJobs.length) {
      return res.json({ totalApplications: 0 });
    }

    const jobIds = employerJobs.map(job => job._id);


    const totalApplications = await Application.countDocuments({
      jobId: { $in: jobIds },
    });

    res.json({ totalApplications });
  } catch (error) {
    console.error("Error fetching total applications:", error);
    res.status(500).json({ message: "Server error" });
  }
});



router.get("/check/:userId/:jobId", async (req, res) => {
  try {
    const { userId, jobId } = req.params;

    const existingApplication = await Application.findOne({
      jobId,
      candidateId: userId
    });

    res.json({ applied: !!existingApplication });
  } catch (error) {
    console.error("Check application error:", error);
    res.status(500).json({ message: "Server error" });
  }
});

router.get("/my", auth, async (req, res) => {
  try {
    const userId = req.user.id;

    const applications = await Application.find({ candidateId: userId })
      .populate({
        path: "jobId",
        populate: {
          path: "employerProfileId",
          select: "employerName logo"
        }
      })
      .sort({ appliedAt: -1 });

    res.json(applications);
  } catch (error) {
    console.error("Get my applications error:", error);
    res.status(500).json({ message: "Server error" });
  }
});


module.exports = router;