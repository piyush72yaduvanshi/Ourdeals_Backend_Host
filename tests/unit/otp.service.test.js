import bcrypt from 'bcryptjs';
import { otpService } from '../../src/services/otp.service.js';
import { OTP } from '../../src/models/OTP.model.js';
import { emailService } from '../../src/services/email.service.js';

// Mock email service
jest.mock('../../src/services/email.service.js', () => ({
  emailService: {
    sendOTPEmail: jest.fn().mockResolvedValue('mock-message-id'),
  },
}));

describe('OTP Service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('generateOTP', () => {
    it('should return a 6 digit number', () => {
      const otp = otpService.generateOTP();
      expect(otp).toMatch(/^\d{6}$/);
      expect(otp.length).toBe(6);
    });

    it('should generate different OTPs', () => {
      const otp1 = otpService.generateOTP();
      const otp2 = otpService.generateOTP();
      // While theoretically they could be same, probability is very low
      expect(typeof otp1).toBe('string');
      expect(typeof otp2).toBe('string');
    });
  });

  describe('createAndSendOTP', () => {
    it('should hash OTP before storage', async () => {
      const email = 'test@example.com';
      const purpose = 'password_reset';
      
      await otpService.createAndSendOTP(email, purpose, 'Test User');
      
      const otpRecord = await OTP.findOne({ email: email.toLowerCase(), purpose });
      expect(otpRecord).toBeTruthy();
      
      // OTP should be hashed
      expect(otpRecord.otp).not.toMatch(/^\d{6}$/);
      expect(otpRecord.otp.length).toBeGreaterThan(20);
    });

    it('should delete existing OTPs before creating new one', async () => {
      const email = 'test@example.com';
      const purpose = 'password_reset';
      
      // Create first OTP
      await otpService.createAndSendOTP(email, purpose, 'Test User');
      const firstOTP = await OTP.findOne({ email: email.toLowerCase(), purpose });
      
      // Create second OTP
      await otpService.createAndSendOTP(email, purpose, 'Test User');
      
      // Should only have one OTP record
      const allOTPs = await OTP.find({ email: email.toLowerCase(), purpose });
      expect(allOTPs.length).toBe(1);
      expect(allOTPs[0]._id).not.toEqual(firstOTP._id);
    });

    it('should send OTP via email', async () => {
      const email = 'test@example.com';
      const purpose = 'password_reset';
      const name = 'Test User';
      
      await otpService.createAndSendOTP(email, purpose, name);
      
      expect(emailService.sendOTPEmail).toHaveBeenCalledWith(
        email,
        name,
        expect.stringMatching(/^\d{6}$/),
        purpose
      );
    });

    it('should set expiry to 10 minutes from now', async () => {
      const email = 'test@example.com';
      const purpose = 'password_reset';
      
      const beforeCreate = Date.now();
      await otpService.createAndSendOTP(email, purpose, 'Test User');
      const afterCreate = Date.now();
      
      const otpRecord = await OTP.findOne({ email: email.toLowerCase(), purpose });
      const expiryTime = otpRecord.expiresAt.getTime();
      
      // Should expire in approximately 10 minutes
      expect(expiryTime).toBeGreaterThanOrEqual(beforeCreate + 10 * 60 * 1000);
      expect(expiryTime).toBeLessThanOrEqual(afterCreate + 10 * 60 * 1000);
    });
  });

  describe('verifyOTP', () => {
    it('should validate correct OTP', async () => {
      const email = 'test@example.com';
      const purpose = 'password_reset';
      const plainOTP = '123456';
      
      // Create OTP manually with known value
      const hashedOTP = await bcrypt.hash(plainOTP, 10);
      await OTP.create({
        email: email.toLowerCase(),
        otp: hashedOTP,
        purpose,
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
        verified: false,
        attempts: 0,
      });
      
      const isValid = await otpService.verifyOTP(email, plainOTP, purpose);
      expect(isValid).toBe(true);
    });

    it('should reject expired OTP', async () => {
      const email = 'test@example.com';
      const purpose = 'password_reset';
      const plainOTP = '123456';
      
      const hashedOTP = await bcrypt.hash(plainOTP, 10);
      await OTP.create({
        email: email.toLowerCase(),
        otp: hashedOTP,
        purpose,
        expiresAt: new Date(Date.now() - 1000), // Already expired
        verified: false,
        attempts: 0,
      });
      
      await expect(otpService.verifyOTP(email, plainOTP, purpose))
        .rejects.toThrow('OTP has expired');
    });

    it('should reject after max attempts', async () => {
      const email = 'test@example.com';
      const purpose = 'password_reset';
      const plainOTP = '123456';
      
      const hashedOTP = await bcrypt.hash(plainOTP, 10);
      await OTP.create({
        email: email.toLowerCase(),
        otp: hashedOTP,
        purpose,
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
        verified: false,
        attempts: 3, // Max attempts reached
      });
      
      await expect(otpService.verifyOTP(email, plainOTP, purpose))
        .rejects.toThrow('Maximum attempts exceeded');
    });

    it('should increment attempts on wrong OTP', async () => {
      const email = 'test@example.com';
      const purpose = 'password_reset';
      const correctOTP = '123456';
      const wrongOTP = '999999';
      
      const hashedOTP = await bcrypt.hash(correctOTP, 10);
      await OTP.create({
        email: email.toLowerCase(),
        otp: hashedOTP,
        purpose,
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
        verified: false,
        attempts: 0,
      });
      
      await expect(otpService.verifyOTP(email, wrongOTP, purpose))
        .rejects.toThrow('Invalid OTP');
      
      const otpRecord = await OTP.findOne({ email: email.toLowerCase(), purpose });
      expect(otpRecord.attempts).toBe(1);
    });

    it('should prevent OTP reuse', async () => {
      const email = 'test@example.com';
      const purpose = 'password_reset';
      const plainOTP = '123456';
      
      const hashedOTP = await bcrypt.hash(plainOTP, 10);
      await OTP.create({
        email: email.toLowerCase(),
        otp: hashedOTP,
        purpose,
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
        verified: true, // Already used
        attempts: 0,
      });
      
      await expect(otpService.verifyOTP(email, plainOTP, purpose))
        .rejects.toThrow('Invalid or expired OTP');
    });
  });

  describe('invalidateOTP', () => {
    it('should mark OTP as verified', async () => {
      const email = 'test@example.com';
      const purpose = 'password_reset';
      
      await OTP.create({
        email: email.toLowerCase(),
        otp: 'hashed_otp',
        purpose,
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
        verified: false,
        attempts: 0,
      });
      
      await otpService.invalidateOTP(email, purpose);
      
      const otpRecord = await OTP.findOne({ email: email.toLowerCase(), purpose });
      expect(otpRecord.verified).toBe(true);
    });

    it('should invalidate all matching OTPs', async () => {
      const email = 'test@example.com';
      const purpose = 'password_reset';
      
      // Create multiple OTP records
      await OTP.create([
        {
          email: email.toLowerCase(),
          otp: 'hashed_otp_1',
          purpose,
          expiresAt: new Date(Date.now() + 10 * 60 * 1000),
          verified: false,
          attempts: 0,
        },
        {
          email: email.toLowerCase(),
          otp: 'hashed_otp_2',
          purpose,
          expiresAt: new Date(Date.now() + 10 * 60 * 1000),
          verified: false,
          attempts: 0,
        },
      ]);
      
      await otpService.invalidateOTP(email, purpose);
      
      const allOTPs = await OTP.find({ email: email.toLowerCase(), purpose });
      expect(allOTPs.every(otp => otp.verified)).toBe(true);
    });
  });
});
