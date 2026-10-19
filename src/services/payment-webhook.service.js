import mongoose from 'mongoose';
import { Payment } from '../models/Payment.model.js';
import { Booking } from '../models/Booking.model.js';
import { notificationService } from './notification.service.js';
import { logger } from '../utils/logger.util.js';
import { sanitizeForLog } from '../utils/sanitize.util.js';

class PaymentWebhookService {
  /**
   * Handle payment.captured webhook event
   * @param {Object} paymentEntity - Razorpay payment entity from webhook
   */
  async handlePaymentCaptured(paymentEntity) {
    const session = await mongoose.startSession();
    session.startTransaction();
    try {
      const { id: razorpayPaymentId, order_id: razorpayOrderId, amount, method } = paymentEntity;
      
      // Find Payment record
      const payment = await Payment.findOne({ razorpayOrderId }).session(session);
      if (!payment) {
        logger.warn('Webhook: Payment record not found for order', sanitizeForLog({ razorpayOrderId }));
        await session.abortTransaction();
        return;
      }
      
      // Idempotency: skip if already captured
      if (payment.status === 'captured') {
        logger.info('Webhook: Payment already captured, skipping', sanitizeForLog({ razorpayOrderId }));
        await session.abortTransaction();
        return;
      }
      
      // Update Payment
      payment.razorpayPaymentId = razorpayPaymentId;
      payment.status = 'captured';
      payment.paymentMethod = method;
      await payment.save({ session });
      
      // Update Booking
      const booking = await Booking.findById(payment.bookingId).session(session);
      if (booking && booking.paymentStatus !== 'paid') {
        booking.paymentStatus = 'paid';
        booking.status = 'confirmed';
        booking.razorpayPaymentId = razorpayPaymentId;
        await booking.save({ session });
      }
      
      await session.commitTransaction();
      
      // Send notification
      try {
        await notificationService.send({
          recipient: payment.user,
          type: 'payment',
          title: 'Payment Confirmed',
          message: `Payment of ₹${(amount / 100).toFixed(2)} confirmed successfully.`,
          data: { razorpayOrderId, razorpayPaymentId },
          sendPush: true,
        });
      } catch (notifErr) {
        logger.error('Webhook: Notification failed', sanitizeForLog({ error: notifErr.message }));
      }
      
      logger.info('Webhook: Payment captured handled', sanitizeForLog({ razorpayOrderId, razorpayPaymentId }));
    } catch (error) {
      await session.abortTransaction();
      logger.error('Webhook: handlePaymentCaptured failed', sanitizeForLog({ error: error.message }));
      throw error;
    } finally {
      session.endSession();
    }
  }
  
  /**
   * Handle payment.failed webhook event
   */
  async handlePaymentFailed(paymentEntity) {
    try {
      const { order_id: razorpayOrderId, error_description } = paymentEntity;
      
      const payment = await Payment.findOneAndUpdate(
        { razorpayOrderId },
        { status: 'failed', failureReason: error_description || 'Payment failed' },
        { new: true }
      );
      
      if (!payment) {
        logger.warn('Webhook: Payment record not found for failed event', sanitizeForLog({ razorpayOrderId }));
        return;
      }
      
      try {
        await notificationService.send({
          recipient: payment.user,
          type: 'payment',
          title: 'Payment Failed',
          message: 'Your payment could not be processed. Please try again.',
          data: { razorpayOrderId },
          sendPush: true,
        });
      } catch (notifErr) {
        logger.error('Webhook: Notification failed for payment failure', sanitizeForLog({ error: notifErr.message }));
      }
      
      logger.info('Webhook: Payment failed handled', sanitizeForLog({ razorpayOrderId }));
    } catch (error) {
      logger.error('Webhook: handlePaymentFailed failed', sanitizeForLog({ error: error.message }));
      throw error;
    }
  }
  
  /**
   * Handle refund.created / refund.processed webhook event
   */
  async handleRefundProcessed(refundEntity) {
    try {
      const { id: refundId, payment_id: razorpayPaymentId, amount, status } = refundEntity;
      
      const payment = await Payment.findOneAndUpdate(
        { razorpayPaymentId },
        { refundId, refundAmount: amount / 100, refundStatus: status, status: 'refunded' },
        { new: true }
      );
      
      if (!payment) {
        logger.warn('Webhook: Payment record not found for refund', sanitizeForLog({ razorpayPaymentId }));
        return;
      }
      
      try {
        await notificationService.send({
          recipient: payment.user,
          type: 'payment',
          title: 'Refund Processed',
          message: `Refund of ₹${(amount / 100).toFixed(2)} has been initiated. It will reflect in 5-7 business days.`,
          data: { refundId, razorpayPaymentId },
          sendPush: true,
        });
      } catch (notifErr) {
        logger.error('Webhook: Notification failed for refund', sanitizeForLog({ error: notifErr.message }));
      }
      
      logger.info('Webhook: Refund processed handled', sanitizeForLog({ refundId, razorpayPaymentId }));
    } catch (error) {
      logger.error('Webhook: handleRefundProcessed failed', sanitizeForLog({ error: error.message }));
      throw error;
    }
  }
}

export const webhookService = new PaymentWebhookService();
