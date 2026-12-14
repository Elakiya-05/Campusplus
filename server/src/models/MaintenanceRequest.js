import mongoose from 'mongoose';

export const MAINTENANCE_PRIORITIES = ['low', 'medium', 'high', 'critical'];
export const MAINTENANCE_STATUSES = ['open', 'assigned', 'in_progress', 'resolved'];

const maintenanceRequestSchema = new mongoose.Schema(
  {
    resource: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Resource',
      required: [true, 'Resource is required'],
    },
    reportedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Reporter is required'],
    },
    title: {
      type: String,
      required: [true, 'Issue title is required'],
      trim: true,
      minlength: [3, 'Title must be at least 3 characters'],
      maxlength: [150, 'Title cannot exceed 150 characters'],
    },
    description: {
      type: String,
      required: [true, 'Issue description is required'],
      trim: true,
      minlength: [5, 'Description must be at least 5 characters'],
      maxlength: [1000, 'Description cannot exceed 1000 characters'],
    },
    priority: {
      type: String,
      enum: MAINTENANCE_PRIORITIES,
      default: 'medium',
      required: true,
    },
    status: {
      type: String,
      enum: MAINTENANCE_STATUSES,
      default: 'open',
      required: true,
    },
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    imageUrl: {
      type: String,
      trim: true,
      default: '',
    },
    blocksResource: {
      type: Boolean,
      default: false,
    },
    resolutionNotes: {
      type: String,
      trim: true,
      maxlength: [1000, 'Resolution notes cannot exceed 1000 characters'],
      default: '',
    },
    resolvedAt: {
      type: Date,
      default: null,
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

maintenanceRequestSchema.index({ resource: 1, status: 1, blocksResource: 1 });
maintenanceRequestSchema.index({ status: 1, priority: 1, createdAt: -1 });

export const MaintenanceRequest = mongoose.model('MaintenanceRequest', maintenanceRequestSchema);
