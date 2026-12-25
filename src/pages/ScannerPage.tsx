import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import {
  Camera,
  CameraOff,
  ImageUp,
  LogOut,
  Search,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { AdminRole, ScanVerificationOutcome } from '../types/cinema';
import { CATEGORY_LABELS, formatRupees } from '../lib/cinemaRules';
import { verifyAndRedeemTicket } from '../lib/cinemaService';
import { formatAuthError, signInWithGoogle, signInWithGoogleRedirect, signOutUser } from '../lib/firebase';
import { isLikelyInAppBrowser, type AuthErrorInfo } from '../lib/authErrors';
import { playScanFeedback } from '../lib/sound';
import { GoogleSignInButton } from '../components/GoogleSignInButton';
import { AuthErrorNotice } from '../components/AuthErrorNotice';
import { ScanStatusBadge } from '../components/ScanStatusBadge';

interface ScannerPageProps {
  user: User | null;
  role: AdminRole | null;
  authReady: boolean;
  initialAuthError?: AuthErrorInfo | null;
  onClearInitialAuthError?: () => void;
  onNavigate: (path: string) => void;
}

const READER_ELEMENT_ID = 'qr-reader';
const READER_FILE_ELEMENT_ID = 'qr-file-reader';

export function ScannerPage({
  user,
  role,
  authReady,
  initialAuthError = null,
  onClearInitialAuthError,
  onNavigate,
}: ScannerPageProps) {
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<AuthErrorInfo | null>(null);
  const activeAuthError = authError || initialAuthError;
  const inAppBrowser =
    typeof navigator !== 'undefined' && isLikelyInAppBrowser(navigator.userAgent);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [fileScanError, setFileScanError] = useState<string | null>(null);
  const [scanningFile, setScanningFile] = useState(false);
  const [manualInput, setManualInput] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [outcome, setOutcome] = useState<ScanVerificationOutcome | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [requirePaid, setRequirePaid] = useState(false);

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const outcomeRef = useRef<HTMLDivElement | null>(null);
  const cooldownRef = useRef(false);
  const autoResetRef = useRef<number | null>(null);

  const stopCamera = useCallback(async () => {
    const instance = scannerRef.current;
    scannerRef.current = null;
    if (instance) {
      try {
        if (instance.isScanning) {
          await instance.stop();
        }
        instance.clear();
      } catch {
        // Ignore teardown errors
      }
    }
    setCameraActive(false);
  }, []);

  const handleVerification = useCallback(
    async (rawCode: string) => {
      if (!rawCode.trim() || verifying || cooldownRef.current) return;
      cooldownRef.current = true;
      setVerifying(true);

      const result = await verifyAndRedeemTicket(rawCode, { requirePaid });
      setOutcome(result);
      setVerifying(false);
      playScanFeedback(result.accepted, soundEnabled, true);

      // Automatically prepare scanner for next ticket after displaying feedback
      if (autoResetRef.current) window.clearTimeout(autoResetRef.current);
      autoResetRef.current = window.setTimeout(() => {
        setOutcome(null);
        cooldownRef.current = false;
      }, result.accepted ? 4600 : 5000);
    },
    [verifying, requirePaid, soundEnabled],
  );

  const startCamera = useCallback(async () => {
    setCameraError(null);
    try {
      await stopCamera();
      const reader = new Html5Qrcode(READER_ELEMENT_ID, { verbose: false });
      scannerRef.current = reader;
      await reader.start(
        { facingMode: 'environment' },
        {
          fps: 10,
          qrbox: { width: 240, height: 240 },
          aspectRatio: 1,
        },
        (decodedText) => {
          if (!cooldownRef.current) {
            void handleVerification(decodedText);
          }
        },
        () => {
          // Ignore normal frame-by-frame no-QR messages
        },
      );
      setCameraActive(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (/NotAllowedError|Permission/i.test(msg)) {
        setCameraError(
          'Camera permission was denied. Enable camera access in your browser settings or use manual Ticket ID entry below.',
        );
      } else {
        setCameraError(
          'Rear camera could not be started on this device. Use manual Ticket ID entry below as fallback.',
        );
      }
      setCameraActive(false);
    }
  }, [stopCamera, handleVerification]);

  useEffect(() => {
    return () => {
      if (autoResetRef.current) window.clearTimeout(autoResetRef.current);
      void stopCamera();
    };
  }, [stopCamera]);

  useEffect(() => {
    if (outcome) {
      outcomeRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [outcome]);

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setFileScanError(null);
    setCameraError(null);
    setScanningFile(true);
    cooldownRef.current = true;

    let fileScanner: Html5Qrcode | null = null;
    try {
      fileScanner = new Html5Qrcode(READER_FILE_ELEMENT_ID, { verbose: false });
      const decodedText = await fileScanner.scanFile(file, false);
      fileScanner.clear();
      fileScanner = null;
      setScanningFile(false);
      cooldownRef.current = false;
      await handleVerification(decodedText);
    } catch {
      if (fileScanner) {
        try {
          fileScanner.clear();
        } catch {
          // Ignore clear failure
        }
      }
      setScanningFile(false);
      cooldownRef.current = false;
      setFileScanError(
        'No valid QR code was detected in that image. Upload the saved ticket PNG or a clear cropped screenshot of the QR code.',
      );
    }
  };

  const handleManualSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!manualInput.trim()) return;
    cooldownRef.current = false;
    void handleVerification(manualInput.trim());
    setManualInput('');
  };

  const resetForNextScan = () => {
    if (autoResetRef.current) window.clearTimeout(autoResetRef.current);
    setOutcome(null);
    cooldownRef.current = false;
  };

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

  if (!authReady) {
    return (
      <section className="max-w-lg mx-auto px-5 py-24 text-center text-sm text-[#63605A]">
        Checking staff session…
      </section>
    );
  }

  if (!user || !role) {
    return (
      <section className="max-w-md mx-auto px-5 py-20 text-center animate-editorial-enter">
        <p className="text-xs tracking-[0.14em] uppercase text-[#8C6F47] mb-3">
          Entry Verification
        </p>
        <h1 className="font-display text-4xl font-medium text-[#141311] mb-3">
          Staff Scanner Login
        </h1>
        <p className="text-sm text-[#63605A] leading-relaxed mb-8">
          {user && !role
            ? `Signed in as ${user.email}, which is not registered as authorized scanning staff.`
            : 'Sign in with your authorized staff or administrator Google account to scan and verify tickets.'}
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
    <section className="max-w-2xl mx-auto px-5 sm:px-6 py-8 sm:py-12">
      {/* Scanner Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#DFD9CE] pb-5 mb-6">
        <div>
          <p className="text-[11px] tracking-[0.14em] uppercase text-[#8C6F47] mb-1">
            Door Scanner · {role}
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-medium text-[#141311]">
            Verify Admission
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSoundEnabled((prev) => !prev)}
            className="p-2.5 border border-[#D4CEC2] bg-[#FCFBF8] text-[#141311] hover:border-[#8C6F47] cursor-pointer"
            aria-label={soundEnabled ? 'Mute scan sound' : 'Enable scan sound'}
            title={soundEnabled ? 'Sound on' : 'Sound muted'}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/admin')}
            className="px-3.5 py-2.5 border border-[#D4CEC2] bg-[#FCFBF8] text-xs font-medium text-[#141311] hover:border-[#8C6F47] cursor-pointer"
          >
            Admin
          </button>
          <button
            type="button"
            onClick={() => void signOutUser()}
            className="p-2.5 border border-[#D4CEC2] bg-[#FCFBF8] text-[#63605A] hover:text-[#141311] cursor-pointer"
            aria-label="Sign out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Hidden element used solely by Html5Qrcode.scanFile for saved QR images */}
      <div id={READER_FILE_ELEMENT_ID} className="hidden" aria-hidden="true" />
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => void handleFileUpload(e)}
        className="hidden"
        aria-label="Upload saved ticket QR image"
      />

      {/* Verification Outcome Animated Card */}
      {outcome && (
        <div
          ref={outcomeRef}
          role="status"
          aria-live="assertive"
          data-testid="scan-result-banner"
          className={`mb-6 px-6 py-8 sm:px-8 border animate-scan-confirm text-center ${
            outcome.accepted
              ? 'bg-[#EDF3EF] border-[#B7CEBF] text-[#1D402C]'
              : 'bg-[#F6EEEE] border-[#DFC0C0] text-[#6E2525]'
          }`}
        >
          <div className="flex flex-col items-center mb-5">
            <ScanStatusBadge
              key={`${outcome.ticket?.ticketId || 'unknown'}-${outcome.accepted ? 'ok' : 'no'}`}
              variant={outcome.accepted ? 'confirmed' : 'rejected'}
              size={92}
              className="mb-4"
            />
            <p className="text-[11px] font-semibold tracking-[0.16em] uppercase mb-1.5 opacity-90">
              {outcome.subtitle}
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight leading-none mb-2">
              {outcome.title}
            </h2>
            <p className="text-sm opacity-90 max-w-md">{outcome.detail}</p>
          </div>

          {outcome.ticket && (
            <div className="border-t border-current/15 pt-4 mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs text-left">
              <div>
                <p className="opacity-65 mb-0.5">Ticket ID</p>
                <p className="font-mono font-medium tabular-nums">{outcome.ticket.ticketId}</p>
              </div>
              <div>
                <p className="opacity-65 mb-0.5">Guest</p>
                <p className="font-medium truncate">{outcome.ticket.customerName}</p>
              </div>
              <div>
                <p className="opacity-65 mb-0.5">Place</p>
                <p className="font-medium">
                  {CATEGORY_LABELS[outcome.ticket.category]} · {outcome.ticket.seatLabel}
                </p>
              </div>
              <div>
                <p className="opacity-65 mb-0.5">Price</p>
                <p className="font-mono font-medium tabular-nums">
                  {formatRupees(outcome.ticket.price)}
                </p>
              </div>
            </div>
          )}

          {outcome.ticket?.scannedAtText && !outcome.accepted && (
            <p className="text-xs opacity-80 mt-3">
              Previously scanned: {outcome.ticket.scannedAtText}
              {outcome.ticket.scannedByEmail ? ` by ${outcome.ticket.scannedByEmail}` : ''}
            </p>
          )}

          <button
            type="button"
            onClick={resetForNextScan}
            className={`mt-6 w-full py-3.5 text-xs font-medium uppercase tracking-[0.1em] cursor-pointer transition-colors ${
              outcome.accepted
                ? 'bg-[#2E5E43] text-white hover:bg-[#234B35]'
                : 'bg-[#8C3535] text-white hover:bg-[#712929]'
            }`}
          >
            Scan Next Ticket
          </button>
        </div>
      )}

      {/* Camera Scanner Viewport */}
      <div className="border border-[#DFD9CE] bg-[#141311] overflow-hidden mb-5 relative">
        <div
          id={READER_ELEMENT_ID}
          className="w-full min-h-[290px] sm:min-h-[340px] flex items-center justify-center"
        />
        {!cameraActive && (
          <div className="absolute inset-0 bg-[#141311] flex flex-col items-center justify-center px-6 text-center text-[#F7F5F0]">
            <Camera className="w-8 h-8 text-[#B89B72] mb-3" />
            <p className="text-sm font-medium mb-1">Rear Camera QR Scanner</p>
            <p className="text-xs text-[#A39D92] max-w-xs mb-5">
              Point at the digital ticket QR code on the guest&apos;s phone to verify and mark entry atomically.
            </p>
            <button
              type="button"
              onClick={() => void startCamera()}
              className="px-6 py-3 bg-[#F7F5F0] text-[#141311] text-xs font-medium uppercase tracking-[0.1em] hover:bg-[#E7E2D8] transition-colors cursor-pointer"
            >
              Start Camera
            </button>
          </div>
        )}
      </div>

      {cameraActive && (
        <div className="flex items-center justify-between mb-5 text-xs text-[#63605A]">
          <span>{verifying ? 'Verifying ticket…' : 'Scanner active — hold QR inside frame'}</span>
          <button
            type="button"
            onClick={() => void stopCamera()}
            className="inline-flex items-center gap-1.5 text-[#8C3535] hover:underline cursor-pointer"
          >
            <CameraOff className="w-3.5 h-3.5" />
            Stop Camera
          </button>
        </div>
      )}

      {cameraError && (
        <div className="mb-5 px-4 py-3 bg-[#F6EEEE] border border-[#E2C8C8] text-xs text-[#8C3535]">
          {cameraError}
        </div>
      )}

      {/* Scan Saved QR Image Upload */}
      <div className="mb-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border border-[#DFD9CE] bg-[#FCFBF8] px-5 py-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.12em] text-[#8C6F47] mb-0.5">
            Saved QR Image
          </p>
          <p className="text-xs text-[#63605A]">
            Upload a downloaded ticket PNG or screenshot from your gallery to verify immediately.
          </p>
        </div>
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={scanningFile || verifying}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 border border-[#D4CEC2] bg-white text-xs font-medium uppercase tracking-[0.1em] text-[#141311] hover:border-[#8C6F47] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
        >
          <ImageUp className="w-3.5 h-3.5" />
          {scanningFile ? 'Reading Image…' : 'Scan Saved Image'}
        </button>
      </div>

      {fileScanError && (
        <div className="mb-5 px-4 py-3 bg-[#F6EEEE] border border-[#E2C8C8] text-xs text-[#8C3535]">
          {fileScanError}
        </div>
      )}

      {/* Payment enforcement toggle */}
      <label className="flex items-center gap-3 text-xs text-[#63605A] mb-6 cursor-pointer select-none">
        <input
          type="checkbox"
          checked={requirePaid}
          onChange={(e) => setRequirePaid(e.target.checked)}
          className="accent-[#141311] w-4 h-4"
        />
        Reject tickets marked &ldquo;Pay at counter&rdquo; until marked Paid by admin
      </label>

      {/* Manual Verification Fallback */}
      <form onSubmit={handleManualSubmit} className="border border-[#DFD9CE] bg-[#FCFBF8] p-5">
        <label
          htmlFor="manual-ticket-input"
          className="block text-xs font-medium uppercase tracking-[0.12em] text-[#8C6F47] mb-3"
        >
          Manual Ticket ID / Token Fallback
        </label>
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            id="manual-ticket-input"
            type="text"
            value={manualInput}
            onChange={(e) => setManualInput(e.target.value)}
            placeholder="e.g. TKT-2026-ABCD1234 or QR token"
            className="flex-1 px-4 py-3 bg-white border border-[#D4CEC2] text-sm font-mono text-[#141311] placeholder:font-sans placeholder:text-[#9A958C] focus:border-[#8C6F47] focus:outline-none"
          />
          <button
            type="submit"
            disabled={verifying || !manualInput.trim()}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-[#141311] text-[#F7F5F0] text-xs font-medium uppercase tracking-[0.1em] hover:bg-[#2B2925] disabled:opacity-45 whitespace-nowrap cursor-pointer"
          >
            <Search className="w-3.5 h-3.5" />
            Verify
          </button>
        </div>
      </form>
    </section>
  );
}
