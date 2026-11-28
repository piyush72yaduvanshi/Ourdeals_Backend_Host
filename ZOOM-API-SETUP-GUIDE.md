# 🎥 Zoom API Credentials Setup Guide

Complete step-by-step guide to get Zoom API keys for your OurDeals application.

---

## 📋 Prerequisites

- Zoom account (Free or Paid)
- Admin access to Zoom account
- Email verification completed

---

## 🚀 Step-by-Step Process

### Step 1: Create Zoom Account (if not already)

1. Visit: https://zoom.us/signup
2. Enter your email and create account
3. Verify your email
4. Complete profile setup

---

### Step 2: Access Zoom App Marketplace

1. Go to: **https://marketplace.zoom.us/**
2. Click on **"Sign In"** (top right corner)
3. Login with your Zoom credentials
4. Accept terms if prompted

---

### Step 3: Create Server-to-Server OAuth App

#### 3.1 Navigate to Develop Section
1. After login, click on **"Develop"** in top navigation
2. Select **"Build App"** from dropdown

   **Direct Link:** https://marketplace.zoom.us/develop/create

#### 3.2 Choose App Type
1. You'll see several app types
2. Find **"Server-to-Server OAuth"** card
3. Click **"Create"** button on this card

   > ⚠️ **Important:** Don't choose "OAuth" or "JWT" - we need **Server-to-Server OAuth**

#### 3.3 Enter App Information
1. **App Name:** `OurDeals Healthcare Video`
2. Click **"Create"** button

---

### Step 4: Configure App Credentials

#### 4.1 App Credentials Tab
After creating app, you'll land on "App Credentials" page:

1. **Account ID** - Copy this (looks like: `abc123xyz`)
2. **Client ID** - Copy this (looks like: `AbCdEfGhIjKlMnOp`)
3. **Client Secret** - Copy this (looks like: `aBcDeFgHiJkLmNoPqRsTuVwXyZ123456`)

   > 💡 **Save these immediately** in a secure location!

#### 4.2 Important Settings
- **Activation Status:** Make sure it shows "Activated" (toggle if needed)
- **Whitelist URL:** Not required for Server-to-Server OAuth
- **Redirect URL:** Not required for Server-to-Server OAuth

---

### Step 5: Add Required Scopes (Permissions)

1. Click on **"Scopes"** tab (left sidebar)
2. Click **"+ Add Scopes"** button
3. Add these scopes:

   **Required Scopes:**
   ```
   ✅ meeting:write:admin          (Create meetings)
   ✅ meeting:read:admin           (Read meeting details)
   ✅ meeting:delete:admin         (Delete meetings)
   ✅ user:read:admin              (Read user info)
   ```

4. Click **"Done"** and then **"Continue"**

---

### Step 6: Activation

1. Click **"Activation"** tab (left sidebar)
2. Review your app details
3. Click **"Activate your app"** button
4. App status should change to **"Activated"**

---

### Step 7: Get Your User ID (Optional but Recommended)

Your code uses `ZOOM_USER_ID` which defaults to 'me', but you can get your specific ID:

#### Option A: Use 'me' (Recommended - Easier)
- Just use `me` as user ID
- Zoom will use the account owner automatically

#### Option B: Get Specific User ID
1. Go to: https://zoom.us/profile
2. Your User ID is in the URL or profile page
3. OR use Zoom API to get it:

```bash
# Using your credentials
curl -X POST https://zoom.us/oauth/token \
  -H "Authorization: Basic BASE64_OF_CLIENTID:CLIENTSECRET" \
  -d "grant_type=account_credentials&account_id=YOUR_ACCOUNT_ID"
```

---

## 🔧 Configure Your .env File

Add these credentials to your `.env` file:

```env
# Zoom Video Configuration
ZOOM_ACCOUNT_ID=your_account_id_here
ZOOM_CLIENT_ID=your_client_id_here
ZOOM_CLIENT_SECRET=your_client_secret_here
ZOOM_USER_ID=me

# Optional (for webhooks - not needed for basic functionality)
ZOOM_SECRET_TOKEN=your_webhook_secret_here
```

### Example (with dummy values):
```env
ZOOM_ACCOUNT_ID=Abc123XyZ9876
ZOOM_CLIENT_ID=aBcDeFgH1234567890
ZOOM_CLIENT_SECRET=xYz9876543210aBcDeFgHiJkLmNoPqRsTuVw
ZOOM_USER_ID=me
```

---

## ✅ Verify Your Setup

### Test 1: Check Environment Variables
```bash
node -e "console.log(process.env.ZOOM_ACCOUNT_ID ? '✅ Configured' : '❌ Missing')"
```

### Test 2: Test API Connection
Use your `zoom-test.html` file:
1. Open the HTML file in browser
2. Set your API base URL and auth token
3. Click **"Check Zoom Service Status"**
4. Should show:
   ```json
   {
     "success": true,
     "data": {
       "configured": true,
       "mode": "production",
       "provider": "Zoom"
     }
   }
   ```

### Test 3: Create Test Meeting
1. Get a valid booking ID from your database
2. Use "Create Video Room" card in test page
3. Should return meeting details with join URL

---

## 🔍 Where to Find Things

| Item | Location |
|------|----------|
| **App Marketplace** | https://marketplace.zoom.us/ |
| **Your Apps** | https://marketplace.zoom.us/user/build |
| **App Credentials** | Click your app → App Credentials tab |
| **Scopes** | Click your app → Scopes tab |
| **Zoom Profile** | https://zoom.us/profile |
| **API Documentation** | https://developers.zoom.us/docs/api/ |

---

## 🚨 Common Issues & Solutions

### Issue 1: "Invalid Client" Error
**Solution:** 
- Double-check Client ID and Client Secret
- Ensure no extra spaces when copying
- Make sure app is "Activated"

### Issue 2: "Invalid Account" Error
**Solution:**
- Verify Account ID is correct
- Check if account has active subscription (free tier works)
- Ensure account is verified

### Issue 3: "Insufficient Privileges" Error
**Solution:**
- Go to Scopes tab and add required scopes
- Re-activate the app after adding scopes
- Wait 5 minutes for changes to propagate

### Issue 4: "User Not Found" Error
**Solution:**
- Use `me` instead of specific user ID
- OR get your user ID from Zoom profile
- Ensure you're account owner/admin

### Issue 5: App Shows "Deactivated"
**Solution:**
- Go to Activation tab
- Click "Activate your app"
- Accept any terms/conditions

---

## 📱 Testing Checklist

- [ ] Created Server-to-Server OAuth app
- [ ] Copied Account ID, Client ID, Client Secret
- [ ] Added all required scopes
- [ ] Activated the app
- [ ] Added credentials to .env file
- [ ] Restarted backend server
- [ ] Tested with zoom-test.html
- [ ] Created test meeting successfully
- [ ] Verified meeting join URL works

---

## 🎓 Understanding the OAuth Flow

Your app uses **Server-to-Server OAuth** which:
1. ✅ Doesn't require user authorization
2. ✅ Works in background/backend
3. ✅ Gets access token automatically
4. ✅ Perfect for healthcare apps
5. ✅ More secure than JWT (deprecated)

**Token Flow:**
```
Your Server → Request Token (Client ID + Secret + Account ID)
   ↓
Zoom OAuth → Returns Access Token (valid 1 hour)
   ↓
Your Server → Use Token for API calls
   ↓
Auto-refresh when expired
```

---

## 🔐 Security Best Practices

1. **Never commit .env file** - Already in .gitignore
2. **Don't share credentials** - Keep them secret
3. **Rotate secrets regularly** - Every 90 days recommended
4. **Use environment variables** - Never hardcode
5. **Monitor usage** - Check Zoom dashboard regularly
6. **Limit scopes** - Only add what you need
7. **Production vs Development** - Use separate apps

---

## 📊 Zoom Account Limits

### Free Account:
- ✅ 40-minute limit on group meetings
- ✅ Unlimited 1-on-1 meetings
- ✅ Up to 100 participants
- ✅ API access included

### Pro Account ($14.99/month):
- ✅ No time limit on meetings
- ✅ Up to 100 participants
- ✅ Cloud recording
- ✅ Better for production

### Business Plan:
- ✅ Up to 300 participants
- ✅ Dashboard & analytics
- ✅ SSO options

> 💡 **For Healthcare:** Free account works for 1-on-1 consultations (doctor-patient)

---

## 🆘 Need Help?

### Official Resources:
- **Zoom Developers:** https://developers.zoom.us/
- **API Reference:** https://marketplace.zoom.us/docs/api-reference/zoom-api
- **Support:** https://support.zoom.us/
- **Community:** https://devforum.zoom.us/

### Quick Support:
- **Email:** developer-support@zoom.us
- **Forum:** https://devforum.zoom.us/
- **Status:** https://status.zoom.us/

---

## 📝 Next Steps After Setup

1. ✅ Test all endpoints with zoom-test.html
2. ✅ Create a test booking with video consultation
3. ✅ Verify meeting creation from your app
4. ✅ Test join URLs in browser
5. ✅ Check mobile compatibility
6. ✅ Set up error monitoring
7. ✅ Document for your team

---

## 🎯 Production Checklist

Before going live:

- [ ] Use production Zoom account (Pro/Business)
- [ ] Test with real doctor-patient scenarios
- [ ] Verify all timezones working correctly
- [ ] Test meeting deletion after consultation
- [ ] Check recording settings (if needed)
- [ ] Set up monitoring/alerts
- [ ] Document troubleshooting steps
- [ ] Train support team
- [ ] Test fail-over scenarios
- [ ] Review privacy compliance (HIPAA if needed)

---

## 💰 Cost Estimation

**Development:**
- Zoom Account: Free ✅
- API Usage: Free ✅
- Testing: Free ✅

**Production:**
- Zoom Pro: $14.99/month per host
- Or Business: $19.99/month per host
- API calls: Included in plan ✅

**For 100 consultations/day:**
- API calls: ~300/day (free)
- Concurrent meetings: Depends on consultation duration
- Recommended: Pro plan minimum

---

## 🔄 Maintenance

**Weekly:**
- Check API usage in Zoom dashboard
- Review error logs
- Monitor meeting creation success rate

**Monthly:**
- Review access token generation
- Check for API deprecations
- Update scopes if needed

**Quarterly:**
- Rotate credentials
- Review security settings
- Update documentation

---

## 📞 Support Contact

**For Zoom API Issues:**
- Email: developer-support@zoom.us
- Response time: 24-48 hours

**For OurDeals Integration Issues:**
- Check logs in `logs/combined.log`
- Use zoom-test.html for debugging
- Review Zoom service status endpoint

---

**Last Updated:** 2024
**Zoom API Version:** v2
**OAuth Type:** Server-to-Server OAuth

---

## ✨ You're All Set!

After completing these steps, your Zoom integration will be fully functional. Happy coding! 🚀

For any questions or issues, refer to the troubleshooting section or contact Zoom support.
