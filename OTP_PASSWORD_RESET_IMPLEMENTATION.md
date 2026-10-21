# OTP-Based Password Reset Implementation

## ✅ Implementation Summary

This feature implements a secure OTP-based password reset flow alongside the existing token-based password reset. Both systems work independently and users can choose either method.

## 📋 Components Implemented

### 1. **OTP Model** (`src/models/OTP.model.js`)
- Fields: `email` (indexed), `otp` (hashed with bcrypt), `purpose` (enum), `expiresAt` (Date), `verified` (Boolean), `attempts` (Number)
- TTL Index: Auto-deletes expired OTPs after `expiresAt` using MongoDB TTL index
- Compound index on `email` and `purpose` for efficient lookups
- OTPs expire after 10 minutes
- Maximum 3 verification attempts per OTP

### 2. **OTP Service** (`src/services/otp.service.js`)
- `generateOTP()`: Generates 6-digit numeric OTP
- `createAndSendOTP(email, purpose, name)`: Creates hashed OTP, saves to DB, sends via email
- `verifyOTP(email, otp, purpose)`: Validates OTP hash, checks expiry and attempts
- `invalidateOTP(email, purpose)`: Marks OTP as verified after successful use
- Security: OTPs are hashed with bcrypt before storage (never stored in plaintext)

### 3. **Validation Schemas** (`src/validators/schemas.js`)
- `forgotPasswordOTPSchema`: Validates email (required, email format)
- `resetPasswordOTPSchema`: Validates email, otp (6 digits), newPassword (min 6 chars)
- Joi validation with custom error messages

### 4. **Auth Controller** (`src/controller/auth.controller.js`)
- `forgotPasswordOTP`: Accepts email, sends OTP, returns generic success (doesn't reveal if email exists)
- `resetPasswordOTP`: Verifies OTP, resets password, invalidates all refresh tokens
- Error handling: All errors logged with logger.error()
- Security: Generic responses prevent email enumeration attacks

### 5. **Routes** (`src/routes/auth.routes.js`)
- `POST /api/v1/auth/forgot-password-otp` - Request OTP for password reset
- `POST /api/v1/auth/reset-password-otp` - Reset password using OTP
- Rate limiting: 3 requests per hour using `passwordResetLimiter`
- Validation: Joi schemas applied via `validate()` middleware

## 🔒 Security Features

1. **OTP Hashing**: OTPs are hashed with bcrypt (salt rounds: 10) before storage
2. **Rate Limiting**: 3 requests per hour to prevent abuse
3. **Attempt Limiting**: Maximum 3 OTP verification attempts
4. **Time-based Expiry**: OTPs expire after 10 minutes
5. **TTL Index**: MongoDB automatically deletes expired OTPs
6. **Generic Responses**: Forgot password returns same message regardless of email existence
7. **Token Invalidation**: All refresh tokens invalidated on password reset
8. **Token Version Bump**: Prevents old access tokens from working after reset

## 📧 Email Integration

- Uses existing `emailService.sendOTPEmail()` function
- Email template includes:
  - User's name
  - 6-digit OTP in large font
  - 10-minute expiry warning
  - Security reminder not to share OTP
- Gracefully degrades if AWS SES is unavailable (logs to console)

## 🧪 Testing Instructions

### Prerequisites
1. Start the server: `npm run dev`
2. Ensure MongoDB is connected
3. Have a test user account with a valid email

### Test Case 1: Request OTP (Forgot Password)

```bash
# PowerShell
$body = @{
  email = "patient@example.com"
} | ConvertTo-Json

Invoke-WebRequest -Uri "http://localhost:5001/api/v1/auth/forgot-password-otp" `
  -Method POST `
  -ContentType "application/json" `
  -Body $body
```

**Expected Response:**
```json
{
  "success": true,
  "message": "OTP sent to your email",
  "data": null
}
```

**Verification:**
1. Check server logs for "OTP created and sent"
2. If AWS SES is disabled, check logs for email content with OTP
3. Check MongoDB `otps` collection for new document:
   - `email`: "patient@example.com"
   - `otp`: (hashed string)
   - `purpose`: "password_reset"
   - `expiresAt`: ~10 minutes from now
   - `attempts`: 0
   - `verified`: false

### Test Case 2: Reset Password with Correct OTP

```bash
# Replace "123456" with the OTP from email/logs
$body = @{
  email = "patient@example.com"
  otp = "123456"
  newPassword = "newpass123"
} | ConvertTo-Json

Invoke-WebRequest -Uri "http://localhost:5001/api/v1/auth/reset-password-otp" `
  -Method POST `
  -ContentType "application/json" `
  -Body $body
```

**Expected Response (Success):**
```json
{
  "success": true,
  "message": "Password reset successful",
  "data": {
    "message": "Please login with your new password"
  }
}
```

### Test Case 3: Reset Password with Wrong OTP

```bash
$body = @{
  email = "patient@example.com"
  otp = "999999"
  newPassword = "newpass123"
} | ConvertTo-Json

Invoke-WebRequest -Uri "http://localhost:5001/api/v1/auth/reset-password-otp" `
  -Method POST `
  -ContentType "application/json" `
  -Body $body
```

**Expected Response (Error):**
```json
{
  "success": false,
  "message": "Invalid OTP",
  "errors": null
}
```

**After 3 Failed Attempts:**
```json
{
  "success": false,
  "message": "Maximum attempts exceeded. Please request a new OTP",
  "errors": null
}
```

### Test Case 4: Expired OTP

Wait 10+ minutes after requesting OTP, then try to reset:

**Expected Response:**
```json
{
  "success": false,
  "message": "OTP has expired",
  "errors": null
}
```

### Test Case 5: Rate Limiting

Make 4 OTP requests within 1 hour:

**Expected Response (4th request):**
```json
{
  "success": false,
  "message": "Too many password reset attempts. Please try again after 1 hour."
}
```
HTTP Status: 429 Too Many Requests

### Test Case 6: Login with New Password

```bash
$body = @{
  phone = "9876543210"
  password = "newpass123"
} | ConvertTo-Json

Invoke-WebRequest -Uri "http://localhost:5001/api/v1/auth/login" `
  -Method POST `
  -ContentType "application/json" `
  -Body $body
```

**Expected Response:**
```json
{
  "success": true,
  "message": "Login successful",
  "data": {
    "user": { ... },
    "accessToken": "..."
  }
}
```

### Test Case 7: Validation Errors

**Invalid Email:**
```bash
$body = @{ email = "notanemail" } | ConvertTo-Json
Invoke-WebRequest -Uri "http://localhost:5001/api/v1/auth/forgot-password-otp" -Method POST -ContentType "application/json" -Body $body
```

**Expected Response:**
```json
{
  "success": false,
  "message": "Validation failed",
  "errors": [...]
}
```

**Invalid OTP Format (not 6 digits):**
```bash
$body = @{
  email = "patient@example.com"
  otp = "12345"
  newPassword = "newpass123"
} | ConvertTo-Json
Invoke-WebRequest -Uri "http://localhost:5001/api/v1/auth/reset-password-otp" -Method POST -ContentType "application/json" -Body $body
```

**Expected Response:**
```json
{
  "success": false,
  "message": "OTP must be a 6-digit number"
}
```

## 📊 Database Verification

### Check OTP Collection
```javascript
// MongoDB Shell or Compass
use yourDatabaseName

// View all OTPs
db.otps.find().pretty()

// View OTPs for specific email
db.otps.find({ email: "patient@example.com" }).pretty()

// Check TTL index exists
db.otps.getIndexes()
// Should see: { expiresAt: 1 } with expireAfterSeconds: 0
```

### Expected OTP Document Structure
```json
{
  "_id": "...",
  "email": "patient@example.com",
  "otp": "$2a$10$...", // bcrypt hash
  "purpose": "password_reset",
  "expiresAt": "2025-01-28T12:35:00.000Z",
  "verified": false,
  "attempts": 0,
  "createdAt": "2025-01-28T12:25:00.000Z",
  "updatedAt": "2025-01-28T12:25:00.000Z"
}
```

## 🎯 Acceptance Criteria Checklist

- ✅ OTP model created with TTL index for auto-deletion
- ✅ OTP service generates 6-digit OTP, hashes with bcrypt
- ✅ Forgot password OTP endpoint sends OTP via emailService.sendOTPEmail()
- ✅ Generic success message (doesn't reveal if email exists)
- ✅ Reset password OTP endpoint verifies OTP, checks expiry, limits attempts to 3
- ✅ Password hashed with bcrypt, all refresh tokens invalidated
- ✅ Both endpoints rate-limited to 3 requests per hour
- ✅ Joi validation for email format, 6-digit OTP, password length
- ✅ All errors logged with logger.error()
- ✅ Responses use successResponse/errorResponse utilities
- ✅ Existing token-based password reset remains unchanged

## 🔄 Backward Compatibility

The existing token-based password reset flow remains fully functional:
- `POST /api/v1/auth/forgot-password` - Send reset token via email
- `POST /api/v1/auth/reset-password` - Reset password with token

Users can choose either method:
1. **Token-based**: Click link in email (easier for users)
2. **OTP-based**: Copy 6-digit code from email (more secure, mobile-friendly)

## 📝 Next Steps

1. **Frontend Integration**: Update password reset UI to offer OTP option
2. **SMS OTP**: Extend `otpService` to support phone verification
3. **Email Verification**: Use same OTP system for email verification on registration
4. **Analytics**: Track OTP success/failure rates for security monitoring
5. **Localization**: Add multi-language support for OTP emails

## 🐛 Troubleshooting

### OTP Not Received
1. Check server logs for "OTP created and sent"
2. Verify AWS SES is configured and email is verified in AWS
3. Check spam/junk folder
4. If SES disabled, OTP will be logged to console

### OTP Verification Fails
1. Ensure OTP hasn't expired (10 minutes)
2. Check attempt count (max 3)
3. Verify email matches exactly (case-insensitive)
4. Check MongoDB for OTP document

### Rate Limit Hit
1. Wait 1 hour before retrying
2. In development, restart server to reset rate limiter
3. For testing, increase rate limit in `src/middleware/rate-limit.middleware.js`

## 📚 Related Files

- `src/models/OTP.model.js` - OTP database schema
- `src/services/otp.service.js` - OTP business logic
- `src/controller/auth.controller.js` - Request handlers
- `src/routes/auth.routes.js` - Route definitions
- `src/validators/schemas.js` - Validation schemas
- `src/services/email.service.js` - Email sending (AWS SES)
- `src/middleware/rate-limit.middleware.js` - Rate limiting

## 🔐 Security Notes

1. **Never log OTP values in production** - Only log in development if SES disabled
2. **Monitor failed attempts** - High failure rates may indicate attack
3. **Implement account lockout** - Consider locking account after multiple failed resets
4. **CAPTCHA** - Add CAPTCHA to forgot password form to prevent automated abuse
5. **Audit logs** - Log all password reset attempts for security auditing
