import assert from 'node:assert/strict';
import test from 'node:test';
import { describeAuthError, extractAuthErrorCode, isLikelyInAppBrowser } from './authErrors';

test('extractAuthErrorCode reads Firebase error code objects and message fallback', () => {
  assert.equal(extractAuthErrorCode({ code: 'auth/unauthorized-domain' }), 'auth/unauthorized-domain');
  assert.equal(
    extractAuthErrorCode(new Error('Firebase: Error (auth/popup-blocked).')),
    'auth/popup-blocked',
  );
  assert.equal(extractAuthErrorCode(new Error('Something else')), 'unknown');
});

test('describeAuthError returns exact hostname guidance for unauthorized-domain', () => {
  const info = describeAuthError({ code: 'auth/unauthorized-domain' }, 'cinema-live.run.app');
  assert.equal(info.code, 'auth/unauthorized-domain');
  assert.equal(info.showRedirectFallback, false);
  assert.equal(info.unauthorizedHostname, 'cinema-live.run.app');
  assert.match(info.message, /cinema-live\.run\.app/);
});

test('describeAuthError enables redirect fallback for popup errors', () => {
  for (const code of [
    'auth/popup-blocked',
    'auth/popup-closed-by-user',
    'auth/operation-not-supported-in-this-environment',
    'auth/internal-error',
  ]) {
    const info = describeAuthError({ code }, 'example.com');
    assert.equal(info.showRedirectFallback, true, `Expected redirect fallback for ${code}`);
  }
});

test('isLikelyInAppBrowser detects common mobile webviews only', () => {
  assert.equal(
    isLikelyInAppBrowser('Mozilla/5.0 (Linux; Android 13; SM-G991B) AppleWebKit/537.36 WhatsApp/2.24'),
    true,
  );
  assert.equal(
    isLikelyInAppBrowser('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) Instagram 310.0'),
    true,
  );
  assert.equal(
    isLikelyInAppBrowser('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/126.0 Mobile Safari/537.36'),
    false,
  );
});
