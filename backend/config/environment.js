// Environment Configuration for Solar Panel Production Tracking System
// Manufacturing-optimized settings for dual-line production environment

import dotenv from 'dotenv';
import path from 'path';

// Load environment variables from backend/.env without relying on import.meta
// (keeps Jest/CommonJS test transforms compatible).
const cwd = process.cwd();
const candidateEnvPaths = [
  path.resolve(cwd, '.env'),
  path.resolve(cwd, 'backend/.env'),
  path.resolve(cwd, '../backend/.env')
];

for (const candidatePath of candidateEnvPaths) {
  const result = dotenv.config({ path: candidatePath });
  if (!result.error) {
    break;
  }
}

const environment = process.env.NODE_ENV || 'development';

// Base configuration
const baseConfig = {
  environment,
  port: parseInt(process.env.PORT) || 3000,
  
  // Manufacturing-specific settings
  manufacturing: {
    maxConcurrentStations: parseInt(process.env.MAX_CONCURRENT_STATIONS, 10) || 8,
    stationTimeoutMs: 30000, // 30 seconds for station operations
    barcodeFormat: /^CRS(\d{2})([WB])([TWB])(36|40|60|72|144)(M)?([A-Z0-9]{4,6})$/,
    dualLineConfig: {
      line1: {
        panelTypes: ['200W', '220W', '220M6', '330W'],
        stations: [1, 2, 3, 4]
      },
      line2: {
        panelTypes: ['450W'],
        stations: [5, 6, 7, 8] // Station 5-8 for Line 2
      }
    },
    palletSizes: {
      default: 25,
      alternative: 26,
      allowCustom: true
    }
  },

  // Security settings for production floor
  security: {
    jwtSecret: process.env.JWT_SECRET || 'manufacturing-temp-secret-change-in-production',
    jwtExpiresIn: process.env.JWT_EXPIRES_IN || '8h', // Full production shift
    bcryptRounds: parseInt(process.env.BCRYPT_ROUNDS) || 12,
    rateLimitWindowMs: 15 * 60 * 1000, // 15 minutes
    rateLimitMax: 2000, // Increased limit for manufacturing operations and admin panels
    transport: {
      enforceHttps: process.env.ENFORCE_HTTPS === 'true',
      trustProxy: process.env.TRUST_PROXY === 'true',
      httpsPort: parseInt(process.env.HTTPS_PORT || process.env.PORT || '3000', 10),
      sslCertPath: process.env.SSL_CERT_PATH || null,
      sslKeyPath: process.env.SSL_KEY_PATH || null,
      sslCaPath: process.env.SSL_CA_PATH || null
    }
  },

  // Redis configuration for session management and caching
  redis: {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT) || 6379,
    password: process.env.REDIS_PASSWORD || null,
    db: parseInt(process.env.REDIS_DB) || 0,
    maxMemory: process.env.REDIS_MAX_MEMORY || '256mb',
    sessionTTL: parseInt(process.env.REDIS_SESSION_TTL) || 86400, // 24 hours
    permissionCacheTTL: parseInt(process.env.REDIS_PERMISSION_CACHE_TTL) || 900, // 15 minutes
    blacklistTTL: parseInt(process.env.REDIS_BLACKLIST_TTL) || 604800, // 7 days
  },

  // CORS settings for PWA tablets
  cors: {
    origin: (process.env.CORS_ORIGIN || process.env.ALLOWED_ORIGINS)
      ? (process.env.CORS_ORIGIN || process.env.ALLOWED_ORIGINS).split(',')
      : (environment === 'development' ? true : []),
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'x-station-id', 'x-line-number', 'X-Session-ID']
  },

  // Alerting configuration for production monitoring
  alerting: {
    slack: {
      webhookUrl: process.env.SLACK_WEBHOOK_URL
    },
    pagerduty: {
      apiKey: process.env.PAGERDUTY_API_KEY,
      routingKey: process.env.PAGERDUTY_ROUTING_KEY
    },
    datadog: {
      apiKey: process.env.DATADOG_API_KEY
    },
    email: {
      smtp: {
        host: process.env.SMTP_HOST,
        port: parseInt(process.env.SMTP_PORT) || 587,
        secure: process.env.SMTP_SECURE === 'true',
        auth: {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS
        }
      },
      from: process.env.ALERT_FROM_EMAIL || 'alerts@solar-manufacturing.com',
      to: process.env.ALERT_TO_EMAIL?.split(',') || []
    }
  },

  // Logging configuration
  logging: {
    level: process.env.LOG_LEVEL || 'info',
    enableConsole: environment !== 'production',
    enableFile: true,
    logDirectory: process.env.LOG_DIR || './logs',
    maxFileSize: '10MB',
    maxFiles: 30 // 30 days of logs
  }
};

// Environment-specific configurations
const environments = {
  development: {
    ...baseConfig,
    database: {
      host: process.env.DB_HOST || 'localhost',
      port: parseInt(process.env.DB_PORT) || 5431,
      database: process.env.DB_NAME || 'solar_panel_tracking_dev',
      username: process.env.DB_USER || 'postgres',
      password: process.env.DB_PASSWORD || 'password123',
      ssl: false,
      pool: {
        min: 2,
        max: 10,
        acquire: 30000,
        idle: 10000
      },
      logging: true
    },
    logging: {
      ...baseConfig.logging,
      level: 'debug'
    }
  },

  production: {
    ...baseConfig,
    database: {
      host: process.env.DB_HOST,
      port: parseInt(process.env.DB_PORT) || 5432,
      database: process.env.DB_NAME,
      username: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      ssl: process.env.DB_SSL === 'true',
      pool: {
        // Keep per-process pool sizes conservative so we don't exhaust Postgres
        // `max_connections` if PM2 is scaled to multiple instances.
        min: parseInt(process.env.DB_POOL_MIN) || 2,
        max: parseInt(process.env.DB_POOL_MAX) || 10,
        acquire: 60000,
        idle: 300000
      },
      logging: false
    },
    logging: {
      ...baseConfig.logging,
      level: 'warn',
      enableConsole: false
    },
    security: {
      ...baseConfig.security,
      jwtSecret: process.env.JWT_SECRET, // Must be set in production
    }
  },

  test: {
    ...baseConfig,
    port: parseInt(process.env.TEST_PORT) || 3001,
    database: {
      host: process.env.DB_HOST || 'localhost',
      port: parseInt(process.env.DB_PORT) || 5432,
      database: process.env.DB_NAME || 'solar_panel_tracking_test',
      username: process.env.DB_USER || 'postgres',
      password: process.env.DB_PASSWORD || 'password',
      ssl: false,
      pool: {
        min: 1,
        max: 5,
        acquire: 30000,
        idle: 10000
      },
      logging: false
    },
    logging: {
      ...baseConfig.logging,
      level: 'error',
      enableConsole: false,
      enableFile: false
    }
  }
};

// Get configuration for current environment
export const config = environments[environment];

// Validation function for required environment variables in production
export const validateEnvironment = () => {
  const errors = [];

  if (environment === 'production') {
    const requiredVars = [
      'DB_HOST',
      'DB_NAME', 
      'DB_USER',
      'DB_PASSWORD',
      'JWT_SECRET',
      'REDIS_HOST'
    ];

    requiredVars.forEach(varName => {
      if (!process.env[varName]) {
        errors.push(`Required environment variable ${varName} is not set`);
      }
    });

    if (!process.env.CORS_ORIGIN && !process.env.ALLOWED_ORIGINS) {
      errors.push('Required environment variable CORS_ORIGIN (or ALLOWED_ORIGINS) is not set');
    }

    if (config.security?.transport?.enforceHttps) {
      const hasCertificates = Boolean(config.security.transport.sslCertPath && config.security.transport.sslKeyPath);
      const usingTrustedProxy = config.security.transport.trustProxy;

      if (!hasCertificates && !usingTrustedProxy) {
        errors.push('ENFORCE_HTTPS is enabled but no SSL certificate is configured and TRUST_PROXY is not set. Provide SSL_CERT_PATH/SSL_KEY_PATH or enable TRUST_PROXY when TLS is terminated upstream.');
      }
    }
  }

  if (errors.length > 0) {
    throw new Error(`Environment validation failed:\n${errors.join('\n')}`);
  }

  return true;
};

export default config;
