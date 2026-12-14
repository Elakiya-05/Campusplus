import http from 'node:http';
import app from './app.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import { env } from './config/env.js';
import { initSocketServer } from './config/socket.js';
import { sendUpcomingBookingReminders } from './services/notification.service.js';

async function startServer() {
  await connectDatabase();

  const server = http.createServer(app);
  initSocketServer(server);

  const reminderInterval = setInterval(() => {
    sendUpcomingBookingReminders(60).catch((err) => {
      console.error('Reminder sweep error:', err.message);
    });
  }, 5 * 60 * 1000);

  server.listen(env.PORT, () => {
    console.log(`🚀 CampusPulse API running on port ${env.PORT} (${env.NODE_ENV})`);
  });

  const shutdown = async (signal) => {
    console.log(`\nReceived ${signal}. Shutting down gracefully...`);
    clearInterval(reminderInterval);
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

startServer().catch((err) => {
  console.error('❌ Failed to start CampusPulse server:', err);
  process.exit(1);
});
