// File Upload Middleware
// Handles multipart/form-data file uploads with multer
// Task 19.3 - File Upload Middleware and Endpoints

import multer from 'multer';
import { mkdirSync, existsSync } from 'fs';
import path, { join, extname } from 'path';
import { ManufacturingLogger } from './logger.js';

const logger = new ManufacturingLogger('FileUploadMiddleware');
const projectRoot = process.cwd();
const uploadsRoot = path.join(projectRoot, 'backend/uploads');

/**
 * File Upload Configuration
 */
export const UPLOAD_CONFIG = {
  // Maximum file size: 50MB
  MAX_FILE_SIZE: 50 * 1024 * 1024,
  
  // Allowed file extensions
  ALLOWED_EXTENSIONS: ['.csv', '.txt', '.xlsx', '.xls', '.pdf', '.jpg', '.jpeg', '.png'],
  
  // Allowed MIME types
  ALLOWED_MIME_TYPES: [
    'text/csv',
    'text/plain',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/pdf',
    'image/jpeg',
    'image/jpg',
    'image/png'
  ],
  
  // Upload directory
  UPLOAD_DIR: join(uploadsRoot, 'imports'),
  
  // Temporary directory for processing
  TEMP_DIR: join(uploadsRoot, 'temp')
};

/**
 * Ensure upload directories exist
 */
function ensureUploadDirectories() {
  if (!existsSync(UPLOAD_CONFIG.UPLOAD_DIR)) {
    mkdirSync(UPLOAD_CONFIG.UPLOAD_DIR, { recursive: true });
    logger.info('Created upload directory', { dir: UPLOAD_CONFIG.UPLOAD_DIR });
  }
  
  if (!existsSync(UPLOAD_CONFIG.TEMP_DIR)) {
    mkdirSync(UPLOAD_CONFIG.TEMP_DIR, { recursive: true });
    logger.info('Created temp directory', { dir: UPLOAD_CONFIG.TEMP_DIR });
  }
}

// Initialize directories
ensureUploadDirectories();

/**
 * Multer storage configuration
 */
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    // Store in temp directory initially
    cb(null, UPLOAD_CONFIG.TEMP_DIR);
  },
  
  filename: (req, file, cb) => {
    // Generate unique filename: timestamp-random-originalname
    const timestamp = Date.now();
    const randomSuffix = Math.random().toString(36).substring(2, 8);
    const ext = extname(file.originalname);
    const basename = file.originalname.replace(ext, '').substring(0, 50);
    const filename = `${timestamp}-${randomSuffix}-${basename}${ext}`;
    
    logger.debug('Generated filename for upload', {
      original: file.originalname,
      generated: filename
    });
    
    cb(null, filename);
  }
});

/**
 * File filter to validate file types
 */
const fileFilter = (req, file, cb) => {
  const ext = extname(file.originalname).toLowerCase();
  const mimeType = file.mimetype.toLowerCase();
  
  // Check extension
  if (!UPLOAD_CONFIG.ALLOWED_EXTENSIONS.includes(ext)) {
    logger.warn('File upload rejected - invalid extension', {
      filename: file.originalname,
      extension: ext,
      allowedExtensions: UPLOAD_CONFIG.ALLOWED_EXTENSIONS
    });
    
    return cb(new Error(`Invalid file type. Allowed types: ${UPLOAD_CONFIG.ALLOWED_EXTENSIONS.join(', ')}`), false);
  }
  
  // Check MIME type (optional, as some systems may not set it correctly)
  if (mimeType && !UPLOAD_CONFIG.ALLOWED_MIME_TYPES.includes(mimeType)) {
    logger.debug('File MIME type not in allowed list', {
      filename: file.originalname,
      mimeType,
      allowedTypes: UPLOAD_CONFIG.ALLOWED_MIME_TYPES
    });
    // Don't reject, just log - some systems have incorrect MIME types
  }
  
  logger.info('File upload accepted', {
    filename: file.originalname,
    extension: ext,
    mimeType,
    size: file.size
  });
  
  cb(null, true);
};

/**
 * Multer instance for single file upload
 */
export const uploadSingle = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: UPLOAD_CONFIG.MAX_FILE_SIZE,
    files: 1
  }
}).single('file');

/**
 * Multer instance for multiple file uploads
 */
export const uploadMultiple = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: UPLOAD_CONFIG.MAX_FILE_SIZE,
    files: 10 // Maximum 10 files at once
  }
}).array('files', 10);

/**
 * Express middleware wrapper for single file upload with error handling
 */
export function singleFileUpload(req, res, next) {
  uploadSingle(req, res, (err) => {
    if (err instanceof multer.MulterError) {
      // Multer-specific error
      logger.error('Multer error during file upload', {
        code: err.code,
        message: err.message,
        field: err.field
      });
      
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({
          success: false,
          error: 'File too large',
          message: `Maximum file size is ${UPLOAD_CONFIG.MAX_FILE_SIZE / (1024 * 1024)}MB`,
          code: 'FILE_TOO_LARGE'
        });
      }
      
      if (err.code === 'LIMIT_UNEXPECTED_FILE') {
        return res.status(400).json({
          success: false,
          error: 'Invalid field name',
          message: 'Expected field name "file"',
          code: 'INVALID_FIELD'
        });
      }
      
      return res.status(400).json({
        success: false,
        error: 'File upload error',
        message: err.message,
        code: err.code
      });
    } else if (err) {
      // Other errors (e.g., from fileFilter)
      logger.error('File upload error', {
        error: err.message
      });
      
      return res.status(400).json({
        success: false,
        error: 'File upload failed',
        message: err.message,
        code: 'UPLOAD_ERROR'
      });
    }
    
    // No file uploaded
    if (!req.file) {
      return res.status(400).json({
        success: false,
        error: 'No file provided',
        message: 'Please upload a file',
        code: 'NO_FILE'
      });
    }
    
    // Success - attach file info to request
    req.uploadedFile = {
      filename: req.file.filename,
      originalName: req.file.originalname,
      path: req.file.path,
      size: req.file.size,
      mimetype: req.file.mimetype,
      extension: extname(req.file.originalname).toLowerCase()
    };
    
    logger.info('File uploaded successfully', {
      filename: req.file.filename,
      originalName: req.file.originalname,
      size: req.file.size,
      extension: req.uploadedFile.extension
    });
    
    next();
  });
}

/**
 * Express middleware wrapper for multiple file uploads with error handling
 */
export function multipleFileUpload(req, res, next) {
  uploadMultiple(req, res, (err) => {
    if (err instanceof multer.MulterError) {
      logger.error('Multer error during multiple file upload', {
        code: err.code,
        message: err.message
      });
      
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({
          success: false,
          error: 'File too large',
          message: `Maximum file size is ${UPLOAD_CONFIG.MAX_FILE_SIZE / (1024 * 1024)}MB`,
          code: 'FILE_TOO_LARGE'
        });
      }
      
      if (err.code === 'LIMIT_FILE_COUNT') {
        return res.status(400).json({
          success: false,
          error: 'Too many files',
          message: 'Maximum 10 files allowed',
          code: 'TOO_MANY_FILES'
        });
      }
      
      return res.status(400).json({
        success: false,
        error: 'File upload error',
        message: err.message,
        code: err.code
      });
    } else if (err) {
      logger.error('Multiple file upload error', {
        error: err.message
      });
      
      return res.status(400).json({
        success: false,
        error: 'File upload failed',
        message: err.message,
        code: 'UPLOAD_ERROR'
      });
    }
    
    // No files uploaded
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'No files provided',
        message: 'Please upload at least one file',
        code: 'NO_FILES'
      });
    }
    
    // Success - attach files info to request
    req.uploadedFiles = req.files.map(file => ({
      filename: file.filename,
      originalName: file.originalname,
      path: file.path,
      size: file.size,
      mimetype: file.mimetype,
      extension: extname(file.originalname).toLowerCase()
    }));
    
    logger.info('Multiple files uploaded successfully', {
      count: req.files.length,
      totalSize: req.files.reduce((sum, f) => sum + f.size, 0)
    });
    
    next();
  });
}

/**
 * Cleanup middleware to remove uploaded file on error
 */
export function cleanupOnError(req, res, next) {
  const originalSend = res.send;
  
  res.send = function(data) {
    // If error response and file was uploaded, clean up
    if (res.statusCode >= 400 && req.uploadedFile) {
      const fs = require('fs');
      fs.unlink(req.uploadedFile.path, (err) => {
        if (err) {
          logger.error('Failed to cleanup uploaded file', {
            path: req.uploadedFile.path,
            error: err.message
          });
        } else {
          logger.debug('Cleaned up uploaded file', {
            path: req.uploadedFile.path
          });
        }
      });
    }
    
    // If error response and multiple files were uploaded, clean up all
    if (res.statusCode >= 400 && req.uploadedFiles) {
      const fs = require('fs');
      req.uploadedFiles.forEach(file => {
        fs.unlink(file.path, (err) => {
          if (err) {
            logger.error('Failed to cleanup uploaded file', {
              path: file.path,
              error: err.message
            });
          }
        });
      });
    }
    
    return originalSend.call(this, data);
  };
  
  next();
}

/**
 * Get upload configuration (for API responses)
 */
export function getUploadConfig() {
  return {
    maxFileSize: UPLOAD_CONFIG.MAX_FILE_SIZE,
    maxFileSizeMB: UPLOAD_CONFIG.MAX_FILE_SIZE / (1024 * 1024),
    allowedExtensions: UPLOAD_CONFIG.ALLOWED_EXTENSIONS,
    allowedMimeTypes: UPLOAD_CONFIG.ALLOWED_MIME_TYPES,
    maxFiles: 10
  };
}

export default {
  singleFileUpload,
  multipleFileUpload,
  cleanupOnError,
  getUploadConfig,
  UPLOAD_CONFIG
};

