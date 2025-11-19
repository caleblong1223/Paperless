"use strict";

/**
 * Lightweight Express app factory for tests.
 * Avoids side effects from backend/server.js and mocks essential services.
 */

const express = require('express');

const createTestApp = () => {
  const app = express();
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  // health routes
  app.get('/__test/health', (_req, res) => res.json({ ok: true }));

  // minimal manufacturing context defaults
  app.use((req, _res, next) => {
    req.user = req.user || { id: 'test-user', role: 'SYSTEM_ADMIN' };
    req.context = req.context || {};
    next();
  });

  return app;
};

module.exports = { createTestApp };





