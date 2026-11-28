# 📮 Postman Testing Guide - OurDeals Healthcare API

## 🎯 Quick Start (3 Steps)

### Step 1: Import Collection & Environment
1. Open Postman
2. Click **Import** button
3. Import these files:
   - `postman/OurDeals_Complete_Production_API.postman_collection.json`
   - `postman/OurDeals_Production_Environment.postman_environment.json`

### Step 2: Start Backend Server
```bash
cd "c:\Users\piyus\OneDrive\Desktop\Ourdeals_Backend_Host (1)\Ourdeals_Backend_Host"
npm run dev
```
Server starts on `http://localhost:5001`

### Step 3: Test APIs
1. Select **"OurDeals Production Environment"** in Postman
2. Run requests in order (authentication first)
3. Tokens auto-save to environment

---

## 📋 Collection Structure

### 🔐 **1. Authentication (7 Requests)**
- Register Patient
- Register Doctor
- Login (auto-saves token)
- Forgot Password - Request OTP
- Reset Password - Verify OTP
- Get Current User
- Refresh Token

### 💳 **2. Razorpay Payments (7 Requests)**
- Create Payment Order - Doctor
- Create Payment Order - Medicine
- Create Payment Order - Ambulance
- Verify Payment
- Get Payment by Booking
- Webhook (Payment Captured)
- (All 8 vendor types supported)

### 💊 **3. Medicine & Categories (5 Requests)**
- Get All Categories (Public)
- Get Medicines by Category
- Search Medicines
- Get Medicine Details
- Create Medicine Order (Online Payment)

### 🏥 **4. Doctor & Bookings (5 Requests)**
- Get Available Doctors
- Get Doctor Details
- Create Booking (Cash)
- Create Booking (Online Payment)
- Get My Bookings

### 🚑 **5. Ambulance (2 Requests)**
- Get Available Ambulances
- Book Ambulance (Online)

### 👨‍💼 **6. Admin (7 Requests)**
- Admin Login
- Get All Payments
- Payment Statistics
- Process Refund
- Get All Categories (Admin)
- Create Category
- Toggle Category Status

### 📧 **7. Email Testing (4 Requests)**
- Check Email Service Status
- Send Test Email - Welcome
- Send Test Email - OTP
- Send Test Email - Payment

### 🔍 **8. Health Check (2 Requests)**
- Health Check
- Database Status

---

## 🔄 **Testing Flow (Recommended Order)**

### **Phase 1: Basic Setup**
```
1. Health Check
2. Register Patient
3. Login (saves token automatically)
4. Get Current User
```

### **Phase 2: OTP Password Reset**
```
5. Forgot Password - Request OTP
6. Check email inbox for OTP
7. Reset Password - Verify OTP (use OTP from email)
8. Login again with new password
```

### **Phase 3: Medicine Categories**
```
9. Get All Categories (Public) - No auth needed
10. Get Medicines by Category
11. Search Medicines
12. Create Medicine Order (Online Payment)
```

### **Phase 4: Payment Flow**
```
13. Create Payment Order - Medicine (saves order_id)
14. Verify Payment (use order_id from step 13)
15. Get Payment by Booking
```

### **Phase 5: Doctor Booking**
```
16. Get Available Doctors
17. Get Doctor Details
18. Create Booking (Online Payment)
19. Create Payment Order - Doctor
20. Verify Payment
```

### **Phase 6: Admin Testing**
```
21. Admin Login (saves admin_token)
22. Get All Payments
23. Payment Statistics
24. Toggle Category Status
25. Process Refund
```

---

## 🔑 **Environment Variables (Auto-Managed)**

| Variable | Description | Auto-Set By |
|----------|-------------|-------------|
| `base_url` | API base URL | Manual (default: localhost:5001) |
| `auth_token` | User JWT token | Login request |
| `admin_token` | Admin JWT token | Admin Login |
| `user_id` | Current user ID | Login/Register |
| `booking_id` | Created booking ID | Create Booking |
| `razorpay_order_id` | Payment order ID | Create Payment Order |
| `payment_amount` | Payment amount | Create Payment Order |
| `test_email` | Test email | Manual |
| `test_password` | Test password | Manual |

**Most variables auto-populate from test scripts!** ✨

---

## 🧪 **Testing Scenarios**

### **Scenario 1: Complete User Journey**
```
1. Register Patient
2. Login (token saved)
3. Search Medicines
4. Create Medicine Order (Online)
5. Create Payment Order
6. Verify Payment
7. Check Payment Status
```

### **Scenario 2: OTP Password Reset**
```
1. Forgot Password - Request OTP
2. Open email and copy OTP
3. Reset Password - Verify OTP
4. Login with new password
```

### **Scenario 3: Doctor Booking with Payment**
```
1. Get Available Doctors
2. Select doctor_id (copy from response)
3. Create Booking (Online Payment)
4. Create Payment Order - Doctor
5. Verify Payment
6. Get My Bookings (see confirmed booking)
```

### **Scenario 4: Admin Management**
```
1. Admin Login
2. Get All Payments
3. View Payment Statistics
4. Process Refund (if needed)
5. Toggle Medicine Category
6. Create New Category
```

### **Scenario 5: Medicine Category Testing**
```
1. Get All Categories (see active categories)
2. Admin: Create Category
3. Admin: Toggle Category Status (hide)
4. Get All Categories (new category hidden)
5. Admin: Toggle Category Status (show)
6. Get All Categories (new category visible)
```

---

## ⚙️ **Configuration**

### **Update Base URL** (Production/Staging)
```json
{
  "base_url": "https://api.ourdeals.com/api/v1"
}
```

### **Update Test Credentials**
```json
{
  "test_email": "your-test@email.com",
  "test_password": "YourPassword@123",
  "admin_email": "your-admin@email.com",
  "admin_password": "AdminPass@123"
}
```

---

## 🐛 **Troubleshooting**

### **Issue: "Unauthorized" (401)**
**Solution:** 
1. Check if token is saved in environment
2. Re-run Login request
3. Verify token is not expired (20 days validity)

### **Issue: "Server Offline"**
**Solution:**
```bash
# Start backend server
cd "c:\Users\piyus\OneDrive\Desktop\Ourdeals_Backend_Host (1)\Ourdeals_Backend_Host"
npm run dev
```

### **Issue: "OTP not received"**
**Solution:**
1. Check AWS SES configuration in .env
2. Verify email address is correct
3. Check spam folder
4. Check backend logs: `logs/combined.log`

### **Issue: "Payment verification failed"**
**Solution:**
- This is expected in test mode without actual Razorpay payment
- For real testing: Use Razorpay test mode
- For manual testing: Check `razorpay_signature` format

### **Issue: "Category not found"**
**Solution:**
1. Run medicine category seeder:
```bash
node scripts/seed-medicine-categories.js
```

### **Issue: "Rate limit exceeded" (429)**
**Solution:**
- Wait 1 hour (rate limit: 3 requests/hour for OTP endpoints)
- Or restart server to reset rate limit

---

## 📊 **Expected Response Formats**

### **Success Response**
```json
{
  "success": true,
  "message": "Operation successful",
  "data": { ... }
}
```

### **Error Response**
```json
{
  "success": false,
  "error": "Error message",
  "details": "Additional error details"
}
```

### **Login Response**
```json
{
  "success": true,
  "data": {
    "user": {
      "_id": "user_id_here",
      "name": "User Name",
      "email": "user@example.com",
      "role": "patient"
    },
    "accessToken": "jwt_token_here",
    "refreshToken": "refresh_token_here"
  }
}
```

### **Payment Order Response**
```json
{
  "success": true,
  "data": {
    "orderId": "order_xxx",
    "amount": 500,
    "currency": "INR",
    "key": "rzp_test_xxx"
  }
}
```

---

## 🚀 **Advanced Features**

### **Pre-request Scripts**
Some requests have pre-request scripts that:
- Auto-create dependencies (e.g., booking before payment)
- Generate dynamic data (UUIDs, timestamps)
- Chain multiple requests

### **Test Scripts**
All requests include test scripts that:
- Validate response status
- Check response format
- Auto-save important IDs to environment
- Verify response time

### **Collection-Level Tests**
Every request automatically checks:
- ✅ Response time < 3000ms
- ✅ Status code not 5xx
- ✅ Response has JSON body

---

## 📝 **Notes**

### **Test Data**
- Use test email addresses
- Passwords must be 8+ characters with special chars
- OTPs expire in 10 minutes
- Tokens expire in 20 days

### **Payment Testing**
- Razorpay test mode required for real payment flow
- Webhook testing requires ngrok or public URL
- Signature verification needs actual Razorpay keys

### **Rate Limiting**
- OTP endpoints: 3 requests/hour per email
- Payment endpoints: 3 requests/minute
- Other endpoints: No limit

### **Database**
- Test on development database
- Seed data required for categories
- Admin user must exist in database

---

## 🔗 **Resources**

- **Backend Repo:** Local development setup
- **API Documentation:** See `API_DOCUMENTATION.md` (if available)
- **Razorpay Docs:** https://razorpay.com/docs/
- **Postman Docs:** https://learning.postman.com/

---

## ✅ **Testing Checklist**

### **Basic Tests:**
- [ ] Server starts without errors
- [ ] Health check returns 200
- [ ] Can register new user
- [ ] Can login successfully
- [ ] Token auto-saves to environment

### **OTP Tests:**
- [ ] Can request OTP
- [ ] OTP email received
- [ ] Can verify OTP and reset password
- [ ] Can login with new password

### **Payment Tests:**
- [ ] Can create payment order
- [ ] Order ID auto-saves
- [ ] Can verify payment (with test data)
- [ ] Can view payment details
- [ ] Admin can see all payments

### **Medicine Tests:**
- [ ] Can get categories
- [ ] Can filter by category
- [ ] Can search medicines
- [ ] Can create order with online payment

### **Admin Tests:**
- [ ] Admin can login
- [ ] Can view payment stats
- [ ] Can toggle category status
- [ ] Can create new category
- [ ] Can process refunds

---

## 🎓 **Tips for Manual Testing**

1. **Start with Health Check** - Verify server is running
2. **Always Login First** - Token required for most endpoints
3. **Check Environment Variables** - Verify IDs are saving
4. **Use Postman Console** - View request/response logs
5. **Test Negative Cases** - Try invalid data, expired tokens
6. **Check Server Logs** - Monitor `logs/combined.log`
7. **Use Collection Runner** - Run entire folders at once
8. **Save Responses** - Use Postman examples feature

---

## 🔒 **Security Notes**

- Never commit environment files with real credentials
- Use test data only
- Rotate credentials regularly
- Don't share JWT tokens
- Test with dummy payment details only

---

**Happy Testing! 🚀**

For issues or questions, check server logs or documentation.
