/**
 * Customer Service
 * Manages customer information and operations
 */

import { databaseManager } from '../config/database.js';
import { ManufacturingLogger } from '../middleware/logger.js';

const logger = new ManufacturingLogger('CustomerService');

/**
 * Customer Service Error
 */
export class CustomerServiceError extends Error {
  constructor(message, code, details = null) {
    super(message);
    this.name = 'CustomerServiceError';
    this.code = code;
    this.details = details;
    this.timestamp = new Date().toISOString();
  }
}

/**
 * Customer Service
 * Handles all customer-related operations
 */
export class CustomerService {
  constructor() {
    this.logger = logger;
    this.db = databaseManager;
  }

  isDatabaseAvailable() {
    return !!this.db && this.db.isConnected;
  }

  /**
   * Create a new customer
   * @param {Object} customerData - Customer data
   * @param {string} userId - User ID creating the customer
   * @returns {Object} - Created customer
   */
  async createCustomer(customerData, userId) {
    try {
      if (!this.isDatabaseAvailable()) {
        throw new CustomerServiceError('Database not available', 'DATABASE_UNAVAILABLE');
      }

      const {
        name,
        business,
        address,
        city,
        state,
        zipCode
      } = customerData;

      // Validate required fields
      if (!name) {
        throw new CustomerServiceError('Customer name is required', 'VALIDATION_ERROR');
      }

      // Check for duplicate customer (same name and business)
      if (business) {
        const existing = await this.getCustomerByNameAndBusiness(name, business);
        if (existing) {
          throw new CustomerServiceError(
            'A customer with this name and business already exists',
            'DUPLICATE_CUSTOMER'
          );
        }
      }

      const result = await this.db.query(`
        INSERT INTO customers (
          name, business, address, city, state, zip_code, created_by
        ) VALUES ($1, $2, $3, $4, $5, $6, $7)
        RETURNING id, name, business, address, city, state, zip_code, created_at, updated_at
      `, [
        name,
        business || null,
        address || null,
        city || null,
        state || null,
        zipCode || null,
        userId
      ]);

      const createdCustomer = result.rows[0];

      this.logger.info('Customer created', {
        customerId: createdCustomer.id,
        customerName: createdCustomer.name,
        userId
      });

      return createdCustomer;

    } catch (error) {
      this.logger.error('Failed to create customer', {
        error: error.message,
        customerData,
        userId
      });
      throw error instanceof CustomerServiceError
        ? error
        : new CustomerServiceError('Failed to create customer', 'CREATE_CUSTOMER_FAILED', error.message);
    }
  }

  /**
   * Get all customers
   * @param {Object} filters - Optional filters
   * @returns {Array} - Array of customers
   */
  async getAllCustomers(filters = {}, includeDeleted = false) {
    try {
      if (!this.isDatabaseAvailable()) {
        throw new CustomerServiceError('Database not available', 'DATABASE_UNAVAILABLE');
      }

      const conditions = ['1=1'];
      const values = [];
      let idx = 1;

      // Exclude deleted customers by default unless explicitly requested
      if (!includeDeleted) {
        conditions.push('deleted_at IS NULL');
      }

      if (filters.name) {
        conditions.push(`name ILIKE $${idx++}`);
        values.push(`%${filters.name}%`);
      }

      if (filters.business) {
        conditions.push(`business ILIKE $${idx++}`);
        values.push(`%${filters.business}%`);
      }

      if (filters.city) {
        conditions.push(`city ILIKE $${idx++}`);
        values.push(`%${filters.city}%`);
      }

      if (filters.state) {
        conditions.push(`state = $${idx++}`);
        values.push(filters.state);
      }

      const result = await this.db.query(`
        SELECT
          id, name, business, address, city, state, zip_code,
          created_at, updated_at
        FROM customers
        WHERE ${conditions.join(' AND ')}
        ORDER BY created_at ASC
      `, values);

      return result.rows;

    } catch (error) {
      this.logger.error('Failed to get customers', {
        error: error.message,
        filters
      });
      throw new CustomerServiceError('Failed to get customers', 'GET_CUSTOMERS_FAILED', error.message);
    }
  }

  /**
   * Get customer by ID
   * @param {number} customerId - Customer ID
   * @returns {Object} - Customer data
   */
  async getCustomerById(customerId, includeDeleted = true) {
    try {
      if (!this.isDatabaseAvailable()) {
        throw new CustomerServiceError('Database not available', 'DATABASE_UNAVAILABLE');
      }

      const result = await this.db.query(`
        SELECT
          id, name, business, address, city, state, zip_code,
          created_at, updated_at, deleted_at, deleted_by
        FROM customers
        WHERE id = $1 ${!includeDeleted ? 'AND deleted_at IS NULL' : ''}
      `, [customerId]);

      if (result.rows.length === 0) {
        const errorMsg = !includeDeleted ? 'Customer not found or has been deleted' : 'Customer not found';
        throw new CustomerServiceError(errorMsg, 'CUSTOMER_NOT_FOUND', { customerId });
      }

      return result.rows[0];

    } catch (error) {
      this.logger.error('Failed to get customer', {
        error: error.message,
        customerId
      });
      throw error instanceof CustomerServiceError
        ? error
        : new CustomerServiceError('Failed to get customer', 'GET_CUSTOMER_FAILED', error.message);
    }
  }

  /**
   * Get customer by name and business
   * @param {string} name - Customer name
   * @param {string} business - Business name
   * @returns {Object|null} - Customer data or null
   */
  async getCustomerByNameAndBusiness(name, business) {
    try {
      if (!this.isDatabaseAvailable()) {
        return null;
      }

      const result = await this.db.query(`
        SELECT
          id, name, business, address, city, state, zip_code,
          created_at, updated_at
        FROM customers
        WHERE name = $1 AND business = $2
      `, [name, business]);

      return result.rows[0] || null;

    } catch (error) {
      this.logger.error('Failed to get customer by name and business', {
        error: error.message,
        name,
        business
      });
      return null;
    }
  }

  /**
   * Update customer
   * @param {number} customerId - Customer ID
   * @param {Object} updates - Fields to update
   * @param {string} userId - User ID making the update
   * @returns {Object} - Updated customer
   */
  async updateCustomer(customerId, updates, userId) {
    try {
      if (!this.isDatabaseAvailable()) {
        throw new CustomerServiceError('Database not available', 'DATABASE_UNAVAILABLE');
      }

      // Check if customer exists
      await this.getCustomerById(customerId);

      const setClauses = [];
      const values = [];
      let idx = 1;

      const allowedFields = [
        'name', 'business', 'address', 'city', 'state', 'zipCode'
      ];

      const fieldMap = {
        'name': 'name',
        'business': 'business',
        'address': 'address',
        'city': 'city',
        'state': 'state',
        'zipCode': 'zip_code'
      };

      for (const [key, dbColumn] of Object.entries(fieldMap)) {
        if (updates[key] !== undefined) {
          setClauses.push(`${dbColumn} = $${idx++}`);
          values.push(updates[key]);
        }
      }

      if (setClauses.length === 0) {
        throw new CustomerServiceError('No fields to update', 'NO_UPDATES');
      }

      // Add updated_by
      setClauses.push(`updated_by = $${idx++}`);
      values.push(userId);

      values.push(customerId);

      const result = await this.db.query(`
        UPDATE customers
        SET ${setClauses.join(', ')}
        WHERE id = $${values.length}
        RETURNING id, name, business, address, city, state, zip_code, created_at, updated_at
      `, values);

      this.logger.info('Customer updated', {
        customerId,
        userId,
        updatedFields: Object.keys(updates)
      });

      return result.rows[0];

    } catch (error) {
      this.logger.error('Failed to update customer', {
        error: error.message,
        customerId,
        updates,
        userId
      });
      throw error instanceof CustomerServiceError
        ? error
        : new CustomerServiceError('Failed to update customer', 'UPDATE_CUSTOMER_FAILED', error.message);
    }
  }

  /**
   * Delete customer
   * @param {number} customerId - Customer ID
   * @returns {boolean} - Success
   */
  async deleteCustomer(customerId, deletedBy = null, reason = null) {
    try {
      if (!this.isDatabaseAvailable()) {
        throw new CustomerServiceError('Database not available', 'DATABASE_UNAVAILABLE');
      }

      // Check if customer exists and is not already deleted
      const customer = await this.getCustomerById(customerId);
      if (customer.deleted_at) {
        throw new CustomerServiceError('Customer is already deleted', 'CUSTOMER_ALREADY_DELETED');
      }

      // For audit purposes, we allow soft delete even with associated orders
      // The historical connection is preserved through the foreign key relationship

      // Perform soft delete
      await this.db.query(
        'UPDATE customers SET deleted_at = CURRENT_TIMESTAMP, deleted_by = $2 WHERE id = $1',
        [customerId, deletedBy]
      );

      // Log the deletion reason in audit table if provided
      if (reason) {
        await this.db.query(
          'UPDATE customer_audit SET change_reason = $1 WHERE customer_id = $2 AND action = $3 AND changed_at >= NOW() - INTERVAL \'1 minute\' ORDER BY changed_at DESC LIMIT 1',
          [reason, customerId, 'DELETE']
        );
      }

      this.logger.info('Customer soft deleted', { customerId, deletedBy, reason });

      return true;

    } catch (error) {
      this.logger.error('Failed to delete customer', {
        error: error.message,
        customerId
      });
      throw error instanceof CustomerServiceError
        ? error
        : new CustomerServiceError('Failed to delete customer', 'DELETE_CUSTOMER_FAILED', error.message);
    }
  }

  /**
   * Get deleted customers for audit purposes
   * @param {Object} filters - Filter options
   * @returns {Promise<Array>} Array of deleted customers
   */
  async getDeletedCustomers(filters = {}) {
    return this.getAllCustomers(filters, true).then(customers =>
      customers.filter(customer => customer.deleted_at)
    );
  }

  /**
   * Get customer audit history
   * @param {number} customerId - Customer ID
   * @returns {Promise<Array>} Array of audit records
   */
  async getCustomerAuditHistory(customerId) {
    try {
      if (!this.isDatabaseAvailable()) {
        throw new CustomerServiceError('Database not available', 'DATABASE_UNAVAILABLE');
      }

      const result = await this.db.query(
        `SELECT
          ca.id,
          ca.action,
          ca.old_data,
          ca.new_data,
          ca.change_reason,
          ca.changed_at,
          u.username as changed_by_username
        FROM customer_audit ca
        LEFT JOIN users u ON ca.changed_by = u.id
        WHERE ca.customer_id = $1
        ORDER BY ca.changed_at DESC`,
        [customerId]
      );

      return result.rows;

    } catch (error) {
      this.logger.error('Failed to get customer audit history', {
        error: error.message,
        customerId
      });
      throw new CustomerServiceError('Failed to get customer audit history', 'AUDIT_HISTORY_FAILED', error.message);
    }
  }

  /**
   * Restore a soft-deleted customer
   * @param {number} customerId - Customer ID to restore
   * @param {string} restoredBy - User ID performing the restore
   * @returns {Promise<boolean>} Success status
   */
  async restoreCustomer(customerId, restoredBy = null) {
    try {
      if (!this.isDatabaseAvailable()) {
        throw new CustomerServiceError('Database not available', 'DATABASE_UNAVAILABLE');
      }

      const result = await this.db.query(
        'UPDATE customers SET deleted_at = NULL, deleted_by = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = $1 AND deleted_at IS NOT NULL RETURNING id',
        [customerId]
      );

      if (result.rows.length === 0) {
        throw new CustomerServiceError('Customer not found or not deleted', 'CUSTOMER_NOT_DELETED');
      }

      this.logger.info('Customer restored', { customerId, restoredBy });

      return true;

    } catch (error) {
      this.logger.error('Failed to restore customer', {
        error: error.message,
        customerId
      });
      throw error instanceof CustomerServiceError
        ? error
        : new CustomerServiceError('Failed to restore customer', 'RESTORE_CUSTOMER_FAILED', error.message);
    }
  }

  /**
   * Get customer order history
   * @param {number} customerId - Customer ID
   * @returns {Object} - Customer with order history
   */
  async getCustomerOrderHistory(customerId) {
    try {
      if (!this.isDatabaseAvailable()) {
        throw new CustomerServiceError('Database not available', 'DATABASE_UNAVAILABLE');
      }

      // Get customer info
      const customer = await this.getCustomerById(customerId);

      // Get customer's orders
      const ordersResult = await this.db.query(`
        SELECT
          id, order_number, panel_type, target_quantity, completed_quantity,
          status, created_at, updated_at
        FROM manufacturing_orders
        WHERE customer_name = $1
        ORDER BY created_at DESC
      `, [customer.name]);

      return {
        customer,
        orders: ordersResult.rows,
        orderCount: ordersResult.rows.length,
        totalValue: ordersResult.rows.reduce((sum, order) => sum + (order.target_quantity || 0), 0)
      };

    } catch (error) {
      this.logger.error('Failed to get customer order history', {
        error: error.message,
        customerId
      });
      throw error instanceof CustomerServiceError
        ? error
        : new CustomerServiceError('Failed to get customer order history', 'GET_ORDER_HISTORY_FAILED', error.message);
    }
  }

  /**
   * Format customer display name
   * @param {Object} customer - Customer object
   * @returns {string} - Formatted display name
   */
  formatCustomerDisplayName(customer) {
    if (customer.business) {
      return `${customer.name} | ${customer.business}`;
    }
    return customer.name;
  }
}

export const customerService = new CustomerService();
