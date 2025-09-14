
// controllers/ChatController.js
const { pool } = require("../config/database");
const { ErrorResponseDTO } = require("../dto/UserDTO");

class ChatController {
  // Get all messages for a specific order
  async getOrderMessages(req, res) {
    try {
      const { orderId } = req.params;
      const userId = req.user.userId;
      const userRole = req.user.roleId;

      // First check if user has access to this order
      let orderCheckQuery =
        "SELECT ORDER_ID, AGENT_ID FROM ORDERS WHERE ORDER_ID = ?";
      const [orderExists] = await pool.execute(orderCheckQuery, [orderId]);

      if (orderExists.length === 0) {
        return res.status(404).json(new ErrorResponseDTO("Order not found"));
      }

      const order = orderExists[0];

      // Check permissions: Owner/Admin can see all, Agent can only see their assigned orders
      if (userRole === 3) {
        // Agent
        if (order.AGENT_ID !== userId && order.AGENT_ID !== null) {
          return res.status(403).json(new ErrorResponseDTO("Access denied"));
        }
      }

      // Get all messages for this order with sender information
      const messagesQuery = `
        SELECT 
          m.MESSAGE_ID,
          m.ORDER_ID,
          m.SENDER_ID,
          m.MESSAGE_TEXT,
          m.MESSAGE_TYPE,
          m.CREATED_DATE,
          m.IS_READ,
          u.FULL_NAME as SENDER_NAME,
          u.EMAIL as SENDER_EMAIL,
          r.ROLE_NAME as SENDER_ROLE
        FROM ORDER_MESSAGES m
        LEFT JOIN IMS_USERS_MASTER_TBL u ON m.SENDER_ID = u.USER_ID
        LEFT JOIN ROLES r ON u.ROLE_ID = r.ROLE_ID
        WHERE m.ORDER_ID = ?
        ORDER BY m.CREATED_DATE ASC
      `;

      const [messages] = await pool.execute(messagesQuery, [orderId]);

      // Mark messages as read if they're being viewed by the recipient
      if (messages.length > 0) {
        const updateReadQuery = `
          UPDATE ORDER_MESSAGES 
          SET IS_READ = TRUE 
          WHERE ORDER_ID = ? AND SENDER_ID != ? AND IS_READ = FALSE
        `;
        await pool.execute(updateReadQuery, [orderId, userId]);
      }

      res.status(200).json({
        success: true,
        message: "Messages retrieved successfully",
        data: messages,
      });
    } catch (error) {
      console.error("Get order messages error:", error);
      res.status(500).json(new ErrorResponseDTO("Failed to retrieve messages"));
    }
  }

  // Send a new message for an order
  //   async sendOrderMessage(req, res) {
  //     try {
  //       const { orderId } = req.params;
  //       const { messageText, messageType = 'GENERAL' } = req.body;
  //       const senderId = req.user.userId;
  //       const userRole = req.user.roleId;

  //       // Validation
  //       if (!messageText || !messageText.trim()) {
  //         return res.status(400).json(new ErrorResponseDTO('Message text is required'));
  //       }

  //       if (messageText.trim().length > 1000) {
  //         return res.status(400).json(new ErrorResponseDTO('Message is too long (max 1000 characters)'));
  //       }

  //       // Check if order exists and user has permission
  //       let orderCheckQuery = 'SELECT ORDER_ID, AGENT_ID FROM ORDERS WHERE ORDER_ID = ?';
  //       const [orderExists] = await pool.execute(orderCheckQuery, [orderId]);

  //       if (orderExists.length === 0) {
  //         return res.status(404).json(new ErrorResponseDTO('Order not found'));
  //       }

  //       const order = orderExists[0];

  //       // Check permissions
  //       if (userRole === 3) { // Agent
  //         if (order.AGENT_ID !== senderId && order.AGENT_ID !== null) {
  //           return res.status(403).json(new ErrorResponseDTO('Access denied'));
  //         }
  //       }

  //       // Insert the message
  //       const insertQuery = `
  //         INSERT INTO ORDER_MESSAGES (ORDER_ID, SENDER_ID, MESSAGE_TEXT, MESSAGE_TYPE)
  //         VALUES (?, ?, ?, ?)
  //       `;

  //       const [result] = await pool.execute(insertQuery, [
  //         orderId,
  //         senderId,
  //         messageText.trim(),
  //         messageType
  //       ]);

  //       // Get the inserted message with sender information
  //       const messageQuery = `
  //         SELECT
  //           m.MESSAGE_ID,
  //           m.ORDER_ID,
  //           m.SENDER_ID,
  //           m.MESSAGE_TEXT,
  //           m.MESSAGE_TYPE,
  //           m.CREATED_DATE,
  //           m.IS_READ,
  //           u.FULL_NAME as SENDER_NAME,
  //           u.EMAIL as SENDER_EMAIL,
  //           r.ROLE_NAME as SENDER_ROLE
  //         FROM ORDER_MESSAGES m
  //         LEFT JOIN IMS_USERS_MASTER_TBL u ON m.SENDER_ID = u.USER_ID
  //         LEFT JOIN ROLES r ON u.ROLE_ID = r.ROLE_ID
  //         WHERE m.MESSAGE_ID = ?
  //       `;

  //       const [newMessage] = await pool.execute(messageQuery, [result.insertId]);

  //       res.status(201).json({
  //         success: true,
  //         message: 'Message sent successfully',
  //         data: newMessage[0]
  //       });

  //     } catch (error) {
  //       console.error('Send order message error:', error);
  //       res.status(500).json(new ErrorResponseDTO('Failed to send message'));
  //     }
  //   }

  async sendOrderMessage(req, res) {
    console.log("\n=== CHAT MESSAGE DEBUG ===");
    console.log("Order ID:", req.params.orderId);
    console.log("Message Text:", req.body.messageText);
    console.log("User:", req.user);

    try {
      const { orderId } = req.params;
      const { messageText, messageType = "GENERAL" } = req.body;
      const senderId = req.user.userId;
      const userRole = req.user.roleId;

      // Validation
      if (!messageText || !messageText.trim()) {
        console.log("ERROR: Empty message text");
        return res
          .status(400)
          .json(new ErrorResponseDTO("Message text is required"));
      }

      // Check order exists
      console.log("Checking if order exists...");
      let orderCheckQuery =
        "SELECT ORDER_ID, AGENT_ID FROM ORDERS WHERE ORDER_ID = ?";
      const [orderExists] = await pool.execute(orderCheckQuery, [orderId]);

      if (orderExists.length === 0) {
        console.log("ERROR: Order not found");
        return res.status(404).json(new ErrorResponseDTO("Order not found"));
      }

      console.log("Order found:", orderExists[0]);

      // Insert message
      console.log("Inserting message...");
      const insertQuery = `INSERT INTO ORDER_MESSAGES (ORDER_ID, SENDER_ID, MESSAGE_TEXT, MESSAGE_TYPE) VALUES (?, ?, ?, ?)`;

      const [result] = await pool.execute(insertQuery, [
        orderId,
        senderId,
        messageText.trim(),
        messageType,
      ]);

      console.log("Message inserted with ID:", result.insertId);

      // Get the complete message data with sender information
      console.log("Fetching complete message data...");
      const messageQuery = `
      SELECT 
        m.MESSAGE_ID,
        m.ORDER_ID,
        m.SENDER_ID,
        m.MESSAGE_TEXT,
        m.MESSAGE_TYPE,
        m.CREATED_DATE,
        m.IS_READ,
        u.FULL_NAME as SENDER_NAME,
        u.EMAIL as SENDER_EMAIL,
        r.ROLE_NAME as SENDER_ROLE
      FROM ORDER_MESSAGES m
      LEFT JOIN IMS_USERS_MASTER_TBL u ON m.SENDER_ID = u.USER_ID
      LEFT JOIN ROLES r ON u.ROLE_ID = r.ROLE_ID
      WHERE m.MESSAGE_ID = ?
    `;

      const [newMessage] = await pool.execute(messageQuery, [result.insertId]);

      if (newMessage.length === 0) {
        console.log("ERROR: Could not fetch inserted message");
        return res
          .status(500)
          .json(
            new ErrorResponseDTO("Message saved but could not retrieve details")
          );
      }

      // Format the timestamp for frontend compatibility
      const messageData = newMessage[0];
      if (messageData.CREATED_DATE) {
        // Convert MySQL timestamp to ISO string for better JS compatibility
        messageData.CREATED_DATE = new Date(
          messageData.CREATED_DATE
        ).toISOString();
      }

      console.log("Complete message data:", messageData);

      // Return success with complete message data
      res.status(201).json({
        success: true,
        message: "Message sent successfully",
        data: messageData,
      });
    } catch (error) {
      console.log("ERROR in sendOrderMessage:", error);
      res.status(500).json(new ErrorResponseDTO("Failed to send message"));
    }
  }

  // Get unread message count for orders (for notifications)
  async getUnreadMessageCount(req, res) {
    try {
      const userId = req.user.userId;
      const userRole = req.user.roleId;

      let query = `
        SELECT COUNT(*) as unread_count
        FROM ORDER_MESSAGES m
        LEFT JOIN ORDERS o ON m.ORDER_ID = o.ORDER_ID
        WHERE m.IS_READ = FALSE AND m.SENDER_ID != ?
      `;

      let queryParams = [userId];

      // If user is agent, only count messages from their assigned orders
      if (userRole === 3) {
        query += ` AND (o.AGENT_ID = ? OR o.AGENT_ID IS NULL)`;
        queryParams.push(userId);
      }

      const [result] = await pool.execute(query, queryParams);

      res.status(200).json({
        success: true,
        message: "Unread count retrieved successfully",
        data: { unread_count: result[0].unread_count },
      });
    } catch (error) {
      console.error("Get unread count error:", error);
      res.status(500).json(new ErrorResponseDTO("Failed to get unread count"));
    }
  }

  // Update order status with automatic message
  async updateOrderStatusWithMessage(req, res) {
    try {
      const { orderId } = req.params;
      const { status, message } = req.body;
      const userId = req.user.userId;
      const userRole = req.user.roleId;

      const validStatuses = ["PENDING", "COMPLETED", "REJECTED"];
      if (!validStatuses.includes(status.toUpperCase())) {
        return res.status(400).json(new ErrorResponseDTO("Invalid status"));
      }

      // Check if order exists and get current details
      let checkQuery =
        "SELECT ORDER_ID, AGENT_ID, STATUS FROM ORDERS WHERE ORDER_ID = ?";
      const [existing] = await pool.execute(checkQuery, [orderId]);

      if (existing.length === 0) {
        return res.status(404).json(new ErrorResponseDTO("Order not found"));
      }

      const order = existing[0];

      // Permission check for agents
      if (userRole === 3) {
        if (order.AGENT_ID !== null && order.AGENT_ID !== userId) {
          return res
            .status(403)
            .json(
              new ErrorResponseDTO(
                "You do not have permission to update this order"
              )
            );
        }

        if (order.STATUS !== "PENDING") {
          return res
            .status(400)
            .json(
              new ErrorResponseDTO("This order has already been processed")
            );
        }

        if (status.toUpperCase() === "PENDING") {
          return res
            .status(400)
            .json(new ErrorResponseDTO("Cannot change status back to pending"));
        }

        // If order is unassigned and agent is updating it, assign it to them
        if (order.AGENT_ID === null) {
          const updateWithAgentQuery =
            "UPDATE ORDERS SET STATUS = ?, AGENT_ID = ?, UPDATED_DATE = CURRENT_TIMESTAMP WHERE ORDER_ID = ?";
          await pool.execute(updateWithAgentQuery, [
            status.toUpperCase(),
            userId,
            orderId,
          ]);
        } else {
          const updateQuery =
            "UPDATE ORDERS SET STATUS = ?, UPDATED_DATE = CURRENT_TIMESTAMP WHERE ORDER_ID = ?";
          await pool.execute(updateQuery, [status.toUpperCase(), orderId]);
        }
      } else {
        // Admin/Owner can update any order
        const updateQuery =
          "UPDATE ORDERS SET STATUS = ?, UPDATED_DATE = CURRENT_TIMESTAMP WHERE ORDER_ID = ?";
        await pool.execute(updateQuery, [status.toUpperCase(), orderId]);
      }

      // Add automatic message if provided
      if (message && message.trim()) {
        const messageType =
          status.toUpperCase() === "COMPLETED"
            ? "COMPLETION_REASON"
            : status.toUpperCase() === "REJECTED"
            ? "REJECTION_REASON"
            : "STATUS_UPDATE";

        const insertMessageQuery = `
          INSERT INTO ORDER_MESSAGES (ORDER_ID, SENDER_ID, MESSAGE_TEXT, MESSAGE_TYPE)
          VALUES (?, ?, ?, ?)
        `;

        await pool.execute(insertMessageQuery, [
          orderId,
          userId,
          message.trim(),
          messageType,
        ]);
      }

      res.status(200).json({
        success: true,
        message: "Order status updated successfully",
      });
    } catch (error) {
      console.error("Update order status with message error:", error);
      res
        .status(500)
        .json(new ErrorResponseDTO("Failed to update order status"));
    }
  }
}

module.exports = new ChatController();