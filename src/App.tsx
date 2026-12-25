import { useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, completeGoogleRedirectSignIn, testFirestoreConnection } from './lib/firebase';
import type { AuthErrorInfo } from './lib/authErrors';
import {
  getUserRole,
  subscribeMovies,
  subscribeShowAndInventory,
} from './lib/cinemaService';
import {
  DEFAULT_INVENTORY,
  DEFAULT_MOVIES,
  DEFAULT_SHOW,
  type AdminRole,
  type Inventory,
  type MovieRecord,
  type ShowConfig,
  type TicketPass,
} from './types/cinema';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Navbar, type AppRoute } from './components/Navbar';
import { HomePage } from './pages/HomePage';
import { BookingPage } from './pages/BookingPage';
import { TicketPage } from './pages/TicketPage';
import { ScannerPage } from './pages/ScannerPage';
import { AdminPage } from './pages/AdminPage';

function parseRoute(fullUrl: string): { route: AppRoute; shareToken?: string; movieId?: string | null } {
  const [rawPath, rawSearch = ''] = fullUrl.split('?');
  const clean = rawPath.replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(rawSearch);
  if (clean === '/book') return { route: 'book', movieId: params.get('movie') };
  if (clean === '/scanner') return { route: 'scanner' };
  if (clean === '/admin') return { route: 'admin' };
  if (clean.startsWith('/ticket/')) {
    const token = clean.slice('/ticket/'.length).trim();
    return { route: 'ticket', shareToken: token || undefined };
  }
  return { route: 'home' };
}

function CinemaApp() {
  const [pathname, setPathname] = useState<string>(
    () => `${window.location.pathname}${window.location.search}`,
  );
  const [show, setShow] = useState<ShowConfig>(DEFAULT_SHOW);
  const [inventory, setInventory] = useState<Inventory>(DEFAULT_INVENTORY);
  const [movies, setMovies] = useState<MovieRecord[]>(DEFAULT_MOVIES);

  const [user, setUser] = useState<User | null>(null);
  const [role, setRole] = useState<AdminRole | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [redirectAuthError, setRedirectAuthError] = useState<AuthErrorInfo | null>(null);

  const [recentConfirmation, setRecentConfirmation] = useState<{
    bookingId: string;
    totalAmount: number;
    passes: TicketPass[];
  } | null>(null);

  const navigate = (path: string) => {
    const current = `${window.location.pathname}${window.location.search}`;
    if (path !== current) {
      window.history.pushState({}, '', path);
    }
    setPathname(path);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  useEffect(() => {
    const onPopState = () =>
      setPathname(`${window.location.pathname}${window.location.search}`);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    void testFirestoreConnection();

    // Surface any error returning from signInWithRedirect on mobile/deployed browsers.
    void completeGoogleRedirectSignIn().then(({ error }) => {
      if (error) setRedirectAuthError(error);
    });

    const unsubData = subscribeShowAndInventory(({ show: s, inventory: i }) => {
      setShow(s);
      setInventory(i);
    });

    const unsubMovies = subscribeMovies((nextMovies) => {
      setMovies(nextMovies);
    });

    const unsubAuth = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        const resolved = await getUserRole(
          nextUser.uid,
          nextUser.email,
          nextUser.emailVerified,
        );
        setRole(resolved);
      } else {
        setRole(null);
      }
      setAuthReady(true);
    });

    return () => {
      unsubData();
      unsubMovies();
      unsubAuth();
    };
  }, []);

  const { route, shareToken, movieId } = parseRoute(pathname);

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F5F0] text-[#141311]">
      <Navbar currentRoute={route} onNavigate={navigate} />

      <main className="flex-1">
        {route === 'home' && (
          <HomePage show={show} inventory={inventory} movies={movies} onNavigate={navigate} />
        )}
        {route === 'book' && (
          <BookingPage
            show={show}
            inventory={inventory}
            movies={movies}
            initialMovieId={movieId}
            onBookingComplete={(result) => {
              setRecentConfirmation({
                bookingId: result.bookingId,
                totalAmount: result.totalAmount,
                passes: result.passes,
              });
              const firstToken = result.passes[0]?.shareToken;
              navigate(firstToken ? `/ticket/${firstToken}` : '/book');
            }}
            onNavigate={navigate}
          />
        )}
        {route === 'ticket' && (
          <TicketPage
            shareToken={shareToken}
            recentConfirmation={recentConfirmation}
            onNavigate={navigate}
          />
        )}
        {route === 'scanner' && (
          <ScannerPage
            user={user}
            role={role}
            authReady={authReady}
            initialAuthError={redirectAuthError}
            onClearInitialAuthError={() => setRedirectAuthError(null)}
            onNavigate={navigate}
          />
        )}
        {route === 'admin' && (
          <AdminPage
            user={user}
            role={role}
            authReady={authReady}
            show={show}
            inventory={inventory}
            movies={movies}
            initialAuthError={redirectAuthError}
            onClearInitialAuthError={() => setRedirectAuthError(null)}
            onNavigate={navigate}
          />
        )}
      </main>

      <footer className="border-t border-[#DFD9CE] bg-[#F7F5F0] print:hidden">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#63605A]">
          <span className="font-display text-lg text-[#141311]">Mini Cinema</span>
          <div className="flex items-center gap-6">
            <a
              href="/book"
              onClick={(e) => {
                e.preventDefault();
                navigate('/book');
              }}
              className="hover:text-[#141311] transition-colors"
            >
              Book
            </a>
            <a
              href="/scanner"
              onClick={(e) => {
                e.preventDefault();
                navigate('/scanner');
              }}
              className="hover:text-[#141311] transition-colors"
            >
              Scanner
            </a>
            <a
              href="/admin"
              onClick={(e) => {
                e.preventDefault();
                navigate('/admin');
              }}
              className="hover:text-[#141311] transition-colors"
            >
              Admin
            </a>
          </div>
          <span>© {new Date().getFullYear()} Mini Cinema</span>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <CinemaApp />
    </ErrorBoundary>
  );
}
