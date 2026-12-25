import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import type { AuthErrorInfo } from '../lib/authErrors';

interface AuthErrorNoticeProps {
  error: AuthErrorInfo;
  onTryRedirect?: () => void;
  disabled?: boolean;
}

export function AuthErrorNotice({
  error,
  onTryRedirect,
  disabled = false,
}: AuthErrorNoticeProps) {
  const [copied, setCopied] = useState(false);

  const handleCopyHost = async () => {
    if (!error.unauthorizedHostname) return;
    try {
      await navigator.clipboard.writeText(error.unauthorizedHostname);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked on some mobile browsers
    }
  };

  return (
    <div
      role="alert"
      className="mb-5 text-left text-xs text-[#8C3535] bg-[#F6EEEE] border border-[#E2C8C8] px-4 py-3.5 space-y-2.5"
    >
      <p className="leading-relaxed">{error.message}</p>

      {error.unauthorizedHostname && (
        <div className="flex items-center justify-between gap-2 bg-white/70 border border-[#E2C8C8] px-2.5 py-1.5">
          <span className="font-mono text-[11px] text-[#141311] truncate">
            {error.unauthorizedHostname}
          </span>
          <button
            type="button"
            onClick={() => void handleCopyHost()}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-[#141311] hover:underline shrink-0 cursor-pointer"
          >
            {copied ? <Check className="w-3 h-3 text-[#2E5E43]" /> : <Copy className="w-3 h-3" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      )}

      {error.showRedirectFallback && onTryRedirect && (
        <button
          type="button"
          onClick={onTryRedirect}
          disabled={disabled}
          className="w-full py-2 px-3 bg-[#141311] text-[#F7F5F0] text-[11px] font-medium uppercase tracking-[0.08em] hover:bg-[#2B2925] disabled:opacity-50 transition-colors cursor-pointer"
        >
          Sign in with Redirect instead
        </button>
      )}

      <p className="font-mono text-[10px] text-[#8C3535]/75">
        Code: {error.code}
      </p>
    </div>
  );
}
