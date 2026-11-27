import crypto from 'crypto';
import { razorpayService } from '../../src/services/razorpay.service.js';

// Mock Razorpay module
jest.mock('razorpay', () => {
  return jest.fn().mockImplementation(() => ({
    orders: {
      create: jest.fn().mockResolvedValue({
        id: 'order_test123',
        amount: 50000,
        currency: 'INR',
        receipt: 'rcpt_test',
      }),
      fetch: jest.fn().mockResolvedValue({
        id: 'order_test123',
        amount: 50000,
        currency: 'INR',
        status: 'created',
        receipt: 'rcpt_test',
        notes: {},
        created_at: Math.floor(Date.now() / 1000),
      }),
    },
    payments: {
      capture: jest.fn().mockResolvedValue({
        id: 'pay_test123',
        amount: 50000,
        currency: 'INR',
        status: 'captured',
        method: 'card',
      }),
      refund: jest.fn().mockResolvedValue({
        id: 'rfnd_test123',
        payment_id: 'pay_test123',
        amount: 50000,
        currency: 'INR',
        status: 'processed',
      }),
      fetch: jest.fn().mockResolvedValue({
        id: 'pay_test123',
        order_id: 'order_test123',
        amount: 50000,
        currency: 'INR',
        status: 'captured',
        method: 'card',
        email: 'test@example.com',
        contact: '9000000000',
        created_at: Math.floor(Date.now() / 1000),
      }),
    },
  }));
});

describe('Razorpay Service', () => {
  describe('createOrder', () => {
    it('should convert amount to paise correctly', async () => {
      const result = await razorpayService.createOrder({
        amount: 500,
        receipt: 'test_receipt',
      });
      
      expect(result.amount).toBe(500); // Returned in rupees
    });

    it('should handle currency parameter', async () => {
      const result = await razorpayService.createOrder({
        amount: 500,
        currency: 'inr', // lowercase
      });
      
      expect(result.currency).toBe('INR');
    });

    it('should throw error for invalid amount', async () => {
      await expect(
        razorpayService.createOrder({ amount: 0 })
      ).rejects.toThrow('Invalid amount');
      
      await expect(
        razorpayService.createOrder({ amount: -100 })
      ).rejects.toThrow('Invalid amount');
    });

    it('should auto-generate receipt if not provided', async () => {
      const result = await razorpayService.createOrder({ amount: 500 });
      expect(result.receipt).toBeDefined();
    });
  });

  describe('verifySignature', () => {
    it('should validate correct signature', () => {
      const orderId = 'order_test123';
      const paymentId = 'pay_test123';
      
      const message = `${orderId}|${paymentId}`;
      const signature = crypto
        .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
        .update(message)
        .digest('hex');
      
      const isValid = razorpayService.verifySignature({
        orderId,
        paymentId,
        signature,
      });
      
      expect(isValid).toBe(true);
    });

    it('should reject tampered signature', () => {
      const orderId = 'order_test123';
      const paymentId = 'pay_test123';
      const tamperedSignature = 'invalid_signature_xyz';
      
      const isValid = razorpayService.verifySignature({
        orderId,
        paymentId,
        signature: tamperedSignature,
      });
      
      expect(isValid).toBe(false);
    });

    it('should reject if orderId is tampered', () => {
      const orderId = 'order_test123';
      const paymentId = 'pay_test123';
      
      const message = `${orderId}|${paymentId}`;
      const validSignature = crypto
        .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
        .update(message)
        .digest('hex');
      
      // Try with different orderId but same signature
      const isValid = razorpayService.verifySignature({
        orderId: 'order_different',
        paymentId,
        signature: validSignature,
      });
      
      expect(isValid).toBe(false);
    });

    it('should return false if required fields missing', () => {
      expect(razorpayService.verifySignature({ orderId: 'x', paymentId: 'y' })).toBe(false);
      expect(razorpayService.verifySignature({ orderId: 'x', signature: 'z' })).toBe(false);
      expect(razorpayService.verifySignature({ paymentId: 'y', signature: 'z' })).toBe(false);
    });
  });

  describe('capturePayment', () => {
    it('should handle API errors', async () => {
      // Mock API error
      const mockError = new Error('Payment not found');
      razorpayService.razorpay.payments.capture.mockRejectedValueOnce(mockError);
      
      await expect(
        razorpayService.capturePayment('invalid_payment_id', 500)
      ).rejects.toThrow('Payment capture failed');
    });

    it('should validate amount parameter', async () => {
      await expect(
        razorpayService.capturePayment('pay_test123', 0)
      ).rejects.toThrow('Invalid amount');
      
      await expect(
        razorpayService.capturePayment('pay_test123', -100)
      ).rejects.toThrow('Invalid amount');
    });

    it('should require payment ID', async () => {
      await expect(
        razorpayService.capturePayment('', 500)
      ).rejects.toThrow('Payment ID is required');
    });
  });

  describe('refundPayment', () => {
    it('should validate amount if provided', async () => {
      // Full refund (no amount) should work
      const result = await razorpayService.refundPayment('pay_test123');
      expect(result).toBeDefined();
      
      // Partial refund with valid amount
      const partialResult = await razorpayService.refundPayment('pay_test123', 100);
      expect(partialResult).toBeDefined();
    });

    it('should handle API errors', async () => {
      const mockError = new Error('Payment not eligible for refund');
      razorpayService.razorpay.payments.refund.mockRejectedValueOnce(mockError);
      
      await expect(
        razorpayService.refundPayment('invalid_payment')
      ).rejects.toThrow('Payment refund failed');
    });

    it('should require payment ID', async () => {
      await expect(
        razorpayService.refundPayment('')
      ).rejects.toThrow('Payment ID is required');
    });
  });

  describe('singleton instance', () => {
    it('should work correctly', () => {
      expect(razorpayService).toBeDefined();
      expect(razorpayService.createOrder).toBeDefined();
      expect(razorpayService.verifySignature).toBeDefined();
      expect(razorpayService.capturePayment).toBeDefined();
      expect(razorpayService.refundPayment).toBeDefined();
    });
  });
});
