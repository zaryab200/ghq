import http from 'node:http';
import { createApp } from './app.js';
import { config, corsOrigin } from './config/env.js';
import { initSocket } from './socket/index.js';
import { startReservationJobs } from './services/reservationJobs.js';
import { pool } from './db/pool.js';

const app = createApp();
const server = http.createServer(app);
initSocket(server, corsOrigin);

server.listen(config.port, async () => {
  try {
    await pool.query('SELECT 1');
    console.log(`⚡ ChargeFinder API listening on http://localhost:${config.port} (database connected)`);
    startReservationJobs();
  } catch (err) {
    console.error('Could not connect to PostgreSQL:', err.message);
    console.error('Check DATABASE_URL in server/.env and that PostgreSQL is running.');
  }
});

const shutdown = () => {
  server.close(() => pool.end().then(() => process.exit(0)));
  setTimeout(() => process.exit(0), 5000).unref();
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
