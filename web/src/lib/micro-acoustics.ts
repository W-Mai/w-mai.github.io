/**
 * Optional zero-asset WebAudio ceramic & optical micro-acoustics.
 * Disabled by default (opt-in via ⌘K command palette) and persisted in localStorage.
 */

export type MicroSfxKind = 'glass' | 'ceramic' | 'theme';

const STORAGE_KEY = 'micro-acoustics';
let sharedCtx: AudioContext | null = null;

export function isMicroAcousticsEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(STORAGE_KEY) === 'on';
  } catch {
    return false;
  }
}

export function setMicroAcousticsEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, enabled ? 'on' : 'off');
  } catch {
    // ignore storage quota / private mode
  }
  window.dispatchEvent(new CustomEvent('micro-acoustics-change', { detail: { enabled } }));
  if (enabled) playMicroSfx('glass', true);
}

export function toggleMicroAcoustics(): boolean {
  const next = !isMicroAcousticsEnabled();
  setMicroAcousticsEnabled(next);
  return next;
}

export function playMicroSfx(kind: MicroSfxKind = 'ceramic', force = false): void {
  if (typeof window === 'undefined') return;
  if (!force && !isMicroAcousticsEnabled()) return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

  try {
    const AudioCtor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return;
    if (!sharedCtx) sharedCtx = new AudioCtor();
    if (sharedCtx.state === 'suspended') {
      sharedCtx.resume().catch(() => {});
    }

    const now = sharedCtx.currentTime;
    const osc = sharedCtx.createOscillator();
    const gain = sharedCtx.createGain();
    osc.connect(gain);
    gain.connect(sharedCtx.destination);

    if (kind === 'glass') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1160, now);
      osc.frequency.exponentialRampToValueAtTime(1580, now + 0.05);
      gain.gain.setValueAtTime(0.055, now);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.085);
      osc.start(now);
      osc.stop(now + 0.09);
    } else if (kind === 'theme') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(260, now);
      osc.frequency.exponentialRampToValueAtTime(520, now + 0.15);
      gain.gain.setValueAtTime(0.04, now);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.18);
      osc.start(now);
      osc.stop(now + 0.19);
    } else {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(108, now + 0.032);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.042);
      osc.start(now);
      osc.stop(now + 0.048);
    }
  } catch {
    // WebAudio blocked or unavailable — degrade silently
  }
}

declare global {
  interface Window {
    __playMicroSfx?: (kind?: MicroSfxKind) => void;
    __toggleMicroAcoustics?: () => boolean;
    __isMicroAcousticsEnabled?: () => boolean;
  }
}

if (typeof window !== 'undefined') {
  window.__playMicroSfx = (kind?: MicroSfxKind) => playMicroSfx(kind);
  window.__toggleMicroAcoustics = toggleMicroAcoustics;
  window.__isMicroAcousticsEnabled = isMicroAcousticsEnabled;
}
