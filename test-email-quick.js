/**
 * Quick Email Service Test Script
 * Test karo agar AWS SES production mode mein hai ya nahi
 */

import { emailService } from "./src/services/email.service.js";
import { logger } from "./src/utils/logger.util.js";

console.log("🧪 Starting AWS SES Quick Test...\n");

// Initialize email service
emailService.initializeEmail();

// Test 1: Check configuration
console.log("📋 Configuration Check:");
console.log("Region:", process.env.AWS_REGION);
console.log("From Email:", process.env.AWS_SES_FROM_EMAIL);
console.log("Access Key configured:", !!process.env.AWS_ACCESS_KEY_ID);
console.log("Secret Key configured:", !!process.env.AWS_SECRET_ACCESS_KEY);
console.log("\n" + "=".repeat(60) + "\n");

// Test 2: Try sending to verified email (should work in sandbox)
const testEmail = process.env.TEST_EMAIL || "piyushyaduvanshi9956@gmail.com"; // Change this
const testName = "Test User";

console.log(`📧 Test 1: Sending to potentially verified email`);
console.log(`Recipient: ${testEmail}\n`);

try {
  const messageId = await emailService.sendWelcomeEmail(testEmail, testName, "patient");
  
  if (messageId) {
    console.log("✅ SUCCESS! Email sent successfully");
    console.log("Message ID:", messageId);
    console.log("\n✨ AWS SES is working!");
  } else {
    console.log("⚠️ WARNING: Email service not configured properly");
    console.log("Check if AWS credentials are set in .env file");
  }
} catch (error) {
  console.error("❌ ERROR:", error.message);
  
  if (error.message.includes("MessageRejected")) {
    console.log("\n🔍 Diagnosis: Email was REJECTED by AWS SES");
    console.log("Possible reasons:");
    console.log("1. Recipient email not verified (Sandbox mode)");
    console.log("2. From email not verified");
    console.log("3. Account in Sandbox - need Production access");
    console.log("\n💡 Solution:");
    console.log("- Verify recipient email in AWS SES Console");
    console.log("- OR request Production access (see AWS-SES-PRODUCTION-SETUP.md)");
  } else if (error.message.includes("InvalidParameterValue")) {
    console.log("\n🔍 Diagnosis: Invalid email address");
  } else if (error.message.includes("credentials")) {
    console.log("\n🔍 Diagnosis: AWS credentials not configured properly");
    console.log("Check .env file for AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY");
  } else {
    console.log("\n🔍 Unknown error - check logs for details");
  }
}

console.log("\n" + "=".repeat(60));
console.log("📝 For detailed setup guide, see: AWS-SES-PRODUCTION-SETUP.md");
console.log("🧪 To test with your email, set TEST_EMAIL in .env file");
console.log("=".repeat(60) + "\n");

process.exit(0);
