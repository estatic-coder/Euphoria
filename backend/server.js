import dns from 'dns';
import net from 'net';
import dotenv from 'dotenv';

// Prefer IPv4 first and disable Happy Eyeballs IPv6 stalls on networks without IPv6 routing
dns.setDefaultResultOrder('ipv4first');
if (typeof net.setDefaultAutoSelectFamily === 'function') {
  net.setDefaultAutoSelectFamily(false);
}

dotenv.config();

import express from 'express';
import cors from 'cors';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import connectDB from './src/config/db.js';
import playlistRoutes from './src/routes/playlist.routes.js';
import downloadRoutes from './src/routes/download.routes.js';
import authRoutes from './src/routes/auth.routes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

// Middleware
const devOrigins = ['http://localhost:5173', 'http://localhost:5174', 'http://localhost:5175'];
const allowedOrigin = process.env.FRONTEND_URL || devOrigins;
app.use(
  cors({
    origin: (origin, callback) => {
      // Allow same-origin / non-browser requests and localhost desktop origins
      if (!origin || origin.startsWith('http://127.0.0.1:') || origin.startsWith('http://localhost:')) {
        return callback(null, true);
      }
      if (Array.isArray(allowedOrigin) ? allowedOrigin.includes(origin) : allowedOrigin === origin) {
        return callback(null, true);
      }
      return callback(new Error('Not allowed by CORS'));
    },
    credentials: true,
  })
);
app.use(express.json());

// Serve downloaded audio files statically
const downloadsDir = process.env.DOWNLOADS_DIR
  ? path.resolve(process.env.DOWNLOADS_DIR)
  : path.join(__dirname, 'downloads');
app.use('/downloads', express.static(downloadsDir));

// Routes
app.use('/api', playlistRoutes);
app.use('/api', downloadRoutes);
app.use('/api/auth', authRoutes);

// Health check
app.get('/health', (req, res) =>
  res.json({
    status: 'ok',
    app: 'Euphoria',
    dbConnected: mongoose.connection.readyState === 1,
  })
);

// Serve built React frontend in desktop / single-server mode
const frontendDist = process.env.FRONTEND_DIST
  ? path.resolve(process.env.FRONTEND_DIST)
  : path.resolve(__dirname, '../frontend/dist');

if (process.env.SERVE_FRONTEND === 'true' && fs.existsSync(frontendDist)) {
  app.use(express.static(frontendDist));
  app.get(/^\/(?!api|downloads|health).*/, (req, res) => {
    res.sendFile(path.join(frontendDist, 'index.html'));
  });
}

// Start server first (so Render / Electron detects the port), then connect to DB
const PORT = process.env.PORT !== undefined ? Number(process.env.PORT) : 5001;
const HOST = process.env.HOST || '0.0.0.0';

const server = app.listen(PORT, HOST, () => {
  const actualPort = server.address()?.port || PORT;
  console.log(`\n🎵 Euphoria backend running on http://${HOST}:${actualPort}`);
  if (process.send) {
    process.send({ type: 'ready', port: actualPort });
  }
  connectDB().catch((err) => console.error('MongoDB connection error:', err.message));
});
