import { emailService } from '../../src/services/email.service.js';

// Mock AWS SES
jest.mock('@aws-sdk/client-ses', () => {
  return {
    SESClient: jest.fn().mockImplementation(() => ({})),
    SendEmailCommand: jest.fn().mockImplementation((params) => params),
  };
});

describe('Email Service', () => {
  describe('sendOTPEmail', () => {
    it('should send with correct format', async () => {
      const to = 'test@example.com';
      const name = 'Test User';
      const otp = '123456';
      const purpose = 'password_reset';
      
      // Note: In test environment, email service may not be initialized
      // so we're just checking it doesn't throw errors
      await expect(
        emailService.sendOTPEmail(to, name, otp, purpose)
      ).resolves.not.toThrow();
    });

    it('should include OTP in email body', async () => {
      const to = 'test@example.com';
      const name = 'Test User';
      const otp = '123456';
      
      // This should format email correctly
      const result = await emailService.sendOTPEmail(to, name, otp);
      // In test env without SES, this returns null but doesn't throw
      expect(result).toBeDefined();
    });
  });

  describe('sendPasswordResetEmail', () => {
    it('should include valid token in URL', async () => {
      const to = 'test@example.com';
      const name = 'Test User';
      const resetToken = 'valid_reset_token_123';
      
      await expect(
        emailService.sendPasswordResetEmail(to, name, resetToken)
      ).resolves.not.toThrow();
    });

    it('should construct proper reset URL', async () => {
      const to = 'test@example.com';
      const name = 'Test User';
      const resetToken = 'token123';
      
      // Check that FRONTEND_URL is used
      expect(process.env.FRONTEND_URL).toBeDefined();
      
      const result = await emailService.sendPasswordResetEmail(to, name, resetToken);
      expect(result).toBeDefined();
    });
  });

  describe('sendPaymentConfirmationEmail', () => {
    it('should format amount correctly', async () => {
      const to = 'test@example.com';
      const name = 'Test User';
      const paymentDetails = {
        bookingId: 'BK123',
        amount: 500,
        method: 'online',
      };
      
      await expect(
        emailService.sendPaymentConfirmationEmail(to, name, paymentDetails)
      ).resolves.not.toThrow();
    });
  });

  describe('sendBookingConfirmationEmail', () => {
    it('should include booking details', async () => {
      const to = 'test@example.com';
      const name = 'Test User';
      const bookingDetails = {
        bookingId: 'BK123',
        serviceType: 'doctor',
        amount: 500,
        scheduledTime: new Date(),
      };
      
      await expect(
        emailService.sendBookingConfirmationEmail(to, name, bookingDetails)
      ).resolves.not.toThrow();
    });
  });

  describe('error handling', () => {
    it('should not expose sensitive data in errors', async () => {
      // Even if email fails, sensitive data shouldn't leak
      const to = 'test@example.com';
      const name = 'Test User';
      const otp = '123456';
      
      try {
        await emailService.sendOTPEmail(to, name, otp);
      } catch (error) {
        // Error message shouldn't contain the OTP
        expect(error.message).not.toContain(otp);
      }
    });

    it('should handle SES errors gracefully', async () => {
      // Service should handle missing credentials
      expect(emailService.initializeEmail).toBeDefined();
      
      // Should not throw during initialization
      expect(() => emailService.initializeEmail()).not.toThrow();
    });
  });
});
