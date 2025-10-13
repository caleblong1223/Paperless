import bcrypt from 'bcrypt';
import { databaseManager } from './config/database.js';

async function testAdminLogin() {
  try {
    await databaseManager.initialize();
    
    // Check if admin user exists
    const result = await databaseManager.query(
      'SELECT id, username, password_hash, role, is_active FROM users WHERE username = $1',
      ['admin']
    );
    
    if (result.rows.length === 0) {
      console.log('❌ Admin user not found in database');
      process.exit(1);
    }
    
    const user = result.rows[0];
    console.log('✅ Admin user found:', {
      id: user.id,
      username: user.username,
      role: user.role,
      is_active: user.is_active,
      password_hash_preview: user.password_hash.substring(0, 20) + '...'
    });
    
    // Test password
    const testPassword = 'admin123';
    const isMatch = await bcrypt.compare(testPassword, user.password_hash);
    
    if (isMatch) {
      console.log('✅ Password verification SUCCESS - admin123 is correct');
    } else {
      console.log('❌ Password verification FAILED - admin123 does not match hash');
      
      // Try to generate correct hash
      const correctHash = await bcrypt.hash('admin123', 12);
      console.log('\n🔧 Generated correct hash for admin123:');
      console.log(correctHash);
      
      console.log('\n📝 To fix, run this SQL:');
      console.log(`UPDATE users SET password_hash = '${correctHash}' WHERE username = 'admin';`);
    }
    
    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

testAdminLogin();

