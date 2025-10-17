# Password Requirements

## Password Policy

All passwords in the system must meet the following security requirements:

### ✅ Required Criteria

1. **Minimum Length**: At least **8 characters**
2. **Maximum Length**: Up to **128 characters**
3. **Uppercase Letter**: At least **one uppercase letter (A-Z)**
4. **Lowercase Letter**: At least **one lowercase letter (a-z)**
5. **Number**: At least **one digit (0-9)**
6. **Special Characters**: **NOT required** (relaxed for tablet use)

### ❌ Banned Patterns

The following are **NOT allowed** in passwords:

- Common words: `password`, `admin`, `station`, `manufacturing`
- Common patterns: `password123`, `admin123`, `station123`, `solar123`
- Simple sequences: `12345678`, `qwerty123`, `abc123456`
- Repeated characters: `aaaaaaaa`, `11111111`
- Common sequences at start: `abc...`, `123...`, `qwe...`

## Valid Password Examples

✅ **Inspector1** - Has uppercase, lowercase, number  
✅ **Station9User** - Has uppercase, lowercase, number  
✅ **QcCheck42** - Has uppercase, lowercase, number  
✅ **Welding2024** - Has uppercase, lowercase, number  
✅ **Panel99Test** - Has uppercase, lowercase, number  

## Invalid Password Examples

❌ **inspector123** - Missing uppercase letter  
❌ **INSPECTOR123** - Missing lowercase letter  
❌ **InspectorABC** - Missing number  
❌ **password123** - Contains banned word "password"  
❌ **admin123** - Contains banned word "admin"  
❌ **12345678** - Simple sequence  
❌ **aaaaaaaa** - Repeated characters  

## Common Errors

### "Password must contain at least one uppercase letter"
**Problem**: All letters are lowercase  
**Solution**: Add at least one capital letter  
**Example**: `inspector123` → `Inspector123`

### "Password must contain at least one lowercase letter"
**Problem**: All letters are uppercase  
**Solution**: Add at least one lowercase letter  
**Example**: `INSPECTOR123` → `Inspector123`

### "Password must contain at least one number"
**Problem**: No digits in password  
**Solution**: Add at least one number  
**Example**: `InspectorAbc` → `Inspector123`

### "Password contains commonly used words or patterns"
**Problem**: Contains banned words like "password", "admin", "station"  
**Solution**: Use different words  
**Example**: `Station123` → `Welding123`

### "Password must be at least 8 characters long"
**Problem**: Password is too short  
**Solution**: Add more characters  
**Example**: `Test1` → `TestUser1`

## Tips for Creating Strong Passwords

1. **Use a phrase**: "SolarPanel2024" instead of "password123"
2. **Mix case**: Use both UPPER and lower case letters
3. **Add numbers**: Include digits throughout, not just at the end
4. **Avoid common words**: Don't use "admin", "password", "station", etc.
5. **Make it memorable**: Use something related to the job but not obvious

## Password Reset (Admin)

When resetting a user's password as an admin:

1. Navigate to **Admin → User Management**
2. Click **Reset Password** button next to the user
3. Enter a password that meets all requirements above
4. Click **OK**

**Important**: The user will be logged out immediately and must use the new password to log in.

## Password Change (User)

When changing your own password:

1. Navigate to **Profile** or **Settings**
2. Click **Change Password**
3. Enter your **current password**
4. Enter a **new password** that meets all requirements
5. The new password must be **different** from your current password

## Technical Details

- **Hashing Algorithm**: bcrypt with 10 salt rounds
- **Storage**: Only password hashes are stored (never plain text)
- **Session Management**: Changing password invalidates all existing sessions
- **Token Version**: Incremented on password change to revoke all active tokens

## For Developers

Password validation is handled in `backend/utils/password.js`:

```javascript
export const PASSWORD_POLICY = {
  minLength: 8,
  maxLength: 128,
  requireUppercase: true,
  requireLowercase: true,
  requireNumbers: true,
  requireSpecialChars: false,  // Relaxed for tablet use
  bannedPasswords: [
    'password', 'password123', 'admin', 'admin123', 
    'station', 'station123', 'manufacturing', 'solar123',
    '12345678', 'qwerty123', 'abc123456'
  ]
};
```

To validate a password programmatically:

```javascript
import { validatePasswordPolicy } from './utils/password.js';

try {
  validatePasswordPolicy('Inspector123');  // Valid
  console.log('Password is valid');
} catch (error) {
  console.error('Validation errors:', error.data.violations);
}
```

## Related Files

- `backend/utils/password.js` - Password utilities and validation
- `backend/models/User.js` - User model with password methods
- `backend/controllers/auth/userManagementController.js` - Admin password reset
- `frontend/src/pages/UserManagement.tsx` - Admin UI
- `PASSWORD_RESET_FIX.md` - Technical implementation details
