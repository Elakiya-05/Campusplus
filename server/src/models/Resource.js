import mongoose from 'mongoose';

export const RESOURCE_CATEGORIES = [
  'laboratory',
  'classroom',
  'seminar_hall',
  'computer',
  'equipment',
];

export const RESOURCE_STATUSES = ['available', 'maintenance', 'deactivated'];

const resourceSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Resource name is required'],
      trim: true,
      minlength: [2, 'Resource name must be at least 2 characters'],
      maxlength: [120, 'Resource name cannot exceed 120 characters'],
    },
    code: {
      type: String,
      required: [true, 'Resource code is required'],
      unique: true,
      uppercase: true,
      trim: true,
      maxlength: [30, 'Resource code cannot exceed 30 characters'],
    },
    category: {
      type: String,
      enum: RESOURCE_CATEGORIES,
      required: [true, 'Resource category is required'],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [1000, 'Description cannot exceed 1000 characters'],
      default: '',
    },
    location: {
      building: {
        type: String,
        required: [true, 'Building is required'],
        trim: true,
        maxlength: 100,
      },
      floor: {
        type: String,
        trim: true,
        maxlength: 30,
        default: '',
      },
      roomNumber: {
        type: String,
        trim: true,
        maxlength: 30,
        default: '',
      },
    },
    capacity: {
      type: Number,
      required: [true, 'Capacity is required'],
      min: [1, 'Capacity must be at least 1'],
      max: [5000, 'Capacity cannot exceed 5000'],
    },
    features: {
      type: [String],
      default: [],
    },
    imageUrl: {
      type: String,
      trim: true,
      default: '',
    },
    operationalStatus: {
      type: String,
      enum: RESOURCE_STATUSES,
      default: 'available',
      required: true,
    },
    requiresApproval: {
      type: Boolean,
      default: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    // Incremented inside booking transactions to serialize concurrent reservations per resource
    lockVersion: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

resourceSchema.index({ category: 1, operationalStatus: 1 });
resourceSchema.index({ name: 'text', description: 'text', 'location.building': 'text' });

export const Resource = mongoose.model('Resource', resourceSchema);
