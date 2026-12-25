export interface AuthErrorInfo {
  code: string;
  message: string;
  showRedirectFallback: boolean;
  unauthorizedHostname?: string;
}

export function extractAuthErrorCode(error: unknown): string {
  if (error && typeof error === 'object' && 'code' in error) {
    const code = (error as { code?: unknown }).code;
    if (typeof code === 'string' && code.trim()) return code.trim();
  }
  if (error instanceof Error) {
    const match = error.message.match(/auth\/[a-z0-9-]+/i);
    if (match) return match[0].toLowerCase();
  }
  return 'unknown';
}

export function describeAuthError(error: unknown, hostname = ''): AuthErrorInfo {
  const code = extractAuthErrorCode(error);
  const host = hostname || 'this domain';

  switch (code) {
    case 'auth/unauthorized-domain':
      return {
        code,
        message: `This domain (${host}) is not allowed for Google Sign-In yet. Add "${host}" in Firebase Console → Authentication → Settings → Authorized domains, then refresh and try again.`,
        showRedirectFallback: false,
        unauthorizedHostname: host,
      };
    case 'auth/popup-blocked':
      return {
        code,
        message:
          'Pop-up sign-in was blocked by this browser. Use "Sign in with Redirect" below or allow pop-ups for this site.',
        showRedirectFallback: true,
      };
    case 'auth/popup-closed-by-user':
      return {
        code,
        message:
          'The Google sign-in window closed before finishing. Try again, or use "Sign in with Redirect" below if your phone keeps closing pop-ups.',
        showRedirectFallback: true,
      };
    case 'auth/cancelled-popup-request':
      return {
        code,
        message: 'Another sign-in prompt was interrupted. Please tap Sign in with Google again.',
        showRedirectFallback: true,
      };
    case 'auth/operation-not-supported-in-this-environment':
      return {
        code,
        message:
          'Google pop-up sign-in is not supported in this browser (common in WhatsApp or Instagram in-app browsers). Open this link in Chrome or Safari, or try "Sign in with Redirect" below.',
        showRedirectFallback: true,
      };
    case 'auth/web-storage-unsupported':
      return {
        code,
        message:
          'Cookies or browser storage are blocked. Enable cookies or open this page outside Private / Incognito mode.',
        showRedirectFallback: false,
      };
    case 'auth/network-request-failed':
      return {
        code,
        message:
          'Could not reach Google Sign-In. Check your internet connection and try again.',
        showRedirectFallback: false,
      };
    case 'auth/operation-not-allowed':
      return {
        code,
        message:
          'Google Sign-In is disabled in Firebase Authentication settings. Enable the Google provider in the Firebase Console.',
        showRedirectFallback: false,
      };
    case 'auth/internal-error':
      return {
        code,
        message:
          'Google Sign-In hit a temporary browser error. Try "Sign in with Redirect" below or open this page in Chrome or Safari.',
        showRedirectFallback: true,
      };
    default:
      return {
        code,
        message:
          'Google Sign-In could not be completed. Please try again or use "Sign in with Redirect" below.',
        showRedirectFallback: true,
      };
  }
}

export function isLikelyInAppBrowser(userAgent: string): boolean {
  return /FBAN|FBAV|Instagram|WhatsApp|Line\/|MicroMessenger|Snapchat|TikTok|BytedanceWebview|\bwv\b/i.test(
    userAgent,
  );
}
