// controllers/OrderController.js - Enhanced version with dropdown support and agent filtering
const { pool } = require('../config/database');
const { ErrorResponseDTO } = require('../dto/UserDTO');

class OrderController {

  // Get all orders with product and agent details (Admin/Owner only)
  async getAllOrders(req, res) {
    try {
      const query = `
        SELECT 
          o.ORDER_ID,
          o.DESCRIPTION,
          o.QUANTITY,
          o.COMPANY_NAME,
          o.REQUIRED_DATE,
          o.STATUS,
          o.CREATED_DATE,
          o.UPDATED_DATE,
          p.PRODUCT_NAME,
          p.CATEGORY as PRODUCT_CATEGORY,
          p.COMPANY as PRODUCT_COMPANY,
          p.UNIT_PRICE,
          u.FULL_NAME as AGENT_NAME,
          u.EMAIL as AGENT_EMAIL,
          u.CONTACT_NUMBER as AGENT_CONTACT
        FROM ORDERS o
        LEFT JOIN PRODUCTS p ON o.PRODUCT_ID = p.PRODUCT_ID
        LEFT JOIN IMS_USERS_MASTER_TBL u ON o.AGENT_ID = u.USER_ID
        ORDER BY o.CREATED_DATE DESC
      `;

      const [orders] = await pool.execute(query);

      res.status(200).json({
        success: true,
        message: 'Orders retrieved successfully',
        data: orders
      });

    } catch (error) {
      console.error('Get orders error:', error);
      res.status(500).json(new ErrorResponseDTO('Failed to retrieve orders'));
    }
  }

  // Get orders by status with agent filtering for agents
  async getOrdersByStatus(req, res) {
    try {
      const { status } = req.params;
      const userRole = req.user.roleId;
      const userId = req.user.userId;
      
      const validStatuses = ['PENDING', 'COMPLETED', 'REJECTED'];
      if (!validStatuses.includes(status.toUpperCase())) {
        return res.status(400).json(new ErrorResponseDTO('Invalid status'));
      }

      let query = `
        SELECT 
          o.ORDER_ID,
          o.DESCRIPTION,
          o.QUANTITY,
          o.COMPANY_NAME,
          o.REQUIRED_DATE,
          o.STATUS,
          o.CREATED_DATE,
          o.UPDATED_DATE,
          o.AGENT_ID,
          p.PRODUCT_NAME,
          p.CATEGORY as PRODUCT_CATEGORY,
          p.COMPANY as PRODUCT_COMPANY,
          p.UNIT_PRICE,
          u.FULL_NAME as AGENT_NAME,
          u.EMAIL as AGENT_EMAIL,
          u.CONTACT_NUMBER as AGENT_CONTACT
        FROM ORDERS o
        LEFT JOIN PRODUCTS p ON o.PRODUCT_ID = p.PRODUCT_ID
        LEFT JOIN IMS_USERS_MASTER_TBL u ON o.AGENT_ID = u.USER_ID
        WHERE o.STATUS = ?
      `;

      let queryParams = [status.toUpperCase()];

      // If user is an agent (roleId = 3), filter orders for them specifically
      if (userRole === 3) {
        query += ` AND (o.AGENT_ID = ? OR o.AGENT_ID IS NULL)`;
        queryParams.push(userId);
      }

      query += ` ORDER BY o.CREATED_DATE DESC`;

      const [orders] = await pool.execute(query, queryParams);

      res.status(200).json({
        success: true,
        message: `${status} orders retrieved successfully`,
        data: orders
      });

    } catch (error) {
      console.error('Get orders by status error:', error);
      res.status(500).json(new ErrorResponseDTO('Failed to retrieve orders'));
    }
  }

  // Get distinct categories for dropdown
  async getCategories(req, res) {
    try {
      const query = `
        SELECT DISTINCT CATEGORY
        FROM PRODUCTS
        WHERE STATUS = 'ACTIVE'
        ORDER BY CATEGORY
      `;

      const [categories] = await pool.execute(query);

      res.status(200).json({
        success: true,
        message: 'Categories retrieved successfully',
        data: categories.map(item => item.CATEGORY)
      });

    } catch (error) {
      console.error('Get categories error:', error);
      res.status(500).json(new ErrorResponseDTO('Failed to retrieve categories'));
    }
  }

  // Get companies by category for dropdown
  async getCompaniesByCategory(req, res) {
    try {
      const { category } = req.params;

      const query = `
        SELECT DISTINCT COMPANY
        FROM PRODUCTS
        WHERE CATEGORY = ? AND STATUS = 'ACTIVE'
        ORDER BY COMPANY
      `;

      const [companies] = await pool.execute(query, [category]);

      res.status(200).json({
        success: true,
        message: 'Companies retrieved successfully',
        data: companies.map(item => item.COMPANY)
      });

    } catch (error) {
      console.error('Get companies error:', error);
      res.status(500).json(new ErrorResponseDTO('Failed to retrieve companies'));
    }
  }

  // Get products by category and company for dropdown
  async getProductsByCategoryAndCompany(req, res) {
    try {
      const { category, company } = req.params;

      const query = `
        SELECT 
          PRODUCT_ID,
          PRODUCT_NAME,
          PRODUCT_DESCRIPTION,
          UNIT_PRICE,
          STOCK_QUANTITY,
          MIN_STOCK_LEVEL
        FROM PRODUCTS
        WHERE CATEGORY = ? AND COMPANY = ? AND STATUS = 'ACTIVE'
        ORDER BY PRODUCT_NAME
      `;

      const [products] = await pool.execute(query, [category, company]);

      res.status(200).json({
        success: true,
        message: 'Products retrieved successfully',
        data: products
      });

    } catch (error) {
      console.error('Get products error:', error);
      res.status(500).json(new ErrorResponseDTO('Failed to retrieve products'));
    }
  }

  // Get product details by ID (for quantity validation and price calculation)
  async getProductById(req, res) {
    try {
      const { id } = req.params;

      const query = `
        SELECT 
          PRODUCT_ID,
          PRODUCT_NAME,
          PRODUCT_DESCRIPTION,
          CATEGORY,
          COMPANY,
          UNIT_PRICE,
          STOCK_QUANTITY,
          MIN_STOCK_LEVEL
        FROM PRODUCTS
        WHERE PRODUCT_ID = ? AND STATUS = 'ACTIVE'
      `;

      const [products] = await pool.execute(query, [id]);

      if (products.length === 0) {
        return res.status(404).json(new ErrorResponseDTO('Product not found'));
      }

      res.status(200).json({
        success: true,
        message: 'Product retrieved successfully',
        data: products[0]
      });

    } catch (error) {
      console.error('Get product by ID error:', error);
      res.status(500).json(new ErrorResponseDTO('Failed to retrieve product'));
    }
  }

  // Create multiple orders at once
  async createBulkOrders(req, res) {
    try {
      const { orders } = req.body;
      const createdBy = req.user.userId;

      if (!orders || !Array.isArray(orders) || orders.length === 0) {
        return res.status(400).json(new ErrorResponseDTO('Orders array is required'));
      }

      // Validate each order
      for (let i = 0; i < orders.length; i++) {
        const order = orders[i];
        
        if (!order.description || !order.productId || !order.quantity || !order.companyName || !order.requiredDate) {
          return res.status(400).json(new ErrorResponseDTO(`Order ${i + 1}: All fields are required`));
        }

        if (order.quantity <= 0) {
          return res.status(400).json(new ErrorResponseDTO(`Order ${i + 1}: Quantity must be greater than 0`));
        }

        // Check stock availability
        const stockQuery = 'SELECT STOCK_QUANTITY, PRODUCT_NAME FROM PRODUCTS WHERE PRODUCT_ID = ?';
        const [stockResult] = await pool.execute(stockQuery, [order.productId]);
        
        if (stockResult.length === 0) {
          return res.status(400).json(new ErrorResponseDTO(`Order ${i + 1}: Product not found`));
        }

        if (order.quantity > stockResult[0].STOCK_QUANTITY) {
          return res.status(400).json(new ErrorResponseDTO(
            `Order ${i + 1}: Requested quantity (${order.quantity}) exceeds available stock (${stockResult[0].STOCK_QUANTITY}) for ${stockResult[0].PRODUCT_NAME}`
          ));
        }
      }

      // Insert all orders
      const insertQuery = `
        INSERT INTO ORDERS (DESCRIPTION, PRODUCT_ID, QUANTITY, COMPANY_NAME, REQUIRED_DATE, AGENT_ID, STATUS, CREATED_BY)
        VALUES (?, ?, ?, ?, ?, ?, 'PENDING', ?)
      `;

      const insertedOrders = [];

      for (const order of orders) {
        const [result] = await pool.execute(insertQuery, [
          order.description,
          order.productId,
          order.quantity,
          order.companyName,
          order.requiredDate,
          order.agentId || null,
          createdBy
        ]);

        insertedOrders.push({
          orderId: result.insertId,
          ...order,
          status: 'PENDING'
        });
      }

      res.status(201).json({
        success: true,
        message: `${insertedOrders.length} orders created successfully`,
        data: insertedOrders
      });

    } catch (error) {
      console.error('Create bulk orders error:', error);
      res.status(500).json(new ErrorResponseDTO('Failed to create orders'));
    }
  }

  // Create single order
  async createOrder(req, res) {
    try {
      const { description, productId, quantity, companyName, requiredDate, agentId } = req.body;
      const createdBy = req.user.userId;

      // Validation
      if (!description || !productId || !quantity || !companyName || !requiredDate) {
        return res.status(400).json(new ErrorResponseDTO('All fields are required'));
      }

      if (quantity <= 0) {
        return res.status(400).json(new ErrorResponseDTO('Quantity must be greater than 0'));
      }

      // Check stock availability
      const stockQuery = 'SELECT STOCK_QUANTITY, PRODUCT_NAME FROM PRODUCTS WHERE PRODUCT_ID = ? AND STATUS = "ACTIVE"';
      const [stockResult] = await pool.execute(stockQuery, [productId]);

      if (stockResult.length === 0) {
        return res.status(404).json(new ErrorResponseDTO('Product not found'));
      }

      if (quantity > stockResult[0].STOCK_QUANTITY) {
        return res.status(400).json(new ErrorResponseDTO(
          `Requested quantity (${quantity}) exceeds available stock (${stockResult[0].STOCK_QUANTITY}) for ${stockResult[0].PRODUCT_NAME}`
        ));
      }

      const insertQuery = `
        INSERT INTO ORDERS (DESCRIPTION, PRODUCT_ID, QUANTITY, COMPANY_NAME, REQUIRED_DATE, AGENT_ID, STATUS, CREATED_BY)
        VALUES (?, ?, ?, ?, ?, ?, 'PENDING', ?)
      `;

      const [result] = await pool.execute(insertQuery, [
        description,
        productId,
        quantity,
        companyName,
        requiredDate,
        agentId || null,
        createdBy
      ]);

      res.status(201).json({
        success: true,
        message: 'Order created successfully',
        data: {
          orderId: result.insertId,
          status: 'PENDING'
        }
      });

    } catch (error) {
      console.error('Create order error:', error);
      res.status(500).json(new ErrorResponseDTO('Failed to create order'));
    }
  }

  // Update order status (Enhanced for agent access control)
  async updateOrderStatus(req, res) {
    try {
      const { id } = req.params;
      const { status } = req.body;
      const userRole = req.user.roleId;
      const userId = req.user.userId;

      const validStatuses = ['PENDING', 'COMPLETED', 'REJECTED'];
      if (!validStatuses.includes(status.toUpperCase())) {
        return res.status(400).json(new ErrorResponseDTO('Invalid status'));
      }

      // First check if order exists and get current details
      let checkQuery = 'SELECT ORDER_ID, AGENT_ID, STATUS FROM ORDERS WHERE ORDER_ID = ?';
      const [existing] = await pool.execute(checkQuery, [id]);

      if (existing.length === 0) {
        return res.status(404).json(new ErrorResponseDTO('Order not found'));
      }

      const order = existing[0];

      // If user is an agent (roleId = 3), check if they have permission to update this order
      if (userRole === 3) {
        // Agent can only update orders that are assigned to them or unassigned
        if (order.AGENT_ID !== null && order.AGENT_ID !== userId) {
          return res.status(403).json(new ErrorResponseDTO('You do not have permission to update this order'));
        }
        
        // Agent can only change status from PENDING to COMPLETED or REJECTED
        if (order.STATUS !== 'PENDING') {
          return res.status(400).json(new ErrorResponseDTO('This order has already been processed'));
        }

        if (status.toUpperCase() === 'PENDING') {
          return res.status(400).json(new ErrorResponseDTO('Cannot change status back to pending'));
        }

        // If order is unassigned and agent is updating it, assign it to them
        if (order.AGENT_ID === null) {
          const updateWithAgentQuery = 'UPDATE ORDERS SET STATUS = ?, AGENT_ID = ?, UPDATED_DATE = CURRENT_TIMESTAMP WHERE ORDER_ID = ?';
          await pool.execute(updateWithAgentQuery, [status.toUpperCase(), userId, id]);
        } else {
          const updateQuery = 'UPDATE ORDERS SET STATUS = ?, UPDATED_DATE = CURRENT_TIMESTAMP WHERE ORDER_ID = ?';
          await pool.execute(updateQuery, [status.toUpperCase(), id]);
        }
      } else {
        // Admin/Owner can update any order
        const updateQuery = 'UPDATE ORDERS SET STATUS = ?, UPDATED_DATE = CURRENT_TIMESTAMP WHERE ORDER_ID = ?';
        await pool.execute(updateQuery, [status.toUpperCase(), id]);
      }

      res.status(200).json({
        success: true,
        message: 'Order status updated successfully'
      });

    } catch (error) {
      console.error('Update order status error:', error);
      res.status(500).json(new ErrorResponseDTO('Failed to update order status'));
    }
  }

  // Get all active agents
  async getActiveAgents(req, res) {
    try {
      const query = `
        SELECT 
          USER_ID,
          FULL_NAME,
          EMAIL,
          COMPANY_NAME,
          CONTACT_NUMBER
        FROM IMS_USERS_MASTER_TBL
        WHERE ROLE_ID = 3 AND STATUS = 'ACTIVE'
        ORDER BY FULL_NAME
      `;

      const [agents] = await pool.execute(query);

      res.status(200).json({
        success: true,
        message: 'Active agents retrieved successfully',
        data: agents
      });

    } catch (error) {
      console.error('Get active agents error:', error);
      res.status(500).json(new ErrorResponseDTO('Failed to retrieve agents'));
    }
  }

  // Get order statistics (Enhanced with agent filtering)
  async getOrderStatistics(req, res) {
    try {
      const userRole = req.user.roleId;
      const userId = req.user.userId;

      let statsQuery = `
        SELECT 
          COUNT(*) as total_orders,
          SUM(CASE WHEN STATUS = 'PENDING' THEN 1 ELSE 0 END) as pending_orders,
          SUM(CASE WHEN STATUS = 'COMPLETED' THEN 1 ELSE 0 END) as completed_orders,
          SUM(CASE WHEN STATUS = 'REJECTED' THEN 1 ELSE 0 END) as rejected_orders,
          COUNT(DISTINCT COMPANY_NAME) as total_companies
        FROM ORDERS
      `;

      let queryParams = [];

      // If user is an agent, filter statistics for their orders only
      if (userRole === 3) {
        statsQuery += ` WHERE (AGENT_ID = ? OR AGENT_ID IS NULL)`;
        queryParams.push(userId);
      }

      const [stats] = await pool.execute(statsQuery, queryParams);

      res.status(200).json({
        success: true,
        message: 'Order statistics retrieved successfully',
        data: stats[0]
      });

    } catch (error) {
      console.error('Get order statistics error:', error);
      res.status(500).json(new ErrorResponseDTO('Failed to retrieve order statistics'));
    }
  }

  // Get agent's assigned orders (New method for agent-specific queries)
  async getAgentOrders(req, res) {
    try {
      const userId = req.user.userId;
      const userRole = req.user.roleId;

      // Only agents can access this endpoint
      if (userRole !== 3) {
        return res.status(403).json(new ErrorResponseDTO('Access denied. Agent role required.'));
      }

      const query = `
        SELECT 
          o.ORDER_ID,
          o.DESCRIPTION,
          o.QUANTITY,
          o.COMPANY_NAME,
          o.REQUIRED_DATE,
          o.STATUS,
          o.CREATED_DATE,
          o.UPDATED_DATE,
          p.PRODUCT_NAME,
          p.CATEGORY as PRODUCT_CATEGORY,
          p.COMPANY as PRODUCT_COMPANY,
          p.UNIT_PRICE,
          creator.FULL_NAME as CREATED_BY_NAME
        FROM ORDERS o
        LEFT JOIN PRODUCTS p ON o.PRODUCT_ID = p.PRODUCT_ID
        LEFT JOIN IMS_USERS_MASTER_TBL creator ON o.CREATED_BY = creator.USER_ID
        WHERE (o.AGENT_ID = ? OR o.AGENT_ID IS NULL)
        ORDER BY 
          CASE WHEN o.STATUS = 'PENDING' THEN 1 ELSE 2 END,
          o.CREATED_DATE DESC
      `;

      const [orders] = await pool.execute(query, [userId]);

      res.status(200).json({
        success: true,
        message: 'Agent orders retrieved successfully',
        data: orders
      });

    } catch (error) {
      console.error('Get agent orders error:', error);
      res.status(500).json(new ErrorResponseDTO('Failed to retrieve agent orders'));
    }
  }
}

module.exports = new OrderController();