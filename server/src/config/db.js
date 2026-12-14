import mongoose from 'mongoose';
import { env } from './env.js';

let listenersRegistered = false;

function registerConnectionListeners() {
  if (listenersRegistered) return;
  listenersRegistered = true;

  mongoose.connection.on('error', (err) => {
    if (env.NODE_ENV !== 'test') {
      console.error('❌ MongoDB connection error:', err.message);
    }
  });

  mongoose.connection.on('disconnected', () => {
    if (env.NODE_ENV !== 'test') {
      console.warn('⚠️  MongoDB disconnected. Waiting for reconnection...');
    }
  });

  mongoose.connection.on('reconnected', () => {
    if (env.NODE_ENV !== 'test') {
      console.log('✅ MongoDB reconnected');
    }
  });
}

/**
 * Connect to MongoDB using Mongoose.
 * Uses env.MONGODB_URI unless an explicit uri is provided (e.g. in tests).
 */
export async function connectDatabase(uri = env.MONGODB_URI) {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  mongoose.set('strictQuery', true);
  registerConnectionListeners();

  const options = {
    autoIndex: env.NODE_ENV !== 'production',
    serverSelectionTimeoutMS: 10000,
  };

  if (env.NODE_ENV !== 'test') {
    options.dbName = 'campuspulse';
  }

  const conn = await mongoose.connect(uri, options);

  if (env.NODE_ENV !== 'test') {
    console.log(
      `✅ MongoDB connected: ${conn.connection.host} (db: ${conn.connection.name})`
    );
  }

  return conn;
}

export async function disconnectDatabase() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.connection.close();
  }
}
