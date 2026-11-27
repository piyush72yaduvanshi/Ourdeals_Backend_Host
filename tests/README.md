# Test Suite Documentation

This directory contains comprehensive tests for the OurDeals Healthcare Backend.

## Structure

```
tests/
├── unit/                      # Unit tests for individual services
│   ├── otp.service.test.js
│   ├── razorpay.service.test.js
│   ├── email.service.test.js
│   └── payment-webhook.service.test.js
├── integration/               # Integration tests for API endpoints
│   ├── auth.test.js
│   ├── payment.test.js
│   ├── booking.test.js
│   └── medicine-category.test.js
├── helpers/                   # Test utilities
│   ├── test-utils.js
│   └── mock-data.js
└── setup.js                   # Jest setup and teardown

```

## Running Tests

### All Tests
```bash
npm test
```

### Unit Tests Only
```bash
npm run test:unit
```

### Integration Tests Only
```bash
npm run test:integration
```

### Watch Mode (for development)
```bash
npm run test:watch
```

### With Coverage
```bash
npm run test:coverage
```

## Test Coverage

### Unit Tests (4 test files)
- **OTP Service** (tests/unit/otp.service.test.js)
  - generateOTP returns 6 digit number
  - verifyOTP validates correct OTP
  - verifyOTP rejects expired OTP
  - verifyOTP rejects after max attempts
  - verifyOTP prevents OTP reuse
  - sendOTPEmail hashes OTP before storage
  - invalidateOTP marks OTP as verified

- **Razorpay Service** (tests/unit/razorpay.service.test.js)
  - createOrder converts amount to paise correctly
  - verifySignature validates correct signature
  - verifySignature rejects tampered signature
  - verifySignature uses timing-safe comparison
  - capturePayment handles API errors
  - refundPayment validates amount
  - singleton instance works correctly

- **Email Service** (tests/unit/email.service.test.js)
  - sendOTPEmail sends with correct format
  - sendPasswordResetEmail includes valid token
  - sendPaymentConfirmationEmail formats amount
  - email service handles SES errors gracefully
  - does not expose sensitive data in errors

- **Payment Webhook Service** (tests/unit/payment-webhook.service.test.js)
  - handlePaymentCaptured updates payment status
  - handlePaymentCaptured is idempotent
  - handlePaymentCaptured uses transactions
  - handlePaymentFailed stores failure reason
  - handleRefundProcessed updates refund status

### Integration Tests (4 test files)

- **Auth Integration** (tests/integration/auth.test.js)
  - Complete registration flow
  - Login returns valid JWT
  - Forgot password OTP flow end-to-end
  - OTP expires after configured time
  - Rate limiting on OTP endpoints
  - Invalid OTP returns proper error
  - Token refresh works correctly

- **Payment Integration** (tests/integration/payment.test.js)
  - Create order for each vendor type (doctor, ambulance, nurse, pharmacist, bloodbank, pathology, physiotherapy, petcare)
  - Verify payment signature
  - Webhook updates booking status
  - Payment failure handled correctly
  - Refund flow works
  - COD flow still works (backward compatibility)
  - Concurrent payments handled safely
  - Idempotency prevents duplicate charges

- **Medicine Category** (tests/integration/medicine-category.test.js)
  - Get active categories only
  - Get medicines by category
  - Admin can toggle category status
  - Admin can create category
  - Category filtering with pagination
  - Backward compatibility with String categories

- **Booking Integration** (tests/integration/booking.test.js)
  - Create booking with cash payment
  - Create booking with online payment
  - Booking with payment verified successfully
  - Zoom meeting created for video calls
  - Zoom failure does not abort booking

## Test Environment

Tests run in isolation using:
- **MongoDB Memory Server** - In-memory MongoDB instance
- **Jest Mocks** - For external services (AWS SES, Razorpay, Zoom)
- **Supertest** - For HTTP assertions
- **Nock** - For HTTP mocking (if needed)

## Mocked Services

The following external services are mocked in tests:
- AWS SES (Email Service)
- Razorpay Payment Gateway
- Zoom Meeting SDK
- Push Notifications

## Writing New Tests

### Unit Test Template
```javascript
import { myService } from '../../src/services/my.service.js';

describe('My Service', () => {
  describe('myFunction', () => {
    it('should do something', async () => {
      const result = await myService.myFunction();
      expect(result).toBeDefined();
    });
  });
});
```

### Integration Test Template
```javascript
import request from 'supertest';
import app from '../../src/app.js';
import { generateTestToken } from '../helpers/test-utils.js';

describe('My API Integration', () => {
  it('should return 200', async () => {
    const response = await request(app)
      .get('/api/v1/my-endpoint')
      .set('Authorization', `Bearer ${token}`);
    
    expect(response.status).toBe(200);
  });
});
```

## Best Practices

1. **Isolation** - Each test should be independent
2. **Cleanup** - Use `afterEach` to clean up test data
3. **Mocking** - Mock external services to avoid actual API calls
4. **Assertions** - Use specific assertions (not just truthy/falsy)
5. **Coverage** - Aim for >80% code coverage
6. **Fast** - Tests should run quickly (<10s total)

## Troubleshooting

### Tests timing out
- Increase timeout in jest.config.js
- Check for hanging promises

### Database connection issues
- Ensure MongoDB Memory Server is installed
- Check if ports are available

### Mock not working
- Clear mocks in beforeEach/afterEach
- Check mock implementation matches actual service

## CI/CD Integration

These tests are designed to run in CI/CD pipelines:
```yaml
# Example GitHub Actions
- name: Run Tests
  run: npm test
  env:
    NODE_ENV: test
```
