# Password Reset Fix - Missing Method

## Problem

Admin password reset functionality was failing with 500 Internal Server Error.

**Error Log:**
```
POST https://localhost:5173/api/v1/auth/users/550e8400-e29b-41d4-a716-446655440003/reset-password 500 (Internal Server Error)
```

## Root Cause

The [`userManagementController.resetUserPassword`](d:\Projects\crossroads-solar\solar-panel-production-tracking\backend\controllers\auth\userManagementController.js#L471-L531) controller was calling `existingUser.updatePassword(newPassword)` but this method **did not exist** in the User model.

**Controller Code (line 499):**
```javascript
export const resetUserPassword = asyncHandler(async (req, res) => {
  // ... validation ...
  
  const existingUser = await User.findById(id);
  
  // ❌ This method didn't exist!
  await existingUser.updatePassword(newPassword);
  
  // ... response ...
});
```

**User Model:**
- Had [`changePassword(currentPassword, newPassword)`](d:\Projects\crossroads-solar\solar-panel-production-tracking\backend\models\User.js#L678-L751) - requires current password verification (for users)
- **Missing** `updatePassword(newPassword)` - admin reset without verification

## Solution

Added the `updatePassword` method to the User model (`backend/models/User.js`).

### New Method: `updatePassword(newPassword)`

```javascript
/**
 * Update password (admin reset - no current password verification required)
 * This method is used by admins to reset user passwords
 */
async updatePassword(newPassword) {
  try {
    if (!newPassword) {
      throw new ValidationError('New password is required', {
        reason: 'missing_password'
      });
    }

    // Validate new password policy
    const passwordValidation = validatePasswordPolicy(newPassword);
    if (!passwordValidation.isValid) {
      throw new ValidationError('New password does not meet security requirements', {
        reason: 'password_policy_violation',
        details: passwordValidation.errors
      });
    }

    // Hash new password
    const newPasswordHash = await hashPassword(newPassword);

    // Update password and increment token version (invalidates all existing tokens)
    const now = new Date().toISOString();
    const query = `
      UPDATE users 
      SET password_hash = $1, token_version = $2, updated_at = $3
      WHERE id = $4
    `;
    
    await databaseManager.query(query, [newPasswordHash, this.token_version + 1, now, this.id]);
    
    // Update local instance
    this.password_hash = newPasswordHash;
    this.token_version += 1;
    this.updated_at = now;

    manufacturingLogger.info('Password updated successfully (admin reset)', {
      userId: this.id,
      username: this.username,
      category: 'user_management'
    });

    return true;
  } catch (error) {
    if (error instanceof ValidationError) {
      throw error;
    }

    manufacturingLogger.error('Failed to update password', {
      userId: this.id,
      error: error.message,
      category: 'user_management'
    });

    throw new DatabaseError('Failed to update password', 'password_update', {
      userId: this.id,
      originalError: error.message
    });
  }
}
```

## Key Differences

### `changePassword(currentPassword, newPassword)`
- **Purpose**: User changes their own password
- **Requires**: Current password verification
- **Use Case**: User profile settings, password change form
- **Security**: Validates current password before allowing change

### `updatePassword(newPassword)` ✅ NEW
- **Purpose**: Admin resets user password
- **Requires**: NO current password (admin action)
- **Use Case**: Admin user management, password reset by admin
- **Security**: Still validates password policy, increments token version to invalidate sessions

## Features

Both methods include:
- ✅ Password policy validation (min length, complexity, etc.)
- ✅ Password hashing with bcrypt
- ✅ Token version increment (invalidates existing sessions)
- ✅ Audit logging
- ✅ Error handling with proper exceptions

## Testing

### Test the Fix

1. **Login as admin** (SYSTEM_ADMIN role)
2. **Navigate to**: Admin > User Management
3. **Select a user** and click "Reset Password"
4. **Enter new password** (must meet policy requirements)
5. **Click "Reset Password"**

### Expected Result

✅ Success message: "Password reset successfully"  
✅ Server logs: "Password updated successfully (admin reset)"  
✅ User's sessions are invalidated (must re-login with new password)

### Password Policy Requirements

- Minimum 8 characters
- Maximum 128 characters
- At least one uppercase letter
- At least one lowercase letter
- At least one number
- Not in banned passwords list

## Files Changed

- ✅ `backend/models/User.js` - Added `updatePassword` method

## Related Files

- `backend/controllers/auth/userManagementController.js` - Uses `updatePassword`
- `backend/routes/userManagement.js` - Defines the endpoint route
- `backend/utils/password.js` - Password validation and hashing utilities
- `frontend/src/pages/UserManagement.tsx` - Frontend UI for password reset

## API Endpoint

```
POST /api/v1/auth/users/:id/reset-password
Authorization: Bearer <token>
Role: SYSTEM_ADMIN

Request Body:
{
  "newPassword": "NewSecurePass123"
}

Response:
{
  "success": true,
  "data": {
    "message": "User password reset successfully",
    "userId": "550e8400-e29b-41d4-a716-446655440003",
    "username": "inspector1"
  }
}
```

## Security Notes

- ✅ Only SYSTEM_ADMIN role can reset passwords
- ✅ Password policy is enforced
- ✅ Password is hashed before storage
- ✅ Token version is incremented to invalidate all existing sessions
- ✅ Audit log entry is created
- ✅ User must re-login with new password

## Summary

The password reset feature was broken because the controller was calling a non-existent method. Adding the `updatePassword` method to the User model fixes the issue while maintaining proper security controls, password validation, and audit logging.
