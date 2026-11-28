# 📧 Email Service Testing Guide

## Quick Test (3 Steps)

### Step 1: Start Backend Server
```bash
npm run dev
```
Server should start on `http://localhost:5001`

### Step 2: Open Test Page
Open this file in your browser:
```
test-email.html
```

Or navigate to:
```
file:///C:/Users/piyus/OneDrive/Desktop/Ourdeals_Backend_Host%20(1)/Ourdeals_Backend_Host/test-email.html
```

### Step 3: Test Email Service
1. **Check Server Status** - Click "Check Server Status" button
   - Should show "✅ Server Online - Email Service Ready"
   - Shows AWS SES configuration details

2. **Select Email Type** - Choose from:
   - 🎉 Welcome - New user welcome email
   - 🔐 OTP - 6-digit OTP code
   - 🔑 Reset - Password reset link
   - ✅ Booking - Booking confirmation
   - 💳 Payment - Payment receipt
   - 📝 Custom - Custom test email

3. **Enter Details:**
   - Your email address
   - Your name
   - Subject (for custom emails)

4. **Send Test Email**
   - Click "📨 Send Test Email"
   - Check your email inbox (and spam folder)

---

## Email Types Available

### 1. Welcome Email
- Sent when new user registers
- Contains account approval message
- **API:** `emailService.sendWelcomeEmail(to, name, role)`

### 2. OTP Email
- 6-digit verification code
- Valid for 10 minutes
- **API:** `emailService.sendOTPEmail(to, name, otp, purpose)`

### 3. Password Reset Email
- Contains reset link with token
- Expires in 10 minutes
- **API:** `emailService.sendPasswordResetEmail(to, name, resetToken)`

### 4. Booking Confirmation
- Sent after booking creation
- Shows booking details (ID, service, time, amount)
- **API:** `emailService.sendBookingConfirmationEmail(to, name, bookingDetails)`

### 5. Payment Confirmation
- Sent after successful payment
- Shows transaction details
- **API:** `emailService.sendPaymentConfirmationEmail(to, name, paymentDetails)`

### 6. Custom Email
- Plain test email
- Useful for testing email service
- **API:** `emailService.sendEmail(to, subject, htmlBody, textBody)`

---

## API Endpoints

### Test Endpoints (Development Only)

#### 1. Send Test Email
```http
POST /api/test/email
Content-Type: application/json

{
  "type": "welcome",
  "to": "user@example.com",
  "name": "Test User"
}
```

**Response:**
```json
{
  "success": true,
  "message": "Test welcome email sent successfully",
  "messageId": "0100018c...",
  "sentTo": "user@example.com",
  "emailType": "welcome"
}
```

#### 2. Check Email Service Status
```http
GET /api/test/email-status
```

**Response:**
```json
{
  "success": true,
  "status": "Email service is configured",
  "aws": {
    "region": "ap-south-1",
    "sesFromEmail": "ourdealsofficial@gmail.com",
    "configured": true
  }
}
```

---

## Email Service Configuration

### Current Setup (from .env)
```env
AWS_REGION=ap-south-1
AWS_ACCESS_KEY_ID=AKIAXXXXXXXXXXXXXXXXX  # Replace with your actual key
AWS_SECRET_ACCESS_KEY=XXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX  # Replace with your actual secret
AWS_SES_FROM_EMAIL=ourdealsofficial@gmail.com
```

### ⚠️ Important Notes:
1. **AWS Credentials Exposed** - These are production credentials visible in .env
2. **Security Risk** - Anyone with repo access can see these keys
3. **Action Required** - Rotate these credentials immediately
4. **Sender Email** - Must be verified in AWS SES (production mode)

---

## Testing Checklist

- [ ] Server starts without errors
- [ ] Health endpoint shows SES configured
- [ ] Test page loads properly
- [ ] Welcome email sent successfully
- [ ] OTP email received
- [ ] Password reset email works
- [ ] Booking confirmation sent
- [ ] Payment confirmation sent
- [ ] Custom email works
- [ ] All emails arrive in inbox (not spam)

---

## Troubleshooting

### Issue: "Email service not properly configured"
**Solution:** Check if AWS credentials are set in .env file

### Issue: "Server Offline"
**Solution:** 
1. Start backend server: `npm run dev`
2. Check if port 5001 is available
3. Check MongoDB connection

### Issue: "Email not received"
**Solution:**
1. Check spam folder
2. Verify sender email in AWS SES
3. Check AWS SES sandbox mode limitations
4. Check CloudWatch logs in AWS console

### Issue: "Invalid credentials"
**Solution:** 
1. Verify AWS_ACCESS_KEY_ID in .env
2. Verify AWS_SECRET_ACCESS_KEY in .env
3. Check IAM permissions for SES

### Issue: "MessageRejected: Email address not verified"
**Solution:** 
- In SES sandbox mode, both sender AND recipient must be verified
- Go to AWS SES Console → Verified Identities
- Add and verify recipient email
- OR request production access to remove this limitation

---

## Production Deployment

### Before Going Live:

1. **Rotate AWS Credentials**
   - Generate new IAM user with SES-only permissions
   - Update .env with new credentials
   - Delete old credentials from AWS

2. **Request SES Production Access**
   - Go to AWS SES Console
   - Request production access
   - Provide use case description
   - Usually approved within 24 hours

3. **Verify Sender Domain**
   - Instead of single email, verify entire domain
   - Add DNS records (DKIM, SPF, DMARC)
   - Improves deliverability

4. **Monitor Email Metrics**
   - Check bounce rate
   - Check complaint rate  
   - Monitor sending quota

5. **Set Up SNS Notifications**
   - Get notified on bounces/complaints
   - Handle unsubscribe requests

---

## Integration Examples

### In Your Controller:
```javascript
import { emailService } from '../services/email.service.js';

// Send welcome email after registration
await emailService.sendWelcomeEmail(
  user.email, 
  user.name, 
  user.role
);

// Send OTP for verification
const otp = generateOTP(); // Your OTP generation logic
await emailService.sendOTPEmail(
  user.email,
  user.name,
  otp,
  'phone verification'
);

// Send booking confirmation
await emailService.sendBookingConfirmationEmail(
  patient.email,
  patient.name,
  {
    bookingId: booking._id,
    serviceType: 'Doctor Consultation',
    scheduledTime: booking.scheduledTime,
    amount: booking.price
  }
);

// Send payment confirmation
await emailService.sendPaymentConfirmationEmail(
  user.email,
  user.name,
  {
    bookingId: payment.bookingId,
    amount: payment.amount,
    method: 'Razorpay'
  }
);
```

---

## Security Best Practices

### ✅ DO:
- Store AWS credentials in environment variables only
- Add .env to .gitignore
- Use IAM roles with minimal permissions
- Rotate credentials regularly
- Monitor CloudWatch logs
- Use verified sender addresses
- Implement rate limiting on email endpoints

### ❌ DON'T:
- Commit .env file to version control
- Share AWS credentials in chat/email
- Use root AWS account credentials
- Send emails without user consent
- Log email content with PII
- Allow unauthenticated email sending

---

## Next Steps

1. ✅ **Test email service** with test-email.html
2. ⚠️ **Rotate AWS credentials** (URGENT - currently exposed)
3. 📧 **Request SES production access** (if in sandbox)
4. 🔒 **Implement email templates** for better branding
5. 📊 **Set up monitoring** for bounce/complaint rates
6. 🚀 **Integrate with all booking flows**

---

## Support

If email service is not working:
1. Check server logs: `logs/combined.log`
2. Check error logs: `logs/error.log`
3. Check AWS CloudWatch logs
4. Verify AWS SES sending statistics in console

For AWS SES issues:
- AWS SES Console: https://console.aws.amazon.com/ses/
- AWS Support: https://aws.amazon.com/support/
- Documentation: https://docs.aws.amazon.com/ses/
