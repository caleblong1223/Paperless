#!/usr/bin/env node

/**
 * Fix All Migrations Script
 * Makes all database migrations idempotent by adding IF NOT EXISTS and DROP IF EXISTS
 * Solar Panel Production Tracking System
 */

import { readFileSync, writeFileSync, readdirSync } from 'fs';
import { join } from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const MIGRATIONS_DIR = join(__dirname, '../migrations');

function fixMigration(content, filename) {
  let fixed = content;

  // Fix CREATE INDEX statements (but skip partial indexes with WHERE clauses for now)
  fixed = fixed.replace(
    /CREATE INDEX ([^(\s]+) ON ([^(]+)\(/g,
    'CREATE INDEX IF NOT EXISTS $1 ON $2('
  );

  // Fix CREATE UNIQUE INDEX statements
  fixed = fixed.replace(
    /CREATE UNIQUE INDEX ([^(\s]+) ON ([^(]+)\(/g,
    'CREATE UNIQUE INDEX IF NOT EXISTS $1 ON $2('
  );

  // Add DROP TRIGGER IF EXISTS before CREATE TRIGGER (more careful matching)
  fixed = fixed.replace(
    /CREATE TRIGGER ([^\s]+)\s+(AFTER|BEFORE)\s+(INSERT|UPDATE|DELETE)\s+ON\s+(\w+)([\s\S]*?);/g,
    'DROP TRIGGER IF EXISTS $1 ON $4;\nCREATE TRIGGER $1 $2 $3 ON $4$5;'
  );

  return fixed;
}

function processMigrations() {
  const files = readdirSync(MIGRATIONS_DIR)
    .filter(file => file.endsWith('.sql'))
    .sort();

  console.log(`Found ${files.length} migration files`);

  for (const file of files) {
    const filePath = join(MIGRATIONS_DIR, file);
    const content = readFileSync(filePath, 'utf8');

    // Check if file needs fixing
    const hasUnfixedIndex = /CREATE INDEX [^(]+\s+ON\s+[^(]+\(/g.test(content) &&
                           !/IF NOT EXISTS/g.test(content);
    const hasUnfixedUniqueIndex = /CREATE UNIQUE INDEX [^(]+\s+ON\s+[^(]+\(/g.test(content) &&
                                 !/IF NOT EXISTS/g.test(content);
    const hasUnfixedTrigger = /CREATE TRIGGER [^\s]+\s+(AFTER|BEFORE)/g.test(content) &&
                             !/DROP TRIGGER IF EXISTS/g.test(content);

    if (hasUnfixedIndex || hasUnfixedUniqueIndex || hasUnfixedTrigger) {
      console.log(`Fixing ${file}...`);
      const fixed = fixMigration(content, file);
      writeFileSync(filePath, fixed);
      console.log(`✅ Fixed ${file}`);
    } else {
      console.log(`✅ ${file} already fixed or doesn't need fixing`);
    }
  }

  console.log('All migrations processed!');
}

processMigrations();