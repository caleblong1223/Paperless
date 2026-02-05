// Simple test to check module imports
console.log('🔄 Testing module imports...');

try {
  import('./backend/config/database.js').then(({ databaseManager }) => {
    console.log('✅ Database module imported successfully');
    console.log('🔄 Initializing database...');

    databaseManager.initialize().then(() => {
      console.log('✅ Database initialized successfully');
      console.log('📊 DB connected:', databaseManager.isConnected);

      databaseManager.close().then(() => {
        console.log('✅ Database closed successfully');
        process.exit(0);
      });
    }).catch(error => {
      console.error('❌ Database initialization failed:', error.message);
      process.exit(1);
    });
  }).catch(error => {
    console.error('❌ Database module import failed:', error.message);
    process.exit(1);
  });
} catch (error) {
  console.error('❌ Module import failed:', error.message);
  process.exit(1);
}