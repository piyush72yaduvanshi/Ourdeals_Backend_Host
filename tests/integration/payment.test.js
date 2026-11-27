import request from 'supertest';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { User } from '../../src/models/User.model.js';
import { Booking } from '../../src/models/Booking.model.js';
import { Payment } from '../../src/models/Payment.model.js';
import app from '../../src/app.js';
import { generateTestToken, generateRazorpaySignature } from '../helpers/test-utils.js';

// Mock Razorpay
jest.mock('razorpay', () => {
  return jest.fn().mockImplementation(() => ({
    orders: {
      create: jest.fn().mockResolvedValue({
        id: 'order_test123',
        amount: 50000,
        currency: 'INR',
        receipt: 'rcpt_test',
      }),
    },
    payments: {
      capture: jest.fn().mockResolvedValue({
        id: 'pay_test123',
        status: 'captured',
      }),
      refund: jest.fn().mockResolvedValue({
        id: 'rfnd_test123',
        status: 'processed',
      }),
    },
  }));
});

describe('Payment Integration Tests', () => {
  let patient;
  let doctor;
  let patientToken;

  beforeEach(async () => {
    // Create test patient
    patient = await User.create({
      name: 'Test Patient',
      email: `patient${Date.now()}@example.com`,
      password: await bcrypt.hash('Test@1234', 10),
      phone: `${9000000000 + Math.floor(Math.random() * 999999999)}`,
      role: 'patient',
      isVerified: true,
      isApproved: true,
    });

    // Create test doctor
    doctor = await User.create({
      name: 'Test Doctor',
      email: `doctor${Date.now()}@example.com`,
      password: await bcrypt.hash('Test@1234', 10),
      phone: `${9100000000 + Math.floor(Math.random() * 999999999)}`,
      role: 'doctor',
      specialization: 'General Physician',
      consultationFee: 500,
      isVerified: true,
      isApproved: true,
      isAvailable: true,
    });

    patientToken = generateTestToken(patient._id, 'patient');
  });

  describe('Create Order - Multiple Vendor Types', () => {
    const vendorTypes = [
      'doctor',
      'ambulance',
      'nurse',
      'pharmacist',
      'bloodbank',
      'pathology',
      'physiotherapy',
      'petcare',
    ];

    vendorTypes.forEach((vendorType) => {
      it(`should create order for ${vendorType}`, async () => {
        // Create booking first
        const booking = await Booking.create({
          user: patient._id,
          vendor: doctor._id,
          vendorType: vendorType,
          serviceType: 'video',
          amount: 500,
          paymentMethod: 'online',
          status: 'pending',
          paymentStatus: 'pending',
        });

        const response = await request(app)
          .post('/api/payments/create-order')
          .set('Authorization', `Bearer ${patientToken}`)
          .send({
            bookingId: booking._id.toString(),
            amount: 500,
            vendorType: vendorType,
          });

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);
        expect(response.body.data.orderId).toBeDefined();
      });
    });
  });

  describe('Verify Payment Signature', () => {
    it('should verify correct signature', async () => {
      const booking = await Booking.create({
        user: patient._id,
        vendor: doctor._id,
        vendorType: 'doctor',
        serviceType: 'video',
        amount: 500,
        paymentMethod: 'online',
        status: 'pending',
        paymentStatus: 'pending',
      });

      const payment = await Payment.create({
        user: patient._id,
        bookingId: booking._id,
        vendorType: 'doctor',
        amount: 500,
        currency: 'INR',
        razorpayOrderId: 'order_test123',
        status: 'pending',
      });

      const orderId = payment.razorpayOrderId;
      const paymentId = 'pay_test123';
      const signature = generateRazorpaySignature(orderId, paymentId);

      const response = await request(app)
        .post('/api/payments/verify')
        .set('Authorization', `Bearer ${patientToken}`)
        .send({
          razorpay_order_id: orderId,
          razorpay_payment_id: paymentId,
          razorpay_signature: signature,
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
    });

    it('should reject invalid signature', async () => {
      const booking = await Booking.create({
        user: patient._id,
        vendor: doctor._id,
        vendorType: 'doctor',
        serviceType: 'video',
        amount: 500,
        paymentMethod: 'online',
        status: 'pending',
        paymentStatus: 'pending',
      });

      const payment = await Payment.create({
        user: patient._id,
        bookingId: booking._id,
        vendorType: 'doctor',
        amount: 500,
        currency: 'INR',
        razorpayOrderId: 'order_test123',
        status: 'pending',
      });

      const response = await request(app)
        .post('/api/payments/verify')
        .set('Authorization', `Bearer ${patientToken}`)
        .send({
          razorpay_order_id: payment.razorpayOrderId,
          razorpay_payment_id: 'pay_test123',
          razorpay_signature: 'invalid_signature',
        });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    });
  });

  describe('Webhook Updates Booking Status', () => {
    it('should update booking on payment capture', async () => {
      const booking = await Booking.create({
        user: patient._id,
        vendor: doctor._id,
        vendorType: 'doctor',
        serviceType: 'video',
        amount: 500,
        paymentMethod: 'online',
        status: 'pending',
        paymentStatus: 'pending',
      });

      const payment = await Payment.create({
        user: patient._id,
        bookingId: booking._id,
        vendorType: 'doctor',
        amount: 500,
        currency: 'INR',
        razorpayOrderId: 'order_test123',
        status: 'pending',
      });

      // Simulate webhook
      const webhookPayload = {
        event: 'payment.captured',
        payload: {
          payment: {
            entity: {
              id: 'pay_test123',
              order_id: payment.razorpayOrderId,
              amount: 50000,
              method: 'card',
            },
          },
        },
      };

      const response = await request(app)
        .post('/api/payments/webhook')
        .send(webhookPayload);

      // Check booking updated
      const updatedBooking = await Booking.findById(booking._id);
      expect(updatedBooking.paymentStatus).toBe('paid');
      expect(updatedBooking.status).toBe('confirmed');
    });
  });

  describe('COD Backward Compatibility', () => {
    it('should still work with cash payment', async () => {
      const booking = await Booking.create({
        user: patient._id,
        vendor: doctor._id,
        vendorType: 'doctor',
        serviceType: 'video',
        amount: 500,
        paymentMethod: 'cash',
        status: 'pending',
        paymentStatus: 'pending',
      });

      expect(booking.paymentMethod).toBe('cash');
      expect(booking.status).toBe('pending');
    });
  });

  describe('Concurrent Payment Safety', () => {
    it('should handle concurrent payments safely', async () => {
      const bookings = await Promise.all([
        Booking.create({
          user: patient._id,
          vendor: doctor._id,
          vendorType: 'doctor',
          serviceType: 'video',
          amount: 500,
          paymentMethod: 'online',
          status: 'pending',
          paymentStatus: 'pending',
        }),
        Booking.create({
          user: patient._id,
          vendor: doctor._id,
          vendorType: 'doctor',
          serviceType: 'video',
          amount: 500,
          paymentMethod: 'online',
          status: 'pending',
          paymentStatus: 'pending',
        }),
      ]);

      const requests = bookings.map((booking) =>
        request(app)
          .post('/api/payments/create-order')
          .set('Authorization', `Bearer ${patientToken}`)
          .send({
            bookingId: booking._id.toString(),
            amount: 500,
            vendorType: 'doctor',
          })
      );

      const responses = await Promise.all(requests);

      // Both should succeed
      expect(responses[0].status).toBe(200);
      expect(responses[1].status).toBe(200);
      
      // Should have different order IDs
      expect(responses[0].body.data.orderId).not.toBe(responses[1].body.data.orderId);
    });
  });

  describe('Idempotency', () => {
    it('should prevent duplicate charges', async () => {
      const booking = await Booking.create({
        user: patient._id,
        vendor: doctor._id,
        vendorType: 'doctor',
        serviceType: 'video',
        amount: 500,
        paymentMethod: 'online',
        status: 'pending',
        paymentStatus: 'pending',
      });

      const payment = await Payment.create({
        user: patient._id,
        bookingId: booking._id,
        vendorType: 'doctor',
        amount: 500,
        currency: 'INR',
        razorpayOrderId: 'order_test123',
        razorpayPaymentId: 'pay_test123',
        status: 'captured',
      });

      // Try to process webhook again
      const webhookPayload = {
        event: 'payment.captured',
        payload: {
          payment: {
            entity: {
              id: 'pay_test123',
              order_id: payment.razorpayOrderId,
              amount: 50000,
              method: 'card',
            },
          },
        },
      };

      await request(app).post('/api/payments/webhook').send(webhookPayload);

      // Payment should still be captured (not duplicated)
      const payments = await Payment.find({ bookingId: booking._id });
      expect(payments.length).toBe(1);
      expect(payments[0].status).toBe('captured');
    });
  });

  describe('Refund Flow', () => {
    it('should process refund successfully', async () => {
      const booking = await Booking.create({
        user: patient._id,
        vendor: doctor._id,
        vendorType: 'doctor',
        serviceType: 'video',
        amount: 500,
        paymentMethod: 'online',
        status: 'confirmed',
        paymentStatus: 'paid',
      });

      const payment = await Payment.create({
        user: patient._id,
        bookingId: booking._id,
        vendorType: 'doctor',
        amount: 500,
        currency: 'INR',
        razorpayOrderId: 'order_test123',
        razorpayPaymentId: 'pay_test123',
        status: 'captured',
      });

      const response = await request(app)
        .post('/api/payments/refund')
        .set('Authorization', `Bearer ${patientToken}`)
        .send({
          paymentId: payment._id.toString(),
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
    });
  });

  describe('Payment Failure Handling', () => {
    it('should handle payment failure correctly', async () => {
      const booking = await Booking.create({
        user: patient._id,
        vendor: doctor._id,
        vendorType: 'doctor',
        serviceType: 'video',
        amount: 500,
        paymentMethod: 'online',
        status: 'pending',
        paymentStatus: 'pending',
      });

      const payment = await Payment.create({
        user: patient._id,
        bookingId: booking._id,
        vendorType: 'doctor',
        amount: 500,
        currency: 'INR',
        razorpayOrderId: 'order_test123',
        status: 'pending',
      });

      // Simulate webhook for failed payment
      const webhookPayload = {
        event: 'payment.failed',
        payload: {
          payment: {
            entity: {
              order_id: payment.razorpayOrderId,
              error_description: 'Insufficient funds',
            },
          },
        },
      };

      await request(app).post('/api/payments/webhook').send(webhookPayload);

      const updatedPayment = await Payment.findById(payment._id);
      expect(updatedPayment.status).toBe('failed');
      expect(updatedPayment.failureReason).toBe('Insufficient funds');
    });
  });
});
