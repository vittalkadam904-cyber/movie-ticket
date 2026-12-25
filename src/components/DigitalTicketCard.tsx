import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Download, Printer } from 'lucide-react';
import type { TicketPass } from '../types/cinema';
import {
  CATEGORY_LABELS,
  formatRupees,
  formatShowDate,
  formatShowTime,
  formatTimestamp,
} from '../lib/cinemaRules';
import {
  CoupleSofaIcon,
  NormalChairIcon,
  PremiumBedIcon,
  ReclinerIcon,
} from './SeatingIcons';
import { ScanStatusBadge } from './ScanStatusBadge';

interface DigitalTicketCardProps {
  pass: TicketPass;
  compact?: boolean;
}

const STATUS_META: Record<
  TicketPass['status'],
  { label: string; colorClass: string; bgClass: string }
> = {
  UNUSED: {
    label: 'Valid · Unused',
    colorClass: 'text-[#2E5E43]',
    bgClass: 'bg-[#EDF3EF]',
  },
  USED: {
    label: 'Used · Entry Recorded',
    colorClass: 'text-[#63605A]',
    bgClass: 'bg-[#EFECE5]',
  },
  CANCELLED: {
    label: 'Cancelled',
    colorClass: 'text-[#8C3535]',
    bgClass: 'bg-[#F6EEEE]',
  },
  EXPIRED: {
    label: 'Expired',
    colorClass: 'text-[#8C3535]',
    bgClass: 'bg-[#F6EEEE]',
  },
};

export function DigitalTicketCard({ pass, compact = false }: DigitalTicketCardProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const shareUrl = `${window.location.origin}/ticket/${pass.shareToken}`;
  const statusInfo = STATUS_META[pass.status] || STATUS_META.UNUSED;

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(pass.qrToken, {
      errorCorrectionLevel: 'H',
      margin: 4,
      width: 512,
      color: {
        dark: '#141311',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch((err) => {
        console.error('QR generation failed:', err);
      });
    return () => {
      active = false;
    };
  }, [pass.qrToken]);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleDownloadPng = async () => {
    if (!qrDataUrl) return;
    setDownloading(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 1200;
      canvas.height = 600;
      const ctx = canvas.getContext('2d')!;

      // Base warm paper
      ctx.fillStyle = '#FCFBF8';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Outer border & bronze bar
      ctx.strokeStyle = '#DFD9CE';
      ctx.lineWidth = 2;
      ctx.strokeRect(24, 24, canvas.width - 48, canvas.height - 48);
      ctx.fillStyle = '#8C6F47';
      ctx.fillRect(24, 24, canvas.width - 48, 6);

      // Header
      ctx.fillStyle = '#8C6F47';
      ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('MINI CINEMA  ·  DIGITAL ADMISSION PASS', 68, 96);

      // Title
      ctx.fillStyle = '#141311';
      ctx.font = '500 54px Georgia, serif';
      ctx.fillText(pass.showTitle.slice(0, 26), 68, 174);

      // Venue
      ctx.fillStyle = '#63605A';
      ctx.font = '400 20px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(`${pass.venue}`, 68, 218);

      ctx.strokeStyle = '#DFD9CE';
      ctx.beginPath();
      ctx.moveTo(68, 258);
      ctx.lineTo(758, 258);
      ctx.stroke();

      const drawField = (label: string, val: string, x: number, y: number) => {
        ctx.fillStyle = '#8C6F47';
        ctx.font = '600 14px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(label, x, y);
        ctx.fillStyle = '#141311';
        ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(val, x, y + 32);
      };

      drawField('GUEST', pass.holderName.slice(0, 20), 68, 308);
      drawField('CATEGORY', CATEGORY_LABELS[pass.category], 330, 308);
      drawField('ASSIGNED', pass.seatLabel, 565, 308);

      drawField('DATE', formatShowDate(pass.showDate), 68, 404);
      drawField('TIME', formatShowTime(pass.showTime), 330, 404);
      drawField('PRICE', formatRupees(pass.price), 565, 404);

      ctx.fillStyle = '#63605A';
      ctx.font = '400 18px monospace';
      ctx.fillText(`TICKET ID: ${pass.ticketId}   ·   STATUS: ${pass.status}`, 68, 524);

      // Perforation divider
      ctx.save();
      ctx.strokeStyle = '#C9C0B0';
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 9]);
      ctx.beginPath();
      ctx.moveTo(804, 36);
      ctx.lineTo(804, canvas.height - 36);
      ctx.stroke();
      ctx.restore();

      // Pure white quiet-zone box so phone-to-phone and gallery QR scanning is sharp
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(830, 102, 318, 318);
      ctx.strokeStyle = '#DFD9CE';
      ctx.lineWidth = 2;
      ctx.strokeRect(830, 102, 318, 318);

      // Embed real QR image with nearest-neighbor crispness
      const qrImg = new Image();
      qrImg.src = qrDataUrl;
      await new Promise<void>((resolve, reject) => {
        qrImg.onload = () => resolve();
        qrImg.onerror = () => reject(new Error('QR image failed to load'));
      });
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(qrImg, 844, 116, 290, 290);
      ctx.restore();

      ctx.fillStyle = '#141311';
      ctx.font = '600 18px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(pass.ticketId, 989, 464);
      ctx.fillStyle = '#63605A';
      ctx.font = '400 15px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('Present or upload at lounge entrance', 989, 494);

      const link = document.createElement('a');
      link.download = `${pass.ticketId}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    } catch (err) {
      console.error('Download failed:', err);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <article
      className="ticket-paper border border-[#DFD9CE] overflow-hidden animate-editorial-enter"
      data-testid={`ticket-card-${pass.ticketId}`}
    >
      {/* Top bronze accent rule */}
      <div className="h-[3px] w-full bg-[#8C6F47]" />

      <div className="grid grid-cols-1 md:grid-cols-[1fr_280px]">
        {/* Left Ticket Body */}
        <div className={compact ? 'p-6 sm:p-7' : 'p-7 sm:p-10'}>
          <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
            <div className="flex items-center gap-2.5 text-[#8C6F47]">
              {pass.category === 'PREMIUM_BED' ? (
                <PremiumBedIcon className="w-5 h-5" />
              ) : pass.category === 'COUPLE_SOFA' ? (
                <CoupleSofaIcon className="w-5 h-5" />
              ) : pass.category === 'RECLINER' ? (
                <ReclinerIcon className="w-5 h-5" />
              ) : (
                <NormalChairIcon className="w-5 h-5" />
              )}
              <span className="text-xs font-medium tracking-[0.14em] uppercase">
                Mini Cinema · Admit One
              </span>
            </div>
            <span
              className={`px-2.5 py-1 text-xs font-medium tracking-wide ${statusInfo.colorClass} ${statusInfo.bgClass}`}
            >
              {statusInfo.label}
            </span>
          </div>

          <h2 className="font-display text-3xl sm:text-4xl font-medium tracking-tight text-[#141311] leading-tight mb-1.5">
            {pass.showTitle}
          </h2>
          <p className="text-sm text-[#63605A] mb-7">
            {pass.screenLabel || pass.venue}
            {pass.timeSlotLabel ? ` · ${pass.timeSlotLabel}` : ''}
          </p>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-5 border-t border-[#DFD9CE] pt-6">
            <div>
              <p className="text-[11px] uppercase tracking-[0.12em] text-[#8C6F47] mb-1">
                Guest Name
              </p>
              <p className="text-sm font-medium text-[#141311] truncate">{pass.holderName}</p>
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-[0.12em] text-[#8C6F47] mb-1">
                Category
              </p>
              <p className="text-sm font-medium text-[#141311]">{CATEGORY_LABELS[pass.category]}</p>
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-[0.12em] text-[#8C6F47] mb-1">
                Designation
              </p>
              <p className="text-sm font-medium text-[#141311] tabular-nums">{pass.seatLabel}</p>
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-[0.12em] text-[#8C6F47] mb-1">
                Show Date
              </p>
              <p className="text-sm font-medium text-[#141311] tabular-nums">
                {formatShowDate(pass.showDate)}
              </p>
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-[0.12em] text-[#8C6F47] mb-1">
                Show Time
              </p>
              <p className="text-sm font-medium text-[#141311] tabular-nums">
                {formatShowTime(pass.showTime)}
              </p>
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-[0.12em] text-[#8C6F47] mb-1">
                Ticket Price
              </p>
              <p className="text-sm font-medium text-[#141311] tabular-nums">
                {formatRupees(pass.price)}
              </p>
            </div>
          </div>

          <div className="mt-6 pt-5 border-t border-[#DFD9CE] flex flex-wrap items-center justify-between gap-3 text-xs text-[#63605A]">
            <span className="font-mono tabular-nums text-[#141311]">
              {pass.ticketId}
            </span>
            <span>
              {pass.paymentStatus === 'PAID' ? 'Paid' : 'Payment at counter'}
              {pass.scannedAt ? ` · Scanned ${formatTimestamp(pass.scannedAt).combined}` : ''}
            </span>
          </div>
        </div>

        {/* Right Perforated QR Stub */}
        <div className="ticket-notch-top md:before:hidden md:after:hidden ticket-notch-side relative border-t md:border-t-0 md:border-l border-dashed border-[#C9C0B0] bg-[#FAF8F3] p-6 sm:p-7 flex flex-col items-center justify-center text-center">
          <p className="text-[11px] uppercase tracking-[0.14em] text-[#8C6F47] mb-4">
            Entry QR Pass
          </p>
          <div className="relative bg-white border border-[#DFD9CE] p-2.5 sm:p-3 mb-4">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`QR verification code for ticket ${pass.ticketId}`}
                style={{ imageRendering: 'pixelated' }}
                className={`w-44 h-44 sm:w-48 sm:h-48 object-contain transition-opacity duration-300 ${
                  pass.status !== 'UNUSED' ? 'opacity-15 grayscale' : ''
                }`}
              />
            ) : (
              <div className="w-44 h-44 sm:w-48 sm:h-48 bg-[#EFECE5] animate-pulse" />
            )}
            {pass.status === 'USED' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#FCFBF8]/82 animate-scan-confirm">
                <ScanStatusBadge variant="confirmed" size={76} />
                <span className="mt-2.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#2E5E43]">
                  Entry Confirmed
                </span>
              </div>
            )}
            {(pass.status === 'CANCELLED' || pass.status === 'EXPIRED') && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#FCFBF8]/82 animate-scan-confirm">
                <ScanStatusBadge variant="rejected" size={72} />
                <span className="mt-2.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#8C3535]">
                  {pass.status === 'CANCELLED' ? 'Cancelled' : 'Expired'}
                </span>
              </div>
            )}
          </div>
          <p className="font-mono text-xs text-[#141311] tabular-nums mb-1">{pass.ticketId}</p>
          <p className="text-xs text-[#63605A]">
            {pass.status === 'UNUSED'
              ? 'Show this code at entry'
              : pass.status === 'USED'
              ? 'Verified · Enjoy the show'
              : 'Not valid for entry'}
          </p>
        </div>
      </div>

      {/* Ticket Utility Actions */}
      <div className="border-t border-[#DFD9CE] bg-[#F7F5F0] px-6 sm:px-8 py-3.5 flex flex-wrap items-center gap-3 print:hidden">
        <button
          type="button"
          onClick={handleDownloadPng}
          disabled={!qrDataUrl || downloading}
          className="inline-flex items-center gap-2 px-4 py-2 bg-[#141311] text-[#F7F5F0] text-xs font-medium hover:bg-[#2B2925] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          {downloading ? 'Preparing...' : 'Save Ticket Image'}
        </button>
        <button
          type="button"
          onClick={handleCopyLink}
          className="inline-flex items-center gap-2 px-4 py-2 border border-[#D4CEC2] bg-[#FCFBF8] text-[#141311] text-xs font-medium hover:border-[#8C6F47] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-[#2E5E43]" /> : <Copy className="w-3.5 h-3.5" />}
          {copied ? 'Link Copied' : 'Copy Ticket Link'}
        </button>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 px-4 py-2 text-[#63605A] text-xs font-medium hover:text-[#141311] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Printer className="w-3.5 h-3.5" />
          Print
        </button>
      </div>
    </article>
  );
}
