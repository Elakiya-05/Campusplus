import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { v2 as cloudinary } from 'cloudinary';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';

const MIME_TO_EXT = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

if (env.STORAGE_PROVIDER === 'cloudinary' && env.CLOUDINARY_CLOUD_NAME) {
  cloudinary.config({
    cloud_name: env.CLOUDINARY_CLOUD_NAME,
    api_key: env.CLOUDINARY_API_KEY,
    api_secret: env.CLOUDINARY_API_SECRET,
  });
}

async function uploadToLocal(file, folder) {
  const ext = MIME_TO_EXT[file.mimetype] || '.bin';
  const filename = `${crypto.randomUUID()}${ext}`;
  const targetDir = path.resolve(process.cwd(), 'uploads', folder);
  await fs.mkdir(targetDir, { recursive: true });
  await fs.writeFile(path.join(targetDir, filename), file.buffer);
  return `/uploads/${folder}/${filename}`;
}

function uploadToCloudinary(file, folder) {
  if (!env.CLOUDINARY_CLOUD_NAME || !env.CLOUDINARY_API_KEY || !env.CLOUDINARY_API_SECRET) {
    throw new AppError(
      500,
      'STORAGE_NOT_CONFIGURED',
      'Cloudinary credentials are not configured'
    );
  }

  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { folder: `campuspulse/${folder}`, resource_type: 'image' },
      (error, result) => {
        if (error || !result) {
          return reject(
            new AppError(502, 'IMAGE_UPLOAD_FAILED', 'Failed to upload image to Cloudinary')
          );
        }
        return resolve(result.secure_url);
      }
    );
    stream.end(file.buffer);
  });
}

/**
 * Upload an image buffer using the configured storage provider ('local' | 'cloudinary').
 */
export async function uploadImage(file, folder = 'maintenance') {
  if (!file) {
    return '';
  }

  if (env.STORAGE_PROVIDER === 'cloudinary') {
    return uploadToCloudinary(file, folder);
  }

  return uploadToLocal(file, folder);
}
