import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

let mongoServer;

// Setup before all tests
beforeAll(async () => {
  // Create in-memory MongoDB instance
  mongoServer = await MongoMemoryServer.create();
  const mongoUri = mongoServer.getUri();

  // Connect to in-memory database
  await mongoose.connect(mongoUri, {
    useNewUrlParser: true,
    useUnifiedTopology: true,
  });
});

// Cleanup after each test
afterEach(async () => {
  const collections = mongoose.connection.collections;
  for (const key in collections) {
    await collections[key].deleteMany({});
  }
});

// Cleanup after all tests
afterAll(async () => {
  await mongoose.disconnect();
  await mongoServer.stop();
});

// Mock environment variables
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-jwt-secret-key-for-testing';
process.env.JWT_EXPIRES_IN = '1h';
process.env.RAZORPAY_KEY_ID = 'rzp_test_1234567890';
process.env.RAZORPAY_KEY_SECRET = 'test_secret_key_1234567890';
process.env.AWS_REGION = 'us-east-1';
process.env.AWS_ACCESS_KEY_ID = 'test_access_key';
process.env.AWS_SECRET_ACCESS_KEY = 'test_secret_key';
process.env.AWS_SES_FROM_EMAIL = 'test@example.com';
process.env.FRONTEND_URL = 'http://localhost:3000';

// Global test helpers
global.generateTestUser = () => ({
  name: 'Test User',
  email: `test${Date.now()}@example.com`,
  password: 'Test@1234',
  phone: `${9000000000 + Math.floor(Math.random() * 999999999)}`,
  role: 'patient',
});

global.generateTestBooking = (userId, vendorId) => ({
  user: userId,
  vendor: vendorId,
  vendorType: 'doctor',
  serviceType: 'video',
  amount: 500,
  paymentMethod: 'cash',
  status: 'pending',
  paymentStatus: 'pending',
});
