#!/usr/bin/env node

/**
 * Migration Number Validation Script
 * Solar Panel Production Tracking System
 *
 * This script validates migration file numbering to prevent duplicates
 * and ensure proper sequential ordering.
 */

import { readdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const MIGRATIONS_DIR = join(__dirname, '../migrations');

class MigrationValidator {
  constructor() {
    this.errors = [];
    this.warnings = [];
    this.migrationFiles = [];
    this.migrationNumbers = new Map();
  }

  async validate() {
    console.log('🔍 Validating migration file numbering...\n');

    // Get all migration files
    this.migrationFiles = readdirSync(MIGRATIONS_DIR)
      .filter(file => file.endsWith('.sql'))
      .sort();

    console.log(`📁 Found ${this.migrationFiles.length} migration files`);

    // Extract and validate migration numbers
    this.extractMigrationNumbers();

    // Check for duplicates
    this.checkForDuplicates();

    // Check for gaps in numbering
    this.checkForGaps();

    // Check naming consistency
    this.checkNamingConsistency();

    return this.errors.length === 0;
  }

  extractMigrationNumbers() {
    this.migrationFiles.forEach(filename => {
      const match = filename.match(/^(\d{3})_(.+)\.sql$/);
      if (!match) {
        this.errors.push(`Invalid migration filename format: ${filename}`);
        return;
      }

      const number = parseInt(match[1], 10);
      const description = match[2];

      if (this.migrationNumbers.has(number)) {
        this.migrationNumbers.get(number).push({ filename, description });
      } else {
        this.migrationNumbers.set(number, [{ filename, description }]);
      }
    });
  }

  checkForDuplicates() {
    for (const [number, files] of this.migrationNumbers) {
      if (files.length > 1) {
        this.errors.push(`DUPLICATE MIGRATION NUMBER ${number.toString().padStart(3, '0')}:`);
        files.forEach(file => {
          this.errors.push(`  - ${file.filename}`);
        });
        this.errors.push('');
      }
    }
  }

  checkForGaps() {
    const numbers = Array.from(this.migrationNumbers.keys()).sort((a, b) => a - b);
    const minNumber = Math.min(...numbers);
    const maxNumber = Math.max(...numbers);

    const missingNumbers = [];
    for (let i = minNumber; i <= maxNumber; i++) {
      if (!this.migrationNumbers.has(i)) {
        missingNumbers.push(i);
      }
    }

    if (missingNumbers.length > 0) {
      this.warnings.push(`MISSING MIGRATION NUMBERS (${missingNumbers.length} gaps):`);
      missingNumbers.forEach(num => {
        this.warnings.push(`  - ${num.toString().padStart(3, '0')} is missing`);
      });
      this.warnings.push('');
    }
  }

  checkNamingConsistency() {
    this.migrationFiles.forEach(filename => {
      // Check for underscores in description
      const description = filename.replace(/^\d{3}_/, '').replace(/\.sql$/, '');
      if (description.includes(' ')) {
        this.warnings.push(`INCONSISTENT NAMING: ${filename} contains spaces (should use underscores)`);
      }

      // Check for uppercase vs lowercase
      if (description !== description.toLowerCase()) {
        this.warnings.push(`INCONSISTENT NAMING: ${filename} contains uppercase (should be lowercase)`);
      }
    });
  }

  reportResults() {
    console.log('\n' + '='.repeat(60));

    if (this.errors.length > 0) {
      console.log('❌ VALIDATION FAILED');
      console.log('='.repeat(60));
      this.errors.forEach(error => console.log(error));
    } else {
      console.log('✅ VALIDATION PASSED');
      console.log('='.repeat(60));
    }

    if (this.warnings.length > 0) {
      console.log('\n⚠️  WARNINGS:');
      console.log('-'.repeat(40));
      this.warnings.forEach(warning => console.log(warning));
    }

    console.log(`\n📊 SUMMARY:`);
    console.log(`   Total migration files: ${this.migrationFiles.length}`);
    console.log(`   Unique migration numbers: ${this.migrationNumbers.size}`);
    console.log(`   Duplicate numbers: ${Array.from(this.migrationNumbers.values()).filter(files => files.length > 1).length}`);
    console.log(`   Errors: ${this.errors.length}`);
    console.log(`   Warnings: ${this.warnings.length}`);

    if (this.errors.length > 0) {
      console.log('\n💡 FIX DUPLICATES:');
      console.log('   1. Rename conflicting migration files with unique numbers');
      console.log('   2. Update any scripts that reference the old filenames');
      console.log('   3. Test migrations after renaming');
      process.exit(1);
    }
  }

  getNextAvailableNumber() {
    const numbers = Array.from(this.migrationNumbers.keys()).sort((a, b) => a - b);
    let nextNumber = 1;

    for (const num of numbers) {
      if (nextNumber < num) {
        break;
      }
      nextNumber = num + 1;
    }

    return nextNumber;
  }

  suggestRenames() {
    console.log('\n🔧 SUGGESTED RENAMES FOR DUPLICATES:');
    console.log('='.repeat(50));

    let nextAvailableNumber = this.getNextAvailableNumber();

    for (const [number, files] of this.migrationNumbers) {
      if (files.length > 1) {
        console.log(`\nMigration ${number.toString().padStart(3, '0')} has ${files.length} files:`);

        files.forEach((file, index) => {
          if (index === 0) {
            console.log(`  ✅ Keep: ${file.filename}`);
          } else {
            const newNumber = nextAvailableNumber.toString().padStart(3, '0');
            const newFilename = file.filename.replace(/^(\d{3})_/, `${newNumber}_`);
            console.log(`  🔄 Rename: ${file.filename} → ${newFilename}`);
            nextAvailableNumber++;
          }
        });
      }
    }

    console.log(`\nNext available migration number: ${nextAvailableNumber.toString().padStart(3, '0')}`);
  }
}

// CLI interface
async function main() {
  const args = process.argv.slice(2);
  const command = args[0] || 'validate';

  const validator = new MigrationValidator();

  switch (command) {
    case 'validate':
      const isValid = await validator.validate();
      validator.reportResults();
      if (!isValid) {
        validator.suggestRenames();
      }
      break;

    case 'suggest-renames':
      await validator.validate();
      validator.suggestRenames();
      break;

    case 'next-number':
      await validator.validate();
      const nextNum = validator.getNextAvailableNumber();
      console.log(`Next available migration number: ${nextNum.toString().padStart(3, '0')}`);
      break;

    default:
      console.log(`
🔍 Migration Number Validator

Usage:
  node validate-migration-numbers.js [command]

Commands:
  validate      Validate migration numbering (default)
  suggest-renames  Show suggested renames for duplicates
  next-number   Show next available migration number

Examples:
  node validate-migration-numbers.js validate
  node validate-migration-numbers.js suggest-renames
      `);
      break;
  }
}

// Run if called directly
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch(console.error);
}

export default MigrationValidator;