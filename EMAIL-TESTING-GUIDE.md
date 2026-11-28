# 📧 Email Service Testing Guide

## Overview
OnMint Healthcare backend uses **AWS SES (Simple Email Service)** for sending emails. Ye comprehensive guide hai email service ko test karne ke liye.

---

## ✅ Prerequisites

### 1. AWS SES Configuration
Apne `.env` file mein ye credentials add karo:

```env
# AWS SES Configuration
AWS_REGION=ap-south-1
AWS_ACCESS_KEY_ID=your_access_key_here
AWS_SECRET_ACCESS_KEY=your_secret_key_here
AWS_SES_FROM_EMAIL=your-verified-email@example.com
```

### 2. Email Verification in AWS SES
- AWS SES Sandbox mode mein hai toh sirf **verified emails** ko send kar sakte ho
- AWS Console > SES > Verified Identities mein jaake apna email verify karo
- Production ke liye SES ko Sandbox se bahar nikalo

---

## 🚀 Quick Start

### Step 1: Start Backend Server
```bash
npm start
# ya
node src/server.js
```

Backend `http://localhost:5000` par run hona chahiye.

### Step 2: Open HTML Testing Dashboard
Browser mein ye file open karo:
```
test-email-service.html
```

Ya directly file ko double-click karo.

---

## 📝 Available Email Templates

### 1. **Welcome Email** ✉️
- Registration confirmation
- User ko welcome message
- Role-based customization

### 2. **Password Reset** 🔑
- Secure reset token link
- 10 minute expiry
- Professional design

### 3. **Booking Confirmation** 📅
- Service booking details
- Booking ID, time, amount
- Provider assignment status

### 4. **Payment Confirmation** 💳
- Transaction receipt
- Payment method details
- Amount breakdown

### 5. **Account Deletion** ⚠️
- Confirmation with secure link
- 24-hour expiry
- Warning message

### 6. **OTP Email** 🔢
- 6-digit verification code
- 10 minute validity
- Purpose-based messaging

### 7. **Meeting Reminder** 📹
- Video consultation alert
- Meeting link
- 15 minutes before reminder

### 8. **Custom Email** 📧
- Fully customizable
- HTML and text support
- For ad-hoc testing

---

## 🧪 Testing Methods

### Method 1: HTML Dashboard (Recommended)
1. Open `test-email-service.html` in browser
2. Apna email address aur name daalo
3. Koi bhi email template button click karo
4. Response log mein result check karo

### Method 2: API Testing (Postman/Thunder Client)

#### Test Welcome Email
```http
POST http://localhost:5000/api/test/email/welcome
Content-Type: application/json

{
  "to": "recipient@example.com",
  "name": "John Doe",
  "role": "patient"
}
```

#### Test Password Reset
```http
POST http://localhost:5000/api/test/email/password-reset
Content-Type: application/json

{
  "to": "recipient@example.com",
  "name": "John Doe",
  "resetToken": "abc123xyz"
}
```

#### Test Booking Confirmation
```http
POST http://localhost:5000/api/test/email/booking
Content-Type: application/json

{
  "to": "recipient@example.com",
  "name": "John Doe",
  "bookingDetails": {
    "bookingId": "BK1234",
    "serviceType": "Doctor Consultation",
    "scheduledTime": "2024-03-20T10:00:00Z",
    "amount": 500
  }
}
```

#### Test Payment Confirmation
```http
POST http://localhost:5000/api/test/email/payment
Content-Type: application/json

{
  "to": "recipient@example.com",
  "name": "John Doe",
  "paymentDetails": {
    "bookingId": "BK1234",
    "amount": 500,
    "method": "Online"
  }
}
```

#### Test OTP Email
```http
POST http://localhost:5000/api/test/email/otp
Content-Type: application/json

{
  "to": "recipient@example.com",
  "name": "John Doe",
  "otp": "123456",
  "purpose": "login verification"
}
```

#### Test Meeting Reminder
```http
POST http://localhost:5000/api/test/email/meeting-reminder
Content-Type: application/json

{
  "to": "recipient@example.com",
  "name": "John Doe",
  "meetingDetails": {
    "bookingId": "BK1234",
    "scheduledTime": "2024-03-20T10:00:00Z",
    "meetingLink": "https://meet.google.com/abc-defg-hij"
  }
}
```

#### Test Custom Email
```http
POST http://localhost:5000/api/test/email/custom
Content-Type: application/json

{
  "to": "recipient@example.com",
  "subject": "Custom Test Email",
  "htmlBody": "<h1>Hello!</h1><p>This is a test email.</p>",
  "textBody": "Hello! This is a test email."
}
```

#### Check Email Service Status
```http
GET http://localhost:5000/api/test/email/status
```

---

## 🔍 Troubleshooting

### Problem 1: Email not sending
**Solution:**
- `.env` file mein AWS credentials check karo
- AWS SES mein email address verified hai ya nahi check karo
- Backend logs check karo: `logs/combined.log`

### Problem 2: "Email Disabled" in logs
**Solution:**
- AWS SES credentials missing hain
- `.env` file properly load nahi ho rahi
- Server restart karo after adding credentials

### Problem 3: "MessageRejected" error
**Solution:**
- Recipient email AWS SES mein verified nahi hai (Sandbox mode mein)
- AWS SES ko Production mode mein move karo
- Ya recipient email ko SES console mein verify karo

### Problem 4: Backend connection error
**Solution:**
- Backend server running hai ya nahi check karo
- Port 5000 already use mein toh nahi hai
- CORS properly configured hai ya nahi check karo

---

## 📊 Response Format

### Success Response
```json
{
  "success": true,
  "message": "Email sent successfully",
  "messageId": "0100018d1234abcd-5678efgh-90ij-klmn-opqr-123456789abc-000000",
  "to": "recipient@example.com",
  "emailType": "Welcome Email"
}
```

### Error Response
```json
{
  "success": false,
  "error": "Error message here",
  "note": "Check if AWS SES is configured properly in .env file"
}
```

### Service Not Configured
```json
{
  "success": false,
  "note": "AWS SES not initialized. Email will be logged but not sent."
}
```

---

## 📝 Backend Logs

Email activity logs check karne ke liye:
```bash
# Combined logs
cat logs/combined.log | grep "Email"

# Error logs
cat logs/error.log

# Real-time monitoring
tail -f logs/combined.log
```

---

## 🎯 Production Checklist

Before going to production:

- [ ] AWS SES ko Sandbox mode se bahar nikalo
- [ ] Production domain verify karo in SES
- [ ] SPF, DKIM, DMARC records configure karo
- [ ] Email sending limits check karo
- [ ] Bounce and complaint handling setup karo
- [ ] Environment variables properly set hain
- [ ] Email templates review aur approve karo
- [ ] Error handling aur retry logic test karo

---

## 🛠️ API Endpoints Summary

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/test/email/welcome` | POST | Test welcome email |
| `/api/test/email/password-reset` | POST | Test password reset |
| `/api/test/email/booking` | POST | Test booking confirmation |
| `/api/test/email/payment` | POST | Test payment confirmation |
| `/api/test/email/account-deletion` | POST | Test account deletion |
| `/api/test/email/otp` | POST | Test OTP email |
| `/api/test/email/meeting-reminder` | POST | Test meeting reminder |
| `/api/test/email/custom` | POST | Test custom email |
| `/api/test/email/status` | GET | Check service status |

---

## 📞 Support

Issues face kar rahe ho toh:
1. Backend logs check karo
2. AWS SES console mein email sending statistics dekho
3. `.env` file configuration verify karo
4. Email service documentation padho

---

## 🎉 Happy Testing!

Email service ab fully functional hai. Koi bhi question ho toh documentation refer karo ya support team se contact karo.
