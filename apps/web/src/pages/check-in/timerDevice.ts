/*
 * What the timer asks of the phone (feature spec §26.2; T2.19): one soft
 * tone made by the app, with no sound file, and keeping the screen awake
 * while the timer runs. Each is used only where the browser offers it; where
 * it does not, the timer says so before it starts instead of failing
 * silently. Whether an iPhone installed to the home screen does both is the
 * owner's check.
 */

type AudioContextLike = AudioContext;

function audioContextClass(): (new () => AudioContextLike) | null {
  const w = window as unknown as {
    AudioContext?: new () => AudioContextLike;
    webkitAudioContext?: new () => AudioContextLike;
  };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

/** What this phone cannot do, said before the timer starts. */
export function cannotDo(): ("tone" | "awake")[] {
  const out: ("tone" | "awake")[] = [];
  if (audioContextClass() === null) out.push("tone");
  if (!("wakeLock" in navigator)) out.push("awake");
  return out;
}

/**
 * The tone. iOS lets a page make sound only after a press, so `prepare()`
 * is called from Start's press and the end's tone uses what it opened.
 */
export function makeTone() {
  let context: AudioContextLike | null = null;
  return {
    prepare() {
      const Context = audioContextClass();
      if (!Context) return;
      try {
        context ??= new Context();
        void context.resume();
      } catch {
        context = null;
      }
    },
    /** One tone; `long` holds it longer, for a timer's end (feature spec §51). */
    play(long = false) {
      if (!context) return;
      try {
        void context.resume();
        const at = context.currentTime;
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.type = "sine";
        oscillator.frequency.value = 528;
        // A soft swell and a long fall: one tone, never an alarm.
        gain.gain.setValueAtTime(0.0001, at);
        gain.gain.exponentialRampToValueAtTime(0.2, at + 0.08);
        const fall = long ? 4.2 : 2.2;
        if (long) gain.gain.setValueAtTime(0.2, at + 1.2);
        gain.gain.exponentialRampToValueAtTime(0.0001, at + fall);
        oscillator.connect(gain).connect(context.destination);
        oscillator.start(at);
        oscillator.stop(at + fall + 0.1);
      } catch {
        // No tone; the screen still says the session is done.
      }
    },
    close() {
      void context?.close().catch(() => {});
      context = null;
    },
  };
}

/** Keeps the screen awake while held, asking again when the page is shown after being hidden. */
export function makeWakeLock() {
  let sentinel: WakeLockSentinel | null = null;
  let wanted = false;
  const request = async () => {
    if (!wanted || !("wakeLock" in navigator) || document.visibilityState !== "visible") return;
    try {
      sentinel = await navigator.wakeLock.request("screen");
    } catch {
      sentinel = null;
    }
  };
  const onVisible = () => void request();
  return {
    hold() {
      if (wanted) return;
      wanted = true;
      document.addEventListener("visibilitychange", onVisible);
      void request();
    },
    release() {
      wanted = false;
      document.removeEventListener("visibilitychange", onVisible);
      void sentinel?.release().catch(() => {});
      sentinel = null;
    },
  };
}
