/**
 * Customer Routes
 * API endpoints for customer management
 */

import express from 'express';
import { asyncHandler } from '../middleware/errorHandler.js';
import customerController from '../controllers/customerController.js';

const router = express.Router();

/**
 * @route   GET /api/v1/customers
 * @desc    Get all customers
 * @access  Private (requires authentication)
 * @query   ?name=string&business=string&city=string&state=string
 */
router.get('/', asyncHandler(customerController.getAllCustomers));

/**
 * @route   GET /api/v1/customers/:id
 * @desc    Get single customer by ID
 * @access  Private (requires authentication)
 * @param   {number} id - Customer ID
 */
router.get('/:id', asyncHandler(customerController.getCustomerById));

/**
 * @route   POST /api/v1/customers
 * @desc    Create new customer
 * @access  Private (requires authentication)
 * @body    {Object} customerData - Customer information
 */
router.post('/', asyncHandler(customerController.createCustomer));

/**
 * @route   PUT /api/v1/customers/:id
 * @desc    Update customer
 * @access  Private (requires authentication)
 * @param   {number} id - Customer ID
 * @body    {Object} updates - Fields to update
 */
router.put('/:id', asyncHandler(customerController.updateCustomer));

/**
 * @route   DELETE /api/v1/customers/:id
 * @desc    Delete customer
 * @access  Private (requires authentication)
 * @param   {number} id - Customer ID
 */
router.delete('/:id', asyncHandler(customerController.deleteCustomer));

/**
 * @route   GET /api/v1/customers/:id/orders
 * @desc    Get customer order history
 * @access  Private (requires authentication)
 * @param   {number} id - Customer ID
 */
router.get('/:id/orders', asyncHandler(customerController.getCustomerOrderHistory));

export default router;


