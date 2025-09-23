/**
 * Authorization Middleware
 * Role-based access control for API endpoints
 */

import { manufacturingLogger } from './logger.js';

const logger = manufacturingLogger;

/**
 * Validate user role for route access
 * @param {Array<string>} allowedRoles - Array of allowed roles
 * @returns {Function} Express middleware function
 */
export const validateRole = (allowedRoles) => {
  return (req, res, next) => {
    try {
      // Check if user is authenticated
      if (!req.user) {
        logger.warn('Authorization failed: No user in request', {
          path: req.path,
          method: req.method
        });
        return res.status(401).json({
          success: false,
          error: 'Authentication required',
          code: 'AUTH_REQUIRED'
        });
      }

      // Check if user has required role
      const userRole = req.user.role;
      if (!allowedRoles.includes(userRole)) {
        logger.warn('Authorization failed: Insufficient permissions', {
          userId: req.user.id,
          userRole: userRole,
          allowedRoles: allowedRoles,
          path: req.path,
          method: req.method
        });
        return res.status(403).json({
          success: false,
          error: 'Insufficient permissions',
          code: 'INSUFFICIENT_PERMISSIONS',
          required: allowedRoles,
          current: userRole
        });
      }

      // Log successful authorization
      logger.debug('Authorization successful', {
        userId: req.user.id,
        userRole: userRole,
        path: req.path,
        method: req.method
      });

      next();

    } catch (error) {
      logger.error('Authorization middleware error', {
        error: error.message,
        path: req.path,
        method: req.method
      });
      return res.status(500).json({
        success: false,
        error: 'Authorization error',
        code: 'AUTHORIZATION_ERROR'
      });
    }
  };
};

/**
 * Validate station assignment for inspector users
 * @param {number} stationId - Station ID to validate
 * @returns {Function} Express middleware function
 */
export const validateStationAssignment = (stationId) => {
  return (req, res, next) => {
    try {
      // Check if user is authenticated
      if (!req.user) {
        return res.status(401).json({
          success: false,
          error: 'Authentication required',
          code: 'AUTH_REQUIRED'
        });
      }

      // Allow non-inspector roles to access all stations
      if (req.user.role !== 'STATION_INSPECTOR') {
        return next();
      }

      // Check station assignment for inspectors
      const userStations = req.user.station_assignments || [];
      if (!userStations.includes(stationId)) {
        logger.warn('Station access denied: User not assigned to station', {
          userId: req.user.id,
          stationId: stationId,
          assignedStations: userStations
        });
        return res.status(403).json({
          success: false,
          error: 'Access denied: Not assigned to this station',
          code: 'STATION_ACCESS_DENIED',
          stationId: stationId
        });
      }

      next();

    } catch (error) {
      logger.error('Station assignment validation error', {
        error: error.message,
        stationId: stationId
      });
      return res.status(500).json({
        success: false,
        error: 'Station validation error',
        code: 'STATION_VALIDATION_ERROR'
      });
    }
  };
};

/**
 * Validate admin role
 * @returns {Function} Express middleware function
 */
export const validateAdmin = () => {
  return validateRole(['SYSTEM_ADMIN']);
};

/**
 * Validate supervisor or admin role
 * @returns {Function} Express middleware function
 */
export const validateSupervisor = () => {
  return validateRole(['PRODUCTION_SUPERVISOR', 'QC_MANAGER', 'SYSTEM_ADMIN']);
};

/**
 * Validate QC manager or admin role
 * @returns {Function} Express middleware function
 */
export const validateQCManager = () => {
  return validateRole(['QC_MANAGER', 'SYSTEM_ADMIN']);
};

/**
 * Validate inspector or higher role
 * @returns {Function} Express middleware function
 */
export const validateInspector = () => {
  return validateRole(['STATION_INSPECTOR', 'PRODUCTION_SUPERVISOR', 'QC_MANAGER', 'SYSTEM_ADMIN']);
};

/**
 * Check if user has specific permission
 * @param {string} permission - Permission to check
 * @returns {Function} Express middleware function
 */
export const validatePermission = (permission) => {
  return (req, res, next) => {
    try {
      if (!req.user) {
        return res.status(401).json({
          success: false,
          error: 'Authentication required',
          code: 'AUTH_REQUIRED'
        });
      }

      // Get user permissions based on role
      const rolePermissions = {
        'STATION_INSPECTOR': [
          'panels:read',
          'panels:update',
          'inspections:create',
          'inspections:read',
          'stations:read'
        ],
        'PRODUCTION_SUPERVISOR': [
          'panels:read',
          'panels:create',
          'panels:update',
          'panels:delete',
          'inspections:read',
          'inspections:update',
          'stations:read',
          'stations:update',
          'manufacturing_orders:read',
          'manufacturing_orders:create',
          'manufacturing_orders:update',
          'reports:read'
        ],
        'QC_MANAGER': [
          'panels:read',
          'panels:update',
          'inspections:read',
          'inspections:create',
          'inspections:update',
          'inspections:delete',
          'stations:read',
          'manufacturing_orders:read',
          'manufacturing_orders:update',
          'reports:read',
          'reports:create',
          'users:read'
        ],
        'SYSTEM_ADMIN': [
          '*'
        ]
      };

      const userPermissions = rolePermissions[req.user.role] || [];
      
      if (!userPermissions.includes(permission) && !userPermissions.includes('*')) {
        logger.warn('Permission denied', {
          userId: req.user.id,
          userRole: req.user.role,
          requiredPermission: permission,
          userPermissions: userPermissions
        });
        return res.status(403).json({
          success: false,
          error: 'Permission denied',
          code: 'PERMISSION_DENIED',
          required: permission
        });
      }

      next();

    } catch (error) {
      logger.error('Permission validation error', {
        error: error.message,
        permission: permission
      });
      return res.status(500).json({
        success: false,
        error: 'Permission validation error',
        code: 'PERMISSION_VALIDATION_ERROR'
      });
    }
  };
};

export default {
  validateRole,
  validateStationAssignment,
  validateAdmin,
  validateSupervisor,
  validateQCManager,
  validateInspector,
  validatePermission
};
