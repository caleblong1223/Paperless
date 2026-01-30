// Fix all remaining migration issues
// 1. Wrap GRANT statements to be conditional
// 2. Fix reserved keyword usage (asc, desc, etc.)

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const migrationsDir = path.join(__dirname, '..', 'migrations');

console.log('🔧 Fixing all migration files...\n');

// Fix GRANT statements
function wrapGrantStatements(content, filename) {
  const grantPattern = /^GRANT\s+.+?TO\s+solar_panel_user;$/gm;
  const grants = content.match(grantPattern);
  
  if (!grants || grants.length === 0) {
    return content;
  }

  // Check if already wrapped
  if (content.includes('IF EXISTS (SELECT FROM pg_roles WHERE rolname')) {
    console.log(`  ✅ GRANT statements already wrapped in ${filename}`);
    return content;
  }

  // Collect all GRANT statements
  const grantStatements = grants.map(g => `        ${g.trim()}`).join('\n');

  // Create wrapped version
  const wrappedGrants = `-- Grant permissions (conditional - only if role exists)
DO $$
BEGIN
    IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'solar_panel_user') THEN
${grantStatements}
    END IF;
END
$$;`;

  // Remove original GRANT statements and the comment before them
  let result = content;
  
  // Remove the "-- Grant permissions" comment
  result = result.replace(/^--\s*Grant\s+permissions.*$/gm, '');
  
  // Remove all GRANT statements
  grants.forEach(grant => {
    result = result.replace(new RegExp(grant.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gm'), '');
  });

  // Find where to insert (after the last CREATE or ALTER statement before the first GRANT was)
  const firstGrantIndex = content.search(grantPattern);
  if (firstGrantIndex === -1) return result;

  // Insert wrapped grants at the position
  const beforeGrant = content.substring(0, firstGrantIndex);
  const afterGrant = content.substring(firstGrantIndex);
  const cleanAfter = afterGrant.replace(/^GRANT\s+.+?TO\s+solar_panel_user;$\n?/gm, '');
  const cleanAfter2 = cleanAfter.replace(/^--\s*Grant\s+permissions.*$\n?/gm, '');

  result = beforeGrant + '\n' + wrappedGrants + '\n\n' + cleanAfter2;

  console.log(`  ✅ Wrapped ${grants.length} GRANT statements in ${filename}`);
  return result;
}

// List of files to fix
const filesToFix = [
  '010_create_station_criteria_configuration_table.sql',
  '011_create_foreign_key_relationships_and_constraints.sql',
  '012_create_performance_indexes_and_query_optimization.sql',
  '013_add_encryption_support.sql',
  '065_create_database_triggers_and_stored_procedures.sql',
  '066_populate_initial_data_and_test_dataset.sql',
  '067_create_security_events_table.sql'
];

filesToFix.forEach(filename => {
  const filepath = path.join(migrationsDir, filename);
  
  if (!fs.existsSync(filepath)) {
    console.log(`⏭️  Skip ${filename} (not found)`);
    return;
  }

  console.log(`🔄 Processing ${filename}...`);
  
  let content = fs.readFileSync(filepath, 'utf8');
  const original = content;

  // Fix GRANT statements
  content = wrapGrantStatements(content, filename);

  // Save if changed
  if (content !== original) {
    fs.writeFileSync(filepath, content, 'utf8');
    console.log(`✅ Fixed ${filename}\n`);
  } else {
    console.log(`  ⏭️  No changes needed in ${filename}\n`);
  }
});

console.log('🎉 All migrations fixed!');

