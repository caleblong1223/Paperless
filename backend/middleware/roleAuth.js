/**
 * Role Authentication Middleware
 * Simple wrapper around authorization.validateRole for compatibility
 */

import { validateRole } from './authorization.js';

/**
 * Require specific roles for route access
 * @param {Array<string>} allowedRoles - Array of allowed roles
 * @returns {Function} Express middleware function
 */
export const requireRole = (allowedRoles) => {
  return validateRole(allowedRoles);
};

export default {
  requireRole
};
