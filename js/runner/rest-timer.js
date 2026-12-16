/**
 * Rest timer driven by an END TIMESTAMP, not by counting ticks: mobile
 * browsers throttle timers in background tabs, so remaining time is always
 * recomputed as (endsAt − now). State is persisted so a page refresh resumes
 * the countdown. Pure apart from injected clock/storage (unit-tested).
 */
export class RestTimer {
    constructor({ storage, key, now = () => Date.now() }) {
        this.storage = storage;
        this.key = key;
        this.now = now;
        this.state = null;
    }

    start(seconds, meta = {}) {
        const total = Math.max(0, Math.round(seconds));
        this.state = { endsAt: this.now() + total * 1000, total, meta, signalled: false };
        this.persist();
        return this.state;
    }

    /** ±15 s buttons. Never ends in the past; total grows/shrinks with it for the ring. */
    adjust(deltaSeconds) {
        if (!this.state) return null;
        const minEnd = this.now();
        this.state.endsAt = Math.max(minEnd, this.state.endsAt + deltaSeconds * 1000);
        this.state.total = Math.max(1, this.state.total + deltaSeconds);
        this.state.signalled = false;
        this.persist();
        return this.state;
    }

    skip() {
        this.state = null;
        this.storage.remove(this.key);
    }

    restore() {
        const saved = this.storage.get(this.key, null);
        // Keep a timer that ended in the last 10 minutes so the end can still be shown.
        if (saved && typeof saved.endsAt === 'number' && saved.endsAt > this.now() - 600000) {
            this.state = saved;
            return saved;
        }
        this.storage.remove(this.key);
        return null;
    }

    isActive() {
        return this.state !== null;
    }

    remaining() {
        if (!this.state) return 0;
        return Math.max(0, Math.ceil((this.state.endsAt - this.now()) / 1000));
    }

    /** 0 → 1 elapsed fraction for the ring. */
    fraction() {
        if (!this.state || this.state.total <= 0) return 1;
        return Math.min(1, Math.max(0, 1 - this.remaining() / this.state.total));
    }

    isDone() {
        return this.state !== null && this.remaining() === 0;
    }

    markSignalled() {
        if (this.state) {
            this.state.signalled = true;
            this.persist();
        }
    }

    persist() {
        if (this.state) this.storage.set(this.key, this.state);
    }
}
