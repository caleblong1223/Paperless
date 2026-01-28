/**
 * Customer Controller
 * API endpoints for customer management
 */

import { customerService, CustomerServiceError } from '../services/customerService.js';
import { ManufacturingLogger } from '../middleware/logger.js';

const logger = new ManufacturingLogger('CustomerController');

/**
 * Customer Controller
 * Handles all customer management API endpoints
 */
class CustomerController {
  constructor() {
    this.logger = logger;
  }

  /**
   * Get all customers
   * GET /api/v1/customers
   */
  async getAllCustomers(req, res) {
    try {
      const filters = {
        name: req.query.name,
        business: req.query.business,
        city: req.query.city,
        state: req.query.state
      };

      const customers = await customerService.getAllCustomers(filters);

      // Add display names to customers
      const customersWithDisplayNames = customers.map(customer => ({
        ...customer,
        displayName: customerService.formatCustomerDisplayName(customer)
      }));

      res.json({
        success: true,
        data: customersWithDisplayNames,
        count: customersWithDisplayNames.length,
        filters: Object.keys(filters).filter(key => filters[key] !== undefined)
      });

    } catch (error) {
      this.logger.error('Failed to get customers', {
        error: error.message,
        filters: req.query
      });

      if (error instanceof CustomerServiceError) {
        return res.status(400).json({
          success: false,
          error: error.message,
          code: error.code,
          details: error.details
        });
      }

      res.status(500).json({
        success: false,
        error: 'Internal server error',
        details: error.message
      });
    }
  }

  /**
   * Get single customer by ID
   * GET /api/v1/customers/:id
   */
  async getCustomerById(req, res) {
    try {
      const { id } = req.params;

      if (!id || isNaN(parseInt(id))) {
        return res.status(400).json({
          success: false,
          error: 'Valid customer ID is required'
        });
      }

      const customer = await customerService.getCustomerById(parseInt(id));

      res.json({
        success: true,
        data: {
          ...customer,
          displayName: customerService.formatCustomerDisplayName(customer)
        }
      });

    } catch (error) {
      this.logger.error('Failed to get customer', {
        error: error.message,
        customerId: req.params.id
      });

      if (error instanceof CustomerServiceError) {
        const statusCode = error.code === 'CUSTOMER_NOT_FOUND' ? 404 : 400;
        return res.status(statusCode).json({
          success: false,
          error: error.message,
          code: error.code,
          details: error.details
        });
      }

      res.status(500).json({
        success: false,
        error: 'Internal server error',
        details: error.message
      });
    }
  }

  /**
   * Create new customer
   * POST /api/v1/customers
   */
  async createCustomer(req, res) {
    try {
      const userId = req.user?.id;

      if (!userId) {
        return res.status(401).json({
          success: false,
          error: 'Authentication required'
        });
      }

      const customerData = req.body;

      const createdCustomer = await customerService.createCustomer(customerData, userId);

      this.logger.info('Customer created via API', {
        customerId: createdCustomer.id,
        customerName: createdCustomer.name,
        userId
      });

      res.status(201).json({
        success: true,
        data: {
          ...createdCustomer,
          displayName: customerService.formatCustomerDisplayName(createdCustomer)
        },
        message: 'Customer created successfully'
      });

    } catch (error) {
      this.logger.error('Failed to create customer', {
        error: error.message,
        userId: req.user?.id,
        customerData: req.body
      });

      if (error instanceof CustomerServiceError) {
        return res.status(400).json({
          success: false,
          error: error.message,
          code: error.code,
          details: error.details
        });
      }

      res.status(500).json({
        success: false,
        error: 'Internal server error',
        details: error.message
      });
    }
  }

  /**
   * Update customer
   * PUT /api/v1/customers/:id
   */
  async updateCustomer(req, res) {
    try {
      const { id } = req.params;
      const userId = req.user?.id;
      const updates = req.body;

      if (!id || isNaN(parseInt(id))) {
        return res.status(400).json({
          success: false,
          error: 'Valid customer ID is required'
        });
      }

      if (!userId) {
        return res.status(401).json({
          success: false,
          error: 'Authentication required'
        });
      }

      const updatedCustomer = await customerService.updateCustomer(parseInt(id), updates, userId);

      this.logger.info('Customer updated via API', {
        customerId: id,
        userId,
        updatedFields: Object.keys(updates)
      });

      res.json({
        success: true,
        data: {
          ...updatedCustomer,
          displayName: customerService.formatCustomerDisplayName(updatedCustomer)
        },
        message: 'Customer updated successfully'
      });

    } catch (error) {
      this.logger.error('Failed to update customer', {
        error: error.message,
        customerId: req.params.id,
        userId: req.user?.id,
        updates: req.body
      });

      if (error instanceof CustomerServiceError) {
        return res.status(400).json({
          success: false,
          error: error.message,
          code: error.code,
          details: error.details
        });
      }

      res.status(500).json({
        success: false,
        error: 'Internal server error',
        details: error.message
      });
    }
  }

  /**
   * Delete customer
   * DELETE /api/v1/customers/:id
   */
  async deleteCustomer(req, res) {
    try {
      const { id } = req.params;
      const userId = req.user?.id;

      if (!id || isNaN(parseInt(id))) {
        return res.status(400).json({
          success: false,
          error: 'Valid customer ID is required'
        });
      }

      if (!userId) {
        return res.status(401).json({
          success: false,
          error: 'Authentication required'
        });
      }

      await customerService.deleteCustomer(parseInt(id));

      this.logger.info('Customer deleted via API', {
        customerId: id,
        userId
      });

      res.json({
        success: true,
        message: 'Customer deleted successfully'
      });

    } catch (error) {
      this.logger.error('Failed to delete customer', {
        error: error.message,
        customerId: req.params.id,
        userId: req.user?.id
      });

      if (error instanceof CustomerServiceError) {
        return res.status(400).json({
          success: false,
          error: error.message,
          code: error.code,
          details: error.details
        });
      }

      res.status(500).json({
        success: false,
        error: 'Internal server error',
        details: error.message
      });
    }
  }

  /**
   * Get customer order history
   * GET /api/v1/customers/:id/orders
   */
  async getCustomerOrderHistory(req, res) {
    try {
      const { id } = req.params;

      if (!id || isNaN(parseInt(id))) {
        return res.status(400).json({
          success: false,
          error: 'Valid customer ID is required'
        });
      }

      const orderHistory = await customerService.getCustomerOrderHistory(parseInt(id));

      res.json({
        success: true,
        data: {
          customer: {
            ...orderHistory.customer,
            displayName: customerService.formatCustomerDisplayName(orderHistory.customer)
          },
          orders: orderHistory.orders,
          statistics: {
            orderCount: orderHistory.orderCount,
            totalPanels: orderHistory.totalValue
          }
        }
      });

    } catch (error) {
      this.logger.error('Failed to get customer order history', {
        error: error.message,
        customerId: req.params.id
      });

      if (error instanceof CustomerServiceError) {
        const statusCode = error.code === 'CUSTOMER_NOT_FOUND' ? 404 : 400;
        return res.status(statusCode).json({
          success: false,
          error: error.message,
          code: error.code,
          details: error.details
        });
      }

      res.status(500).json({
        success: false,
        error: 'Internal server error',
        details: error.message
      });
    }
  }
}

const customerController = new CustomerController();

export default customerController;


