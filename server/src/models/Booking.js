import mongoose from 'mongoose';

export const BOOKING_STATUSES = [
  'pending',
  'approved',
  'rejected',
  'cancelled',
  'checked_in',
  'completed',
  'expired',
];

// Bookings in these statuses block overlapping time slots
export const ACTIVE_BOOKING_STATUSES = ['pending', 'approved', 'checked_in'];

const bookingSchema = new mongoose.Schema(
  {
    resource: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Resource',
      required: [true, 'Resource is required'],
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User is required'],
    },
    purpose: {
      type: String,
      required: [true, 'Booking purpose is required'],
      trim: true,
      minlength: [3, 'Purpose must be at least 3 characters'],
      maxlength: [500, 'Purpose cannot exceed 500 characters'],
    },
    startTime: {
      type: Date,
      required: [true, 'Start time is required'],
    },
    endTime: {
      type: Date,
      required: [true, 'End time is required'],
    },
    status: {
      type: String,
      enum: BOOKING_STATUSES,
      default: 'pending',
      required: true,
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
    rejectionReason: {
      type: String,
      trim: true,
      maxlength: [500, 'Rejection reason cannot exceed 500 characters'],
      default: '',
    },
    cancellationReason: {
      type: String,
      trim: true,
      maxlength: [500, 'Cancellation reason cannot exceed 500 characters'],
      default: '',
    },
    qrTokenHash: {
      type: String,
      select: false,
      default: null,
    },
    qrExpiresAt: {
      type: Date,
      default: null,
    },
    qrUsedAt: {
      type: Date,
      default: null,
    },
    checkedInAt: {
      type: Date,
      default: null,
    },
    checkedOutAt: {
      type: Date,
      default: null,
    },
    reminderSent: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.qrTokenHash;
        delete ret.__v;
        return ret;
      },
    },
  }
);

bookingSchema.pre('validate', function validateTimeOrder() {
  if (this.startTime && this.endTime && this.endTime <= this.startTime) {
    this.invalidate('endTime', 'endTime must be strictly after startTime');
  }
});

bookingSchema.index({ resource: 1, status: 1, startTime: 1, endTime: 1 });
bookingSchema.index({ user: 1, startTime: -1 });
bookingSchema.index({ qrTokenHash: 1 }, { sparse: true });
bookingSchema.index({ status: 1, reminderSent: 1, startTime: 1 });

export const Booking = mongoose.model('Booking', bookingSchema);
