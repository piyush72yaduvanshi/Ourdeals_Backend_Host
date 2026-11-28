# 🚀 AWS SES Production Setup Guide

## Problem: Sandbox Mode Limitation
AWS SES Sandbox mode mein **sirf verified emails** ko hi send kar sakte ho. Production mode chahiye taaki **kisi bhi email** par send kar sako.

---

## ✅ Solution: AWS SES Production Access Request

### Step 1: AWS Console Login
1. AWS Console mein login karo: https://console.aws.amazon.com/
2. **Region check karo**: `ap-south-1` (Mumbai) - same as your `.env`

### Step 2: SES Dashboard Open Karo
1. Services → **SES (Simple Email Service)** search karo
2. Ya direct link: https://console.aws.amazon.com/ses/

### Step 3: Account Dashboard Dekho
1. Left sidebar mein **"Account dashboard"** click karo
2. **Sending statistics** section mein dekhoge:
   - ⚠️ **"Your account is in the sandbox"** - red warning dikhai dega

---

## 📝 Production Access Request Process

### Method 1: New AWS Console UI (Recommended)

1. **Account Dashboard** mein jao
2. **"Request production access"** button dikhega (orange/blue button)
3. Click karo us button par

### Method 2: Service Quotas

1. Left sidebar mein **"Account dashboard"** ya **"Sending statistics"** dekho
2. **"Request to increase sending limits"** link find karo
3. Ya directly: https://console.aws.amazon.com/servicequotas/home/services/ses/quotas

---

## 📋 Production Access Request Form

Form mein ye details bharo:

### 1. **Mail Type**
- Select: **Transactional**
  - (Registration confirmations, booking alerts, OTP, password resets, etc.)

### 2. **Website URL**
- Apna website/app URL daalo
- Example: `https://ourdeals.in` ya `https://app.ourdeals.in`
- Agar abhi website nahi hai toh: `https://github.com/yourusername/project`

### 3. **Use Case Description** (IMPORTANT!)
Sample text jo tum use kar sakte ho:

```
We are building a healthcare platform called "OnMint Healthcare" that connects 
patients with doctors, ambulances, nurses, pharmacists, and other healthcare services.

Our email use cases include:
1. User registration & welcome emails
2. Appointment/booking confirmations
3. OTP verification for login/password reset
4. Payment receipts & transaction confirmations
5. Video consultation reminders
6. Account management notifications (deletion confirmation, etc.)
7. Service provider assignment alerts

All emails are transactional and sent only to users who have signed up for our service. 
We have implemented proper unsubscribe mechanisms and comply with email best practices.

Expected daily email volume: 100-500 emails initially, growing to 2000-5000 as we scale.
Target regions: India (primary), with plans to expand globally.

We understand AWS SES policies and will maintain good sending practices to avoid spam 
complaints and bounces. We will monitor metrics and handle bounces/complaints appropriately.
```

### 4. **How You Handle Bounces and Complaints**
```
We will:
1. Monitor bounce and complaint rates through AWS SES dashboard
2. Implement SNS notifications for bounces and complaints
3. Automatically remove bounced/complained emails from our mailing list
4. Keep bounce rate < 5% and complaint rate < 0.1%
5. Use verified "From" addresses and proper SPF/DKIM records
6. Implement email verification during user registration
```

### 5. **Do you have a process to handle bounce/complaint notifications?**
- Select: **Yes**

### 6. **Acknowledge Compliance**
- ✅ Check all compliance checkboxes
- ✅ Acknowledge that you'll comply with AWS policies

### 7. **Request Details**
- **Daily sending quota:** `10,000` (start with reasonable limit)
- **Maximum send rate:** `10` emails per second (adjust based on need)

---

## ⏱️ Request Timeline

- **Submission:** Instant
- **AWS Review:** 24-48 hours (usually faster)
- **Approval:** Email notification milega

---

## 🔔 After Approval

### 1. Domain Verification (Recommended for Production)
```
1. AWS SES → Verified Identities → Create identity
2. Select: Domain
3. Enter your domain: ourdeals.in
4. Choose: Easy DKIM
5. Copy DNS records (CNAME records)
6. Add to your domain registrar (GoDaddy, Namecheap, etc.)
7. Wait for verification (few minutes to 72 hours)
```

### 2. Email Verification (Quick Alternative)
```
1. AWS SES → Verified Identities → Create identity
2. Select: Email Address
3. Enter: yourname@yourdomain.com
4. Check inbox → Click verification link
5. Done! Can use as "From" address
```

### 3. Configure DKIM & SPF (IMPORTANT!)
```
DKIM: Automatically configured by AWS (if you chose Easy DKIM)

SPF: Add this TXT record to your domain DNS:
v=spf1 include:amazonses.com ~all
```

### 4. Update .env File
```env
# Production email (after domain verification)
AWS_SES_FROM_EMAIL=noreply@yourdomin.com

# Or verified email address
AWS_SES_FROM_EMAIL=support@yourdomain.com
```

---

## 🚨 Temporary Solution: Multiple Verified Emails

Agar abhi production access nahi mil raha, toh:

### Quick Workaround (Sandbox Mode):
1. **Test/Demo emails verify karo:**
   ```
   test1@gmail.com
   test2@gmail.com
   demo@yourcompany.com
   admin@yourcompany.com
   ```

2. **AWS SES → Verified Identities → Create identity**
3. Each email ko verify karo
4. Tab tak in emails par test kar sakte ho

---

## 📊 Production Limits (After Approval)

| Metric | Sandbox | Production (Initial) | Can Request More |
|--------|---------|---------------------|------------------|
| Send to | Verified only | Any email | ✅ |
| Daily quota | 200 emails | 10,000-50,000 | ✅ |
| Send rate | 1/sec | 10-50/sec | ✅ |

---

## 🔍 Check Current Status

### Method 1: AWS Console
```
1. AWS Console → SES → Account Dashboard
2. Dekho "Sandbox" warning hai ya nahi
3. Agar nahi hai toh Production mode mein ho!
```

### Method 2: AWS CLI
```bash
aws sesv2 get-account --region ap-south-1
```

### Method 3: Test Send
```bash
# Agar unverified email par send ho gaya, toh production mode hai!
```

---

## ⚠️ Important Points

### DO's ✅
- Clear use case explain karo
- Realistic sending limits request karo
- Bounce/complaint handling plan batao
- Domain verification karo (production ke liye)
- SPF/DKIM properly configure karo
- Monitor sending metrics regularly

### DON'Ts ❌
- Marketing emails ke liye request mat karo (initially)
- Bahut zyada high limits mat mango (start small)
- Use case vague mat rakho
- Bounce handling ignore mat karo
- Spam practices use mat karo

---

## 🎯 After Getting Production Access

### 1. Test Thoroughly
```javascript
// Test unverified email
const testEmail = 'random-person@gmail.com'; // Not verified in SES
await emailService.sendWelcomeEmail(testEmail, 'Random User');
// Should work! ✅
```

### 2. Monitor Metrics
```
AWS SES Dashboard → Reputation metrics
- Bounce rate: Keep < 5%
- Complaint rate: Keep < 0.1%
- Monitor daily
```

### 3. Setup SNS Notifications (Advanced)
```
1. Create SNS topics for bounces/complaints
2. Configure SES to publish to SNS
3. Subscribe your backend to handle notifications
4. Auto-remove bounced emails from database
```

---

## 🔗 Useful Links

- **SES Console:** https://console.aws.amazon.com/ses/
- **Service Quotas:** https://console.aws.amazon.com/servicequotas/
- **SES Sending Limits:** https://docs.aws.amazon.com/ses/latest/dg/manage-sending-quotas.html
- **Best Practices:** https://docs.aws.amazon.com/ses/latest/dg/best-practices.html

---

## 📞 Need Help?

### AWS Support Options:
1. **Basic Support** (Free): Documentation, forums
2. **Developer Support** ($29/month): Technical support
3. **Business Support** ($100/month): 24/7 support, faster response

### Community Help:
- AWS Forums: https://forums.aws.amazon.com/forum.jspa?forumID=90
- Stack Overflow: Tag `amazon-ses`

---

## 🎉 Summary

**Abhi kya karo:**
1. AWS Console → SES → Account Dashboard
2. "Request production access" button dhundo
3. Form bharo (use sample text above)
4. Submit karo
5. 24-48 hours wait karo
6. Approval ke baad kisi bhi email par send kar sakte ho! 🚀

**Jaldi chahiye?**
- Multiple test emails verify karo (temporary solution)
- Production access request urgency mention karo
- AWS Support se contact karo (if paid plan hai)

---

Good luck! Production access milne ke baad tumhara email service fully functional ho jayegi! 💪
