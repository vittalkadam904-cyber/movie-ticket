import { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2 } from 'lucide-react';
import type { TicketPass } from '../types/cinema';
import { subscribeTicketPass } from '../lib/cinemaService';
import { formatRupees } from '../lib/cinemaRules';
import { DigitalTicketCard } from '../components/DigitalTicketCard';
import { ScanStatusBadge } from '../components/ScanStatusBadge';

interface TicketPageProps {
  shareToken?: string;
  recentConfirmation?: {
    bookingId: string;
    totalAmount: number;
    passes: TicketPass[];
  } | null;
  onNavigate: (path: string) => void;
}

export function TicketPage({
  shareToken,
  recentConfirmation,
  onNavigate,
}: TicketPageProps) {
  const [livePasses, setLivePasses] = useState<TicketPass[]>(
    recentConfirmation?.passes || [],
  );
  const [loading, setLoading] = useState<boolean>(
    Boolean(shareToken && (!recentConfirmation || recentConfirmation.passes.length === 0)),
  );
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    // Subscribe live to each pass so Phone 1 updates immediately when Phone 2 scans it
    const tokens = recentConfirmation?.passes.length
      ? recentConfirmation.passes.map((p) => p.shareToken)
      : shareToken
      ? [shareToken]
      : [];

    if (tokens.length === 0) {
      setLoading(false);
      setNotFound(true);
      return;
    }

    const unsubs = tokens.map((tok) =>
      subscribeTicketPass(
        tok,
        (updatedPass) => {
          setLoading(false);
          if (!updatedPass) {
            if (tokens.length === 1) setNotFound(true);
            return;
          }
          setNotFound(false);
          setLivePasses((prev) => {
            const idx = prev.findIndex((p) => p.shareToken === tok);
            if (idx === -1) return [...prev, updatedPass];
            const next = [...prev];
            next[idx] = updatedPass;
            return next;
          });
        },
        () => {
          setLoading(false);
        },
      ),
    );

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [shareToken, recentConfirmation]);

  if (loading) {
    return (
      <section className="max-w-4xl mx-auto px-5 sm:px-8 py-20 text-center">
        <p className="text-sm text-[#63605A]">Retrieving your digital admission pass…</p>
      </section>
    );
  }

  if (notFound || livePasses.length === 0) {
    return (
      <section className="max-w-xl mx-auto px-5 sm:px-8 py-20 text-center">
        <p className="text-xs tracking-[0.14em] uppercase text-[#8C3535] mb-3">
          Pass Not Found
        </p>
        <h1 className="font-display text-4xl font-medium text-[#141311] mb-3">
          Unable to open this ticket link
        </h1>
        <p className="text-sm text-[#63605A] mb-8">
          Please verify that the full link was copied correctly, or reserve a new seat.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('/book')}
          className="px-6 py-3 bg-[#141311] text-[#F7F5F0] text-xs font-medium uppercase tracking-[0.1em] cursor-pointer"
        >
          Book a Ticket
        </button>
      </section>
    );
  }

  return (
    <section className="max-w-4xl mx-auto px-5 sm:px-8 py-12 lg:py-16 animate-editorial-enter">
      <div className="mb-8 print:hidden">
        <button
          type="button"
          onClick={() => onNavigate('/book')}
          className="inline-flex items-center gap-2 text-xs text-[#63605A] hover:text-[#141311] transition-colors mb-6 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Booking
        </button>

        {recentConfirmation ? (
          <div className="border-b border-[#DFD9CE] pb-7">
            <div className="flex items-center gap-2.5 text-[#2E5E43] mb-2">
              <CheckCircle2 className="w-5 h-5" />
              <span className="text-xs font-medium uppercase tracking-[0.14em]">
                Reservation Confirmed
              </span>
            </div>
            <h1 className="font-display text-4xl sm:text-5xl font-medium tracking-tight text-[#141311] mb-2">
              Your digital {livePasses.length === 1 ? 'ticket is' : 'tickets are'} ready
            </h1>
            <p className="text-sm text-[#63605A] tabular-nums">
              Booking ID: <span className="font-mono text-[#141311]">{recentConfirmation.bookingId}</span>
              {' · '}
              Total: <span className="font-mono text-[#141311]">{formatRupees(recentConfirmation.totalAmount)}</span>
              {' · '}
              Pay at lounge counter on arrival.
            </p>
          </div>
        ) : (
          <div className="border-b border-[#DFD9CE] pb-6">
            <p className="text-xs tracking-[0.14em] uppercase text-[#8C6F47] mb-2">
              Digital Admission Pass
            </p>
            <h1 className="font-display text-4xl font-medium tracking-tight text-[#141311]">
              Present at lounge entrance
            </h1>
          </div>
        )}
      </div>

      {(() => {
        const usedCount = livePasses.filter((p) => p.status === 'USED').length;
        if (usedCount === 0) return null;
        const allUsed = usedCount === livePasses.length;
        return (
          <div
            role="status"
            aria-live="polite"
            data-testid="guest-entry-confirmed"
            className="mb-8 px-6 py-5 bg-[#EDF3EF] border border-[#B7CEBF] flex items-center gap-5 animate-scan-confirm"
          >
            <ScanStatusBadge variant="confirmed" size={64} />
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#2E5E43] mb-1">
                {allUsed
                  ? 'Ticket Confirmed · Entry Permitted'
                  : `${usedCount} of ${livePasses.length} Passes Verified`}
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-medium text-[#1D402C] leading-tight">
                {allUsed ? 'Enjoy the screening' : 'Verified at lounge entrance'}
              </h2>
              <p className="text-xs sm:text-sm text-[#2E5E43]/90 mt-1">
                {allUsed
                  ? 'Your pass has been checked and marked admitted at the door.'
                  : 'Present the remaining QR passes for entry.'}
              </p>
            </div>
          </div>
        );
      })()}

      <div className="space-y-8">
        {livePasses.map((pass) => (
          <DigitalTicketCard key={pass.shareToken} pass={pass} compact={livePasses.length > 1} />
        ))}
      </div>
    </section>
  );
}
