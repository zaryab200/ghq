import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { config, corsOrigin } from './config/env.js';
import publicRoutes from './routes/public.js';
import authRoutes from './routes/auth.js';
import stationRoutes from './routes/stations.js';
import reservationRoutes from './routes/reservations.js';
import operatorRoutes from './routes/operator.js';
import adminRoutes from './routes/admin.js';
import geocodeRoutes from './routes/geocode.js';
import { errorHandler, notFoundHandler } from './middleware/error.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(helmet({ contentSecurityPolicy: false, crossOriginEmbedderPolicy: false }));
  app.use(cors({ origin: corsOrigin, credentials: true }));
  app.use(express.json({ limit: '200kb' }));
  if (!config.isTest) app.use(morgan(config.isProd ? 'combined' : 'dev'));

  app.use('/api', publicRoutes);
  app.use('/api/auth', authRoutes);
  app.use('/api/stations', stationRoutes);
  app.use('/api/reservations', reservationRoutes);
  app.use('/api/operator', operatorRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/geocode', geocodeRoutes);
  app.use('/api', notFoundHandler);

  // Production: serve the built React app from client/dist (single-server deployment)
  const clientDist = path.resolve(__dirname, '../../client/dist');
  if (fs.existsSync(clientDist)) {
    app.use(express.static(clientDist, { maxAge: '1h', index: false }));
    app.get(/^(?!\/api|\/socket\.io).*/, (_req, res) => res.sendFile(path.join(clientDist, 'index.html')));
  }

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
