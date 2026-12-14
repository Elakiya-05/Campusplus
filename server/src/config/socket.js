import jwt from 'jsonwebtoken';
import { Server } from 'socket.io';
import { corsOptions } from './cors.js';
import { env } from './env.js';
import { User } from '../models/User.js';

let ioInstance = null;

/**
 * Initialize Socket.IO with JWT authentication and private user/role rooms.
 */
export function initSocketServer(httpServer) {
  ioInstance = new Server(httpServer, {
    cors: corsOptions,
  });

  ioInstance.use(async (socket, next) => {
    try {
      const authToken = socket.handshake.auth?.token;
      const headerToken = socket.handshake.headers?.authorization?.startsWith('Bearer ')
        ? socket.handshake.headers.authorization.slice(7).trim()
        : null;
      const token = authToken || headerToken;

      if (!token) {
        return next(new Error('Authentication token is required'));
      }

      const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET);
      if (decoded.type !== 'access' || !decoded.sub) {
        return next(new Error('Invalid access token'));
      }

      const user = await User.findById(decoded.sub);
      if (!user || !user.isActive) {
        return next(new Error('User not found or deactivated'));
      }

      socket.user = user;
      return next();
    } catch {
      return next(new Error('Authentication failed'));
    }
  });

  ioInstance.on('connection', (socket) => {
    const userId = socket.user._id.toString();
    socket.join(`user:${userId}`);
    socket.join(`role:${socket.user.role}`);

    socket.on('disconnect', () => {
      // Socket.IO cleans up room memberships automatically on disconnect
    });
  });

  return ioInstance;
}

export function getSocketServer() {
  return ioInstance;
}

/**
 * Safely emit an event to a specific user's room. No-op if socket server is inactive or user is offline.
 */
export function emitToUser(userId, event, payload) {
  if (!ioInstance || !userId) {
    return;
  }
  ioInstance.to(`user:${userId.toString()}`).emit(event, payload);
}
