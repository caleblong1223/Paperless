/**
 * Performance Trend Service
 * Provides access to aggregated k6 summary artifacts
 */

import fs from 'fs/promises';
import path from 'path';
import { ManufacturingLogger } from '../middleware/logger.js';

const logger = new ManufacturingLogger('PerformanceTrendService');
const SUMMARY_PATH = path.resolve(process.cwd(), 'backend/test/performance/k6/outputs/trend-summary.json');

const ensureArray = (value) => {
  if (Array.isArray(value)) return value;
  if (!value) return [];
  return [value];
};

const formatScenario = (entries = [], limit) => {
  const history = limit ? entries.slice(0, limit) : entries;
  return {
    latest: history[0] || null,
    history,
    totalRuns: entries.length
  };
};

export async function getTrendSummary({ scenario, limit } = {}) {
  try {
    const raw = await fs.readFile(SUMMARY_PATH, 'utf-8');
    const summary = JSON.parse(raw);
    const { generatedAt, scenarios } = summary;

    if (!scenarios || Object.keys(scenarios).length === 0) {
      return {
        generatedAt,
        scenarios: {},
        available: false
      };
    }

    if (scenario) {
      const key = scenario;
      const entries = scenarios[key];
      if (!entries) {
        return {
          generatedAt,
          scenarios: {},
          available: false,
          missingScenario: key
        };
      }

      return {
        generatedAt,
        scenarios: {
          [key]: formatScenario(ensureArray(entries), limit)
        },
        available: true
      };
    }

    const mapped = Object.entries(scenarios).reduce((acc, [key, entries]) => {
      acc[key] = formatScenario(ensureArray(entries), limit);
      return acc;
    }, {});

    return {
      generatedAt,
      scenarios: mapped,
      available: true
    };
  } catch (error) {
    if (error.code === 'ENOENT') {
      logger.warn('Trend summary file not found', { SUMMARY_PATH });
      return {
        generatedAt: null,
        scenarios: {},
        available: false,
        missingFile: SUMMARY_PATH
      };
    }

    logger.error('Failed to load trend summary', { error: error.message });
    throw error;
  }
}

export async function getScenarioTrend(scenario, options = {}) {
  return getTrendSummary({ scenario, limit: options.limit });
}
