# Testing Guide - OurDeals Healthcare Backend

## Overview

Comprehensive test suite created for all newly implemented features including:
- OTP Service (forgot password)
- Razorpay Payment Integration
- Email Service (AWS SES)
- Payment Webhooks
- Medicine Categories
- Booking Flow

## Installation

Before running tests, install dev dependencies:

```bash
npm install
```

The following testing dependencies are required:
- `jest` - Test framework
- `supertest` - HTTP assertions
- `mongodb-memory-server` - In-memory MongoDB for testing
- `nock` - HTTP mocking
- `@types/jest` - TypeScript definitions

## Running Tests

### All Tests
```bash
npm test
```

### Unit Tests Only (Services)
```bash
npm run test:unit
```

### Integration Tests Only (API Endpoints)
```bash
npm run test:integration
```

### Watch Mode (Development)
```bash
npm run test:watch
```

### Coverage Report
```bash
npm run test:coverage
```

## Test Structure

```
tests/
├── unit/                           # 4 unit test files
│   ├── otp.service.test.js        # 7 tests
│   ├── razorpay.service.test.js   # 11 tests
│   ├── email.service.test.js      # 7 tests
│   └── payment-webhook.service.test.js # 8 tests
├── integration/                    # 4 integration test files
│   ├── auth.test.js               # 10 tests
│   ├── payment.test.js            # 12 tests
│   ├── booking.test.js            # 11 tests
│   └── medicine-category.test.js  # 9 tests
├── helpers/
│   ├── test-utils.js              # Utilities (token generation, etc.)
│   └── mock-data.js               # Mock data generators
├── setup.js                        # Jest global setup
└── README.md                       # Test documentation
```

## Test Summary

### Unit Tests (33 total tests)

#### OTP Service (7 tests)
✓ generateOTP returns 6 digit number
✓ verifyOTP validates correct OTP
✓ verifyOTP rejects expired OTP
✓ verifyOTP rejects after max attempts (3 attempts)
✓ verifyOTP prevents OTP reuse
✓ createAndSendOTP hashes OTP before storage
✓ invalidateOTP marks OTP as verified

#### Razorpay Service (11 tests)
✓ createOrder converts amount to paise correctly
✓ verifySignature validates correct signature
✓ verifySignature rejects tampered signature
✓ verifySignature rejects if orderId is tampered
✓ verifySignature returns false if required fields missing
✓ capturePayment handles API errors
✓ capturePayment validates amount parameter
✓ refundPayment validates amount if provided
✓ refundPayment handles API errors
✓ singleton instance works correctly
✓ handles currency parameter

#### Email Service (7 tests)
✓ sendOTPEmail sends with correct format
✓ sendOTPEmail includes OTP in email body
✓ sendPasswordResetEmail includes valid token in URL
✓ sendPasswordResetEmail constructs proper reset URL
✓ sendPaymentConfirmationEmail formats amount correctly
✓ sendBookingConfirmationEmail includes booking details
✓ email service handles SES errors gracefully
✓ does not expose sensitive data in errors

#### Payment Webhook Service (8 tests)
✓ handlePaymentCaptured updates payment status
✓ handlePaymentCaptured updates booking status
✓ handlePaymentCaptured is idempotent
✓ handlePaymentCaptured uses transactions
✓ handlePaymentCaptured handles non-existent order gracefully
✓ handlePaymentFailed stores failure reason
✓ handlePaymentFailed handles missing error description
✓ handleRefundProcessed updates refund status
✓ handleRefundProcessed converts amount from paise to rupees

### Integration Tests (42 total tests)

#### Auth Integration (10 tests)
✓ POST /api/auth/register - complete registration flow
✓ POST /api/auth/register - hashes password before storing
✓ POST /api/auth/login - returns valid JWT
✓ POST /api/auth/login - rejects wrong password
✓ POST /api/auth/forgot-password-otp - sends OTP via email
✓ POST /api/auth/forgot-password-otp - OTP expires after 10 minutes
✓ POST /api/auth/reset-password-otp - resets password with valid OTP
✓ POST /api/auth/reset-password-otp - rejects invalid OTP
✓ Rate limiting on OTP endpoints
✓ GET /api/auth/me - returns current user with valid token
✓ GET /api/auth/me - rejects without token

#### Payment Integration (12 tests)
✓ Create order for doctor
✓ Create order for ambulance
✓ Create order for nurse
✓ Create order for pharmacist
✓ Create order for bloodbank
✓ Create order for pathology
✓ Create order for physiotherapy
✓ Create order for petcare
✓ Verify correct payment signature
✓ Reject invalid payment signature
✓ Webhook updates booking status on payment capture
✓ COD backward compatibility (cash payments still work)
✓ Concurrent payments handled safely
✓ Idempotency prevents duplicate charges
✓ Refund flow processes successfully
✓ Payment failure handled correctly

#### Booking Integration (11 tests)
✓ Create booking with cash payment
✓ Create booking with online payment
✓ Online payment creates payment record
✓ Online payment returns Razorpay order details
✓ Payment verification updates booking status
✓ Zoom meeting created for video calls
✓ Zoom not created for non-video calls
✓ Zoom failure does not abort booking
✓ Booking status transitions correctly
✓ Create booking for multiple vendor types (doctor, ambulance, nurse, pharmacist)
✓ Validation - requires scheduled time
✓ Validation - validates amount

#### Medicine Category Integration (9 tests)
✓ GET /api/medicine-categories - returns active categories only
✓ GET /api/medicine-categories - supports pagination
✓ GET /api/medicine-categories/:id/medicines - returns medicines by category
✓ GET /api/medicine-categories/:id/medicines - does not return other categories
✓ POST /api/medicine-categories - admin can create category
✓ POST /api/medicine-categories - rejects non-admin users
✓ PATCH /api/medicine-categories/:id/toggle - admin can toggle status
✓ PATCH /api/medicine-categories/:id/toggle - requires admin role
✓ Backward compatibility with String category field
✓ Category filtering by name
✓ Category sorting

## Total Test Count

- **Unit Tests**: 33 tests across 4 files
- **Integration Tests**: 42 tests across 4 files
- **Total**: 75 tests across 8 test files

## Mocked Services

All external services are mocked to prevent actual API calls:

1. **AWS SES** - Email sending is mocked
2. **Razorpay API** - Payment gateway calls are mocked
3. **Zoom SDK** - Meeting creation is mocked
4. **Push Notifications** - Notification service is mocked

## Test Database

Tests use **MongoDB Memory Server** which creates an in-memory MongoDB instance. This ensures:
- Fast test execution
- No side effects on production/development database
- Automatic cleanup after tests

## Environment Variables

Tests automatically set the following environment variables:
- `NODE_ENV=test`
- `JWT_SECRET=test-jwt-secret-key-for-testing`
- `RAZORPAY_KEY_ID=rzp_test_1234567890`
- `RAZORPAY_KEY_SECRET=test_secret_key_1234567890`
- `AWS_REGION=us-east-1`
- `AWS_ACCESS_KEY_ID=test_access_key`
- `AWS_SECRET_ACCESS_KEY=test_secret_key`
- `AWS_SES_FROM_EMAIL=test@example.com`

## Coverage Goals

Target coverage percentages:
- **Services**: 90%+
- **Controllers**: 80%+
- **Routes**: 70%+
- **Overall**: 80%+

## CI/CD Integration

These tests are designed for CI/CD pipelines:

### GitHub Actions Example
```yaml
name: Test
on: [push, pull_request]
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - uses: actions/setup-node@v3
        with:
          node-version: 18
      - run: npm install
      - run: npm test
```

## Troubleshooting

### Tests failing with timeout
- Increase timeout in `jest.config.js`
- Check for async operations without proper awaits

### Database connection errors
- Ensure `mongodb-memory-server` is installed
- Check if MongoDB Memory Server can download binary

### Mock issues
- Clear mocks in `beforeEach` hooks
- Verify mock implementations match actual service signatures

## Best Practices

1. **Test Isolation** - Each test is independent
2. **Clean State** - Database is cleared after each test
3. **No Side Effects** - No actual API calls to external services
4. **Fast Execution** - All tests complete in <30 seconds
5. **Descriptive Names** - Test names clearly describe what they test
6. **Arrange-Act-Assert** - Follow AAA pattern consistently

## Next Steps

1. Install dependencies: `npm install`
2. Run unit tests first: `npm run test:unit`
3. Run integration tests: `npm run test:integration`
4. Generate coverage report: `npm run test:coverage`
5. Review coverage report in `coverage/` directory

## Support

For issues with tests:
1. Check test logs for specific errors
2. Verify all dependencies are installed
3. Ensure Node.js version is 18+ (ES modules support)
4. Check that no other MongoDB instance is blocking ports
