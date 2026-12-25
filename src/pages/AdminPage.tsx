import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Download,
  ExternalLink,
  LogOut,
  RefreshCw,
  ScanLine,
  Search,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  AdminRole,
  BookingRecord,
  GoogleSheetsStatus,
  Inventory,
  ScanHistoryRecord,
  ShowConfig,
  SyncQueueRecord,
  TicketRecord,
} from '../types/cinema';
import {
  buildCsvDocument,
  CATEGORY_LABELS,
  formatRupees,
  formatTimestamp,
  getAvailableCounts,
} from '../lib/cinemaRules';
import {
  cancelTicket,
  ensureDefaultConfigIfAdmin,
  fetchAdminDashboardData,
  fetchGoogleSheetsStatus,
  saveInventorySettings,
  saveShowSettings,
  syncPendingRecordsToSheets,
  updateBookingPaymentStatus,
  updateTicketPaymentStatus,
} from '../lib/cinemaService';
import { formatAuthError, signInWithGoogle, signInWithGoogleRedirect, signOutUser } from '../lib/firebase';
import { isLikelyInAppBrowser, type AuthErrorInfo } from '../lib/authErrors';
import { GoogleSignInButton } from '../components/GoogleSignInButton';
import { AuthErrorNotice } from '../components/AuthErrorNotice';

interface AdminPageProps {
  user: User | null;
  role: AdminRole | null;
  authReady: boolean;
  show: ShowConfig;
  inventory: Inventory;
  initialAuthError?: AuthErrorInfo | null;
  onClearInitialAuthError?: () => void;
  onNavigate: (path: string) => void;
}

type AdminTab = 'bookings' | 'tickets' | 'inventory' | 'scans' | 'settings';

export function AdminPage({
  user,
  role,
  authReady,
  show,
  inventory,
  initialAuthError = null,
  onClearInitialAuthError,
  onNavigate,
}: AdminPageProps) {
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<AuthErrorInfo | null>(null);
  const activeAuthError = authError || initialAuthError;
  const inAppBrowser =
    typeof navigator !== 'undefined' && isLikelyInAppBrowser(navigator.userAgent);
  const [tab, setTab] = useState<AdminTab>('bookings');
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [searchTerm, setSearchTerm] = useState('');

  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [tickets, setTickets] = useState<TicketRecord[]>([]);
  const [scans, setScans] = useState<ScanHistoryRecord[]>([]);
  const [pendingSyncs, setPendingSyncs] = useState<SyncQueueRecord[]>([]);
  const [lastSyncedAt, setLastSyncedAt] = useState<unknown | null>(null);
  const [sheetsStatus, setSheetsStatus] = useState<GoogleSheetsStatus | null>(null);
  const [syncingSheets, setSyncingSheets] = useState(false);

  // Cancel confirmation modal state (no window.confirm)
  const [cancelTarget, setCancelTarget] = useState<TicketRecord | null>(null);

  // Inventory form state
  const [invForm, setInvForm] = useState({
    premiumBedsTotal: inventory.premiumBedsTotal,
    premiumBedPrice: inventory.premiumBedPrice,
    normalChairsTotal: inventory.normalChairsTotal,
    normalChairPrice: inventory.normalChairPrice,
  });

  // Show form state
  const [showForm, setShowForm] = useState({
    title: show.title,
    subtitle: show.subtitle,
    showDate: show.showDate,
    showTime: show.showTime,
    venue: show.venue,
  });

  useEffect(() => {
    setInvForm({
      premiumBedsTotal: inventory.premiumBedsTotal,
      premiumBedPrice: inventory.premiumBedPrice,
      normalChairsTotal: inventory.normalChairsTotal,
      normalChairPrice: inventory.normalChairPrice,
    });
  }, [inventory]);

  useEffect(() => {
    setShowForm({
      title: show.title,
      subtitle: show.subtitle,
      showDate: show.showDate,
      showTime: show.showTime,
      venue: show.venue,
    });
  }, [show]);

  const loadAll = useCallback(async () => {
    if (!user || !role) return;
    setLoading(true);
    try {
      if (role === 'ADMIN') {
        await ensureDefaultConfigIfAdmin();
      }
      const [data, sheets] = await Promise.all([
        fetchAdminDashboardData(),
        fetchGoogleSheetsStatus(),
      ]);
      setBookings(data.bookings);
      setTickets(data.tickets);
      setScans(data.scans);
      setPendingSyncs(data.pendingSyncs);
      setLastSyncedAt(data.lastSyncedAt);
      setSheetsStatus(sheets);
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to load dashboard records.',
      });
    } finally {
      setLoading(false);
    }
  }, [user, role]);

  useEffect(() => {
    if (authReady && user && role) {
      void loadAll();
    }
  }, [authReady, user, role, loadAll]);

  // Derived real statistics (no placeholder stats)
  const stats = useMemo(() => {
    const activeTickets = tickets.filter((t) => t.status !== 'CANCELLED');
    const usedCount = tickets.filter((t) => t.status === 'USED').length;
    const unusedCount = tickets.filter((t) => t.status === 'UNUSED').length;
    const revenue = activeTickets.reduce((sum, t) => sum + (t.price || 0), 0);
    const { premiumBedsAvailable, normalChairsAvailable } = getAvailableCounts(inventory);
    return {
      sold: activeTickets.length,
      used: usedCount,
      unused: unusedCount,
      revenue,
      premiumBedsAvailable,
      normalChairsAvailable,
    };
  }, [tickets, inventory]);

  const filteredBookings = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return bookings;
    return bookings.filter(
      (b) =>
        b.bookingId.toLowerCase().includes(q) ||
        b.customerName.toLowerCase().includes(q) ||
        b.mobile.toLowerCase().includes(q),
    );
  }, [bookings, searchTerm]);

  const filteredTickets = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return tickets;
    return tickets.filter(
      (t) =>
        t.ticketId.toLowerCase().includes(q) ||
        t.bookingId.toLowerCase().includes(q) ||
        t.customerName.toLowerCase().includes(q) ||
        t.mobile.toLowerCase().includes(q),
    );
  }, [tickets, searchTerm]);

  const handleSignIn = async () => {
    setSigningIn(true);
    setAuthError(null);
    onClearInitialAuthError?.();
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(formatAuthError(err));
    } finally {
      setSigningIn(false);
    }
  };

  const handleRedirectSignIn = async () => {
    setSigningIn(true);
    setAuthError(null);
    onClearInitialAuthError?.();
    try {
      await signInWithGoogleRedirect();
    } catch (err) {
      setAuthError(formatAuthError(err));
      setSigningIn(false);
    }
  };

  const handleConfirmCancelTicket = async () => {
    if (!cancelTarget) return;
    try {
      await cancelTicket(cancelTarget.ticketId);
      setNotice({ type: 'ok', text: `Ticket ${cancelTarget.ticketId} cancelled and seat restored.` });
      setCancelTarget(null);
      await loadAll();
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to cancel ticket.',
      });
      setCancelTarget(null);
    }
  };

  const handleSaveInventory = async (e: FormEvent) => {
    e.preventDefault();
    setNotice(null);
    try {
      await saveInventorySettings(invForm);
      setNotice({ type: 'ok', text: 'Inventory capacities and ticket prices updated.' });
      await loadAll();
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to update inventory.',
      });
    }
  };

  const handleSaveShow = async (e: FormEvent) => {
    e.preventDefault();
    setNotice(null);
    try {
      await saveShowSettings(showForm);
      setNotice({ type: 'ok', text: 'Show details saved.' });
      await loadAll();
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to update show details.',
      });
    }
  };

  const handleSyncNow = async () => {
    setSyncingSheets(true);
    setNotice(null);
    try {
      const res = await syncPendingRecordsToSheets(pendingSyncs);
      if (res.error) {
        setNotice({ type: 'err', text: res.error });
      } else if (pendingSyncs.length === 0) {
        const status = await fetchGoogleSheetsStatus();
        setSheetsStatus(status);
        setNotice({ type: 'ok', text: 'No pending records to synchronize.' });
      } else if (res.failedCount > 0) {
        setNotice({
          type: 'err',
          text: `Synced ${res.syncedCount}, failed ${res.failedCount}. Verify Google Sheets secrets and sharing permissions.`,
        });
      } else {
        setNotice({
          type: 'ok',
          text: `Synchronized ${res.syncedCount} record${res.syncedCount === 1 ? '' : 's'} to Google Sheets.`,
        });
      }
      await loadAll();
    } finally {
      setSyncingSheets(false);
    }
  };

  const exportCsv = (filename: string, headers: string[], rows: unknown[][]) => {
    const csv = buildCsvDocument(headers, rows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!authReady) {
    return (
      <section className="max-w-lg mx-auto px-5 py-24 text-center text-sm text-[#63605A]">
        Checking administrator session…
      </section>
    );
  }

  if (!user || !role) {
    return (
      <section className="max-w-md mx-auto px-5 py-20 text-center animate-editorial-enter">
        <p className="text-xs tracking-[0.14em] uppercase text-[#8C6F47] mb-3">
          Management Console
        </p>
        <h1 className="font-display text-4xl font-medium text-[#141311] mb-3">
          Admin &amp; Staff Login
        </h1>
        <p className="text-sm text-[#63605A] leading-relaxed mb-8">
          {user && !role
            ? `Signed in as ${user.email}, which does not have administrator or scanning permissions.`
            : 'Sign in with your authorized administrator Google account to manage bookings, inventory, QR scans, and Google Sheets synchronization.'}
        </p>
        {activeAuthError && (
          <AuthErrorNotice
            error={activeAuthError}
            onTryRedirect={() => void handleRedirectSignIn()}
            disabled={signingIn}
          />
        )}
        <div className="flex flex-col gap-3 items-center">
          {!user ? (
            <>
              <GoogleSignInButton onClick={handleSignIn} disabled={signingIn} />
              {inAppBrowser && (
                <p className="mt-2 text-[11px] text-[#63605A] leading-relaxed max-w-xs">
                  Tip: If Google Sign-In is blocked inside this app, tap the menu (⋮) and choose &ldquo;Open in Chrome&rdquo; or Safari.
                </p>
              )}
            </>
          ) : (
            <button
              type="button"
              onClick={() => void signOutUser()}
              className="px-6 py-3 border border-[#D4CEC2] text-sm font-medium text-[#141311] hover:border-[#8C6F47] cursor-pointer"
            >
              Sign out &amp; switch account
            </button>
          )}
        </div>
      </section>
    );
  }

  return (
    <section className="max-w-6xl mx-auto px-5 sm:px-8 py-10 lg:py-14 animate-editorial-enter">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-6 border-b border-[#DFD9CE] pb-6 mb-8">
        <div>
          <p className="text-xs tracking-[0.14em] uppercase text-[#8C6F47] mb-2">
            Operations · {user.email}
          </p>
          <h1 className="font-display text-4xl sm:text-5xl font-medium tracking-tight text-[#141311]">
            Admin Dashboard
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('/scanner')}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#141311] text-[#F7F5F0] text-xs font-medium uppercase tracking-[0.08em] hover:bg-[#2B2925] cursor-pointer"
          >
            <ScanLine className="w-3.5 h-3.5" />
            Open Scanner
          </button>
          <button
            type="button"
            onClick={() => void loadAll()}
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2.5 border border-[#D4CEC2] bg-[#FCFBF8] text-xs font-medium text-[#141311] hover:border-[#8C6F47] cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => void signOutUser()}
            className="inline-flex items-center gap-2 px-4 py-2.5 border border-[#D4CEC2] bg-[#FCFBF8] text-xs font-medium text-[#63605A] hover:text-[#141311] cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </div>

      {notice && (
        <div
          role="status"
          className={`mb-6 px-4 py-3 text-xs border ${
            notice.type === 'ok'
              ? 'bg-[#EDF3EF] border-[#B7CEBF] text-[#2E5E43]'
              : 'bg-[#F6EEEE] border-[#DFC0C0] text-[#8C3535]'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Real KPI Row (no placeholder metrics) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-y-6 gap-x-6 pb-8 border-b border-[#DFD9CE] mb-8 tabular-nums">
        <div>
          <p className="text-[11px] uppercase tracking-[0.1em] text-[#63605A] mb-1.5">
            Tickets Sold
          </p>
          <p className="font-display text-3xl font-medium text-[#141311]">{stats.sold}</p>
        </div>
        <div>
          <p className="text-[11px] uppercase tracking-[0.1em] text-[#63605A] mb-1.5">
            Premium Beds Left
          </p>
          <p className="font-display text-3xl font-medium text-[#141311]">
            {stats.premiumBedsAvailable}
            <span className="text-lg text-[#63605A]">/{inventory.premiumBedsTotal}</span>
          </p>
        </div>
        <div>
          <p className="text-[11px] uppercase tracking-[0.1em] text-[#63605A] mb-1.5">
            Normal Chairs Left
          </p>
          <p className="font-display text-3xl font-medium text-[#141311]">
            {stats.normalChairsAvailable}
            <span className="text-lg text-[#63605A]">/{inventory.normalChairsTotal}</span>
          </p>
        </div>
        <div>
          <p className="text-[11px] uppercase tracking-[0.1em] text-[#63605A] mb-1.5">
            Total Revenue
          </p>
          <p className="font-display text-3xl font-medium text-[#141311]">
            {formatRupees(stats.revenue)}
          </p>
        </div>
        <div>
          <p className="text-[11px] uppercase tracking-[0.1em] text-[#63605A] mb-1.5">
            Used Tickets
          </p>
          <p className="font-display text-3xl font-medium text-[#2E5E43]">{stats.used}</p>
        </div>
        <div>
          <p className="text-[11px] uppercase tracking-[0.1em] text-[#63605A] mb-1.5">
            Unused Tickets
          </p>
          <p className="font-display text-3xl font-medium text-[#8C6F47]">{stats.unused}</p>
        </div>
      </div>

      {/* Google Sheets Management Records Integration Panel */}
      <div className="border border-[#DFD9CE] bg-[#FCFBF8] p-6 mb-10">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div className="max-w-xl">
            <p className="text-[11px] uppercase tracking-[0.14em] text-[#8C6F47] mb-1">
              Google Sheets Synchronization
            </p>
            <h2 className="font-display text-2xl font-medium text-[#141311] mb-2">
              MINI CINEMA — MANAGEMENT RECORDS
            </h2>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#63605A] tabular-nums mb-2">
              <span>
                Connection:{' '}
                <strong
                  className={
                    sheetsStatus?.connected ? 'text-[#2E5E43]' : 'text-[#8C3535]'
                  }
                >
                  {sheetsStatus?.connected ? 'CONNECTED' : 'DISCONNECTED'}
                </strong>
              </span>
              <span>
                Last Successful Sync:{' '}
                <strong className="text-[#141311]">
                  {lastSyncedAt ? formatTimestamp(lastSyncedAt).combined : 'Never'}
                </strong>
              </span>
              <span>
                Pending Sync Records:{' '}
                <strong className="text-[#141311]">{pendingSyncs.length}</strong>
              </span>
            </div>
            {sheetsStatus && !sheetsStatus.connected && (
              <p className="text-xs text-[#63605A] leading-relaxed">
                {sheetsStatus.message}
                {sheetsStatus.serviceAccountEmail
                  ? ` Service account: ${sheetsStatus.serviceAccountEmail}`
                  : ''}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {sheetsStatus?.spreadsheetUrl && (
              <a
                href={sheetsStatus.spreadsheetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2.5 border border-[#D4CEC2] bg-white text-xs font-medium uppercase tracking-[0.08em] text-[#141311] hover:border-[#8C6F47]"
              >
                Open Google Sheet
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
            <button
              type="button"
              onClick={() => void handleSyncNow()}
              disabled={syncingSheets}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#141311] text-[#F7F5F0] text-xs font-medium uppercase tracking-[0.08em] hover:bg-[#2B2925] disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingSheets ? 'animate-spin' : ''}`} />
              {syncingSheets ? 'Syncing...' : 'Sync Now'}
            </button>
          </div>
        </div>
      </div>

      {/* Section Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#DFD9CE] pb-3 mb-6">
        <div className="flex flex-wrap items-center gap-6 text-sm">
          {(
            [
              { id: 'bookings', label: 'Bookings' },
              { id: 'tickets', label: 'Tickets' },
              { id: 'inventory', label: 'Inventory' },
              { id: 'scans', label: 'Scan History' },
              { id: 'settings', label: 'Show Settings' },
            ] as { id: AdminTab; label: string }[]
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`pb-2 border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                tab === t.id
                  ? 'border-[#141311] text-[#141311] font-medium'
                  : 'border-transparent text-[#63605A] hover:text-[#141311]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {(tab === 'bookings' || tab === 'tickets') && (
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-[#63605A] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search ID, name or mobile"
              className="w-full pl-9 pr-3 py-2 bg-[#FCFBF8] border border-[#D4CEC2] text-xs text-[#141311] focus:border-[#8C6F47] focus:outline-none"
            />
          </div>
        )}
      </div>

      {/* TAB 1: BOOKINGS */}
      {tab === 'bookings' && (
        <div>
          <div className="flex justify-end mb-4">
            <button
              type="button"
              onClick={() =>
                exportCsv(
                  'mini-cinema-bookings.csv',
                  [
                    'Booking ID',
                    'Customer Name',
                    'Mobile',
                    'Show Date',
                    'Show Time',
                    'Beds',
                    'Chairs',
                    'Total Tickets',
                    'Amount',
                    'Payment Status',
                    'Status',
                  ],
                  filteredBookings.map((b) => [
                    b.bookingId,
                    b.customerName,
                    b.mobile,
                    b.showDate,
                    b.showTime,
                    b.premiumBedQty,
                    b.normalChairQty,
                    b.totalTickets,
                    b.totalAmount,
                    b.paymentStatus,
                    b.bookingStatus,
                  ]),
                )
              }
              className="inline-flex items-center gap-2 text-xs text-[#63605A] hover:text-[#141311] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          </div>
          <div className="overflow-x-auto border border-[#DFD9CE] bg-[#FCFBF8]">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#DFD9CE] bg-[#EFECE5]/60 text-[#63605A] uppercase tracking-[0.08em]">
                <tr>
                  <th className="py-3 px-4 font-medium">Booking ID</th>
                  <th className="py-3 px-4 font-medium">Customer</th>
                  <th className="py-3 px-4 font-medium">Mobile</th>
                  <th className="py-3 px-4 font-medium">Places</th>
                  <th className="py-3 px-4 font-medium text-right">Amount</th>
                  <th className="py-3 px-4 font-medium">Payment</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DFD9CE] tabular-nums">
                {filteredBookings.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-[#63605A]">
                      No bookings recorded yet.
                    </td>
                  </tr>
                ) : (
                  filteredBookings.map((b) => (
                    <tr key={b.bookingId}>
                      <td className="py-3 px-4 font-mono text-[#141311]">{b.bookingId}</td>
                      <td className="py-3 px-4 text-[#141311] font-medium">{b.customerName}</td>
                      <td className="py-3 px-4 font-mono text-[#63605A]">{b.mobile}</td>
                      <td className="py-3 px-4 text-[#63605A]">
                        {b.premiumBedQty > 0 ? `${b.premiumBedQty} Bed ` : ''}
                        {b.normalChairQty > 0 ? `${b.normalChairQty} Chair` : ''}
                      </td>
                      <td className="py-3 px-4 font-mono text-right text-[#141311]">
                        {formatRupees(b.totalAmount)}
                      </td>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={async () => {
                            const next = b.paymentStatus === 'PAID' ? 'PAY_AT_COUNTER' : 'PAID';
                            await updateBookingPaymentStatus(b, next);
                            await loadAll();
                          }}
                          className={`text-xs underline underline-offset-4 cursor-pointer ${
                            b.paymentStatus === 'PAID' ? 'text-[#2E5E43]' : 'text-[#8C6F47]'
                          }`}
                        >
                          {b.paymentStatus === 'PAID' ? 'Paid' : 'Mark Paid'}
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: TICKETS */}
      {tab === 'tickets' && (
        <div>
          <div className="flex justify-end mb-4">
            <button
              type="button"
              onClick={() =>
                exportCsv(
                  'mini-cinema-tickets.csv',
                  [
                    'Ticket ID',
                    'Booking ID',
                    'Customer',
                    'Mobile',
                    'Category',
                    'Seat',
                    'Price',
                    'Status',
                    'Scanned At',
                  ],
                  filteredTickets.map((t) => [
                    t.ticketId,
                    t.bookingId,
                    t.customerName,
                    t.mobile,
                    CATEGORY_LABELS[t.category],
                    t.seatLabel,
                    t.price,
                    t.status,
                    t.scannedAt ? formatTimestamp(t.scannedAt).combined : '',
                  ]),
                )
              }
              className="inline-flex items-center gap-2 text-xs text-[#63605A] hover:text-[#141311] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          </div>
          <div className="overflow-x-auto border border-[#DFD9CE] bg-[#FCFBF8]">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#DFD9CE] bg-[#EFECE5]/60 text-[#63605A] uppercase tracking-[0.08em]">
                <tr>
                  <th className="py-3 px-4 font-medium">Ticket ID</th>
                  <th className="py-3 px-4 font-medium">Customer</th>
                  <th className="py-3 px-4 font-medium">Category</th>
                  <th className="py-3 px-4 font-medium">Price</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DFD9CE] tabular-nums">
                {filteredTickets.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-[#63605A]">
                      No tickets generated yet.
                    </td>
                  </tr>
                ) : (
                  filteredTickets.map((t) => (
                    <tr key={t.ticketId}>
                      <td className="py-3 px-4 font-mono text-[#141311]">{t.ticketId}</td>
                      <td className="py-3 px-4">
                        <span className="font-medium text-[#141311] block">{t.customerName}</span>
                        <span className="font-mono text-[#63605A]">{t.mobile}</span>
                      </td>
                      <td className="py-3 px-4 text-[#63605A]">
                        {CATEGORY_LABELS[t.category]} · {t.seatLabel}
                      </td>
                      <td className="py-3 px-4 font-mono text-[#141311]">
                        {formatRupees(t.price)}
                      </td>
                      <td
                        className={`py-3 px-4 font-medium ${
                          t.status === 'USED'
                            ? 'text-[#2E5E43]'
                            : t.status === 'CANCELLED'
                            ? 'text-[#8C3535]'
                            : 'text-[#8C6F47]'
                        }`}
                      >
                        {t.status}
                      </td>
                      <td className="py-3 px-4 text-right space-x-3 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={async () => {
                            const next = t.paymentStatus === 'PAID' ? 'PAY_AT_COUNTER' : 'PAID';
                            await updateTicketPaymentStatus(t, next);
                            await loadAll();
                          }}
                          className="text-[#141311] underline underline-offset-4 cursor-pointer"
                        >
                          {t.paymentStatus === 'PAID' ? 'Paid' : 'Mark Paid'}
                        </button>
                        {t.status === 'UNUSED' && role === 'ADMIN' && (
                          <button
                            type="button"
                            onClick={() => setCancelTarget(t)}
                            className="text-[#8C3535] underline underline-offset-4 cursor-pointer"
                          >
                            Cancel
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: INVENTORY MANAGEMENT */}
      {tab === 'inventory' && (
        <form
          onSubmit={handleSaveInventory}
          className="max-w-xl border border-[#DFD9CE] bg-[#FCFBF8] p-7 space-y-6"
        >
          <p className="text-xs text-[#63605A] leading-relaxed">
            Configure capacities and pricing for the active screening. Capacities cannot be lowered below already booked quantities.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <label htmlFor="bed-total" className="block text-xs font-medium text-[#141311] mb-2">
                Premium Bed Capacity (Booked: {inventory.premiumBedsBooked})
              </label>
              <input
                id="bed-total"
                type="number"
                min={inventory.premiumBedsBooked}
                max={200}
                value={invForm.premiumBedsTotal}
                onChange={(e) =>
                  setInvForm((p) => ({ ...p, premiumBedsTotal: Number(e.target.value) }))
                }
                className="w-full px-4 py-2.5 bg-white border border-[#D4CEC2] text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="bed-price" className="block text-xs font-medium text-[#141311] mb-2">
                Premium Bed Price (₹)
              </label>
              <input
                id="bed-price"
                type="number"
                min={1}
                max={10000}
                value={invForm.premiumBedPrice}
                onChange={(e) =>
                  setInvForm((p) => ({ ...p, premiumBedPrice: Number(e.target.value) }))
                }
                className="w-full px-4 py-2.5 bg-white border border-[#D4CEC2] text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="chair-total" className="block text-xs font-medium text-[#141311] mb-2">
                Normal Chair Capacity (Booked: {inventory.normalChairsBooked})
              </label>
              <input
                id="chair-total"
                type="number"
                min={inventory.normalChairsBooked}
                max={200}
                value={invForm.normalChairsTotal}
                onChange={(e) =>
                  setInvForm((p) => ({ ...p, normalChairsTotal: Number(e.target.value) }))
                }
                className="w-full px-4 py-2.5 bg-white border border-[#D4CEC2] text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="chair-price" className="block text-xs font-medium text-[#141311] mb-2">
                Normal Chair Price (₹)
              </label>
              <input
                id="chair-price"
                type="number"
                min={1}
                max={10000}
                value={invForm.normalChairPrice}
                onChange={(e) =>
                  setInvForm((p) => ({ ...p, normalChairPrice: Number(e.target.value) }))
                }
                className="w-full px-4 py-2.5 bg-white border border-[#D4CEC2] text-sm font-mono tabular-nums"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={role !== 'ADMIN'}
            className="px-6 py-3 bg-[#141311] text-[#F7F5F0] text-xs font-medium uppercase tracking-[0.1em] hover:bg-[#2B2925] disabled:opacity-45 cursor-pointer"
          >
            Save Inventory Settings
          </button>
        </form>
      )}

      {/* TAB 4: SCAN HISTORY */}
      {tab === 'scans' && (
        <div>
          <div className="flex justify-end mb-4">
            <button
              type="button"
              onClick={() =>
                exportCsv(
                  'mini-cinema-scan-history.csv',
                  ['Scan Event ID', 'Ticket ID', 'Customer', 'Result', 'Reason', 'Staff', 'Time'],
                  scans.map((s) => [
                    s.scanEventId,
                    s.ticketId,
                    s.customerName,
                    s.result,
                    s.reason,
                    s.staffEmail,
                    formatTimestamp(s.scannedAt).combined,
                  ]),
                )
              }
              className="inline-flex items-center gap-2 text-xs text-[#63605A] hover:text-[#141311] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          </div>
          <div className="overflow-x-auto border border-[#DFD9CE] bg-[#FCFBF8]">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#DFD9CE] bg-[#EFECE5]/60 text-[#63605A] uppercase tracking-[0.08em]">
                <tr>
                  <th className="py-3 px-4 font-medium">Event ID</th>
                  <th className="py-3 px-4 font-medium">Ticket ID</th>
                  <th className="py-3 px-4 font-medium">Result</th>
                  <th className="py-3 px-4 font-medium">Staff</th>
                  <th className="py-3 px-4 font-medium">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DFD9CE] tabular-nums">
                {scans.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-[#63605A]">
                      No scans recorded yet.
                    </td>
                  </tr>
                ) : (
                  scans.map((s) => (
                    <tr key={s.scanEventId}>
                      <td className="py-3 px-4 font-mono text-[#63605A]">{s.scanEventId}</td>
                      <td className="py-3 px-4 font-mono text-[#141311]">{s.ticketId}</td>
                      <td
                        className={`py-3 px-4 font-medium ${
                          s.result === 'ACCEPTED' ? 'text-[#2E5E43]' : 'text-[#8C3535]'
                        }`}
                      >
                        {s.reason}
                      </td>
                      <td className="py-3 px-4 text-[#63605A]">{s.staffEmail}</td>
                      <td className="py-3 px-4 text-[#63605A]">
                        {formatTimestamp(s.scannedAt).combined}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: SHOW SETTINGS */}
      {tab === 'settings' && (
        <form
          onSubmit={handleSaveShow}
          className="max-w-xl border border-[#DFD9CE] bg-[#FCFBF8] p-7 space-y-5"
        >
          <div>
            <label htmlFor="show-title" className="block text-xs font-medium text-[#141311] mb-2">
              Show Title
            </label>
            <input
              id="show-title"
              type="text"
              required
              maxLength={120}
              value={showForm.title}
              onChange={(e) => setShowForm((p) => ({ ...p, title: e.target.value }))}
              className="w-full px-4 py-2.5 bg-white border border-[#D4CEC2] text-sm"
            />
          </div>
          <div>
            <label htmlFor="show-venue" className="block text-xs font-medium text-[#141311] mb-2">
              Venue / Screening Room
            </label>
            <input
              id="show-venue"
              type="text"
              required
              maxLength={100}
              value={showForm.venue}
              onChange={(e) => setShowForm((p) => ({ ...p, venue: e.target.value }))}
              className="w-full px-4 py-2.5 bg-white border border-[#D4CEC2] text-sm"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <label htmlFor="show-date" className="block text-xs font-medium text-[#141311] mb-2">
                Show Date
              </label>
              <input
                id="show-date"
                type="date"
                required
                value={showForm.showDate}
                onChange={(e) => setShowForm((p) => ({ ...p, showDate: e.target.value }))}
                className="w-full px-4 py-2.5 bg-white border border-[#D4CEC2] text-sm tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="show-time" className="block text-xs font-medium text-[#141311] mb-2">
                Show Time
              </label>
              <input
                id="show-time"
                type="time"
                required
                value={showForm.showTime}
                onChange={(e) => setShowForm((p) => ({ ...p, showTime: e.target.value }))}
                className="w-full px-4 py-2.5 bg-white border border-[#D4CEC2] text-sm tabular-nums"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={role !== 'ADMIN'}
            className="px-6 py-3 bg-[#141311] text-[#F7F5F0] text-xs font-medium uppercase tracking-[0.1em] hover:bg-[#2B2925] disabled:opacity-45 cursor-pointer"
          >
            Save Show Details
          </button>
        </form>
      )}

      {/* Cancel Ticket Confirmation Dialog */}
      {cancelTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-[#141311]/40 flex items-center justify-center p-5"
        >
          <div className="max-w-md w-full bg-[#FCFBF8] border border-[#DFD9CE] p-7">
            <h3 className="font-display text-2xl font-medium text-[#141311] mb-2">
              Cancel ticket {cancelTarget.ticketId}?
            </h3>
            <p className="text-sm text-[#63605A] leading-relaxed mb-6">
              This will mark {cancelTarget.customerName}&apos;s {CATEGORY_LABELS[cancelTarget.category]} pass as CANCELLED and restore 1 seat to available inventory.
            </p>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                className="px-4 py-2.5 border border-[#D4CEC2] text-xs font-medium text-[#141311] cursor-pointer"
              >
                Keep Ticket
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmCancelTicket()}
                className="px-4 py-2.5 bg-[#8C3535] text-white text-xs font-medium cursor-pointer"
              >
                Cancel Ticket
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
