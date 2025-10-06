// Fix GRANT statements in migration files
// Makes them conditional so they don't fail if solar_panel_user doesn't exist

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const migrationsDir = path.join(__dirname, '..', 'migrations');

// Pattern to find: GRANT ... TO solar_panel_user;
const grantPattern = /GRANT\s+[\s\S]+?\s+TO\s+solar_panel_user;/gi;

// Files to process
const files = [
  '009_create_system_configuration_and_settings_table.sql',
  '010_create_station_criteria_configuration_table.sql',
  '011_create_foreign_key_relationships_and_constraints.sql',
  '012_create_performance_indexes_and_query_optimization.sql',
  '013_add_encryption_support.sql',
  '013_create_database_triggers_and_stored_procedures.sql',
  '014_populate_initial_data_and_test_dataset.sql'
];

function wrapGrants(content) {
  // Find all GRANT statements
  const grants = content.match(grantPattern);
  
  if (!grants || grants.length === 0) {
    return content;
  }

  // Collect all GRANT statements
  const grantStatements = grants.map(g => g.trim()).join('\n        ');

  // Create wrapped version
  const wrappedGrants = `-- Grant permissions (conditional - only if role exists)
DO $$
BEGIN
    IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'solar_panel_user') THEN
        ${grantStatements}
    END IF;
END
$$;`;

  // Replace all GRANT statements with wrapped version
  let result = content;
  grants.forEach(grant => {
    result = result.replace(grant, '');
  });

  // Add wrapped version where the first GRANT was
  const firstGrantIndex = content.search(grantPattern);
  if (firstGrantIndex !== -1) {
    // Find the comment before grants (usually "-- Grant permissions")
    const commentPattern = /--\s*Grant\s+permissions[\s\S]*?(?=GRANT)/i;
    const commentMatch = content.match(commentPattern);
    
    if (commentMatch) {
      result = result.replace(commentMatch[0], wrappedGrants + '\n\n');
    } else {
      // If no comment found, just replace at the position
      result = result.slice(0, firstGrantIndex) + wrappedGrants + '\n\n' + result.slice(firstGrantIndex);
    }
  }

  return result;
}

console.log('🔧 Fixing GRANT statements in migration files...\n');

files.forEach(file => {
  const filePath = path.join(migrationsDir, file);
  
  if (!fs.existsSync(filePath)) {
    console.log(`⏭️  Skipping ${file} (not found)`);
    return;
  }

  const content = fs.readFileSync(filePath, 'utf8');
  const hasGrants = grantPattern.test(content);

  if (!hasGrants) {
    console.log(`⏭️  Skipping ${file} (no GRANT statements)`);
    return;
  }

  // Check if already wrapped
  if (content.includes('IF EXISTS (SELECT FROM pg_roles WHERE rolname')) {
    console.log(`✅ ${file} (already fixed)`);
    return;
  }

  const fixed = wrapGrants(content);
  fs.writeFileSync(filePath, fixed, 'utf8');
  
  console.log(`✅ Fixed ${file}`);
});

console.log('\n🎉 Done! All GRANT statements are now conditional.');

