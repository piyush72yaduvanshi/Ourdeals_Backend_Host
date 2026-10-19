import crypto from 'crypto';
import mongoose from 'mongoose';
import { Booking } from '../models/Booking.model.js';
import { User } from '../models/User.model.js';
import { Payment } from '../models/Payment.model.js';
import { razorpayService } from './razorpay.service.js';
import { zoomService } from './zoom.service.js';
import { notificationService } from './notification.service.js';
import { logger } from '../utils/logger.util.js';
import { sanitizeForLog } from '../utils/sanitize.util.js';

class PaymentService {
  constructor() {
    // FIXED: Service-specific commission rates
    this.commissionRates = {
      doctor: 0.15,      // 15%
      nurse: 0.12,       // 12%
      ambulance: 0.10,   // 10%
      pharmacist: 0.08,  // 8%
      bloodbank: 0.05,   // 5%
      pathology: 0.10,   // 10%
    };

    this.minimumCommission = 10; // ₹10 minimum
  }

  /**
   * Calculate commission based on service type
   */
  calculateCommission(amount, serviceType) {
    const rate = this.commissionRates[serviceType] || 0.10;
    const commission = Math.round(amount * rate);
    
    // Ensure minimum commission
    return Math.max(commission, this.minimumCommission);
  }

  /**
   * Create Razorpay Order for booking payment
   * @param {string} bookingId - Booking ID (or StoreOrder ID)
   * @param {string} vendorType - Vendor type (defaults to 'doctor' for backward compat)
   * @returns {Promise<Object>} - { orderId, amount, currency, key }
   */
  async createOrder(bookingId, vendorType = 'doctor') {
    try {
      let record, userId, amount;

      // Fetch StoreOrder or Booking based on vendorType
      if (vendorType === 'storeCommerce') {
        const { StoreOrder } = await import('../models/StoreOrder.model.js');
        record = await StoreOrder.findById(bookingId).populate('user');
        
        if (!record) {
          throw new Error('Store order not found');
        }

        if (!record.user) {
          throw new Error('Store order has no associated user');
        }

        if (record.paymentStatus === 'paid') {
          throw new Error('Order already paid');
        }

        userId = record.user._id;
        amount = record.totalAmount;

        if (!amount || amount <= 0) {
          throw new Error('Invalid order amount - cannot create payment order');
        }
      } else {
        // Default: Booking for doctor/nurse/ambulance/pathology/physiotherapy
        const booking = await Booking.findById(bookingId)
          .populate('patient provider');

        if (!booking) {
          throw new Error('Booking not found');
        }

        if (booking.paymentStatus === 'paid') {
          throw new Error('Booking already paid');
        }

        // Validate price
        if (!booking.price || booking.price <= 0) {
          throw new Error('Invalid booking price - cannot create payment order');
        }

        // Calculate commission based on service type
        const commission = this.calculateCommission(booking.price, booking.serviceType);
        const vendorAmount = booking.price - commission;

        // FIXED: Validate vendor amount is non-negative
        if (vendorAmount < 0) {
          throw new Error(`Invalid commission calculation - vendor amount cannot be negative (price: ${booking.price}, commission: ${commission})`);
        }

        // Update booking with commission details
        booking.commission = commission;
        booking.vendorAmount = vendorAmount;

        record = booking;
        userId = booking.patient._id;
        amount = booking.price;
      }

      // Create Razorpay order
      const razorpayOrder = await razorpayService.createOrder({
        amount: amount, // Amount in rupees (razorpayService handles paise conversion)
        currency: 'INR',
        receipt: bookingId.toString(),
        notes: {
          bookingId: bookingId.toString(),
          vendorType: vendorType,
          userId: userId.toString(),
        },
      });

      // Create Payment record
      const payment = await Payment.create({
        razorpayOrderId: razorpayOrder.id,
        vendorType: vendorType,
        vendorId: bookingId,
        bookingId: bookingId,
        amount: amount,
        currency: 'INR',
        status: 'created',
        user: userId,
        metadata: {
          vendorType: vendorType,
          recordType: vendorType === 'storeCommerce' ? 'StoreOrder' : 'Booking',
        },
      });

      // Update record with Razorpay order ID
      if (vendorType === 'storeCommerce') {
        record.razorpayOrderId = razorpayOrder.id;
        record.paymentStatus = 'pending';
      } else {
        record.razorpayOrderId = razorpayOrder.id;
        record.paymentStatus = 'pending';
        record.amount = amount;
      }
      await record.save();

      logger.info('Razorpay order created', sanitizeForLog({
        bookingId,
        vendorType,
        orderId: razorpayOrder.id,
        amount,
      }));

      return {
        orderId: razorpayOrder.id,
        amount: amount,
        currency: 'INR',
        key: process.env.RAZORPAY_KEY_ID,
        bookingId,
      };
    } catch (error) {
      logger.error('Create order failed', sanitizeForLog({ 
        error: error.message, 
        bookingId,
        vendorType 
      }));
      throw error;
    }
  }

  /**
   * Verify Payment and confirm booking
   * @param {Object} paymentData - { razorpay_order_id, razorpay_payment_id, razorpay_signature, bookingId, vendorType }
   * @returns {Promise<Object>} - Updated booking
   */
  async verifyPayment(paymentData) {
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
      const { razorpay_order_id, razorpay_payment_id, razorpay_signature, bookingId, vendorType = 'doctor' } = paymentData;

      // Verify signature using razorpayService
      const isValidSignature = razorpayService.verifySignature({
        orderId: razorpay_order_id,
        paymentId: razorpay_payment_id,
        signature: razorpay_signature,
      });

      if (!isValidSignature) {
        logger.error('Invalid payment signature', sanitizeForLog({
          bookingId,
          orderId: razorpay_order_id,
        }));
        throw new Error('Payment signature verification failed - payment is invalid');
      }

      let record, userId;

      // Fetch StoreOrder or Booking based on vendorType
      if (vendorType === 'storeCommerce') {
        const { StoreOrder } = await import('../models/StoreOrder.model.js');
        record = await StoreOrder.findById(bookingId).populate('user').session(session);

        if (!record) {
          await session.abortTransaction();
          throw new Error('Store order not found');
        }

        // Verify order ID matches
        if (record.razorpayOrderId && record.razorpayOrderId !== razorpay_order_id) {
          await session.abortTransaction();
          logger.error('Order ID mismatch', sanitizeForLog({
            bookingId,
            expectedOrderId: record.razorpayOrderId,
            receivedOrderId: razorpay_order_id,
          }));
          throw new Error('Payment order ID does not match store order');
        }

        userId = record.user._id;

        // Check if already paid (idempotency)
        if (record.paymentStatus === 'paid') {
          await session.commitTransaction();
          return {
            bookingId,
            paymentStatus: 'paid',
            status: record.orderStatus,
            message: 'Payment already verified',
          };
        }
      } else {
        // Default: Booking for doctor/nurse/ambulance/pathology/physiotherapy
        const booking = await Booking.findById(bookingId)
          .populate('patient provider')
          .session(session);

        if (!booking) {
          await session.abortTransaction();
          throw new Error('Booking not found');
        }

        // Verify order ID matches
        if (booking.razorpayOrderId !== razorpay_order_id) {
          await session.abortTransaction();
          logger.error('Order ID mismatch', sanitizeForLog({
            bookingId,
            expectedOrderId: booking.razorpayOrderId,
            receivedOrderId: razorpay_order_id,
          }));
          throw new Error('Payment order ID does not match booking');
        }

        // Check if already paid (idempotency)
        if (booking.paymentStatus === 'paid' && booking.razorpayPaymentId) {
          await session.commitTransaction();
          return {
            bookingId,
            paymentStatus: 'paid',
            status: booking.status,
            message: 'Payment already verified',
          };
        }

        record = booking;
        userId = booking.patient._id;
      }

      // Capture payment
      const capturedPayment = await razorpayService.capturePayment(
        razorpay_payment_id,
        record.totalAmount || record.price || record.amount,
        'INR'
      );

      // Get payment method from Razorpay
      let paymentMethod = 'online';
      try {
        const paymentDetails = await razorpayService.getPaymentDetails(razorpay_payment_id);
        paymentMethod = paymentDetails.method || 'online';
      } catch (err) {
        logger.warn('Could not fetch payment method', sanitizeForLog({
          paymentId: razorpay_payment_id,
          error: err.message,
        }));
      }

      // Update record status
      if (vendorType === 'storeCommerce') {
        // Update StoreOrder
        record.paymentStatus = 'paid';
        record.orderStatus = 'confirmed';
        record.paymentMethod = 'online';
      } else {
        // Update Booking
        record.paymentStatus = 'paid';
        record.status = 'confirmed';
        record.paymentMethod = paymentMethod;
        record.razorpayPaymentId = razorpay_payment_id;
        record.razorpaySignature = razorpay_signature;
      }

      // Update Payment record
      await Payment.findOneAndUpdate(
        { razorpayOrderId: razorpay_order_id },
        {
          razorpayPaymentId: razorpay_payment_id,
          razorpaySignature: razorpay_signature,
          status: 'captured',
          paymentMethod: paymentMethod,
        },
        { session }
      );

      // Save record with all updates
      await record.save({ session });

      // Commit transaction only after all operations succeed
      await session.commitTransaction();

      // Create Zoom meeting for video consultations AFTER transaction commits
      // This ensures payment is confirmed even if Zoom creation fails
      let meetingCreated = false;
      const isVideoCall = vendorType !== 'storeCommerce' && 
                         record.serviceType === 'doctor' && 
                         record.consultationType && 
                         ['video-call', 'VIDEO_CALL'].includes(String(record.consultationType));
      
      if (isVideoCall) {
        try {
          const doctorName = record.provider ? `${record.provider.firstName || ''} ${record.provider.lastName || ''}`.trim() : 'Doctor';
          const meeting = await zoomService.createMeeting({
            topic: `Consultation with Dr. ${doctorName}`,
            startTime: record.scheduledTime,
            duration: record.duration || 30,
            agenda: record.notes || 'Medical consultation',
          });

          // Set generic fields
          record.meetingLink = meeting.join_url || meeting.meetingLink;
          record.meetingId = String(meeting.id || meeting.meetingId);
          record.meetingPassword = meeting.password || meeting.meetingPassword || '';
          record.hostLink = meeting.start_url || meeting.hostLink;

          // Set zoom-specific fields for video.controller.js compatibility
          record.zoomMeetingId = record.meetingId;
          record.zoomMeetingPassword = record.meetingPassword;
          record.zoomJoinUrl = record.meetingLink;
          record.zoomHostStartUrl = record.hostLink;

          // Save meeting details (outside transaction)
          await record.save();
          meetingCreated = true;

          logger.info('Zoom meeting created after transaction commit', sanitizeForLog({
            bookingId,
            meetingId: record.meetingId,
          }));
        } catch (zoomError) {
          // Log error but don't fail the payment - meeting can be created manually later
          logger.error('Zoom creation failed after payment confirmation - booking confirmed without meeting link', sanitizeForLog({
            bookingId,
            error: zoomError.message,
          }));
          
          // Send notification to admin about failed Zoom creation
          try {
            await notificationService.send({
              recipient: record.provider._id,
              type: 'meeting_creation_failed',
              title: 'Video Meeting Link Creation Failed',
              message: 'A video consultation booking was confirmed but the meeting link could not be created automatically. Please create and share the link manually.',
              data: {
                bookingId: record._id,
                error: zoomError.message,
              },
              sendPush: true,
            });
          } catch (notifError) {
            logger.error('Failed to send Zoom creation failure notification', sanitizeForLog({
              error: notifError.message,
            }));
          }
        }
      }

      // Send notifications (after transaction commits)
      try {
        if (vendorType === 'storeCommerce') {
          await notificationService.send({
            recipient: userId,
            type: 'payment',
            title: 'Order Confirmed',
            message: 'Your payment has been confirmed. Your order is being processed.',
            data: {
              orderId: bookingId,
              paymentId: razorpay_payment_id,
            },
            sendPush: true,
          });
        } else {
          await notificationService.sendBookingAccepted(
            record.patient._id,
            record.provider._id,
            { id: record._id }
          );

          if (meetingCreated) {
            await notificationService.send({
              recipient: record.patient._id,
              type: 'meeting_created',
              title: 'Video Consultation Link Ready',
              message: 'Your video consultation link has been created. You will receive a reminder before the meeting.',
              data: {
                bookingId: record._id,
                meetingLink: record.meetingLink,
              },
              sendPush: true,
            });
          }
        }
      } catch (notificationError) {
        logger.error('Notification failed after payment', sanitizeForLog({
          error: notificationError.message,
          bookingId,
        }));
        // Don't fail - notifications are not critical
      }

      logger.info('Payment verified and record confirmed', sanitizeForLog({
        bookingId,
        vendorType,
        paymentId: razorpay_payment_id,
        paymentMethod,
        meetingCreated,
      }));

      return record;

    } catch (error) {
      await session.abortTransaction();
      logger.error('Verify payment failed', sanitizeForLog({ 
        error: error.message, 
        bookingId: paymentData.bookingId 
      }));
      throw error;
    } finally {
      session.endSession();
    }
  }

  /**
   * Setup vendor bank details for payouts
   * RAZORPAY PAYOUT - COMMENTED OUT FOR NOW
   */
  async setupVendorPayout(vendorId, bankDetails) {
    try {
      const { accountHolderName, accountNumber, ifsc } = bankDetails;

      // Validate IFSC format
      const ifscRegex = /^[A-Z]{4}0[A-Z0-9]{6}$/;
      if (!ifscRegex.test(ifsc)) {
        throw new Error('Invalid IFSC code format');
      }

      const vendor = await User.findById(vendorId);
      if (!vendor) {
        throw new Error('Vendor not found');
      }

      // RAZORPAY CONTACT/FUND ACCOUNT CREATION - COMMENTED OUT
      // const contact = await this.razorpay.contacts.create({
      //   name: accountHolderName,
      //   email: vendor.email,
      //   contact: vendor.phone,
      //   type: 'vendor',
      //   reference_id: vendorId.toString(),
      // });

      // const fundAccount = await this.razorpay.fundAccount.create({
      //   contact_id: contact.id,
      //   account_type: 'bank_account',
      //   bank_account: {
      //     name: accountHolderName,
      //     ifsc: ifsc,
      //     account_number: accountNumber,
      //   },
      // });

      // Update vendor details (without Razorpay IDs for now)
      // vendor.razorpayContactId = contact.id;
      // vendor.razorpayFundAccountId = fundAccount.id;
      vendor.bankDetails = {
        accountHolderName,
        accountNumber,
        ifsc,
        verifiedAt: new Date(),
      };
      await vendor.save();

      logger.info('Vendor bank details saved (simplified)', sanitizeForLog({
        vendorId,
      }));

      return vendor;
    } catch (error) {
      logger.error('Setup vendor payout failed', sanitizeForLog({ 
        error: error.message, 
        vendorId 
      }));
      throw error;
    }
  }

  /**
   * Release payment to vendor after service completion
   * RAZORPAY PAYOUT - COMMENTED OUT FOR NOW
   */
  async releasePaymentToVendor(bookingId) {
    try {
      const booking = await Booking.findById(bookingId).populate('provider');

      if (!booking) {
        throw new Error('Booking not found');
      }

      if (booking.paymentStatus === 'released') {
        throw new Error('Payment already released to vendor');
      }

      if (booking.paymentStatus !== 'paid') {
        throw new Error('Payment not received yet');
      }

      if (booking.status !== 'completed') {
        throw new Error('Service not completed yet');
      }

      const vendor = booking.provider;

      // RAZORPAY PAYOUT - COMMENTED OUT
      // if (!vendor.razorpayFundAccountId) {
      //   throw new Error('Vendor bank details not configured');
      // }

      // const payout = await this.razorpay.payouts.create({
      //   account_number: process.env.RAZORPAY_ACCOUNT_NUMBER,
      //   fund_account_id: vendor.razorpayFundAccountId,
      //   amount: Math.round(booking.vendorAmount * 100),
      //   currency: 'INR',
      //   mode: 'IMPS',
      //   purpose: 'payout',
      //   queue_if_low_balance: true,
      //   reference_id: `booking_${bookingId}`,
      //   narration: `Payment for booking ${bookingId}`,
      // });

      // Update booking (without Razorpay payout for now)
      booking.paymentStatus = 'released';
      // booking.razorpayPayoutId = payout.id;
      booking.payoutReleasedAt = new Date();
      await booking.save();

      logger.info('Payment marked as released (simplified)', sanitizeForLog({
        bookingId,
        vendorId: vendor._id,
        amount: booking.vendorAmount,
      }));

      return booking;
    } catch (error) {
      logger.error('Release payment failed', sanitizeForLog({ 
        error: error.message, 
        bookingId 
      }));
      throw error;
    }
  }

  /**
   * Get payment details for a booking
   */
  async getPaymentDetails(bookingId) {
    try {
      const booking = await Booking.findById(bookingId)
        .populate('patient provider');

      if (!booking) {
        throw new Error('Booking not found');
      }

      const paymentDetails = {
        bookingId: booking._id,
        amount: booking.amount,
        commission: booking.commission,
        vendorAmount: booking.vendorAmount,
        paymentStatus: booking.paymentStatus,
        paymentMethod: booking.paymentMethod,
        // razorpayOrderId: booking.razorpayOrderId,
        // razorpayPaymentId: booking.razorpayPaymentId,
        // razorpayPayoutId: booking.razorpayPayoutId,
        payoutReleasedAt: booking.payoutReleasedAt,
      };

      return paymentDetails;
    } catch (error) {
      logger.error('Get payment details failed', sanitizeForLog({ 
        error: error.message, 
        bookingId 
      }));
      throw error;
    }
  }
}

export const paymentService = new PaymentService();
