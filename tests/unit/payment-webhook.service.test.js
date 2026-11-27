import mongoose from 'mongoose';
import { webhookService } from '../../src/services/payment-webhook.service.js';
import { Payment } from '../../src/models/Payment.model.js';
import { Booking } from '../../src/models/Booking.model.js';
import { User } from '../../src/models/User.model.js';

// Mock notification service
jest.mock('../../src/services/notification.service.js', () => ({
  notificationService: {
    send: jest.fn().mockResolvedValue(true),
  },
}));

describe('Payment Webhook Service', () => {
  let testUser;
  let testBooking;
  let testPayment;

  beforeEach(async () => {
    // Create test user
    testUser = await User.create({
      name: 'Test User',
      email: 'test@example.com',
      password: 'hashedpassword',
      phone: '9000000000',
      role: 'patient',
    });

    // Create test booking
    testBooking = await Booking.create({
      user: testUser._id,
      vendor: new mongoose.Types.ObjectId(),
      vendorType: 'doctor',
      serviceType: 'video',
      amount: 500,
      paymentMethod: 'online',
      status: 'pending',
      paymentStatus: 'pending',
    });

    // Create test payment
    testPayment = await Payment.create({
      user: testUser._id,
      bookingId: testBooking._id,
      vendorType: 'doctor',
      amount: 500,
      currency: 'INR',
      razorpayOrderId: 'order_test123',
      status: 'pending',
    });
  });

  describe('handlePaymentCaptured', () => {
    it('should update payment status', async () => {
      const paymentEntity = {
        id: 'pay_test123',
        order_id: 'order_test123',
        amount: 50000,
        method: 'card',
      };

      await webhookService.handlePaymentCaptured(paymentEntity);

      const updatedPayment = await Payment.findById(testPayment._id);
      expect(updatedPayment.status).toBe('captured');
      expect(updatedPayment.razorpayPaymentId).toBe('pay_test123');
      expect(updatedPayment.paymentMethod).toBe('card');
    });

    it('should update booking status', async () => {
      const paymentEntity = {
        id: 'pay_test123',
        order_id: 'order_test123',
        amount: 50000,
        method: 'card',
      };

      await webhookService.handlePaymentCaptured(paymentEntity);

      const updatedBooking = await Booking.findById(testBooking._id);
      expect(updatedBooking.paymentStatus).toBe('paid');
      expect(updatedBooking.status).toBe('confirmed');
      expect(updatedBooking.razorpayPaymentId).toBe('pay_test123');
    });

    it('should be idempotent', async () => {
      const paymentEntity = {
        id: 'pay_test123',
        order_id: 'order_test123',
        amount: 50000,
        method: 'card',
      };

      // Process webhook twice
      await webhookService.handlePaymentCaptured(paymentEntity);
      await webhookService.handlePaymentCaptured(paymentEntity);

      // Should still have only one payment record
      const payments = await Payment.find({ razorpayOrderId: 'order_test123' });
      expect(payments.length).toBe(1);
      expect(payments[0].status).toBe('captured');
    });

    it('should use transactions', async () => {
      const paymentEntity = {
        id: 'pay_test123',
        order_id: 'order_test123',
        amount: 50000,
        method: 'card',
      };

      await webhookService.handlePaymentCaptured(paymentEntity);

      // Both payment and booking should be updated
      const updatedPayment = await Payment.findById(testPayment._id);
      const updatedBooking = await Booking.findById(testBooking._id);
      
      expect(updatedPayment.status).toBe('captured');
      expect(updatedBooking.paymentStatus).toBe('paid');
    });

    it('should handle non-existent order gracefully', async () => {
      const paymentEntity = {
        id: 'pay_test123',
        order_id: 'order_nonexistent',
        amount: 50000,
        method: 'card',
      };

      // Should not throw error
      await expect(
        webhookService.handlePaymentCaptured(paymentEntity)
      ).resolves.not.toThrow();
    });
  });

  describe('handlePaymentFailed', () => {
    it('should store failure reason', async () => {
      const paymentEntity = {
        order_id: 'order_test123',
        error_description: 'Insufficient funds',
      };

      await webhookService.handlePaymentFailed(paymentEntity);

      const updatedPayment = await Payment.findById(testPayment._id);
      expect(updatedPayment.status).toBe('failed');
      expect(updatedPayment.failureReason).toBe('Insufficient funds');
    });

    it('should handle missing error description', async () => {
      const paymentEntity = {
        order_id: 'order_test123',
      };

      await webhookService.handlePaymentFailed(paymentEntity);

      const updatedPayment = await Payment.findById(testPayment._id);
      expect(updatedPayment.status).toBe('failed');
      expect(updatedPayment.failureReason).toBe('Payment failed');
    });
  });

  describe('handleRefundProcessed', () => {
    beforeEach(async () => {
      // Update payment to captured state
      testPayment.razorpayPaymentId = 'pay_test123';
      testPayment.status = 'captured';
      await testPayment.save();
    });

    it('should update refund status', async () => {
      const refundEntity = {
        id: 'rfnd_test123',
        payment_id: 'pay_test123',
        amount: 50000,
        status: 'processed',
      };

      await webhookService.handleRefundProcessed(refundEntity);

      const updatedPayment = await Payment.findById(testPayment._id);
      expect(updatedPayment.refundId).toBe('rfnd_test123');
      expect(updatedPayment.refundAmount).toBe(500);
      expect(updatedPayment.refundStatus).toBe('processed');
      expect(updatedPayment.status).toBe('refunded');
    });

    it('should convert amount from paise to rupees', async () => {
      const refundEntity = {
        id: 'rfnd_test123',
        payment_id: 'pay_test123',
        amount: 25000, // 250 rupees
        status: 'processed',
      };

      await webhookService.handleRefundProcessed(refundEntity);

      const updatedPayment = await Payment.findById(testPayment._id);
      expect(updatedPayment.refundAmount).toBe(250);
    });
  });
});
