/**
 * Rest-end signals and screen wake lock, all feature-detected.
 *
 * Audio: an AudioContext is created/resumed on the first user interaction
 * (browsers block audio until then). The end beep is SCHEDULED on the audio
 * clock when rest starts, so it fires on time even if timers are throttled
 * in a background tab. Vibration: navigator.vibrate where supported (not on iOS).
 * Wake Lock: requires a secure context (HTTPS or localhost); re-acquired on
 * visibilitychange; a one-time hint is shown when unavailable.
 */
let ctx = null;
let scheduled = [];

export function unlockAudio() {
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return;
    try {
        if (!ctx) ctx = new Ctor();
        if (ctx.state === 'suspended') ctx.resume();
    } catch {
        ctx = null;
    }
}

function tone(at, frequency, duration = 0.16) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.35, at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    osc.connect(gain).connect(ctx.destination);
    osc.start(at);
    osc.stop(at + duration + 0.02);
    return osc;
}

/** Schedule the end beep for an epoch-millisecond time. */
export function scheduleBeep(endsAtMs) {
    cancelBeep();
    if (!ctx) return;
    try {
        const delay = Math.max(0, (endsAtMs - Date.now()) / 1000);
        const at = ctx.currentTime + delay;
        scheduled = [tone(at, 880), tone(at + 0.22, 1175)];
    } catch {
        scheduled = [];
    }
}

export function cancelBeep() {
    for (const osc of scheduled) {
        try {
            osc.stop();
            osc.disconnect();
        } catch {
            /* already stopped */
        }
    }
    scheduled = [];
}

export function beepNow() {
    if (!ctx) return;
    try {
        tone(ctx.currentTime, 880);
        tone(ctx.currentTime + 0.22, 1175);
    } catch {
        /* ignore */
    }
}

export function vibrate(pattern) {
    try {
        // Browsers ignore vibration before the first real tap; skip it to avoid console interventions.
        if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
        if ('vibrate' in navigator) navigator.vibrate(pattern);
    } catch {
        /* unsupported */
    }
}

export function createWakeLock({ onUnavailable } = {}) {
    let sentinel = null;
    let wanted = false;
    const supported = 'wakeLock' in navigator && window.isSecureContext;

    async function acquire() {
        if (!supported || !wanted || document.visibilityState !== 'visible') return;
        try {
            sentinel = await navigator.wakeLock.request('screen');
            sentinel.addEventListener('release', () => {
                sentinel = null;
            });
        } catch {
            sentinel = null;
        }
    }

    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') acquire();
    });

    return {
        supported,
        async enable() {
            wanted = true;
            if (!supported) {
                onUnavailable?.();
                return;
            }
            await acquire();
        },
        async disable() {
            wanted = false;
            try {
                await sentinel?.release();
            } catch {
                /* ignore */
            }
            sentinel = null;
        },
    };
}
