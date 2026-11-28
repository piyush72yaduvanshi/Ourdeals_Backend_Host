import express from "express";
import { emailService } from "../services/email.service.js";
import { logger } from "../utils/logger.util.js";

const router = express.Router();

// Initialize email service
emailService.initializeEmail();

/**
 * Test welcome email
 * POST /api/test/email/welcome
 */
router.post("/welcome", async (req, res) => {
  try {
    const { to, name, role } = req.body;

    if (!to) {
      return res.status(400).json({ 
        success: false, 
        error: "Recipient email (to) is required" 
      });
    }

    const messageId = await emailService.sendWelcomeEmail(
      to, 
      name || "Test User", 
      role || "patient"
    );

    res.json({ 
      success: true, 
      message: "Welcome email sent successfully",
      messageId,
      to,
      emailType: "Welcome Email"
    });
  } catch (error) {
    logger.error("Test welcome email failed", { error: error.message });
    res.status(500).json({ 
      success: false, 
      error: error.message,
      note: "Check if AWS SES is configured properly in .env file"
    });
  }
});

/**
 * Test password reset email
 * POST /api/test/email/password-reset
 */
router.post("/password-reset", async (req, res) => {
  try {
    const { to, name, resetToken } = req.body;

    if (!to) {
      return res.status(400).json({ 
        success: false, 
        error: "Recipient email (to) is required" 
      });
    }

    const messageId = await emailService.sendPasswordResetEmail(
      to, 
      name || "Test User", 
      resetToken || "test-reset-token-123"
    );

    res.json({ 
      success: true, 
      message: "Password reset email sent successfully",
      messageId,
      to,
      emailType: "Password Reset"
    });
  } catch (error) {
    logger.error("Test password reset email failed", { error: error.message });
    res.status(500).json({ 
      success: false, 
      error: error.message,
      note: "Check if AWS SES is configured properly in .env file"
    });
  }
});

/**
 * Test booking confirmation email
 * POST /api/test/email/booking
 */
router.post("/booking", async (req, res) => {
  try {
    const { to, name, bookingDetails } = req.body;

    if (!to) {
      return res.status(400).json({ 
        success: false, 
        error: "Recipient email (to) is required" 
      });
    }

    const details = bookingDetails || {
      bookingId: "BK" + Math.floor(Math.random() * 10000),
      serviceType: "Doctor Consultation",
      scheduledTime: new Date(),
      amount: 500
    };

    const messageId = await emailService.sendBookingConfirmationEmail(
      to, 
      name || "Test User", 
      details
    );

    res.json({ 
      success: true, 
      message: "Booking confirmation email sent successfully",
      messageId,
      to,
      emailType: "Booking Confirmation",
      bookingDetails: details
    });
  } catch (error) {
    logger.error("Test booking email failed", { error: error.message });
    res.status(500).json({ 
      success: false, 
      error: error.message,
      note: "Check if AWS SES is configured properly in .env file"
    });
  }
});

/**
 * Test payment confirmation email
 * POST /api/test/email/payment
 */
router.post("/payment", async (req, res) => {
  try {
    const { to, name, paymentDetails } = req.body;

    if (!to) {
      return res.status(400).json({ 
        success: false, 
        error: "Recipient email (to) is required" 
      });
    }

    const details = paymentDetails || {
      bookingId: "BK" + Math.floor(Math.random() * 10000),
      amount: 500,
      method: "Online"
    };

    const messageId = await emailService.sendPaymentConfirmationEmail(
      to, 
      name || "Test User", 
      details
    );

    res.json({ 
      success: true, 
      message: "Payment confirmation email sent successfully",
      messageId,
      to,
      emailType: "Payment Confirmation",
      paymentDetails: details
    });
  } catch (error) {
    logger.error("Test payment email failed", { error: error.message });
    res.status(500).json({ 
      success: false, 
      error: error.message,
      note: "Check if AWS SES is configured properly in .env file"
    });
  }
});

/**
 * Test account deletion email
 * POST /api/test/email/account-deletion
 */
router.post("/account-deletion", async (req, res) => {
  try {
    const { to, name, confirmationLink } = req.body;

    if (!to) {
      return res.status(400).json({ 
        success: false, 
        error: "Recipient email (to) is required" 
      });
    }

    const link = confirmationLink || "http://localhost:3000/delete-account?token=test123";

    const messageId = await emailService.sendAccountDeletionEmail(
      to, 
      name || "Test User", 
      link
    );

    res.json({ 
      success: true, 
      message: "Account deletion email sent successfully",
      messageId,
      to,
      emailType: "Account Deletion",
      confirmationLink: link
    });
  } catch (error) {
    logger.error("Test account deletion email failed", { error: error.message });
    res.status(500).json({ 
      success: false, 
      error: error.message,
      note: "Check if AWS SES is configured properly in .env file"
    });
  }
});

/**
 * Test OTP email
 * POST /api/test/email/otp
 */
router.post("/otp", async (req, res) => {
  try {
    const { to, name, otp, purpose } = req.body;

    if (!to) {
      return res.status(400).json({ 
        success: false, 
        error: "Recipient email (to) is required" 
      });
    }

    const otpCode = otp || Math.floor(100000 + Math.random() * 900000);

    const messageId = await emailService.sendOTPEmail(
      to, 
      name || "Test User", 
      otpCode,
      purpose || "verification"
    );

    res.json({ 
      success: true, 
      message: "OTP email sent successfully",
      messageId,
      to,
      emailType: "OTP Email",
      otp: otpCode
    });
  } catch (error) {
    logger.error("Test OTP email failed", { error: error.message });
    res.status(500).json({ 
      success: false, 
      error: error.message,
      note: "Check if AWS SES is configured properly in .env file"
    });
  }
});

/**
 * Test meeting reminder email
 * POST /api/test/email/meeting-reminder
 */
router.post("/meeting-reminder", async (req, res) => {
  try {
    const { to, name, meetingDetails } = req.body;

    if (!to) {
      return res.status(400).json({ 
        success: false, 
        error: "Recipient email (to) is required" 
      });
    }

    const details = meetingDetails || {
      bookingId: "BK" + Math.floor(Math.random() * 10000),
      scheduledTime: new Date(),
      meetingLink: "https://meet.google.com/test-meeting"
    };

    const messageId = await emailService.sendMeetingReminderEmail(
      to, 
      name || "Test User", 
      details
    );

    res.json({ 
      success: true, 
      message: "Meeting reminder email sent successfully",
      messageId,
      to,
      emailType: "Meeting Reminder",
      meetingDetails: details
    });
  } catch (error) {
    logger.error("Test meeting reminder email failed", { error: error.message });
    res.status(500).json({ 
      success: false, 
      error: error.message,
      note: "Check if AWS SES is configured properly in .env file"
    });
  }
});

/**
 * Test custom email
 * POST /api/test/email/custom
 */
router.post("/custom", async (req, res) => {
  try {
    const { to, subject, htmlBody, textBody } = req.body;

    if (!to || !subject || !htmlBody) {
      return res.status(400).json({ 
        success: false, 
        error: "to, subject, and htmlBody are required" 
      });
    }

    const messageId = await emailService.sendEmail(
      to, 
      subject, 
      htmlBody,
      textBody
    );

    res.json({ 
      success: true, 
      message: "Custom email sent successfully",
      messageId,
      to,
      subject,
      emailType: "Custom Email"
    });
  } catch (error) {
    logger.error("Test custom email failed", { error: error.message });
    res.status(500).json({ 
      success: false, 
      error: error.message,
      note: "Check if AWS SES is configured properly in .env file"
    });
  }
});

/**
 * Get email service status
 * GET /api/test/email/status
 */
router.get("/status", async (req, res) => {
  try {
    const hasAwsCredentials = !!(
      process.env.AWS_REGION && 
      process.env.AWS_ACCESS_KEY_ID && 
      process.env.AWS_SECRET_ACCESS_KEY
    );

    res.json({
      success: true,
      emailServiceConfigured: hasAwsCredentials,
      fromEmail: process.env.AWS_SES_FROM_EMAIL || process.env.AWS_SES_SENDER_EMAIL || "ourdealsofficial@gmail.com",
      region: process.env.AWS_REGION || "not configured",
      note: hasAwsCredentials 
        ? "Email service is configured and ready to use" 
        : "AWS SES credentials not found in .env file. Emails will be logged but not sent."
    });
  } catch (error) {
    res.status(500).json({ 
      success: false, 
      error: error.message 
    });
  }
});

export default router;
