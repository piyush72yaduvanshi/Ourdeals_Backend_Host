import { emailService } from "../services/email.service.js";
import { logger } from "../utils/logger.util.js";

/**
 * Test email service - send test emails of various types
 */
export const sendTestEmail = async (req, res) => {
  try {
    const { type, to, name, subject, otp, resetToken, bookingDetails, paymentDetails } = req.body;

    // Validate required fields
    if (!to || !name) {
      return res.status(400).json({
        success: false,
        error: "Email address and name are required"
      });
    }

    let messageId;
    let emailType = type || 'custom';

    // Send different email types based on request
    switch (emailType) {
      case 'welcome':
        messageId = await emailService.sendWelcomeEmail(to, name, 'patient');
        break;

      case 'otp':
        const otpCode = otp || Math.floor(100000 + Math.random() * 900000).toString();
        messageId = await emailService.sendOTPEmail(to, name, otpCode, 'password reset');
        break;

      case 'reset':
        const token = resetToken || `test-reset-token-${Date.now()}`;
        messageId = await emailService.sendPasswordResetEmail(to, name, token);
        break;

      case 'booking':
        const bookingData = bookingDetails || {
          bookingId: `TEST-${Date.now()}`,
          serviceType: 'Doctor Consultation',
          scheduledTime: new Date().toISOString(),
          amount: 500
        };
        messageId = await emailService.sendBookingConfirmationEmail(to, name, bookingData);
        break;

      case 'payment':
        const paymentData = paymentDetails || {
          bookingId: `TEST-${Date.now()}`,
          amount: 500,
          method: 'Razorpay'
        };
        messageId = await emailService.sendPaymentConfirmationEmail(to, name, paymentData);
        break;

      case 'custom':
      default:
        const emailSubject = subject || 'Test Email from OurDeals Healthcare';
        const htmlBody = `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
            <h2>Hello ${name}! 👋</h2>
            <p>This is a test email from OurDeals Healthcare backend.</p>
            <p><strong>Email service is working correctly!</strong></p>
            <hr style="margin: 20px 0; border: none; border-top: 1px solid #eee;">
            <p style="color: #666; font-size: 13px;">
              Sent at: ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
            </p>
          </div>
        `;
        const textBody = `Hello ${name}! This is a test email from OurDeals Healthcare. Email service is working correctly! Sent at: ${new Date().toLocaleString('en-IN')}`;
        messageId = await emailService.sendEmail(to, emailSubject, htmlBody, textBody);
        break;
    }

    logger.info('Test email sent successfully', { type: emailType, to, messageId });

    res.json({
      success: true,
      message: `Test ${emailType} email sent successfully`,
      messageId,
      sentTo: to,
      emailType
    });

  } catch (error) {
    logger.error('Test email failed', { error: error.message });
    res.status(500).json({
      success: false,
      error: error.message,
      details: 'Failed to send test email. Check AWS SES configuration.'
    });
  }
};

/**
 * Get email service status
 */
export const getEmailServiceStatus = async (req, res) => {
  try {
    // Try to initialize email service
    emailService.initializeEmail();

    res.json({
      success: true,
      status: 'Email service is configured',
      aws: {
        region: process.env.AWS_REGION || 'ap-south-1',
        sesFromEmail: process.env.AWS_SES_FROM_EMAIL || 'ourdealsofficial@gmail.com',
        configured: !!(process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY)
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Email service not properly configured',
      details: error.message
    });
  }
};
