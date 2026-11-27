import request from 'supertest';
import bcrypt from 'bcryptjs';
import { User } from '../../src/models/User.model.js';
import { OTP } from '../../src/models/OTP.model.js';
import app from '../../src/app.js';
import { wait } from '../helpers/test-utils.js';

// Mock email service
jest.mock('../../src/services/email.service.js', () => ({
  emailService: {
    initializeEmail: jest.fn(),
    sendOTPEmail: jest.fn().mockResolvedValue('mock-message-id'),
    sendWelcomeEmail: jest.fn().mockResolvedValue('mock-message-id'),
  },
}));

describe('Auth Integration Tests', () => {
  describe('POST /api/auth/register', () => {
    it('should complete registration flow', async () => {
      const userData = {
        name: 'Test User',
        email: `test${Date.now()}@example.com`,
        password: 'Test@1234',
        phone: `${9000000000 + Math.floor(Math.random() * 999999999)}`,
        role: 'patient',
      };

      const response = await request(app)
        .post('/api/auth/register')
        .send(userData);

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data.user.email).toBe(userData.email);
      expect(response.body.data.token).toBeDefined();
    });

    it('should hash password before storing', async () => {
      const userData = {
        name: 'Test User',
        email: `test${Date.now()}@example.com`,
        password: 'Test@1234',
        phone: `${9000000000 + Math.floor(Math.random() * 999999999)}`,
        role: 'patient',
      };

      await request(app)
        .post('/api/auth/register')
        .send(userData);

      const user = await User.findOne({ email: userData.email });
      expect(user.password).not.toBe(userData.password);
      
      const isMatch = await bcrypt.compare(userData.password, user.password);
      expect(isMatch).toBe(true);
    });
  });

  describe('POST /api/auth/login', () => {
    it('should return valid JWT', async () => {
      // Create user first
      const password = 'Test@1234';
      const hashedPassword = await bcrypt.hash(password, 10);
      const user = await User.create({
        name: 'Test User',
        email: `test${Date.now()}@example.com`,
        password: hashedPassword,
        phone: `${9000000000 + Math.floor(Math.random() * 999999999)}`,
        role: 'patient',
        isVerified: true,
        isApproved: true,
      });

      const response = await request(app)
        .post('/api/auth/login')
        .send({
          email: user.email,
          password: password,
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.token).toBeDefined();
      expect(response.body.data.user._id).toBe(user._id.toString());
    });

    it('should reject wrong password', async () => {
      const hashedPassword = await bcrypt.hash('Test@1234', 10);
      const user = await User.create({
        name: 'Test User',
        email: `test${Date.now()}@example.com`,
        password: hashedPassword,
        phone: `${9000000000 + Math.floor(Math.random() * 999999999)}`,
        role: 'patient',
        isVerified: true,
      });

      const response = await request(app)
        .post('/api/auth/login')
        .send({
          email: user.email,
          password: 'WrongPassword@123',
        });

      expect(response.status).toBe(401);
      expect(response.body.success).toBe(false);
    });
  });

  describe('POST /api/auth/forgot-password-otp', () => {
    it('should send OTP via email', async () => {
      const user = await User.create({
        name: 'Test User',
        email: `test${Date.now()}@example.com`,
        password: await bcrypt.hash('Test@1234', 10),
        phone: `${9000000000 + Math.floor(Math.random() * 999999999)}`,
        role: 'patient',
        isVerified: true,
      });

      const response = await request(app)
        .post('/api/auth/forgot-password-otp')
        .send({ email: user.email });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.message).toContain('OTP sent');

      // Check OTP created in database
      const otpRecord = await OTP.findOne({
        email: user.email.toLowerCase(),
        purpose: 'password_reset',
      });
      expect(otpRecord).toBeTruthy();
    });

    it('should expire OTP after configured time', async () => {
      const user = await User.create({
        name: 'Test User',
        email: `test${Date.now()}@example.com`,
        password: await bcrypt.hash('Test@1234', 10),
        phone: `${9000000000 + Math.floor(Math.random() * 999999999)}`,
        role: 'patient',
        isVerified: true,
      });

      await request(app)
        .post('/api/auth/forgot-password-otp')
        .send({ email: user.email });

      const otpRecord = await OTP.findOne({
        email: user.email.toLowerCase(),
        purpose: 'password_reset',
      });

      const expiryTime = otpRecord.expiresAt.getTime();
      const now = Date.now();
      const tenMinutes = 10 * 60 * 1000;

      expect(expiryTime).toBeGreaterThan(now);
      expect(expiryTime).toBeLessThanOrEqual(now + tenMinutes);
    });
  });

  describe('POST /api/auth/reset-password-otp', () => {
    it('should reset password with valid OTP', async () => {
      const oldPassword = 'Test@1234';
      const newPassword = 'NewTest@5678';
      const plainOTP = '123456';

      const user = await User.create({
        name: 'Test User',
        email: `test${Date.now()}@example.com`,
        password: await bcrypt.hash(oldPassword, 10),
        phone: `${9000000000 + Math.floor(Math.random() * 999999999)}`,
        role: 'patient',
        isVerified: true,
      });

      // Create OTP
      const hashedOTP = await bcrypt.hash(plainOTP, 10);
      await OTP.create({
        email: user.email.toLowerCase(),
        otp: hashedOTP,
        purpose: 'password_reset',
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
        verified: false,
        attempts: 0,
      });

      const response = await request(app)
        .post('/api/auth/reset-password-otp')
        .send({
          email: user.email,
          otp: plainOTP,
          newPassword: newPassword,
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);

      // Verify password changed
      const updatedUser = await User.findById(user._id);
      const isNewPassword = await bcrypt.compare(newPassword, updatedUser.password);
      expect(isNewPassword).toBe(true);
    });

    it('should reject invalid OTP', async () => {
      const user = await User.create({
        name: 'Test User',
        email: `test${Date.now()}@example.com`,
        password: await bcrypt.hash('Test@1234', 10),
        phone: `${9000000000 + Math.floor(Math.random() * 999999999)}`,
        role: 'patient',
        isVerified: true,
      });

      // Create OTP
      const hashedOTP = await bcrypt.hash('123456', 10);
      await OTP.create({
        email: user.email.toLowerCase(),
        otp: hashedOTP,
        purpose: 'password_reset',
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
        verified: false,
        attempts: 0,
      });

      const response = await request(app)
        .post('/api/auth/reset-password-otp')
        .send({
          email: user.email,
          otp: '999999', // Wrong OTP
          newPassword: 'NewPassword@123',
        });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    });
  });

  describe('Rate Limiting', () => {
    it('should rate limit OTP endpoints', async () => {
      const user = await User.create({
        name: 'Test User',
        email: `test${Date.now()}@example.com`,
        password: await bcrypt.hash('Test@1234', 10),
        phone: `${9000000000 + Math.floor(Math.random() * 999999999)}`,
        role: 'patient',
        isVerified: true,
      });

      // Make multiple requests quickly
      const requests = [];
      for (let i = 0; i < 6; i++) {
        requests.push(
          request(app)
            .post('/api/auth/forgot-password-otp')
            .send({ email: user.email })
        );
      }

      const responses = await Promise.all(requests);
      
      // Some requests should be rate limited (429)
      const rateLimited = responses.filter(r => r.status === 429);
      expect(rateLimited.length).toBeGreaterThan(0);
    });
  });

  describe('GET /api/auth/me', () => {
    it('should return current user with valid token', async () => {
      const user = await User.create({
        name: 'Test User',
        email: `test${Date.now()}@example.com`,
        password: await bcrypt.hash('Test@1234', 10),
        phone: `${9000000000 + Math.floor(Math.random() * 999999999)}`,
        role: 'patient',
        isVerified: true,
        isApproved: true,
      });

      const loginResponse = await request(app)
        .post('/api/auth/login')
        .send({
          email: user.email,
          password: 'Test@1234',
        });

      const token = loginResponse.body.data.token;

      const response = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${token}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.user._id).toBe(user._id.toString());
    });

    it('should reject without token', async () => {
      const response = await request(app).get('/api/auth/me');

      expect(response.status).toBe(401);
      expect(response.body.success).toBe(false);
    });
  });
});
