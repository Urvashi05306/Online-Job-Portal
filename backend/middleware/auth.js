const jwt = require("jsonwebtoken");

module.exports = function (req, res, next) {
  try {
    const token = req.header("Authorization")?.replace("Bearer ", "");
    if (!token) {
      return res.status(401).json({ message: "No token, authorization denied" });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded;
    next();
  } catch (err) {
    console.error("Auth middleware error:", err.message);
    
    if (err.name === "TokenExpiredError") {
      return res.status(401).json({ 
        message: "Token expired", 
        code: "TOKEN_EXPIRED" 
      });
    }
    
    res.status(401).json({ message: "Token is not valid" });
  }
};