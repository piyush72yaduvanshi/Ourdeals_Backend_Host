import Razorpay from 'razorpay';
import crypto from 'crypto';
import { Payment } from '../models/Payment.model.js';
import { logger } from '../utils/logger.util.js';
import { sanitizeForLog } from '../utils/sanitize.util.js';

class RazorpayService {
  constructor() {
    const keyId = process.env.RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;

    // Check if credentials are configured and not placeholder values
    const hasValidCredentials = keyId && 
                                keySecret && 
                                !keyId.includes('xxxxxxxxxxxx') && 
                                !keySecret.includes('your_razorpay');

    if (!hasValidCredentials) {
      logger.warn('Razorpay credentials not configured - payment features will not work', sanitizeForLog({
        hasKeyId: !!keyId,
        hasKeySecret: !!keySecret,
        isPlaceholder: keyId?.includes('xxxxxxxxxxxx') || keySecret?.includes('your_razorpay'),
      }));
      
      // Set razorpay to null to prevent usage
      this.razorpay = null;
      this.isConfigured = false;
      return;
    }

    // Validate key format (basic check)
    if (!keyId.startsWith('rzp_test_') && !keyId.startsWith('rzp_live_')) {
      logger.warn('Razorpay key ID format may be invalid', sanitizeForLog({ keyId: keyId.substring(0, 8) + '...' }));
    }

    try {
      this.razorpay = new Razorpay({
        key_id: keyId,
        key_secret: keySecret,
      });

      this.isConfigured = true;

      logger.info('Razorpay service initialized successfully', sanitizeForLog({
        mode: keyId.startsWith('rzp_test_') ? 'test' : 'live',
      }));
    } catch (error) {
      logger.error('Failed to initialize Razorpay instance', sanitizeForLog({ error: error.message }));
      this.razorpay = null;
      this.isConfigured = false;
    }
  }

  /**
   * Check if Razorpay is configured
   * @throws {Error} if not configured
   */
  _ensureConfigured() {
    if (!this.isConfigured || !this.razorpay) {
      throw new Error('Razorpay is not configured - please add valid RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET to .env file');
    }
  }

  /**
   * Create Razorpay order
   * @param {Object} orderData - { amount, currency, receipt, notes }
   * @returns {Promise<Object>} - { id, amount, currency }
   */
  async createOrder({ amount, currency = 'INR', receipt, notes = {} }) {
    this._ensureConfigured();
    
    try {
      if (!amount || amount <= 0) {
        throw new Error('Invalid amount - must be greater than 0');
      }

      const orderData = {
        amount: Math.round(amount * 100), // Convert to paise
        currency: currency.toUpperCase(),
        receipt: receipt || `rcpt_${Date.now()}`,
        notes: notes || {},
      };

      const order = await this.razorpay.orders.create(orderData);

      logger.info('Razorpay order created', sanitizeForLog({
        orderId: order.id,
        amount: order.amount,
        currency: order.currency,
        receipt: order.receipt,
      }));

      return {
        id: order.id,
        amount: order.amount / 100, // Convert back to rupees
        currency: order.currency,
        receipt: order.receipt,
      };
    } catch (error) {
      logger.error('Failed to create Razorpay order', sanitizeForLog({
        error: error.message,
        amount,
        receipt,
      }));
      throw new Error(`Razorpay order creation failed: ${error.message}`);
    }
  }

  /**
   * Verify Razorpay payment signature
   * @param {Object} params - { orderId, paymentId, signature }
   * @returns {boolean} - true if signature is valid
   */
  verifySignature({ orderId, paymentId, signature }) {
    this._ensureConfigured();
    
    try {
      if (!orderId || !paymentId || !signature) {
        logger.error('Missing required fields for signature verification', sanitizeForLog({
          hasOrderId: !!orderId,
          hasPaymentId: !!paymentId,
          hasSignature: !!signature,
        }));
        return false;
      }

      const keySecret = process.env.RAZORPAY_KEY_SECRET;
      const message = `${orderId}|${paymentId}`;
      
      const generatedSignature = crypto
        .createHmac('sha256', keySecret)
        .update(message)
        .digest('hex');

      const isValid = generatedSignature === signature;

      if (isValid) {
        logger.info('Payment signature verified successfully', sanitizeForLog({
          orderId,
          paymentId,
        }));
      } else {
        logger.warn('Payment signature verification failed', sanitizeForLog({
          orderId,
          paymentId,
        }));
      }

      return isValid;
    } catch (error) {
      logger.error('Signature verification error', sanitizeForLog({
        error: error.message,
        orderId,
        paymentId,
      }));
      return false;
    }
  }

  /**
   * Capture payment after authorization
   * @param {string} paymentId - Razorpay payment ID
   * @param {number} amount - Amount to capture in rupees
   * @param {string} currency - Currency (default: INR)
   * @returns {Promise<Object>} - Captured payment details
   */
  async capturePayment(paymentId, amount, currency = 'INR') {
    this._ensureConfigured();
    
    try {
      if (!paymentId) {
        throw new Error('Payment ID is required');
      }

      if (!amount || amount <= 0) {
        throw new Error('Invalid amount for capture');
      }

      const captureData = {
        amount: Math.round(amount * 100), // Convert to paise
        currency: currency.toUpperCase(),
      };

      const payment = await this.razorpay.payments.capture(paymentId, captureData.amount, captureData.currency);

      logger.info('Payment captured successfully', sanitizeForLog({
        paymentId,
        amount: payment.amount / 100,
        status: payment.status,
      }));

      return {
        id: payment.id,
        amount: payment.amount / 100,
        currency: payment.currency,
        status: payment.status,
        method: payment.method,
      };
    } catch (error) {
      logger.error('Failed to capture payment', sanitizeForLog({
        error: error.message,
        paymentId,
        amount,
      }));
      throw new Error(`Payment capture failed: ${error.message}`);
    }
  }

  /**
   * Refund payment
   * @param {string} paymentId - Razorpay payment ID
   * @param {number} amount - Amount to refund in rupees (optional, full refund if not provided)
   * @param {Object} notes - Additional notes
   * @returns {Promise<Object>} - Refund details
   */
  async refundPayment(paymentId, amount = null, notes = {}) {
    this._ensureConfigured();
    
    try {
      if (!paymentId) {
        throw new Error('Payment ID is required');
      }

      const refundData = {
        notes: notes || {},
      };

      // Partial refund if amount specified
      if (amount && amount > 0) {
        refundData.amount = Math.round(amount * 100); // Convert to paise
      }

      const refund = await this.razorpay.payments.refund(paymentId, refundData);

      logger.info('Payment refunded successfully', sanitizeForLog({
        paymentId,
        refundId: refund.id,
        amount: refund.amount / 100,
        status: refund.status,
      }));

      return {
        id: refund.id,
        paymentId: refund.payment_id,
        amount: refund.amount / 100,
        currency: refund.currency,
        status: refund.status,
      };
    } catch (error) {
      logger.error('Failed to refund payment', sanitizeForLog({
        error: error.message,
        paymentId,
        amount,
      }));
      throw new Error(`Payment refund failed: ${error.message}`);
    }
  }

  /**
   * Get payment details from Razorpay
   * @param {string} paymentId - Razorpay payment ID
   * @returns {Promise<Object>} - Payment details
   */
  async getPaymentDetails(paymentId) {
    this._ensureConfigured();
    
    try {
      if (!paymentId) {
        throw new Error('Payment ID is required');
      }

      const payment = await this.razorpay.payments.fetch(paymentId);

      logger.info('Payment details fetched', sanitizeForLog({
        paymentId,
        status: payment.status,
        method: payment.method,
      }));

      return {
        id: payment.id,
        orderId: payment.order_id,
        amount: payment.amount / 100,
        currency: payment.currency,
        status: payment.status,
        method: payment.method,
        email: payment.email,
        contact: payment.contact,
        createdAt: payment.created_at,
      };
    } catch (error) {
      logger.error('Failed to fetch payment details', sanitizeForLog({
        error: error.message,
        paymentId,
      }));
      throw new Error(`Failed to fetch payment details: ${error.message}`);
    }
  }

  /**
   * Get order details from Razorpay
   * @param {string} orderId - Razorpay order ID
   * @returns {Promise<Object>} - Order details
   */
  async getOrderDetails(orderId) {
    this._ensureConfigured();
    
    try {
      if (!orderId) {
        throw new Error('Order ID is required');
      }

      const order = await this.razorpay.orders.fetch(orderId);

      logger.info('Order details fetched', sanitizeForLog({
        orderId,
        status: order.status,
      }));

      return {
        id: order.id,
        amount: order.amount / 100,
        currency: order.currency,
        status: order.status,
        receipt: order.receipt,
        notes: order.notes,
        createdAt: order.created_at,
      };
    } catch (error) {
      logger.error('Failed to fetch order details', sanitizeForLog({
        error: error.message,
        orderId,
      }));
      throw new Error(`Failed to fetch order details: ${error.message}`);
    }
  }
}

// Export singleton instance
export const razorpayService = new RazorpayService();
