import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import { getDb } from './server/store.ts';
import { authRouter } from './server/routes/authRoutes.ts';
import { coreOpsRouter } from './server/routes/coreOpsRoutes.ts';
import { schedulingRouter } from './server/routes/schedulingRoutes.ts';
import { learningFinanceRouter } from './server/routes/learningFinanceRoutes.ts';
import { buildUserManualPdf } from './server/manualPdf.ts';

dotenv.config();

async function startServer() {
  // Initialize persisted database store safely on boot
  getDb();

  const app = express();
  const PORT = Number(process.env.PORT || 3000);
  const HOST = process.env.HOST || '0.0.0.0';

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '8mb' }));

  // Scoped CORS for LAN / configured origins (no wildcard on authenticated endpoints)
  const configuredOrigins = (process.env.CORS_ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && (configuredOrigins.includes(origin) || origin.startsWith('http://192.168.') || origin.startsWith('http://10.') || origin.includes('localhost'))) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // Health endpoint
  app.get('/api/v1/health', (_req, res) => {
    res.json({ status: 'ok', service: 'FirstGear API', timestamp: new Date().toISOString() });
  });

  // Downloadable User Manual PDF (generated cleanly via PDFKit)
  app.get('/api/v1/manual/pdf', async (_req, res) => {
    try {
      const pdfBuffer = await buildUserManualPdf();
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', 'attachment; filename="FirstGear_User_Manual.pdf"');
      res.setHeader('Cache-Control', 'no-store');
      res.send(pdfBuffer);
    } catch (err) {
      console.error('[FirstGear Manual PDF Error]', err);
      res.status(500).json({ error: 'Unable to generate user manual PDF.' });
    }
  });

  // Mount REST API v1 routers
  app.use('/api/v1', authRouter);
  app.use('/api/v1', coreOpsRouter);
  app.use('/api/v1', schedulingRouter);
  app.use('/api/v1', learningFinanceRouter);

  // Unknown API route handler
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  const distDir = path.resolve(process.cwd(), 'dist');
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(distDir);

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  // Safe error handler (never leaks stack traces to clients)
  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('[FirstGear Server Error]', err);
    res.status(500).json({ error: 'An unexpected server error occurred.' });
  });

  app.listen(PORT, HOST, () => {
    console.log(`FirstGear server running at http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start FirstGear server:', err);
  process.exit(1);
});
