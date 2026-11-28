import express from "express";
import { sendTestEmail, getEmailServiceStatus } from "../controller/test.controller.js";

const router = express.Router();

/**
 * @route   POST /api/test/email
 * @desc    Send test email of various types
 * @access  Public (for testing only - should be protected in production)
 * @body    { type, to, name, subject?, otp?, resetToken?, bookingDetails?, paymentDetails? }
 */
router.post("/email", sendTestEmail);

/**
 * @route   GET /api/test/email-status
 * @desc    Check email service configuration status
 * @access  Public
 */
router.get("/email-status", getEmailServiceStatus);

export default router;
