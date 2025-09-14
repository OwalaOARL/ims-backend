// routes/chatRoutes.js
const express = require('express');
const router = express.Router();
const ChatController = require('../controllers/ChatController');
const { verifyToken, requireAgent } = require('../middleware/authMiddleware');

// All routes require authentication
router.use(verifyToken);

// Get all messages for a specific order
router.get('/orders/:orderId/messages', ChatController.getOrderMessages);

// Send a message for a specific order
router.post('/orders/:orderId/messages', ChatController.sendOrderMessage);

// Get unread message count
router.get('/unread-count', ChatController.getUnreadMessageCount);

// Update order status with message (enhanced version)
router.put('/orders/:orderId/status', ChatController.updateOrderStatusWithMessage);

module.exports = router;
