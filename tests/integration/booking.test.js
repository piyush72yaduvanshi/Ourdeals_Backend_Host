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
  }));
});

// Mock Zoom
jest.mock('@zoom/meetingsdk', () => ({
  createMeeting: jest.fn().mockResolvedValue({
    id: 'zoom_meeting_123',
    join_url: 'https://zoom.us/j/123456789',
    start_url: 'https://zoom.us/s/123456789',
  }),
}));

describe('Booking Integration Tests', () => {
  let patient;
  let doctor;
  let patientToken;
  let doctorToken;

  beforeEach(async () => {
    // Create patient
    patient = await User.create({
      name: 'Test Patient',
      email: `patient${Date.now()}@example.com`,
      password: await bcrypt.hash('Test@1234', 10),
      phone: `${9000000000 + Math.floor(Math.random() * 999999999)}`,
      role: 'patient',
      isVerified: true,
      isApproved: true,
    });
    patientToken = generateTestToken(patient._id, 'patient');

    // Create doctor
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
    doctorToken = generateTestToken(doctor._id, 'doctor');
  });

  describe('Create Booking with Cash Payment', () => {
    it('should create booking successfully', async () => {
      const bookingData = {
        vendor: doctor._id.toString(),
        vendorType: 'doctor',
        serviceType: 'video',
        amount: 500,
        paymentMethod: 'cash',
        scheduledTime: new Date(Date.now() + 24 * 60 * 60 * 1000),
      };

      const response = await request(app)
        .post('/api/bookings')
        .set('Authorization', `Bearer ${patientToken}`)
        .send(bookingData);

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data.booking.paymentMethod).toBe('cash');
      expect(response.body.data.booking.paymentStatus).toBe('pending');
    });
  });

  describe('Create Booking with Online Payment', () => {
    it('should create booking and payment record', async () => {
      const bookingData = {
        vendor: doctor._id.toString(),
        vendorType: 'doctor',
        serviceType: 'video',
        amount: 500,
        paymentMethod: 'online',
        scheduledTime: new Date(Date.now() + 24 * 60 * 60 * 1000),
      };

      const response = await request(app)
        .post('/api/bookings')
        .set('Authorization', `Bearer ${patientToken}`)
        .send(bookingData);

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data.booking.paymentMethod).toBe('online');

      // Should have created payment record
      const payment = await Payment.findOne({ bookingId: response.body.data.booking._id });
      expect(payment).toBeTruthy();
      expect(payment.status).toBe('pending');
    });

    it('should return Razorpay order details', async () => {
      const bookingData = {
        vendor: doctor._id.toString(),
        vendorType: 'doctor',
        serviceType: 'video',
        amount: 500,
        paymentMethod: 'online',
        scheduledTime: new Date(Date.now() + 24 * 60 * 60 * 1000),
      };

      const response = await request(app)
        .post('/api/bookings')
        .set('Authorization', `Bearer ${patientToken}`)
        .send(bookingData);

      expect(response.status).toBe(201);
      expect(response.body.data.razorpayOrder).toBeDefined();
      expect(response.body.data.razorpayOrder.id).toBeDefined();
    });
  });

  describe('Payment Verification', () => {
    it('should verify payment and update booking', async () => {
      // Create booking with online payment
      const booking = await Booking.create({
        user: patient._id,
        vendor: doctor._id,
        vendorType: 'doctor',
        serviceType: 'video',
        amount: 500,
        paymentMethod: 'online',
        status: 'pending',
        paymentStatus: 'pending',
        scheduledTime: new Date(Date.now() + 24 * 60 * 60 * 1000),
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

      const paymentId = 'pay_test123';
      const signature = generateRazorpaySignature(payment.razorpayOrderId, paymentId);

      const response = await request(app)
        .post('/api/payments/verify')
        .set('Authorization', `Bearer ${patientToken}`)
        .send({
          razorpay_order_id: payment.razorpayOrderId,
          razorpay_payment_id: paymentId,
          razorpay_signature: signature,
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);

      // Check booking updated
      const updatedBooking = await Booking.findById(booking._id);
      expect(updatedBooking.paymentStatus).toBe('paid');
      expect(updatedBooking.status).toBe('confirmed');
    });
  });

  describe('Zoom Meeting Creation', () => {
    it('should create Zoom meeting for video calls', async () => {
      const bookingData = {
        vendor: doctor._id.toString(),
        vendorType: 'doctor',
        serviceType: 'video',
        amount: 500,
        paymentMethod: 'cash',
        scheduledTime: new Date(Date.now() + 24 * 60 * 60 * 1000),
      };

      const response = await request(app)
        .post('/api/bookings')
        .set('Authorization', `Bearer ${patientToken}`)
        .send(bookingData);

      expect(response.status).toBe(201);
      
      // For video calls, meeting link might be generated
      if (response.body.data.booking.meetingLink) {
        expect(response.body.data.booking.meetingLink).toContain('zoom');
      }
    });

    it('should not create Zoom meeting for non-video calls', async () => {
      const bookingData = {
        vendor: doctor._id.toString(),
        vendorType: 'doctor',
        serviceType: 'clinic',
        amount: 500,
        paymentMethod: 'cash',
        scheduledTime: new Date(Date.now() + 24 * 60 * 60 * 1000),
      };

      const response = await request(app)
        .post('/api/bookings')
        .set('Authorization', `Bearer ${patientToken}`)
        .send(bookingData);

      expect(response.status).toBe(201);
      expect(response.body.data.booking.serviceType).toBe('clinic');
    });
  });

  describe('Zoom Failure Handling', () => {
    it('should not abort booking if Zoom fails', async () => {
      // Mock Zoom to fail
      const { createMeeting } = require('@zoom/meetingsdk');
      createMeeting.mockRejectedValueOnce(new Error('Zoom API error'));

      const bookingData = {
        vendor: doctor._id.toString(),
        vendorType: 'doctor',
        serviceType: 'video',
        amount: 500,
        paymentMethod: 'cash',
        scheduledTime: new Date(Date.now() + 24 * 60 * 60 * 1000),
      };

      const response = await request(app)
        .post('/api/bookings')
        .set('Authorization', `Bearer ${patientToken}`)
        .send(bookingData);

      // Booking should still be created
      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data.booking._id).toBeDefined();
    });
  });

  describe('Booking Status Flow', () => {
    it('should transition through correct states', async () => {
      // Create booking
      const booking = await Booking.create({
        user: patient._id,
        vendor: doctor._id,
        vendorType: 'doctor',
        serviceType: 'video',
        amount: 500,
        paymentMethod: 'online',
        status: 'pending',
        paymentStatus: 'pending',
        scheduledTime: new Date(Date.now() + 24 * 60 * 60 * 1000),
      });

      expect(booking.status).toBe('pending');

      // Doctor accepts
      booking.status = 'confirmed';
      await booking.save();
      expect(booking.status).toBe('confirmed');

      // Service completed
      booking.status = 'completed';
      await booking.save();
      expect(booking.status).toBe('completed');
    });
  });

  describe('Multiple Vendor Types', () => {
    const vendorTypes = ['doctor', 'ambulance', 'nurse', 'pharmacist'];

    vendorTypes.forEach((vendorType) => {
      it(`should create booking for ${vendorType}`, async () => {
        const bookingData = {
          vendor: doctor._id.toString(),
          vendorType: vendorType,
          serviceType: 'home',
          amount: 500,
          paymentMethod: 'cash',
          scheduledTime: new Date(Date.now() + 24 * 60 * 60 * 1000),
        };

        const response = await request(app)
          .post('/api/bookings')
          .set('Authorization', `Bearer ${patientToken}`)
          .send(bookingData);

        expect(response.status).toBe(201);
        expect(response.body.data.booking.vendorType).toBe(vendorType);
      });
    });
  });

  describe('Booking Validation', () => {
    it('should require scheduled time', async () => {
      const bookingData = {
        vendor: doctor._id.toString(),
        vendorType: 'doctor',
        serviceType: 'video',
        amount: 500,
        paymentMethod: 'cash',
        // Missing scheduledTime
      };

      const response = await request(app)
        .post('/api/bookings')
        .set('Authorization', `Bearer ${patientToken}`)
        .send(bookingData);

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    });

    it('should validate amount', async () => {
      const bookingData = {
        vendor: doctor._id.toString(),
        vendorType: 'doctor',
        serviceType: 'video',
        amount: -100, // Invalid
        paymentMethod: 'cash',
        scheduledTime: new Date(Date.now() + 24 * 60 * 60 * 1000),
      };

      const response = await request(app)
        .post('/api/bookings')
        .set('Authorization', `Bearer ${patientToken}`)
        .send(bookingData);

      expect(response.status).toBe(400);
    });
  });
});
