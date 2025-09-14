// routes/orderRoutes.js - Enhanced with dropdown support and agent access
const express = require('express');
const router = express.Router();
const OrderController = require('../controllers/OrderController');
const { verifyToken, requireOwner, requireAdmin, requireAgent } = require('../middleware/authMiddleware');

// All routes require authentication
router.use(verifyToken);

// Order management routes (Admin/Owner access)
router.get('/', requireAdmin, OrderController.getAllOrders);                    // Get all orders
router.get('/statistics', requireAdmin, OrderController.getOrderStatistics);    // Get order statistics

// Order status routes (Both admin and agent can access, with filtering)
router.get('/status/:status', OrderController.getOrdersByStatus);               // Get orders by status (filtered for agents)
router.put('/:id/status', OrderController.updateOrderStatus);                   // Update order status (agents can update their assigned orders)

// Agent-specific routes
router.get('/agent/my-orders', requireAgent, OrderController.getAgentOrders);   // Get agent's assigned orders

// Single order routes (Owner only for creation)
router.post('/', requireOwner, OrderController.createOrder);                    // Create single order
router.post('/bulk', requireOwner, OrderController.createBulkOrders);           // Create multiple orders

// Dropdown data routes (Owner only)
router.get('/dropdown/categories', requireOwner, OrderController.getCategories); // Get categories
router.get('/dropdown/companies/:category', requireOwner, OrderController.getCompaniesByCategory); // Get companies by category
router.get('/dropdown/products/:category/:company', requireOwner, OrderController.getProductsByCategoryAndCompany); // Get products
router.get('/dropdown/agents', requireOwner, OrderController.getActiveAgents);   // Get active agents

// Product info routes (Owner only)
router.get('/product/:id', requireOwner, OrderController.getProductById);       // Get product details

module.exports = router;
