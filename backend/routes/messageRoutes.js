const express = require("express");
const router = express.Router();
const auth = require("../middleware/auth");
const Message = require("../models/Message");
const User = require("../models/User");
const CandidateProfile = require("../models/CandidateProfile");
const EmployerProfile = require("../models/EmployerProfile");

router.post("/", auth, async (req, res) => {
  try {
    const { receiverId, message } = req.body;

    if (!receiverId || !message.trim()) {
      return res.status(400).json({ message: "Receiver and message are required" });
    }

    const sender = await User.findById(req.user.id);
    const receiver = await User.findById(receiverId);
    if (!receiver) return res.status(404).json({ message: "Receiver not found" });

    if (sender.role === "candidate") {
      const existingMessages = await Message.findOne({
        $or: [
          { senderId: receiverId, receiverId: req.user.id },
          { senderId: req.user.id, receiverId: receiverId },
        ],
      });

      if (!existingMessages) {
        return res.status(403).json({
          message: "You can’t start a conversation. Wait for an employer to message you first.",
        });
      }
    }

    const newMessage = new Message({
      senderId: req.user.id,
      receiverId,
      message: message.trim(),
       isRead: false,
    });

    await newMessage.save();

    const populatedMessage = await Message.findById(newMessage._id)
      .populate("senderId", "email fullName profilePhoto")
      .populate("receiverId", "email fullName profilePhoto");

    res.status(201).json(populatedMessage);
  } catch (error) {
    console.error("Send message error:", error);
    res.status(500).json({ message: "Server error" });
  }
});


router.get("/", auth, async (req, res) => {
  try {
    const userId = req.user.id;
    await Message.updateMany({ isRead: { $exists: false } }, { $set: { isRead: false } });
    const messages = await Message.find({
      $or: [{ senderId: userId }, { receiverId: userId }],
    })
      .sort({ createdAt: -1 })
      .populate("senderId", "email fullName profilePhoto")
      .populate("receiverId", "email fullName profilePhoto")
      .limit(50); 

    res.json(messages);
  } catch (error) {
    console.error("Get messages error:", error);
    res.status(500).json({ message: "Server error" });
  }
});

router.get("/conversation/:userId", auth, async (req, res) => {
  try {
    const { userId } = req.params;
    const currentUserId = req.user.id;
    await Message.updateMany({ isRead: { $exists: false } }, { $set: { isRead: false } });

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const messages = await Message.find({
      $or: [
        { senderId: currentUserId, receiverId: userId },
        { senderId: userId, receiverId: currentUserId },
      ],
    })
      .sort({ createdAt: 1 })
      .populate("senderId", "email fullName profilePhoto")
      .populate("receiverId", "email fullName profilePhoto");

    res.json(messages);
  } catch (error) {
    console.error("Get conversation error:", error);
    res.status(500).json({ message: "Server error" });
  }
});

router.get("/conversation/exists/:userId", auth, async (req, res) => {
  try {
    const { userId } = req.params;
    const currentUserId = req.user.id;

    const messageCount = await Message.countDocuments({
      $or: [
        { senderId: currentUserId, receiverId: userId },
        { senderId: userId, receiverId: currentUserId },
      ],
    });

    res.json({ exists: messageCount > 0, count: messageCount });
  } catch (error) {
    console.error("Check conversation error:", error);
    res.status(500).json({ message: "Server error" });
  }
});

router.put("/markAsRead/:userId", auth, async (req, res) => {
  try {
    const { userId } = req.params;
    const currentUserId = req.user.id;

    const result = await Message.updateMany(
      {
        senderId: userId,
        receiverId: currentUserId,
        $or: [{ isRead: false }, { isRead: { $exists: false } }],
      },
      { $set: { isRead: true } }
    );

    const unreadCount = await Message.countDocuments({
      senderId: userId,
      receiverId: currentUserId,
      isRead: false,
    });

    res.json({
      success: true,
      markedCount: result.modifiedCount,
      remainingUnread: unreadCount,
    });
  } catch (error) {
    console.error("Mark as read error:", error);
    res.status(500).json({ message: "Server error" });
  }
});

router.get("/unread/count", auth, async (req, res) => {
  try {
    const currentUserId = req.user.id;

    const unreadCount = await Message.countDocuments({
      receiverId: currentUserId,
      isRead: false,
    });

    res.json({ count: unreadCount });
  } catch (error) {
    console.error("Get unread count error:", error);
    res.status(500).json({ message: "Server error" });
  }
});

module.exports = router;