import mongoose from "mongoose";

const VENDOR_TYPES = [
  "doctor",
  "medicine",
  "ambulance",
  "pathology",
  "physiotherapy",
  "nurse",
  "petCare",
  "storeCommerce",
];

const PAYMENT_STATUS = [
  "created",
  "authorized",
  "captured",
  "failed",
  "refunded",
];

const PaymentSchema = new mongoose.Schema(
  {
    razorpayOrderId: {
      type: String,
      unique: true,
      sparse: true,
      index: true,
    },

    razorpayPaymentId: {
      type: String,
      index: true,
    },

    razorpaySignature: {
      type: String,
    },

    vendorType: {
      type: String,
      enum: VENDOR_TYPES,
      required: true,
      index: true,
    },

    vendorId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      index: true,
      // References either Booking._id or StoreOrder._id depending on vendorType
    },

    // Alias for vendorId for backward compatibility
    bookingId: {
      type: mongoose.Schema.Types.ObjectId,
      index: true,
    },

    amount: {
      type: Number,
      required: true,
      min: 0,
    },

    currency: {
      type: String,
      default: "INR",
      uppercase: true,
    },

    paymentMethod: {
      type: String,
      // card, netbanking, wallet, upi, etc. - set after payment capture
    },

    status: {
      type: String,
      enum: PAYMENT_STATUS,
      default: "created",
      index: true,
    },

    failureReason: {
      type: String,
    },

    refundId: {
      type: String,
    },

    refundAmount: {
      type: Number,
      min: 0,
    },

    refundStatus: {
      type: String,
    },

    metadata: {
      type: mongoose.Schema.Types.Mixed,
    },

    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

// Compound indexes for efficient queries
PaymentSchema.index({ user: 1, createdAt: -1 });
PaymentSchema.index({ vendorType: 1, status: 1 });
PaymentSchema.index({ razorpayOrderId: 1 });

// Virtual to sync bookingId with vendorId
PaymentSchema.pre("save", function (next) {
  if (this.isNew && !this.bookingId) {
    this.bookingId = this.vendorId;
  }
  next();
});

export const Payment = mongoose.model("Payment", PaymentSchema);
