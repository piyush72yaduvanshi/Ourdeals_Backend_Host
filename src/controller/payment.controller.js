import { paymentService } from '../services/payment.service.js';
import { razorpayService } from '../services/razorpay.service.js';
import { webhookService } from '../services/payment-webhook.service.js';
import { Payment } from '../models/Payment.model.js';
import { Booking } from '../models/Booking.model.js';
import { notificationService } from '../services/notification.service.js';
import { logger } from '../utils/logger.util.js';
import { successResponse, errorResponse } from '../utils/response.util.js';
import { sanitizeForLog } from '../utils/sanitize.util.js';
import crypto from 'crypto';

/**
 * Create Order - With Razorpay integration
 * POST /api/v1/payments/create-order
 * Supports all 8 vendor types
 */
export const createOrder = async (req, res) => {
  try {
    const { bookingId, vendorType } = req.body;

    if (!bookingId) {
      return res.status(400).json(errorResponse('Booking ID is required'));
    }

    // vendorType is optional, defaults to 'doctor' for backward compatibility
    const orderDetails = await paymentService.createOrder(bookingId, vendorType);

    res.status(200).json(successResponse('Order created successfully', orderDetails));
  } catch (error) {
    logger.error('Create order endpoint failed', { error: error.message });
    res.status(400).json(errorResponse(error.message));
  }
};

/**
 * Verify Payment - With Razorpay signature verification
 * POST /api/v1/payments/verify
 * Confirms the booking/order and captures payment
 */
export const verifyPayment = async (req, res) => {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, bookingId, vendorType } = req.body;

    if (!bookingId || !razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return res.status(400).json(errorResponse('All payment fields are required'));
    }

    const record = await paymentService.verifyPayment({
      bookingId,
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      vendorType,
    });

    res.status(200).json(successResponse('Payment verified successfully', {
      bookingId: record._id,
      paymentStatus: record.paymentStatus,
      status: record.status || record.orderStatus,
      amount: record.amount || record.totalAmount || record.price,
    }));
  } catch (error) {
    logger.error('Verify payment endpoint failed', { error: error.message });
    res.status(400).json(errorResponse(error.message));
  }
};

/**
 * Handle Razorpay Webhook
 * POST /api/v1/payments/webhook
 * NO AUTH - Razorpay webhook signature verification only
 */
export const handleWebhook = async (req, res) => {
  try {
    // Verify webhook signature
    const webhookSignature = req.headers['x-razorpay-signature'];
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;

    if (!webhookSecret) {
      logger.error('RAZORPAY_WEBHOOK_SECRET not configured');
      return res.status(500).json(errorResponse('Webhook not configured'));
    }

    if (!webhookSignature) {
      logger.error('Webhook signature missing');
      return res.status(400).json(errorResponse('Invalid webhook request'));
    }

    // Compute HMAC-SHA256 signature
    const rawBody = req.rawBody;
    if (!rawBody) {
      logger.error('Raw body not available for webhook verification');
      return res.status(400).json(errorResponse('Invalid request body'));
    }

    const expectedSignature = crypto
      .createHmac('sha256', webhookSecret)
      .update(rawBody)
      .digest('hex');

    // Use timing-safe comparison
    const expectedBuffer = Buffer.from(expectedSignature, 'hex');
    const receivedBuffer = Buffer.from(webhookSignature, 'hex');
    
    if (expectedBuffer.length !== receivedBuffer.length || !crypto.timingSafeEqual(expectedBuffer, receivedBuffer)) {
      logger.error('Webhook signature verification failed', sanitizeForLog({
        expected: expectedSignature.substring(0, 10) + '...',
        received: webhookSignature.substring(0, 10) + '...',
      }));
      return res.status(400).json(errorResponse('Invalid signature'));
    }

    // Parse webhook event
    const event = req.body;
    const eventType = event.event;

    logger.info('Webhook received', sanitizeForLog({
      eventType,
      paymentId: event.payload?.payment?.entity?.id,
    }));

    // Handle different event types using webhookService
    switch (eventType) {
      case 'payment.captured':
        await webhookService.handlePaymentCaptured(event.payload.payment.entity);
        break;

      case 'payment.failed':
        await webhookService.handlePaymentFailed(event.payload.payment.entity);
        break;

      case 'refund.created':
      case 'refund.processed':
        await webhookService.handleRefundProcessed(event.payload.refund.entity);
        break;

      default:
        logger.info('Unhandled webhook event type', sanitizeForLog({ eventType }));
    }

    // Razorpay requires 2xx response for successful webhook delivery
    res.status(200).json({ received: true });
  } catch (error) {
    logger.error('Webhook processing failed', sanitizeForLog({ error: error.message }));
    // Still return 200 to prevent Razorpay retries for non-retryable errors
    res.status(200).json({ received: true, error: error.message });
  }
};

/**
 * Process Refund (Admin only)
 * POST /api/v1/payments/:id/refund
 */
export const processRefund = async (req, res) => {
  try {
    const { id: paymentId } = req.params;
    const { amount, reason } = req.body;

    if (!paymentId || !reason) {
      return res.status(400).json(errorResponse('Payment ID and reason are required'));
    }

    // Fetch Payment record
    const payment = await Payment.findById(paymentId);

    if (!payment) {
      return res.status(404).json(errorResponse('Payment not found'));
    }

    if (payment.status !== 'captured') {
      return res.status(400).json(errorResponse('Only captured payments can be refunded'));
    }

    if (payment.refundStatus === 'processed') {
      return res.status(400).json(errorResponse('Payment already refunded'));
    }

    // Initiate Razorpay refund
    const refundAmount = amount || payment.amount; // Full refund if amount not specified
    const refund = await razorpayService.refundPayment(
      payment.razorpayPaymentId,
      refundAmount,
      { reason }
    );

    // Update Payment record
    payment.refundId = refund.id;
    payment.refundAmount = refundAmount;
    payment.refundStatus = 'processing';
    await payment.save();

    // Update Booking/StoreOrder status
    const vendorType = payment.vendorType;
    if (vendorType === 'storeCommerce') {
      const { StoreOrder } = await import('../models/StoreOrder.model.js');
      const order = await StoreOrder.findById(payment.vendorId);
      if (order) {
        order.paymentStatus = 'refunded';
        await order.save();
      }
    } else {
      const booking = await Booking.findById(payment.vendorId);
      if (booking) {
        booking.paymentStatus = 'refunded';
        await booking.save();
      }
    }

    // Send notification
    await notificationService.send({
      recipient: payment.user,
      type: 'payment',
      title: 'Refund Initiated',
      message: `A refund of ₹${refundAmount} has been initiated. It will be processed within 5-7 business days.`,
      data: { paymentId, refundId: refund.id, refundAmount, reason },
      sendPush: true,
    });

    logger.info('Refund initiated', sanitizeForLog({ paymentId, refundId: refund.id, refundAmount }));

    res.status(200).json(successResponse('Refund initiated successfully', {
      paymentId,
      refundId: refund.id,
      refundAmount,
      refundStatus: 'processing',
    }));
  } catch (error) {
    logger.error('Process refund failed', { error: error.message });
    res.status(400).json(errorResponse(error.message));
  }
};

/**
 * Get Payment by Booking
 * GET /api/v1/payments/booking/:bookingId
 * Accessible to patient, provider (booking owner), and admin
 */
export const getPaymentByBooking = async (req, res) => {
  try {
    const { bookingId } = req.params;
    const userId = req.user.userId;
    const userRole = req.user.role;

    // Find payment by vendorId (bookingId)
    const payment = await Payment.findOne({ vendorId: bookingId })
      .populate('user', 'firstName lastName email phone')
      .lean();

    if (!payment) {
      return res.status(404).json(errorResponse('Payment not found'));
    }

    // Authorization check: only patient, provider, or admin can view
    let isAuthorized = false;

    if (userRole === 'admin') {
      isAuthorized = true;
    } else if (payment.user._id.toString() === userId) {
      // User is the payment creator
      isAuthorized = true;
    } else {
      // Check if user is the provider for this booking
      const vendorType = payment.vendorType;
      if (vendorType === 'storeCommerce') {
        // For store orders, only user and admin can view
        isAuthorized = false;
      } else {
        const booking = await Booking.findById(bookingId).select('provider');
        if (booking && booking.provider && booking.provider.toString() === userId) {
          isAuthorized = true;
        }
      }
    }

    if (!isAuthorized) {
      return res.status(403).json(errorResponse('Not authorized to view this payment'));
    }

    res.status(200).json(successResponse('Payment details retrieved', payment));
  } catch (error) {
    logger.error('Get payment by booking failed', { error: error.message });
    res.status(400).json(errorResponse(error.message));
  }
};

/**
 * Setup vendor bank details for payouts
 * POST /api/v1/payments/vendor/bank-details
 */
export const setupVendorBankDetails = async (req, res) => {
  try {
    const vendorId = req.user.userId;
    const { accountHolderName, accountNumber, ifsc } = req.body;

    if (!accountHolderName || !accountNumber || !ifsc) {
      return res.status(400).json(errorResponse('All bank details are required'));
    }

    // Validate IFSC format
    const ifscRegex = /^[A-Z]{4}0[A-Z0-9]{6}$/;
    if (!ifscRegex.test(ifsc)) {
      return res.status(400).json(errorResponse('Invalid IFSC code format'));
    }

    const vendor = await paymentService.setupVendorPayout(vendorId, {
      accountHolderName,
      accountNumber,
      ifsc,
    });

    res.status(200).json(successResponse('Bank details saved successfully', {
      vendorId: vendor._id,
      bankDetails: vendor.bankDetails,
    }));
  } catch (error) {
    logger.error('Setup vendor bank details failed', { error: error.message });
    res.status(400).json(errorResponse(error.message));
  }
};

/**
 * Get payment details for a booking
 * GET /api/v1/payments/:id
 */
export const getPaymentDetails = async (req, res) => {
  try {
    const { id } = req.params;

    const paymentDetails = await paymentService.getPaymentDetails(id);

    res.status(200).json(successResponse('Payment details retrieved', paymentDetails));
  } catch (error) {
    logger.error('Get payment details failed', { error: error.message });
    res.status(400).json(errorResponse(error.message));
  }
};

/**
 * Manually trigger payout (admin only)
 * POST /api/v1/payments/release-payout
 */
export const releasePayout = async (req, res) => {
  try {
    const { bookingId } = req.body;

    if (!bookingId) {
      return res.status(400).json(errorResponse('Booking ID is required'));
    }

    const booking = await paymentService.releasePaymentToVendor(bookingId);

    res.status(200).json(successResponse('Payout released successfully', {
      bookingId: booking._id,
      amount: booking.vendorAmount,
      paymentStatus: booking.paymentStatus,
    }));
  } catch (error) {
    logger.error('Release payout failed', { error: error.message });
    res.status(400).json(errorResponse(error.message));
  }
};
