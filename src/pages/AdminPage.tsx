import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Download,
  ExternalLink,
  Film,
  LogOut,
  Pencil,
  Plus,
  RefreshCw,
  ScanLine,
  Search,
  Trash2,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  DEFAULT_MOVIES,
  MAX_THEATER_CAPACITY,
  SCREEN_TYPES,
  type AdminRole,
  type BookingRecord,
  type GoogleSheetsStatus,
  type Inventory,
  type MovieRecord,
  type ScanHistoryRecord,
  type ScreenTypeId,
  type ShowConfig,
  type SyncQueueRecord,
  type TicketRecord,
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
  deleteMovieRecord,
  ensureDefaultConfigIfAdmin,
  ensureDefaultMoviesIfAdmin,
  fetchAdminDashboardData,
  fetchGoogleSheetsStatus,
  saveInventorySettings,
  saveMovieRecord,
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
  movies: MovieRecord[];
  initialAuthError?: AuthErrorInfo | null;
  onClearInitialAuthError?: () => void;
  onNavigate: (path: string) => void;
}

type AdminTab = 'bookings' | 'tickets' | 'movies' | 'inventory' | 'scans' | 'settings';

const EMPTY_MOVIE_FORM: MovieRecord = {
  movieId: '',
  title: '',
  tagline: '',
  genre: 'Drama',
  durationMins: 120,
  language: 'English / Hindi Sub',
  rating: 'UA',
  posterUrl: DEFAULT_MOVIES[0].posterUrl,
  active: true,
  featured: false,
  supportedScreens: ['STANDARD', 'LASER_4K', 'DOLBY_ATMOS', 'OPEN_AIR'],
};

const POSTER_PRESETS = [
  { label: 'Midnight Express', url: DEFAULT_MOVIES[0].posterUrl },
  { label: 'Horizon Drift', url: DEFAULT_MOVIES[1].posterUrl },
  { label: 'Paper Lanterns', url: DEFAULT_MOVIES[2].posterUrl },
];

export function AdminPage({
  user,
  role,
  authReady,
  show,
  inventory,
  movies,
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
  const [deleteMovieTarget, setDeleteMovieTarget] = useState<MovieRecord | null>(null);
  const [movieForm, setMovieForm] = useState<MovieRecord>(EMPTY_MOVIE_FORM);
  const [editingMovieId, setEditingMovieId] = useState<string | null>(null);
  const [savingMovie, setSavingMovie] = useState(false);

  // Inventory form state (4 seating tiers, hard limit 60 total)
  const [invForm, setInvForm] = useState({
    premiumBedsTotal: inventory.premiumBedsTotal,
    premiumBedPrice: inventory.premiumBedPrice,
    coupleSofasTotal: inventory.coupleSofasTotal ?? 10,
    coupleSofaPrice: inventory.coupleSofaPrice ?? 70,
    reclinersTotal: inventory.reclinersTotal ?? 12,
    reclinerPrice: inventory.reclinerPrice ?? 60,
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
      coupleSofasTotal: inventory.coupleSofasTotal ?? 10,
      coupleSofaPrice: inventory.coupleSofaPrice ?? 70,
      reclinersTotal: inventory.reclinersTotal ?? 12,
      reclinerPrice: inventory.reclinerPrice ?? 60,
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
    const counts = getAvailableCounts(inventory);
    const activeMoviesCount = movies.filter((m) => m.active).length;
    return {
      sold: activeTickets.length,
      used: usedCount,
      unused: unusedCount,
      revenue,
      activeMoviesCount,
      ...counts,
    };
  }, [tickets, inventory, movies]);

  const plannedTotalSeats =
    Math.max(0, Math.floor(Number(invForm.premiumBedsTotal) || 0)) +
    Math.max(0, Math.floor(Number(invForm.coupleSofasTotal) || 0)) +
    Math.max(0, Math.floor(Number(invForm.reclinersTotal) || 0)) +
    Math.max(0, Math.floor(Number(invForm.normalChairsTotal) || 0));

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
    if (plannedTotalSeats > MAX_THEATER_CAPACITY) {
      setNotice({
        type: 'err',
        text: `Total auditorium seats (${plannedTotalSeats}) exceed the ${MAX_THEATER_CAPACITY}-member theater limit.`,
      });
      return;
    }
    try {
      await saveInventorySettings(invForm);
      setNotice({ type: 'ok', text: `Auditorium layout (${plannedTotalSeats} / ${MAX_THEATER_CAPACITY} seats) and prices updated.` });
      await loadAll();
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to update inventory.',
      });
    }
  };

  const handleSaveMovie = async (e: FormEvent) => {
    e.preventDefault();
    if (!movieForm.title.trim()) {
      setNotice({ type: 'err', text: 'Movie title is required.' });
      return;
    }
    if (movieForm.supportedScreens.length === 0) {
      setNotice({ type: 'err', text: 'Select at least one screen format for this movie.' });
      return;
    }
    setSavingMovie(true);
    setNotice(null);
    try {
      await saveMovieRecord({
        ...movieForm,
        movieId: editingMovieId || movieForm.movieId || movieForm.title,
      });
      setNotice({
        type: 'ok',
        text: editingMovieId
          ? `Updated "${movieForm.title.trim()}".`
          : `Added "${movieForm.title.trim()}" to live movies.`,
      });
      setMovieForm(EMPTY_MOVIE_FORM);
      setEditingMovieId(null);
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save movie.',
      });
    } finally {
      setSavingMovie(false);
    }
  };

  const handleToggleMovieScreen = (screenId: ScreenTypeId) => {
    setMovieForm((prev) => {
      const has = prev.supportedScreens.includes(screenId);
      const next = has
        ? prev.supportedScreens.filter((s) => s !== screenId)
        : [...prev.supportedScreens, screenId];
      return { ...prev, supportedScreens: next };
    });
  };

  const handleConfirmDeleteMovie = async () => {
    if (!deleteMovieTarget) return;
    try {
      await deleteMovieRecord(deleteMovieTarget.movieId);
      setNotice({ type: 'ok', text: `Removed "${deleteMovieTarget.title}" from catalog.` });
      if (editingMovieId === deleteMovieTarget.movieId) {
        setEditingMovieId(null);
        setMovieForm(EMPTY_MOVIE_FORM);
      }
      setDeleteMovieTarget(null);
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to delete movie.',
      });
      setDeleteMovieTarget(null);
    }
  };

  const handleLoadDefaultMovies = async () => {
    setNotice(null);
    try {
      await ensureDefaultMoviesIfAdmin();
      setNotice({ type: 'ok', text: 'Default curated films loaded into the catalog.' });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to seed default movies.',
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
            Auditorium Cap
          </p>
          <p className="font-display text-3xl font-medium text-[#141311]">
            {stats.totalCapacity}
            <span className="text-lg text-[#63605A]">/{MAX_THEATER_CAPACITY}</span>
          </p>
        </div>
        <div>
          <p className="text-[11px] uppercase tracking-[0.1em] text-[#63605A] mb-1.5">
            Movies Running
          </p>
          <p className="font-display text-3xl font-medium text-[#141311]">
            {stats.activeMoviesCount}
            <span className="text-lg text-[#63605A]">/{movies.length}</span>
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
              { id: 'movies', label: 'Movies' },
              { id: 'inventory', label: 'Seats (60 max)' },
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
                    'Movie',
                    'Screen',
                    'Show Date',
                    'Time Slot',
                    'Seats',
                    'Beds',
                    'Sofas',
                    'Recliners',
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
                    b.showTitle,
                    b.screenLabel || 'Standard',
                    b.showDate,
                    b.timeSlotLabel || b.showTime,
                    (b.seatCodes || []).join(' '),
                    b.premiumBedQty,
                    b.coupleSofaQty ?? 0,
                    b.reclinerQty ?? 0,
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
                  <th className="py-3 px-4 font-medium">Show &amp; Screen</th>
                  <th className="py-3 px-4 font-medium">Seats</th>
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
                  filteredBookings.map((b) => {
                    const tierParts = [
                      b.premiumBedQty > 0 ? `${b.premiumBedQty} Bed` : '',
                      (b.coupleSofaQty ?? 0) > 0 ? `${b.coupleSofaQty} Sofa` : '',
                      (b.reclinerQty ?? 0) > 0 ? `${b.reclinerQty} Recliner` : '',
                      b.normalChairQty > 0 ? `${b.normalChairQty} Chair` : '',
                    ].filter(Boolean);
                    return (
                      <tr key={b.bookingId}>
                        <td className="py-3 px-4 font-mono text-[#141311] whitespace-nowrap">{b.bookingId}</td>
                        <td className="py-3 px-4">
                          <span className="font-medium text-[#141311] block">{b.customerName}</span>
                          <span className="font-mono text-[#63605A]">{b.mobile}</span>
                        </td>
                        <td className="py-3 px-4 text-[#63605A]">
                          <span className="text-[#141311] font-medium block">{b.showTitle}</span>
                          <span>
                            {b.screenLabel ? `${b.screenLabel} · ` : ''}
                            {b.timeSlotLabel || b.showTime} · {b.showDate}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-[#63605A]">
                          {b.seatCodes && b.seatCodes.length > 0 && (
                            <span className="font-mono text-[#141311] block">
                              {b.seatCodes.join(', ')}
                            </span>
                          )}
                          <span>{tierParts.join(' · ') || `${b.totalTickets} seats`}</span>
                        </td>
                        <td className="py-3 px-4 font-mono text-right text-[#141311] whitespace-nowrap">
                          {formatRupees(b.totalAmount)}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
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
                    );
                  })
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

      {/* TAB 3: LIVE MOVIES CATALOG */}
      {tab === 'movies' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-7 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
              <div>
                <h2 className="font-display text-2xl font-medium text-[#141311]">
                  Now Showing Catalog
                </h2>
                <p className="text-xs text-[#63605A]">
                  Control which films appear on the Home page and Booking screen selector.
                </p>
              </div>
              {role === 'ADMIN' && (
                <button
                  type="button"
                  onClick={() => void handleLoadDefaultMovies()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#D4CEC2] bg-[#FCFBF8] text-[11px] uppercase tracking-[0.08em] text-[#141311] hover:border-[#8C6F47] cursor-pointer"
                >
                  <Film className="w-3.5 h-3.5" />
                  Load Defaults
                </button>
              )}
            </div>

            {movies.length === 0 ? (
              <div className="border border-[#DFD9CE] bg-[#FCFBF8] p-8 text-center text-sm text-[#63605A]">
                No movies configured yet. Add a film on the right or load defaults.
              </div>
            ) : (
              <div className="space-y-3">
                {movies.map((m) => (
                  <div
                    key={m.movieId}
                    className="flex gap-4 border border-[#DFD9CE] bg-[#FCFBF8] p-4 items-start"
                  >
                    <img
                      src={m.posterUrl || DEFAULT_MOVIES[0].posterUrl}
                      alt={m.title}
                      className="w-16 h-22 object-cover border border-[#DFD9CE] shrink-0 bg-[#EFECE5]"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mb-1">
                        <h3 className="font-display text-xl font-medium text-[#141311] truncate">
                          {m.title}
                        </h3>
                        <span
                          className={`text-[10px] uppercase tracking-[0.12em] font-medium ${
                            m.active ? 'text-[#2E5E43]' : 'text-[#8C3535]'
                          }`}
                        >
                          {m.active ? 'Live' : 'Hidden'}
                        </span>
                        {m.featured && (
                          <span className="text-[10px] uppercase tracking-[0.12em] text-[#8C6F47]">
                            · Featured
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#63605A] mb-2">
                        {m.genre} · {m.durationMins} mins · {m.language} · {m.rating}
                      </p>
                      <p className="text-[11px] text-[#63605A] mb-3">
                        Screens:{' '}
                        <span className="text-[#141311]">
                          {m.supportedScreens
                            .map((sid) => SCREEN_TYPES.find((s) => s.id === sid)?.shortName || sid)
                            .join(', ')}
                        </span>
                      </p>
                      {role === 'ADMIN' && (
                        <div className="flex flex-wrap items-center gap-4 text-xs">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingMovieId(m.movieId);
                              setMovieForm({ ...m });
                            }}
                            className="inline-flex items-center gap-1 text-[#141311] underline underline-offset-4 cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteMovieTarget(m)}
                            className="inline-flex items-center gap-1 text-[#8C3535] underline underline-offset-4 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                            Remove
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <form
            onSubmit={handleSaveMovie}
            className="lg:col-span-5 border border-[#DFD9CE] bg-[#FCFBF8] p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[#DFD9CE] pb-3">
              <h3 className="font-display text-2xl font-medium text-[#141311] flex items-center gap-2">
                <Plus className="w-4 h-4 text-[#8C6F47]" />
                {editingMovieId ? 'Edit Movie' : 'Add Movie'}
              </h3>
              {editingMovieId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingMovieId(null);
                    setMovieForm(EMPTY_MOVIE_FORM);
                  }}
                  className="text-xs text-[#63605A] hover:text-[#141311] underline underline-offset-4 cursor-pointer"
                >
                  Cancel edit
                </button>
              )}
            </div>

            <div>
              <label htmlFor="mov-title" className="block text-xs font-medium text-[#141311] mb-1.5">
                Title
              </label>
              <input
                id="mov-title"
                type="text"
                required
                maxLength={100}
                value={movieForm.title}
                onChange={(e) => setMovieForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="e.g. Monsoon Signals"
                className="w-full px-3.5 py-2 bg-white border border-[#D4CEC2] text-sm"
              />
            </div>

            <div>
              <label htmlFor="mov-tagline" className="block text-xs font-medium text-[#141311] mb-1.5">
                Short Synopsis
              </label>
              <textarea
                id="mov-tagline"
                rows={2}
                maxLength={220}
                value={movieForm.tagline}
                onChange={(e) => setMovieForm((p) => ({ ...p, tagline: e.target.value }))}
                placeholder="One sentence describing the film."
                className="w-full px-3.5 py-2 bg-white border border-[#D4CEC2] text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="mov-genre" className="block text-xs font-medium text-[#141311] mb-1.5">
                  Genre
                </label>
                <input
                  id="mov-genre"
                  type="text"
                  maxLength={80}
                  value={movieForm.genre}
                  onChange={(e) => setMovieForm((p) => ({ ...p, genre: e.target.value }))}
                  className="w-full px-3 py-2 bg-white border border-[#D4CEC2] text-xs"
                />
              </div>
              <div>
                <label htmlFor="mov-duration" className="block text-xs font-medium text-[#141311] mb-1.5">
                  Duration (mins)
                </label>
                <input
                  id="mov-duration"
                  type="number"
                  min={30}
                  max={300}
                  value={movieForm.durationMins}
                  onChange={(e) =>
                    setMovieForm((p) => ({ ...p, durationMins: Number(e.target.value) }))
                  }
                  className="w-full px-3 py-2 bg-white border border-[#D4CEC2] text-xs font-mono tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="mov-lang" className="block text-xs font-medium text-[#141311] mb-1.5">
                  Language
                </label>
                <input
                  id="mov-lang"
                  type="text"
                  maxLength={60}
                  value={movieForm.language}
                  onChange={(e) => setMovieForm((p) => ({ ...p, language: e.target.value }))}
                  className="w-full px-3 py-2 bg-white border border-[#D4CEC2] text-xs"
                />
              </div>
              <div>
                <label htmlFor="mov-rating" className="block text-xs font-medium text-[#141311] mb-1.5">
                  Certification
                </label>
                <input
                  id="mov-rating"
                  type="text"
                  maxLength={16}
                  value={movieForm.rating}
                  onChange={(e) => setMovieForm((p) => ({ ...p, rating: e.target.value }))}
                  className="w-full px-3 py-2 bg-white border border-[#D4CEC2] text-xs"
                />
              </div>
            </div>

            <div>
              <label htmlFor="mov-poster" className="block text-xs font-medium text-[#141311] mb-1.5">
                Poster Artwork
              </label>
              <div className="flex flex-wrap gap-2 mb-2">
                {POSTER_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setMovieForm((p) => ({ ...p, posterUrl: preset.url }))}
                    className={`px-2.5 py-1 text-[11px] border cursor-pointer ${
                      movieForm.posterUrl === preset.url
                        ? 'border-[#141311] bg-[#141311] text-[#F7F5F0]'
                        : 'border-[#D4CEC2] bg-white text-[#63605A]'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              <input
                id="mov-poster"
                type="text"
                maxLength={400}
                value={movieForm.posterUrl}
                onChange={(e) => setMovieForm((p) => ({ ...p, posterUrl: e.target.value }))}
                className="w-full px-3 py-2 bg-white border border-[#D4CEC2] text-xs font-mono"
              />
            </div>

            <div>
              <p className="text-xs font-medium text-[#141311] mb-2">Available Screens</p>
              <div className="grid grid-cols-2 gap-2">
                {SCREEN_TYPES.map((scr) => {
                  const checked = movieForm.supportedScreens.includes(scr.id);
                  return (
                    <label
                      key={scr.id}
                      className={`flex items-center gap-2 px-3 py-2 border text-xs cursor-pointer ${
                        checked
                          ? 'border-[#8C6F47] bg-[#F5F1E8] text-[#141311]'
                          : 'border-[#D4CEC2] bg-white text-[#63605A]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => handleToggleMovieScreen(scr.id)}
                        className="accent-[#141311]"
                      />
                      <span>{scr.shortName}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center gap-6 pt-1 text-xs">
              <label className="flex items-center gap-2 cursor-pointer text-[#141311]">
                <input
                  type="checkbox"
                  checked={movieForm.active}
                  onChange={(e) => setMovieForm((p) => ({ ...p, active: e.target.checked }))}
                  className="accent-[#141311]"
                />
                Active (Now Showing)
              </label>
              <label className="flex items-center gap-2 cursor-pointer text-[#141311]">
                <input
                  type="checkbox"
                  checked={movieForm.featured}
                  onChange={(e) => setMovieForm((p) => ({ ...p, featured: e.target.checked }))}
                  className="accent-[#141311]"
                />
                Featured Film
              </label>
            </div>

            <button
              type="submit"
              disabled={role !== 'ADMIN' || savingMovie}
              className="w-full px-6 py-3 bg-[#141311] text-[#F7F5F0] text-xs font-medium uppercase tracking-[0.1em] hover:bg-[#2B2925] disabled:opacity-45 cursor-pointer"
            >
              {savingMovie
                ? 'Saving...'
                : editingMovieId
                ? 'Update Movie'
                : 'Add to Now Showing'}
            </button>
          </form>
        </div>
      )}

      {/* TAB 4: INVENTORY MANAGEMENT (4 SECTIONS, 60-SEAT LIMIT) */}
      {tab === 'inventory' && (
        <form
          onSubmit={handleSaveInventory}
          className="max-w-2xl border border-[#DFD9CE] bg-[#FCFBF8] p-7 space-y-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#DFD9CE] pb-4">
            <p className="text-xs text-[#63605A] leading-relaxed max-w-md">
              Configure seating capacities and base prices for every screen. Screen surcharges (+₹0 Standard, +₹10 4K Laser, +₹20 Dolby Atmos, +₹15 Rooftop) are added automatically.
            </p>
            <div
              className={`px-3.5 py-2 border text-xs font-mono tabular-nums ${
                plannedTotalSeats > MAX_THEATER_CAPACITY
                  ? 'border-[#DFC0C0] bg-[#F6EEEE] text-[#8C3535]'
                  : 'border-[#D4CEC2] bg-white text-[#141311]'
              }`}
            >
              Total Seats: <strong>{plannedTotalSeats}</strong> / {MAX_THEATER_CAPACITY}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <label htmlFor="bed-total" className="block text-xs font-medium text-[#141311] mb-2">
                Premium Bed Capacity (B1–B{invForm.premiumBedsTotal || 0})
              </label>
              <input
                id="bed-total"
                type="number"
                min={inventory.premiumBedsBooked}
                max={MAX_THEATER_CAPACITY}
                value={invForm.premiumBedsTotal}
                onChange={(e) =>
                  setInvForm((p) => ({ ...p, premiumBedsTotal: Number(e.target.value) }))
                }
                className="w-full px-4 py-2.5 bg-white border border-[#D4CEC2] text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="bed-price" className="block text-xs font-medium text-[#141311] mb-2">
                Premium Bed Base Price (₹)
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
              <label htmlFor="sofa-total" className="block text-xs font-medium text-[#141311] mb-2">
                Couple Sofa Capacity (S1–S{invForm.coupleSofasTotal || 0})
              </label>
              <input
                id="sofa-total"
                type="number"
                min={inventory.coupleSofasBooked ?? 0}
                max={MAX_THEATER_CAPACITY}
                value={invForm.coupleSofasTotal}
                onChange={(e) =>
                  setInvForm((p) => ({ ...p, coupleSofasTotal: Number(e.target.value) }))
                }
                className="w-full px-4 py-2.5 bg-white border border-[#D4CEC2] text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="sofa-price" className="block text-xs font-medium text-[#141311] mb-2">
                Couple Sofa Base Price (₹)
              </label>
              <input
                id="sofa-price"
                type="number"
                min={1}
                max={10000}
                value={invForm.coupleSofaPrice}
                onChange={(e) =>
                  setInvForm((p) => ({ ...p, coupleSofaPrice: Number(e.target.value) }))
                }
                className="w-full px-4 py-2.5 bg-white border border-[#D4CEC2] text-sm font-mono tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="rec-total" className="block text-xs font-medium text-[#141311] mb-2">
                Recliner Capacity (R1–R{invForm.reclinersTotal || 0})
              </label>
              <input
                id="rec-total"
                type="number"
                min={inventory.reclinersBooked ?? 0}
                max={MAX_THEATER_CAPACITY}
                value={invForm.reclinersTotal}
                onChange={(e) =>
                  setInvForm((p) => ({ ...p, reclinersTotal: Number(e.target.value) }))
                }
                className="w-full px-4 py-2.5 bg-white border border-[#D4CEC2] text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="rec-price" className="block text-xs font-medium text-[#141311] mb-2">
                Recliner Base Price (₹)
              </label>
              <input
                id="rec-price"
                type="number"
                min={1}
                max={10000}
                value={invForm.reclinerPrice}
                onChange={(e) =>
                  setInvForm((p) => ({ ...p, reclinerPrice: Number(e.target.value) }))
                }
                className="w-full px-4 py-2.5 bg-white border border-[#D4CEC2] text-sm font-mono tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="chair-total" className="block text-xs font-medium text-[#141311] mb-2">
                Normal Chair Capacity (C1–C{invForm.normalChairsTotal || 0})
              </label>
              <input
                id="chair-total"
                type="number"
                min={inventory.normalChairsBooked}
                max={MAX_THEATER_CAPACITY}
                value={invForm.normalChairsTotal}
                onChange={(e) =>
                  setInvForm((p) => ({ ...p, normalChairsTotal: Number(e.target.value) }))
                }
                className="w-full px-4 py-2.5 bg-white border border-[#D4CEC2] text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="chair-price" className="block text-xs font-medium text-[#141311] mb-2">
                Normal Chair Base Price (₹)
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

          {plannedTotalSeats > MAX_THEATER_CAPACITY && (
            <p className="text-xs text-[#8C3535]">
              Reduce one or more sections so the total does not exceed {MAX_THEATER_CAPACITY} members per theater.
            </p>
          )}

          <button
            type="submit"
            disabled={role !== 'ADMIN' || plannedTotalSeats > MAX_THEATER_CAPACITY}
            className="px-6 py-3 bg-[#141311] text-[#F7F5F0] text-xs font-medium uppercase tracking-[0.1em] hover:bg-[#2B2925] disabled:opacity-45 cursor-pointer"
          >
            Save Auditorium Layout &amp; Prices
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

      {/* Delete Movie Confirmation Dialog */}
      {deleteMovieTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-[#141311]/40 flex items-center justify-center p-5"
        >
          <div className="max-w-md w-full bg-[#FCFBF8] border border-[#DFD9CE] p-7">
            <h3 className="font-display text-2xl font-medium text-[#141311] mb-2">
              Remove &ldquo;{deleteMovieTarget.title}&rdquo;?
            </h3>
            <p className="text-sm text-[#63605A] leading-relaxed mb-6">
              This removes the movie from the live Now Showing catalog. Existing bookings and tickets remain valid.
            </p>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setDeleteMovieTarget(null)}
                className="px-4 py-2.5 border border-[#D4CEC2] text-xs font-medium text-[#141311] cursor-pointer"
              >
                Keep Movie
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDeleteMovie()}
                className="px-4 py-2.5 bg-[#8C3535] text-white text-xs font-medium cursor-pointer"
              >
                Remove Movie
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
