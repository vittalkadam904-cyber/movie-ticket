let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    void audioCtx.resume();
  }
  return audioCtx;
}

export function playScanFeedback(accepted: boolean, soundEnabled: boolean, vibrateEnabled: boolean): void {
  if (vibrateEnabled && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    navigator.vibrate(accepted ? [60] : [110, 60, 110]);
  }

  if (!soundEnabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const playTone = (freq: number, start: number, duration: number, gainPeak: number) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = accepted ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(freq, now + start);
    gain.gain.setValueAtTime(0.001, now + start);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + start + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + start);
    osc.stop(now + start + duration + 0.02);
  };

  if (accepted) {
    playTone(587.33, 0, 0.14, 0.12); // D5
    playTone(880, 0.11, 0.22, 0.14); // A5
  } else {
    playTone(260, 0, 0.14, 0.14);
    playTone(210, 0.15, 0.2, 0.14);
  }
}
