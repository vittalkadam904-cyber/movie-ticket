import express from 'express';
import dotenv from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import {
  ensureSpreadsheetStructure,
  getGoogleSheetsStatus,
  syncEventsToGoogleSheets,
  type SheetsSyncEventInput,
} from './server/googleSheets.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Read Firebase projectId strictly to verify Firebase ID tokens (no IAM required).
function loadFirebaseProjectId(): string | null {
  try {
    const configPath = path.join(__dirname, 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) return null;
    const parsed = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as { projectId?: string };
    if (parsed.projectId && parsed.projectId !== 'remixed-project-id') {
      return parsed.projectId;
    }
    return null;
  } catch {
    return null;
  }
}

const projectId = loadFirebaseProjectId();
const adminApp = projectId
  ? getApps().length
    ? getApp()
    : initializeApp({ projectId })
  : null;

const BOOTSTRAP_ADMIN_EMAIL = 'vittalkadam904@gmail.com';

async function verifyBearerToken(req: express.Request): Promise<{
  uid: string;
  email: string;
  emailVerified: boolean;
} | null> {
  if (!adminApp) return null;
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;
  try {
    const decoded = await getAuth(adminApp).verifyIdToken(token);
    return {
      uid: decoded.uid,
      email: decoded.email || '',
      emailVerified: Boolean(decoded.email_verified),
    };
  } catch {
    return null;
  }
}

// Simple in-memory rate limiter for the best-effort public booking sync endpoint
const syncRateMap = new Map<string, { count: number; resetAt: number }>();
function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const entry = syncRateMap.get(key);
  if (!entry || entry.resetAt <= now) {
    syncRateMap.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= maxRequests) return false;
  entry.count += 1;
  return true;
}

const ALLOWED_ENTITY_TYPES = new Set(['BOOKING', 'TICKET', 'SCAN', 'INVENTORY']);
const ID_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;

function sanitizeIncomingEvents(raw: unknown): SheetsSyncEventInput[] {
  if (!Array.isArray(raw)) return [];
  const cleaned: SheetsSyncEventInput[] = [];
  for (const item of raw.slice(0, 50)) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const eventId = String(obj.eventId || '');
    const entityType = String(obj.entityType || '');
    const entityId = String(obj.entityId || '');
    if (!ID_PATTERN.test(eventId) || !ALLOWED_ENTITY_TYPES.has(entityType) || !ID_PATTERN.test(entityId)) {
      continue;
    }
    const payload =
      obj.payload && typeof obj.payload === 'object' && !Array.isArray(obj.payload)
        ? { ...(obj.payload as Record<string, unknown>) }
        : {};
    // Strip any QR token field defensively so secrets never touch Google Sheets
    delete payload.qrToken;
    delete payload.shareToken;
    cleaned.push({
      eventId,
      entityType: entityType as SheetsSyncEventInput['entityType'],
      entityId,
      payload,
    });
  }
  return cleaned;
}

async function createServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '256kb' }));

  // Lightweight health check
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Protected Admin/Staff: Google Sheets connection status
  app.get('/api/sheets/status', async (req, res) => {
    const user = await verifyBearerToken(req);
    if (!user || !user.emailVerified) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const status = await getGoogleSheetsStatus();
    res.json(status);
  });

  // Protected Admin: Ensure 4 tabs and column headers exist
  app.post('/api/sheets/setup', async (req, res) => {
    const user = await verifyBearerToken(req);
    if (!user || !user.emailVerified || user.email !== BOOTSTRAP_ADMIN_EMAIL) {
      res.status(403).json({ error: 'Administrator access required.' });
      return;
    }
    try {
      const result = await ensureSpreadsheetStructure();
      res.json({ ok: true, ...result });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to initialize spreadsheet tabs.';
      res.status(500).json({ ok: false, error: message });
    }
  });

  // Protected Staff/Admin: Flush pending sync_queue events to Google Sheets
  app.post('/api/sheets/sync', async (req, res) => {
    const user = await verifyBearerToken(req);
    if (!user || !user.emailVerified) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const events = sanitizeIncomingEvents(req.body?.events);
    if (events.length === 0) {
      res.json({ results: [], syncedCount: 0, failedCount: 0 });
      return;
    }
    const result = await syncEventsToGoogleSheets(events);
    res.json(result);
  });

  // Best-effort booking sync trigger (validates strict schema, strips QR tokens, rate-limited)
  app.post('/api/sheets/sync-booking', async (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(ip, 20, 60_000)) {
      res.status(429).json({ ok: false, error: 'Rate limit exceeded.' });
      return;
    }
    const events = sanitizeIncomingEvents(req.body?.events).filter(
      (ev) => ev.entityType === 'BOOKING' || ev.entityType === 'TICKET' || ev.entityType === 'INVENTORY',
    );
    if (events.length === 0) {
      res.status(400).json({ ok: false, error: 'No valid sync events provided.' });
      return;
    }
    const result = await syncEventsToGoogleSheets(events);
    res.json(result);
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`Mini Cinema server listening on http://localhost:${port}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
