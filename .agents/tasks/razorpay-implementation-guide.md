# Razorpay Integration Guide - OurDeals Backend

## Overview

This guide describes the Razorpay payment gateway integration for the OurDeals backend system. The integration supports online payments across 8 different vendor types with webhook support, payment verification, and admin-initiated refunds.

### Environment Variables Required

Add these to your `.env` file:

```
RAZORPAY_KEY_ID=rzp_test_xxxxxxxxxxxx
RAZORPAY_KEY_SECRET=your_razorpay_key_secret
RAZORPAY_WEBHOOK_SECRET=your_webhook_secret
```

---

## API Flow

### 1. Online Payment Flow (Frontend Integration)

**Step-by-step workflow:**

1. **Create booking** with `paymentMethod: 'online'`
   - POST to vendor-specific endpoint (e.g., `/api/v1/bookings` or `/api/v1/physiotherapy/requests`)
   - Include booking details and set `paymentMethod: 'online'`
   - Response includes `bookingId`

2. **Create payment order**
   - POST `/api/v1/payments/create-order`
   - Body: `{ bookingId, vendorType }`
   - Response: `{ orderId, amount, currency, key }`
   - This creates a Razorpay order and Payment record

3. **Initialize Razorpay checkout** (Frontend)
   - Use the order details from step 2
   - Open Razorpay checkout modal (see code sample below)
   - User completes payment through Razorpay interface

4. **Verify payment** (After Razorpay success)
   - POST `/api/v1/payments/verify`
   - Body: `{ bookingId, vendorType, razorpay_order_id, razorpay_payment_id, razorpay_signature }`
   - Backend verifies signature and updates booking status
   - Response confirms payment and booking

5. **Booking confirmed**
   - Booking status updated to 'confirmed' or appropriate status
   - Payment record updated to 'captured'
   - User receives confirmation

---

### 2. Webhook Setup

**Webhook URL:** `POST /api/v1/payments/webhook`

**Events to subscribe to in Razorpay Dashboard:**
- `payment.captured` - Payment successfully captured
- `payment.failed` - Payment failed
- `refund.created` - Refund initiated
- `refund.processed` - Refund completed

**Configuration:**
1. Log in to Razorpay Dashboard
2. Go to Settings → Webhooks
3. Add webhook URL: `https://your-domain.com/api/v1/payments/webhook`
4. Select the events listed above
5. Copy the webhook secret and add to `RAZORPAY_WEBHOOK_SECRET` in `.env`

---

### 3. Supported Vendor Types

The integration supports 8 vendor types:

| Vendor Type | Description |
|------------|-------------|
| `doctor` | Doctor consultation bookings |
| `medicine` | Medicine orders |
| `ambulance` | Ambulance service bookings |
| `pathology` | Pathology lab test bookings |
| `physiotherapy` | Physiotherapy session bookings |
| `nurse` | Nurse service bookings |
| `petCare` | Pet care service bookings |
| `storeCommerce` | Healthys/store product orders |

---

### 4. Cash on Delivery (COD) Flow

For COD payments, the existing flow remains unchanged:

1. Create booking with `paymentMethod: 'cash_on_delivery'`
2. Booking is created with status 'pending' or 'requested'
3. No payment record is created initially
4. Payment is marked as received when service provider confirms cash receipt

---

### 5. Environment Variables

| Variable | Description |
|----------|-------------|
| `RAZORPAY_KEY_ID` | Your Razorpay key ID (starts with `rzp_test_` or `rzp_live_`) |
| `RAZORPAY_KEY_SECRET` | Your Razorpay key secret |
| `RAZORPAY_WEBHOOK_SECRET` | Webhook signature secret from Razorpay dashboard |

---

### 6. Frontend Razorpay Checkout Code Sample

```javascript
// Step 1: Create order
const createOrder = async (bookingId, vendorType) => {
  const response = await fetch('/api/v1/payments/create-order', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${userToken}`
    },
    body: JSON.stringify({ bookingId, vendorType })
  });
  
  const { data } = await response.json();
  return data; // { orderId, amount, currency, key }
};

// Step 2: Open Razorpay checkout
const openRazorpayCheckout = (orderData, bookingId, vendorType) => {
  const options = {
    key: orderData.key,
    amount: orderData.amount * 100, // Amount in paise
    currency: orderData.currency,
    name: 'OurDeals',
    description: `Payment for ${vendorType} service`,
    order_id: orderData.orderId,
    handler: async function (response) {
      // Step 3: Verify payment
      await verifyPayment(bookingId, vendorType, response);
    },
    prefill: {
      name: 'User Name',
      email: 'user@example.com',
      contact: '+919876543210'
    },
    theme: {
      color: '#3399cc'
    }
  };

  const razorpay = new Razorpay(options);
  razorpay.open();
};

// Step 3: Verify payment
const verifyPayment = async (bookingId, vendorType, razorpayResponse) => {
  const response = await fetch('/api/v1/payments/verify', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${userToken}`
    },
    body: JSON.stringify({
      bookingId,
      vendorType,
      razorpay_order_id: razorpayResponse.razorpay_order_id,
      razorpay_payment_id: razorpayResponse.razorpay_payment_id,
      razorpay_signature: razorpayResponse.razorpay_signature
    })
  });
  
  const result = await response.json();
  if (result.success) {
    console.log('Payment verified successfully!');
    // Navigate to success page or show confirmation
  }
};

// Usage
const bookingId = 'booking_id_here';
const vendorType = 'doctor';
const orderData = await createOrder(bookingId, vendorType);
openRazorpayCheckout(orderData, bookingId, vendorType);
```

---

### 7. Admin Endpoints

Three new admin endpoints have been added for payment management:

#### 7.1 List Payments (Filtered)
```
GET /api/v1/admin/payments
Query params: page, limit, status, vendorType, startDate, endDate
Auth: Bearer token (Admin only)
```

Returns paginated list of payments with filters.

#### 7.2 Payment Statistics
```
GET /api/v1/admin/payments/stats
Auth: Bearer token (Admin only)
```

Returns revenue analytics:
- Today's revenue
- This week's revenue (Monday to now)
- This month's revenue
- Total revenue (all time)
- Revenue breakdown by vendor type
- Recent 5 payments

#### 7.3 Admin Refund Payment
```
POST /api/v1/admin/payments/:id/refund
Body: { amount?: number, reason?: string }
Auth: Bearer token (Admin only)
```

Initiates refund for a captured payment. If `amount` is not provided, full refund is processed.

---

### 8. Testing

#### Test Mode

Use Razorpay test credentials (keys starting with `rzp_test_`). Test mode does not process real transactions.

#### Test Card Numbers

| Card Number | Description |
|------------|-------------|
| `4111 1111 1111 1111` | Success |
| `4000 0000 0000 0002` | Declined |
| `4000 0025 0000 3155` | 3D Secure required |

**CVV:** Any 3 digits  
**Expiry:** Any future date  
**Name:** Any name

#### Test UPI IDs

- `success@razorpay` - Success
- `failure@razorpay` - Failure

#### Webhook Testing

1. Use ngrok or similar tool to expose local server
2. Configure webhook URL in Razorpay dashboard
3. Test payment flow and check webhook logs in Razorpay dashboard
4. Verify webhook signature validation in server logs

---

## Error Codes

Common errors and their meanings:

| Error Message | Cause | Solution |
|--------------|-------|----------|
| `Razorpay is not configured` | Missing or invalid env variables | Add valid `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` |
| `Booking not found` | Invalid bookingId | Verify booking exists before creating order |
| `Booking already has a payment` | Duplicate payment attempt | Check if payment already exists |
| `Payment signature verification failed` | Invalid signature from frontend | Ensure correct order_id, payment_id, and signature |
| `Only captured payments can be refunded` | Refund attempted on non-captured payment | Only captured payments can be refunded |
| `Payment order creation failed` | Razorpay API error | Check Razorpay dashboard and logs |

---

## Security Notes

1. **Never expose** `RAZORPAY_KEY_SECRET` or `RAZORPAY_WEBHOOK_SECRET` to frontend
2. **Always verify** payment signature on backend before updating booking status
3. **Validate** webhook signature before processing webhook events
4. **Use HTTPS** for production webhook URLs
5. **Store** payment details securely in database
6. **Log** all payment transactions for audit trail

---

## Support

For issues related to:
- **Integration:** Check server logs and Razorpay dashboard
- **Webhooks:** Enable webhook logs in Razorpay dashboard
- **Refunds:** Check payment status and refund status in Razorpay dashboard
- **API errors:** Refer to [Razorpay API documentation](https://razorpay.com/docs/api/)
