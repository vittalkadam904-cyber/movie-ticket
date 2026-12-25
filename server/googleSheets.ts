import { google, sheets_v4 } from 'googleapis';

export const SPREADSHEET_TITLE = 'MINI CINEMA — MANAGEMENT RECORDS';

export const SHEET_TABS = {
  BOOKINGS: 'BOOKINGS',
  TICKETS: 'TICKETS',
  SCAN_HISTORY: 'SCAN HISTORY',
  INVENTORY: 'INVENTORY',
} as const;

export const SHEET_HEADERS: Record<string, string[]> = {
  [SHEET_TABS.BOOKINGS]: [
    'Booking ID',
    'Customer Name',
    'Mobile Number',
    'Booking Date',
    'Show Date',
    'Show Time',
    'Premium Bed Quantity',
    'Normal Chair Quantity',
    'Total Tickets',
    'Total Amount',
    'Payment Status',
    'Booking Status',
  ],
  [SHEET_TABS.TICKETS]: [
    'Ticket ID',
    'Booking ID',
    'Customer Name',
    'Ticket Category',
    'Ticket Price',
    'Ticket Status',
    'Generated Date',
    'Scan Date',
    'Cancellation Status',
  ],
  [SHEET_TABS.SCAN_HISTORY]: [
    'Scan Event ID',
    'Ticket ID',
    'Booking ID',
    'Customer Name',
    'Scan Result',
    'Rejection Reason',
    'Scan Date',
    'Scan Time',
    'Staff Account',
  ],
  [SHEET_TABS.INVENTORY]: [
    'Ticket Category',
    'Total Capacity',
    'Booked Quantity',
    'Used Quantity',
    'Available Quantity',
    'Ticket Price',
    'Last Updated',
  ],
};

export interface SheetsSyncEventInput {
  eventId: string;
  entityType: 'BOOKING' | 'TICKET' | 'SCAN' | 'INVENTORY';
  entityId: string;
  payload: Record<string, unknown>;
}

export interface SheetsStatusResult {
  connected: boolean;
  status: 'CONNECTED' | 'DISCONNECTED' | 'ERROR';
  spreadsheetId: string | null;
  spreadsheetUrl: string | null;
  spreadsheetTitle: string | null;
  serviceAccountEmail: string | null;
  missingSecrets: string[];
  message: string;
}

const SPREADSHEET_ID_PATTERN = /^[a-zA-Z0-9_-]{10,120}$/;

/** Prevent spreadsheet formula injection from user-supplied text fields. */
export function sanitizeSheetCell(value: unknown): string | number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  const str = String(value ?? '').replace(/\r?\n/g, ' ').trim();
  if (/^[=+\-@\t]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

function readSheetsConfig(): {
  spreadsheetId: string | null;
  credentials: Record<string, unknown> | null;
  serviceAccountEmail: string | null;
  missingSecrets: string[];
  parseError?: string;
} {
  const rawSpreadsheetId = (process.env.GOOGLE_SHEETS_SPREADSHEET_ID || '').trim();
  const rawCredentials = (process.env.GOOGLE_SERVICE_ACCOUNT_JSON || '').trim();
  const missingSecrets: string[] = [];

  if (!rawSpreadsheetId) missingSecrets.push('GOOGLE_SHEETS_SPREADSHEET_ID');
  if (!rawCredentials) missingSecrets.push('GOOGLE_SERVICE_ACCOUNT_JSON');

  if (rawSpreadsheetId && !SPREADSHEET_ID_PATTERN.test(rawSpreadsheetId)) {
    return {
      spreadsheetId: null,
      credentials: null,
      serviceAccountEmail: null,
      missingSecrets,
      parseError: 'GOOGLE_SHEETS_SPREADSHEET_ID contains invalid characters.',
    };
  }

  let credentials: Record<string, unknown> | null = null;
  let serviceAccountEmail: string | null = null;

  if (rawCredentials) {
    try {
      const parsed = JSON.parse(rawCredentials) as Record<string, unknown>;
      if (
        typeof parsed.client_email !== 'string' ||
        typeof parsed.private_key !== 'string'
      ) {
        return {
          spreadsheetId: rawSpreadsheetId || null,
          credentials: null,
          serviceAccountEmail: null,
          missingSecrets,
          parseError:
            'GOOGLE_SERVICE_ACCOUNT_JSON must contain valid client_email and private_key fields.',
        };
      }
      credentials = parsed;
      serviceAccountEmail = parsed.client_email;
    } catch {
      return {
        spreadsheetId: rawSpreadsheetId || null,
        credentials: null,
        serviceAccountEmail: null,
        missingSecrets,
        parseError: 'GOOGLE_SERVICE_ACCOUNT_JSON is not valid JSON.',
      };
    }
  }

  return {
    spreadsheetId: rawSpreadsheetId || null,
    credentials,
    serviceAccountEmail,
    missingSecrets,
  };
}

let cachedClient: { key: string; sheets: sheets_v4.Sheets; spreadsheetId: string } | null = null;

function getSheetsClient(): { sheets: sheets_v4.Sheets; spreadsheetId: string } {
  const cfg = readSheetsConfig();
  if (cfg.parseError) {
    throw new Error(cfg.parseError);
  }
  if (!cfg.spreadsheetId || !cfg.credentials) {
    throw new Error(
      `Missing required secrets: ${cfg.missingSecrets.join(', ')}.`,
    );
  }

  const cacheKey = `${cfg.spreadsheetId}:${cfg.serviceAccountEmail}`;
  if (cachedClient && cachedClient.key === cacheKey) {
    return { sheets: cachedClient.sheets, spreadsheetId: cachedClient.spreadsheetId };
  }

  const auth = new google.auth.GoogleAuth({
    credentials: cfg.credentials,
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
  });
  const sheets = google.sheets({ version: 'v4', auth });
  cachedClient = { key: cacheKey, sheets, spreadsheetId: cfg.spreadsheetId };
  return { sheets, spreadsheetId: cfg.spreadsheetId };
}

async function withRetry<T>(fn: () => Promise<T>, maxAttempts = 3): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      if (attempt < maxAttempts) {
        const delayMs = 300 * Math.pow(2, attempt - 1);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
  }
  throw lastError;
}

export async function getGoogleSheetsStatus(): Promise<SheetsStatusResult> {
  const cfg = readSheetsConfig();
  if (cfg.parseError) {
    return {
      connected: false,
      status: 'ERROR',
      spreadsheetId: cfg.spreadsheetId,
      spreadsheetUrl: cfg.spreadsheetId
        ? `https://docs.google.com/spreadsheets/d/${cfg.spreadsheetId}/edit`
        : null,
      spreadsheetTitle: null,
      serviceAccountEmail: cfg.serviceAccountEmail,
      missingSecrets: cfg.missingSecrets,
      message: cfg.parseError,
    };
  }
  if (cfg.missingSecrets.length > 0 || !cfg.spreadsheetId) {
    return {
      connected: false,
      status: 'DISCONNECTED',
      spreadsheetId: cfg.spreadsheetId,
      spreadsheetUrl: cfg.spreadsheetId
        ? `https://docs.google.com/spreadsheets/d/${cfg.spreadsheetId}/edit`
        : null,
      spreadsheetTitle: null,
      serviceAccountEmail: cfg.serviceAccountEmail,
      missingSecrets: cfg.missingSecrets,
      message: `Configure ${cfg.missingSecrets.join(' and ')} in AI Studio Settings → Secrets, then share the spreadsheet with the service account as Editor.`,
    };
  }

  try {
    const { sheets, spreadsheetId } = getSheetsClient();
    const meta = await withRetry(() =>
      sheets.spreadsheets.get({
        spreadsheetId,
        fields: 'properties.title,sheets.properties.title',
      }),
    );
    const title = meta.data.properties?.title || SPREADSHEET_TITLE;
    return {
      connected: true,
      status: 'CONNECTED',
      spreadsheetId,
      spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
      spreadsheetTitle: title,
      serviceAccountEmail: cfg.serviceAccountEmail,
      missingSecrets: [],
      message: 'Connected to Google Sheets API.',
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to reach Google Sheets API.';
    return {
      connected: false,
      status: 'ERROR',
      spreadsheetId: cfg.spreadsheetId,
      spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${cfg.spreadsheetId}/edit`,
      spreadsheetTitle: null,
      serviceAccountEmail: cfg.serviceAccountEmail,
      missingSecrets: [],
      message: msg.slice(0, 260),
    };
  }
}

export async function ensureSpreadsheetStructure(): Promise<{
  createdTabs: string[];
  spreadsheetUrl: string;
}> {
  const { sheets, spreadsheetId } = getSheetsClient();
  const meta = await withRetry(() =>
    sheets.spreadsheets.get({
      spreadsheetId,
      fields: 'sheets.properties(sheetId,title)',
    }),
  );

  const existingTitles = new Set(
    (meta.data.sheets || [])
      .map((s) => s.properties?.title)
      .filter((t): t is string => Boolean(t)),
  );

  const requiredTabs = Object.values(SHEET_TABS);
  const missingTabs = requiredTabs.filter((t) => !existingTitles.has(t));

  if (missingTabs.length > 0) {
    await withRetry(() =>
      sheets.spreadsheets.batchUpdate({
        spreadsheetId,
        requestBody: {
          requests: missingTabs.map((title) => ({
            addSheet: {
              properties: {
                title,
                gridProperties: { frozenRowCount: 1 },
              },
            },
          })),
        },
      }),
    );
  }

  for (const tab of requiredTabs) {
    const headers = SHEET_HEADERS[tab];
    await withRetry(() =>
      sheets.spreadsheets.values.update({
        spreadsheetId,
        range: `'${tab}'!A1:${String.fromCharCode(64 + headers.length)}1`,
        valueInputOption: 'RAW',
        requestBody: { values: [headers] },
      }),
    );
  }

  return {
    createdTabs: missingTabs,
    spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
  };
}

function buildRowForEvent(event: SheetsSyncEventInput): {
  tab: string;
  key: string;
  row: (string | number)[];
} {
  const p = event.payload || {};

  if (event.entityType === 'BOOKING') {
    const bookingId = String(p.bookingId || event.entityId);
    return {
      tab: SHEET_TABS.BOOKINGS,
      key: bookingId,
      row: [
        sanitizeSheetCell(bookingId),
        sanitizeSheetCell(p.customerName),
        sanitizeSheetCell(p.mobile),
        sanitizeSheetCell(p.bookingDate),
        sanitizeSheetCell(p.showDate),
        sanitizeSheetCell(p.showTime),
        sanitizeSheetCell(Number(p.premiumBedQty || 0)),
        sanitizeSheetCell(Number(p.normalChairQty || 0)),
        sanitizeSheetCell(Number(p.totalTickets || 0)),
        sanitizeSheetCell(Number(p.totalAmount || 0)),
        sanitizeSheetCell(p.paymentStatus || 'PAY_AT_COUNTER'),
        sanitizeSheetCell(p.bookingStatus || 'CONFIRMED'),
      ],
    };
  }

  if (event.entityType === 'TICKET') {
    // Defense in depth: never persist secret QR token in Google Sheets
    const ticketId = String(p.ticketId || event.entityId);
    return {
      tab: SHEET_TABS.TICKETS,
      key: ticketId,
      row: [
        sanitizeSheetCell(ticketId),
        sanitizeSheetCell(p.bookingId),
        sanitizeSheetCell(p.customerName),
        sanitizeSheetCell(p.categoryLabel || p.category),
        sanitizeSheetCell(Number(p.price || 0)),
        sanitizeSheetCell(p.status || 'UNUSED'),
        sanitizeSheetCell(p.generatedDate),
        sanitizeSheetCell(p.scanDate || ''),
        sanitizeSheetCell(p.cancellationStatus || 'ACTIVE'),
      ],
    };
  }

  if (event.entityType === 'SCAN') {
    const scanEventId = String(p.scanEventId || event.entityId);
    return {
      tab: SHEET_TABS.SCAN_HISTORY,
      key: scanEventId,
      row: [
        sanitizeSheetCell(scanEventId),
        sanitizeSheetCell(p.ticketId),
        sanitizeSheetCell(p.bookingId || ''),
        sanitizeSheetCell(p.customerName || ''),
        sanitizeSheetCell(p.scanResult),
        sanitizeSheetCell(p.rejectionReason || ''),
        sanitizeSheetCell(p.scanDate),
        sanitizeSheetCell(p.scanTime),
        sanitizeSheetCell(p.staffAccount),
      ],
    };
  }

  // INVENTORY
  const categoryName = String(p.categoryName || event.entityId);
  return {
    tab: SHEET_TABS.INVENTORY,
    key: categoryName,
    row: [
      sanitizeSheetCell(categoryName),
      sanitizeSheetCell(Number(p.totalCapacity || 0)),
      sanitizeSheetCell(Number(p.bookedQuantity || 0)),
      sanitizeSheetCell(Number(p.usedQuantity || 0)),
      sanitizeSheetCell(Number(p.availableQuantity || 0)),
      sanitizeSheetCell(Number(p.ticketPrice || 0)),
      sanitizeSheetCell(p.lastUpdated || new Date().toISOString()),
    ],
  };
}

/** Idempotent upsert by matching unique ID in Column A (no duplicate rows). */
async function upsertRowById(
  sheets: sheets_v4.Sheets,
  spreadsheetId: string,
  tab: string,
  key: string,
  row: (string | number)[],
): Promise<'updated' | 'appended'> {
  const columnRes = await withRetry(() =>
    sheets.spreadsheets.values.get({
      spreadsheetId,
      range: `'${tab}'!A:A`,
    }),
  );

  const values = columnRes.data.values || [];
  const normalizedKey = String(sanitizeSheetCell(key));
  const rowIndex = values.findIndex((r, idx) => idx > 0 && String(r[0] ?? '') === normalizedKey);
  const lastCol = String.fromCharCode(64 + row.length);

  if (rowIndex > 0) {
    const sheetRowNumber = rowIndex + 1;
    await withRetry(() =>
      sheets.spreadsheets.values.update({
        spreadsheetId,
        range: `'${tab}'!A${sheetRowNumber}:${lastCol}${sheetRowNumber}`,
        valueInputOption: 'RAW',
        requestBody: { values: [row] },
      }),
    );
    return 'updated';
  }

  await withRetry(() =>
    sheets.spreadsheets.values.append({
      spreadsheetId,
      range: `'${tab}'!A:${lastCol}`,
      valueInputOption: 'RAW',
      insertDataOption: 'INSERT_ROWS',
      requestBody: { values: [row] },
    }),
  );
  return 'appended';
}

export async function syncEventsToGoogleSheets(
  events: SheetsSyncEventInput[],
): Promise<{
  results: { eventId: string; ok: boolean; action?: 'updated' | 'appended'; error?: string }[];
  syncedCount: number;
  failedCount: number;
}> {
  const cfg = readSheetsConfig();
  if (cfg.parseError || cfg.missingSecrets.length > 0 || !cfg.spreadsheetId) {
    const reason = cfg.parseError || `Missing secrets: ${cfg.missingSecrets.join(', ')}`;
    return {
      results: events.map((ev) => ({ eventId: ev.eventId, ok: false, error: reason })),
      syncedCount: 0,
      failedCount: events.length,
    };
  }

  const { sheets, spreadsheetId } = getSheetsClient();
  await ensureSpreadsheetStructure();

  const results: {
    eventId: string;
    ok: boolean;
    action?: 'updated' | 'appended';
    error?: string;
  }[] = [];

  for (const event of events) {
    try {
      const { tab, key, row } = buildRowForEvent(event);
      const action = await upsertRowById(sheets, spreadsheetId, tab, key, row);
      results.push({ eventId: event.eventId, ok: true, action });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sheets write failed.';
      results.push({ eventId: event.eventId, ok: false, error: msg.slice(0, 260) });
    }
  }

  const syncedCount = results.filter((r) => r.ok).length;
  return {
    results,
    syncedCount,
    failedCount: results.length - syncedCount,
  };
}
