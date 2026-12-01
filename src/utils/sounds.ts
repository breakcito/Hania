import {
  playSound,
  preloadSounds,
  setSoundEnabled,
  type LibrarySoundName,
} from "react-sounds";

export type SunatSoundEvent =
  | "accepted"
  | "rejected"
  | "error"
  | "warning"
  | "voided"
  | "info";

const SOUND_MAP: Record<SunatSoundEvent, LibrarySoundName> = {
  accepted: "notification/success",
  rejected: "notification/error",
  error: "notification/error",
  warning: "notification/warning",
  voided: "notification/info",
  info: "notification/notification",
};

let preloaded = false;
let lastPlayedAt = 0;
let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  if (sharedAudioCtx.state === "suspended") {
    void sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

/**
 * Fallback local usando Web Audio API en caso el CDN de react-sounds esté bloqueado o lento.
 */
function playFallbackTone(event: SunatSoundEvent): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes: Record<SunatSoundEvent, Array<{ freq: number; start: number; dur: number; type?: OscillatorType }>> = {
      accepted: [
        { freq: 587.33, start: 0, dur: 0.11, type: "sine" },
        { freq: 880, start: 0.1, dur: 0.18, type: "sine" },
      ],
      rejected: [
        { freq: 320, start: 0, dur: 0.14, type: "triangle" },
        { freq: 220, start: 0.13, dur: 0.22, type: "triangle" },
      ],
      error: [
        { freq: 300, start: 0, dur: 0.13, type: "sawtooth" },
        { freq: 210, start: 0.12, dur: 0.2, type: "sawtooth" },
      ],
      warning: [
        { freq: 520, start: 0, dur: 0.1, type: "triangle" },
        { freq: 520, start: 0.14, dur: 0.12, type: "triangle" },
      ],
      voided: [{ freq: 440, start: 0, dur: 0.16, type: "sine" }],
      info: [{ freq: 660, start: 0, dur: 0.12, type: "sine" }],
    };

    const seq = notes[event] || notes.info;
    for (const n of seq) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = n.type || "sine";
      osc.frequency.setValueAtTime(n.freq, now + n.start);
      gain.gain.setValueAtTime(0.001, now + n.start);
      gain.gain.exponentialRampToValueAtTime(0.14, now + n.start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + n.start + n.dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + n.start);
      osc.stop(now + n.start + n.dur + 0.02);
    }
  } catch {
    // Silenciar si el navegador bloquea Web Audio
  }
}

export function preloadSunatSounds(): void {
  if (preloaded) return;
  preloaded = true;
  try {
    setSoundEnabled(true);
    void preloadSounds(Object.values(SOUND_MAP)).catch(() => {});
  } catch {
    // Silenciar si el navegador bloquea precarga antes de interacción
  }
}

export function playSunatSound(event: SunatSoundEvent): void {
  const now = Date.now();
  if (now - lastPlayedAt < 250) return;
  lastPlayedAt = now;

  const soundName = SOUND_MAP[event] || "notification/notification";
  try {
    setSoundEnabled(true);
    void playSound(soundName, { volume: 0.75 }).catch(() => {
      playFallbackTone(event);
    });
  } catch {
    playFallbackTone(event);
  }
}
