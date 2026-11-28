/**
 * Test OTP Implementation
 * Verifies that all OTP-related files are properly structured and importable
 */

import { OTP } from './src/models/OTP.model.js';
import { otpService } from './src/services/otp.service.js';
import { authController } from './src/controller/auth.controller.js';
import mongoose from 'mongoose';

console.log('✓ OTP Model imported successfully');
console.log('✓ OTP Service imported successfully');
console.log('✓ Auth Controller imported successfully (with OTP methods)');

// Check if OTP methods exist
if (typeof authController.forgotPasswordOTP === 'function') {
  console.log('✓ forgotPasswordOTP controller method exists');
} else {
  console.log('✗ forgotPasswordOTP controller method NOT FOUND');
  process.exit(1);
}

if (typeof authController.resetPasswordOTP === 'function') {
  console.log('✓ resetPasswordOTP controller method exists');
} else {
  console.log('✗ resetPasswordOTP controller method NOT FOUND');
  process.exit(1);
}

// Check OTP service methods
if (typeof otpService.generateOTP === 'function') {
  console.log('✓ otpService.generateOTP exists');
} else {
  console.log('✗ otpService.generateOTP NOT FOUND');
  process.exit(1);
}

if (typeof otpService.createAndSendOTP === 'function') {
  console.log('✓ otpService.createAndSendOTP exists');
} else {
  console.log('✗ otpService.createAndSendOTP NOT FOUND');
  process.exit(1);
}

if (typeof otpService.verifyOTP === 'function') {
  console.log('✓ otpService.verifyOTP exists');
} else {
  console.log('✗ otpService.verifyOTP NOT FOUND');
  process.exit(1);
}

if (typeof otpService.invalidateOTP === 'function') {
  console.log('✓ otpService.invalidateOTP exists');
} else {
  console.log('✗ otpService.invalidateOTP NOT FOUND');
  process.exit(1);
}

// Test OTP generation
const testOTP = otpService.generateOTP();
if (testOTP && testOTP.length === 6 && /^\d{6}$/.test(testOTP)) {
  console.log(`✓ OTP generation works: ${testOTP}`);
} else {
  console.log('✗ OTP generation failed');
  process.exit(1);
}

// Check OTP Model schema
const otpSchema = OTP.schema;
const requiredFields = ['email', 'otp', 'purpose', 'expiresAt'];
const hasAllFields = requiredFields.every(field => otpSchema.paths[field]);

if (hasAllFields) {
  console.log('✓ OTP Model has all required fields');
} else {
  console.log('✗ OTP Model missing required fields');
  process.exit(1);
}

// Check indexes
const indexes = OTP.schema.indexes();
const hasTTLIndex = indexes.some(idx => 
  idx[0].expiresAt && idx[1].expireAfterSeconds === 0
);

if (hasTTLIndex) {
  console.log('✓ OTP Model has TTL index configured');
} else {
  console.log('✗ OTP Model missing TTL index');
  process.exit(1);
}

console.log('\n✅ All OTP implementation checks passed!');
console.log('\nNext steps:');
console.log('1. Start the server: npm run dev');
console.log('2. Test the endpoints with curl or Postman');
console.log('3. POST /api/v1/auth/forgot-password-otp with { "email": "test@example.com" }');
console.log('4. POST /api/v1/auth/reset-password-otp with { "email": "test@example.com", "otp": "123456", "newPassword": "newpass123" }');

process.exit(0);
