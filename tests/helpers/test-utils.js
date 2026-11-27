import jwt from 'jsonwebtoken';
import crypto from 'crypto';

/**
 * Generate JWT token for testing
 */
export const generateTestToken = (userId, role = 'patient') => {
  return jwt.sign(
    { _id: userId.toString(), role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN }
  );
};

/**
 * Generate Razorpay signature for testing
 */
export const generateRazorpaySignature = (orderId, paymentId) => {
  const message = `${orderId}|${paymentId}`;
  return crypto
    .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
    .update(message)
    .digest('hex');
};

/**
 * Wait for specified milliseconds
 */
export const wait = (ms) => new Promise(resolve => setTimeout(resolve, ms));

/**
 * Generate random string
 */
export const randomString = (length = 10) => {
  return Math.random().toString(36).substring(2, length + 2);
};

/**
 * Generate random number between min and max
 */
export const randomNumber = (min, max) => {
  return Math.floor(Math.random() * (max - min + 1)) + min;
};

/**
 * Clean up test data
 */
export const cleanupTestData = async (models) => {
  for (const model of models) {
    await model.deleteMany({});
  }
};
