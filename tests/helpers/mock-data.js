import bcrypt from 'bcryptjs';

/**
 * Generate mock user data
 */
export const mockUser = async (overrides = {}) => {
  const salt = await bcrypt.genSalt(10);
  const hashedPassword = await bcrypt.hash('Test@1234', salt);
  
  return {
    name: 'Test User',
    email: `test${Date.now()}@example.com`,
    password: hashedPassword,
    phone: `${9000000000 + Math.floor(Math.random() * 999999999)}`,
    role: 'patient',
    isVerified: true,
    isApproved: true,
    ...overrides,
  };
};

/**
 * Generate mock doctor data
 */
export const mockDoctor = async (overrides = {}) => {
  return mockUser({
    role: 'doctor',
    specialization: 'General Physician',
    experience: 5,
    consultationFee: 500,
    isAvailable: true,
    ...overrides,
  });
};

/**
 * Generate mock OTP data
 */
export const mockOTP = (email, purpose = 'password_reset') => ({
  email: email.toLowerCase(),
  otp: '123456', // This will be hashed in actual service
  purpose,
  expiresAt: new Date(Date.now() + 10 * 60 * 1000),
  verified: false,
  attempts: 0,
});

/**
 * Generate mock booking data
 */
export const mockBooking = (userId, vendorId, overrides = {}) => ({
  user: userId,
  vendor: vendorId,
  vendorType: 'doctor',
  serviceType: 'video',
  amount: 500,
  paymentMethod: 'cash',
  status: 'pending',
  paymentStatus: 'pending',
  scheduledTime: new Date(Date.now() + 24 * 60 * 60 * 1000),
  ...overrides,
});

/**
 * Generate mock payment data
 */
export const mockPayment = (userId, bookingId, overrides = {}) => ({
  user: userId,
  bookingId,
  vendorType: 'doctor',
  amount: 500,
  currency: 'INR',
  status: 'pending',
  paymentMethod: 'online',
  ...overrides,
});

/**
 * Generate mock Razorpay order
 */
export const mockRazorpayOrder = (amount) => ({
  id: `order_${Date.now()}`,
  entity: 'order',
  amount: amount * 100, // in paise
  currency: 'INR',
  receipt: `rcpt_${Date.now()}`,
  status: 'created',
  created_at: Math.floor(Date.now() / 1000),
});

/**
 * Generate mock Razorpay payment
 */
export const mockRazorpayPayment = (orderId) => ({
  id: `pay_${Date.now()}`,
  entity: 'payment',
  amount: 50000,
  currency: 'INR',
  status: 'captured',
  order_id: orderId,
  method: 'card',
  captured: true,
  email: 'test@example.com',
  contact: '9000000000',
  created_at: Math.floor(Date.now() / 1000),
});

/**
 * Generate mock medicine category
 */
export const mockMedicineCategory = (overrides = {}) => ({
  name: 'Pain Relief',
  description: 'Medicines for pain management',
  isActive: true,
  ...overrides,
});

/**
 * Generate mock medicine
 */
export const mockMedicine = (categoryId, overrides = {}) => ({
  name: 'Paracetamol 500mg',
  description: 'Pain reliever and fever reducer',
  category: categoryId,
  price: 50,
  stock: 100,
  manufacturer: 'Test Pharma',
  isAvailable: true,
  ...overrides,
});
