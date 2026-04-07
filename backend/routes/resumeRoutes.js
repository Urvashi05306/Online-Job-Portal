const express = require("express");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const pdfParse = require("pdf-parse");
const Resume = require("../models/Resume");
const { GoogleGenerativeAI } = require("@google/generative-ai");

const router = express.Router();

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = "uploads/";
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) =>
    cb(null, "resume-" + Date.now() + path.extname(file.originalname)),
});

const upload = multer({ 
  storage,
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

let genAI, model;
if (process.env.GEMINI_API_KEY) {
  genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });

  
} else {
  console.warn("GEMINI_API_KEY not found. Resume parsing will be disabled.");
}

router.post("/upload-resume", upload.single("resume"), async (req, res) => {
  try {
    const { candidateId } = req.body;
    
    if (!req.file) {
      return res.status(400).json({ error: "No file uploaded" });
    }
    
    if (!candidateId) {
      fs.unlinkSync(req.file.path);
      return res.status(400).json({ error: "candidateId required" });
    }

    console.log("Processing resume for candidate:", candidateId);

    let resume = await Resume.findOne({ candidateId });
    if (resume && resume.filePath !== "manually-created" && fs.existsSync(resume.filePath)) {
      fs.unlinkSync(resume.filePath);
    }

    resume = new Resume({
      candidateId,
      filePath: req.file.path,
      originalName: req.file.originalname,
    });

    const pdfBuffer = fs.readFileSync(req.file.path);
    const pdfData = await pdfParse(pdfBuffer);
    const resumeText = pdfData.text;

    console.log("Resume text extracted, length:", resumeText.length);

    let parsedData = {};

    if (model) {
      try {
        const prompt = `
Extract the following information from this resume text and return ONLY valid JSON without any markdown formatting or additional text:

Resume Text:
${resumeText}

Required JSON structure:
{
  "personalInfo": {
    "firstName": "",
    "lastName": "", 
    "email": "",
    "phone": "",
    "address": "",
    "linkedIn": "",
    "github": "",
    "portfolio": "",
    "summary": ""
  },
  "education": [
    {
      "degree": "",
      "institute": "",
      "startYear": "",
      "endYear": "",
      "description": ""
    }
  ],
  "work": [
    {
      "role": "",
      "company": "",
      "startYear": "", 
      "endYear": "",
      "description": ""
    }
  ],
  "projects": [
    {
      "name": "",
      "technologies": "",
      "description": "",
      "link": ""
    }
  ],
  "skills": [],
  "certifications": [
    {
      "name": "",
      "issuer": "",
      "date": "",
      "credentialLink": ""
    }
  ],
  "achievements": [],
  "languages": [
    {
      "language": "",
      "proficiency": ""
    }
  ]
}

Return ONLY the JSON object. No other text.`;

        const result = await model.generateContent(prompt);
        let aiText = result.response.text();
        
        aiText = aiText.replace(/```json|```/g, "").trim();
        
        const jsonStart = aiText.indexOf('{');
        const jsonEnd = aiText.lastIndexOf('}') + 1;
        if (jsonStart !== -1 && jsonEnd !== -1) {
          aiText = aiText.substring(jsonStart, jsonEnd);
        }

        console.log("AI Response:", aiText);

        try {
          parsedData = JSON.parse(aiText);
          console.log("Successfully parsed AI response");
        } catch (parseError) {
          console.error("JSON parse error:", parseError);
          console.log("Raw AI text that failed to parse:", aiText);
          parsedData = await basicResumeParse(resumeText);
        }
      } catch (aiError) {
        console.error("AI parsing error:", aiError);
        parsedData = await basicResumeParse(resumeText);
      }
    } else {
      console.log("Using basic resume parsing");
      parsedData = await basicResumeParse(resumeText);
    }

resume.parsedData = parsedData;
await resume.save();

res.json({ 
  message: "Resume uploaded & parsed successfully", 
  resume: resume,
  parsedData: parsedData,
  aiRaw: typeof aiText !== "undefined" ? aiText : null,   
  parsingUsed: model ? "ai" : "basic"                    
});


  } catch (err) {
    console.error("Upload resume error:", err);
    
    if (req.file && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }
    
    res.status(500).json({ 
      error: "Failed to process resume", 
      details: err.message 
    });
  }
});


async function basicResumeParse(resumeText) {
  const parsedData = {
    personalInfo: {},
    education: [],
    work: [],
    projects: [],
    skills: [],
    certifications: [],
    achievements: [],
    languages: []
  };

  try {

    const emailMatch = resumeText.match(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/);
    if (emailMatch) {
      parsedData.personalInfo.email = emailMatch[0];
    }


    const phoneMatch = resumeText.match(/(\+?(\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4})/);
    if (phoneMatch) {
      parsedData.personalInfo.phone = phoneMatch[0];
    }


    const lines = resumeText.split('\n').filter(line => line.trim().length > 0);
    if (lines.length > 0) {
      const nameParts = lines[0].trim().split(/\s+/);
      if (nameParts.length >= 2) {
        parsedData.personalInfo.firstName = nameParts[0];
        parsedData.personalInfo.lastName = nameParts.slice(1).join(' ');
      }
    }


    const commonSkills = ['JavaScript', 'Python', 'Java', 'React', 'Node.js', 'HTML', 'CSS', 'SQL', 'MongoDB', 'AWS'];
    const foundSkills = commonSkills.filter(skill => 
      resumeText.toLowerCase().includes(skill.toLowerCase())
    );
    parsedData.skills = foundSkills;

    console.log("Basic parsing completed:", parsedData);
    return parsedData;
  } catch (error) {
    console.error("Basic parsing error:", error);
    return parsedData;
  }
}


router.post("/save-resume/:candidateId", async (req, res) => {
  try {
    const { candidateId } = req.params;
    const { parsedData } = req.body;

    console.log("Saving resume for candidate:", candidateId, parsedData);

    if (!parsedData) {
      return res.status(400).json({ error: "No data provided to save" });
    }


    let resume = await Resume.findOne({ candidateId });
    
    if (resume) {

      resume.parsedData = parsedData;
      resume.uploadedAt = new Date();
    } else {
      
      resume = new Resume({
        candidateId,
        parsedData,
        filePath: "manually-created",
        originalName: "Manually Created Resume"
      });
    }
    
    await resume.save();
    
    res.json({ 
      message: "Resume saved successfully", 
      resume: {
        _id: resume._id,
        candidateId: resume.candidateId,
        parsedData: resume.parsedData
      }
    });
    
  } catch (err) {
    console.error("Save resume error:", err);
    res.status(500).json({ 
      error: "Failed to save resume", 
      details: err.message 
    });
  }
});


router.get("/get-resume/:candidateId", async (req, res) => {
  try {
    const { candidateId } = req.params;
    console.log("Fetching resume for candidate:", candidateId);
    
    const resume = await Resume.findOne({ candidateId });
    
    if (!resume) {
      return res.status(404).json({ 
        error: "Resume not found",
        message: "No resume found for this user" 
      });
    }
    
    res.json({
      _id: resume._id,
      candidateId: resume.candidateId,
      parsedData: resume.parsedData || {},
      uploadedAt: resume.uploadedAt
    });
    
  } catch (err) {
    console.error("Get resume error:", err);
    res.status(500).json({ 
      error: "Failed to fetch resume",
      details: err.message 
    });
  }
});


router.delete("/delete-resume/:candidateId", async (req, res) => {
  try {
    const { candidateId } = req.params;
    const resume = await Resume.findOne({ candidateId });
    
    if (resume) {
     
      if (resume.filePath !== "manually-created" && fs.existsSync(resume.filePath)) {
        fs.unlinkSync(resume.filePath);
      }
      await Resume.deleteOne({ candidateId });
      res.json({ message: "Resume deleted successfully" });
    } else {
      res.status(404).json({ error: "Resume not found" });
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get("/download-resume/:candidateId", async (req, res) => {
  try {
    const { candidateId } = req.params;
    console.log("Download request for candidate:", candidateId);
    
    const resume = await Resume.findOne({ candidateId });
    
    if (!resume) {
      return res.status(404).json({ error: "Resume not found" });
    }

    
    if (resume.filePath && resume.filePath !== "manually-created" && fs.existsSync(resume.filePath)) {
      const fileName = resume.originalName || `resume_${candidateId}.pdf`;
      
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
      
      const fileStream = fs.createReadStream(resume.filePath);
      fileStream.pipe(res);
    } else {

      return res.status(404).json({ 
        error: "PDF file not found",
        message: "Resume data exists but no PDF file is available" 
      });
    }
  } catch (err) {
    console.error("Download resume error:", err);
    res.status(500).json({ 
      error: "Failed to download resume",
      details: err.message 
    });
  }
});



module.exports = router;
