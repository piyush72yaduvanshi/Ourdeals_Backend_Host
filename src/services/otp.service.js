import bcrypt from "bcryptjs";
import { OTP } from "../models/OTP.model.js";
import { emailService } from "./email.service.js";
import { logger } from "../utils/logger.util.js";

/**
 * Generate a 6-digit numeric OTP
 * @returns {string} 6-digit OTP
 */
const generateOTP = () => {
  return Math.floor(100000 + Math.random() * 900000).toString();
};

/**
 * Create and send OTP via email
 * @param {string} email - Recipient email
 * @param {string} purpose - OTP purpose (password_reset, email_verification, phone_verification)
 * @param {string} name - Recipient name
 * @returns {Promise<void>}
 */
const createAndSendOTP = async (email, purpose, name) => {
  try {
    const otp = generateOTP();
    
    // Hash OTP before storing
    const salt = await bcrypt.genSalt(10);
    const hashedOTP = await bcrypt.hash(otp, salt);
    
    // Set expiry to 10 minutes from now
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
    
    // Delete any existing OTPs for this email and purpose
    await OTP.deleteMany({ email: email.toLowerCase(), purpose });
    
    // Create new OTP record
    await OTP.create({
      email: email.toLowerCase(),
      otp: hashedOTP,
      purpose,
      expiresAt,
      verified: false,
      attempts: 0,
    });
    
    // Send OTP via email
    await emailService.sendOTPEmail(email, name, otp, purpose);
    
    logger.info("OTP created and sent", { email, purpose });
  } catch (error) {
    logger.error("Failed to create and send OTP", { error: error.message, email, purpose });
    throw error;
  }
};

/**
 * Verify OTP
 * @param {string} email - User email
 * @param {string} otp - OTP to verify
 * @param {string} purpose - OTP purpose
 * @returns {Promise<boolean>} True if OTP is valid
 */
const verifyOTP = async (email, otp, purpose) => {
  try {
    const otpRecord = await OTP.findOne({
      email: email.toLowerCase(),
      purpose,
      verified: false,
    }).sort({ createdAt: -1 }); // Get the most recent OTP
    
    if (!otpRecord) {
      logger.warn("OTP not found or already verified", { email, purpose });
      throw new Error("Invalid or expired OTP");
    }
    
    // Check if OTP has expired
    if (new Date() > otpRecord.expiresAt) {
      logger.warn("OTP expired", { email, purpose });
      throw new Error("OTP has expired");
    }
    
    // Check attempt count
    if (otpRecord.attempts >= 3) {
      logger.warn("Maximum OTP attempts exceeded", { email, purpose });
      throw new Error("Maximum attempts exceeded. Please request a new OTP");
    }
    
    // Increment attempt count
    otpRecord.attempts += 1;
    await otpRecord.save();
    
    // Verify OTP
    const isValid = await bcrypt.compare(otp, otpRecord.otp);
    
    if (!isValid) {
      logger.warn("Invalid OTP provided", { email, purpose, attempts: otpRecord.attempts });
      
      if (otpRecord.attempts >= 3) {
        throw new Error("Maximum attempts exceeded. Please request a new OTP");
      }
      
      throw new Error("Invalid OTP");
    }
    
    logger.info("OTP verified successfully", { email, purpose });
    return true;
  } catch (error) {
    logger.error("OTP verification failed", { error: error.message, email, purpose });
    throw error;
  }
};

/**
 * Invalidate OTP after successful use
 * @param {string} email - User email
 * @param {string} purpose - OTP purpose
 * @returns {Promise<void>}
 */
const invalidateOTP = async (email, purpose) => {
  try {
    await OTP.updateMany(
      { email: email.toLowerCase(), purpose },
      { verified: true }
    );
    
    logger.info("OTP invalidated", { email, purpose });
  } catch (error) {
    logger.error("Failed to invalidate OTP", { error: error.message, email, purpose });
    throw error;
  }
};

export const otpService = {
  generateOTP,
  createAndSendOTP,
  verifyOTP,
  invalidateOTP,
};
