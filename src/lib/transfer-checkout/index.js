/* eslint-disable */
// GENERATED from shared/transfer-checkout — DO NOT EDIT HERE. Edit the canonical copy and run: node tools/sync-transfer-checkout.js
/**
 * transfer-checkout: the in-app bank-transfer payment session, without UI.
 *
 * The canonical source lives at <repo>/shared/transfer-checkout and is VENDORED
 * into student-portal-v2, application-site and staff-console by
 * tools/sync-transfer-checkout.js. Edit the canonical copy, then run the sync.
 *
 * It talks to the backends' shared contract (api and application-api):
 *   { mode: 'bank_transfer', paymentId, reference,
 *     state: 'awaiting' | 'underpaid' | 'expired' | 'paid' | 'late' | 'failed' | 'review',
 *     transfer: { bankName, accountNumber, accountName, amountKobo, expiresAt },
 *     amountExpectedKobo, amountReceivedKobo, serverTime, reused }
 *
 * What it does:
 * - counts down against the server's clock (serverTime), not the device's;
 * - polls the app's own status endpoint (never Yusr directly): every 5s, every
 *   3s after "I've sent it", every 15s while the tab is hidden, and for 2 more
 *   minutes after the account expires, because transfers can be in flight;
 * - remembers the open payment in localStorage so a refresh or an accidental
 *   close brings the modal back, unless the payer chose "Pay later".
 */

/** States after which nothing more is expected from the gateway. */
export const FINAL_STATES = Object.freeze(['paid', 'late', 'failed', 'review']);
const isFinal = (state) => FINAL_STATES.includes(state);

const STORAGE_PREFIX = 'transfer-checkout:';

function safeStorage() {
    try {
        if (typeof window === 'undefined' || !window.localStorage) return null;
        const probe = '__tc_probe__';
        window.localStorage.setItem(probe, '1');
        window.localStorage.removeItem(probe);
        return window.localStorage;
    } catch {
        return null; // private mode, quota, disabled storage
    }
}

/** What is saved for a key: { view, sentAt, deferred, savedAt } or null. */
export function readSaved(storageKey, storage = safeStorage()) {
    if (!storage || !storageKey) return null;
    try {
        const raw = storage.getItem(STORAGE_PREFIX + storageKey);
        return raw ? JSON.parse(raw) : null;
    } catch {
        return null;
    }
}

/**
 * Whether a page should reopen the modal for this key on load: a payment was
 * left open (refresh, crash, accidental navigation) and not deliberately put
 * off with "Pay later". Expired accounts are still reopened for a short while
 * so a payer who already sent money sees it confirmed.
 */
export function shouldResume(storageKey, { now = Date.now(), storage = safeStorage(), graceMs = 2 * 60 * 1000 } = {}) {
    const saved = readSaved(storageKey, storage);
    if (!saved || saved.deferred || !saved.view) return false;
    if (isFinal(saved.view.state)) return false;
    const exp = Date.parse(saved.view.transfer && saved.view.transfer.expiresAt);
    return !Number.isFinite(exp) || now < exp + graceMs;
}

/** Whether there is a deferred ("Pay later") payment the page can offer to resume. */
export function hasDeferred(storageKey, { now = Date.now(), storage = safeStorage() } = {}) {
    const saved = readSaved(storageKey, storage);
    if (!saved || !saved.deferred || !saved.view || isFinal(saved.view.state)) return false;
    const exp = Date.parse(saved.view.transfer && saved.view.transfer.expiresAt);
    return Number.isFinite(exp) && exp > now;
}

/** Every saved session whose key starts with `keyPrefix`: [{ key, saved }]. */
export function listSaved(keyPrefix = '', storage = safeStorage()) {
    if (!storage) return [];
    const out = [];
    try {
        const keys = typeof storage.length === 'number' && storage.key
            ? Array.from({ length: storage.length }, (_, i) => storage.key(i))
            : [];
        for (const full of keys) {
            if (!full || !full.startsWith(STORAGE_PREFIX + keyPrefix)) continue;
            const key = full.slice(STORAGE_PREFIX.length);
            const saved = readSaved(key, storage);
            if (saved) out.push({ key, saved });
        }
    } catch { /* ignore */ }
    return out;
}

export function clearSaved(storageKey, storage = safeStorage()) {
    if (storage && storageKey) {
        try { storage.removeItem(STORAGE_PREFIX + storageKey); } catch { /* ignore */ }
    }
}

/** 1799000 -> "29:59"; 3723000 -> "1:02:03"; never negative. */
export function formatCountdown(ms) {
    const total = Math.max(0, Math.floor((ms || 0) / 1000));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    const pad = (n) => String(n).padStart(2, '0');
    return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

/** 1250050 -> "₦12,500.50"; 1250000 -> "₦12,500". */
export function formatNairaFromKobo(kobo) {
    const naira = (Number(kobo) || 0) / 100;
    const whole = Number.isInteger(naira);
    return '₦' + naira.toLocaleString('en-NG', { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 });
}

/** The amount as a payer types it into a bank app: digits only, "12500" or "12500.50". */
export function amountForCopy(kobo) {
    const k = Math.round(Number(kobo) || 0);
    return k % 100 === 0 ? String(k / 100) : (k / 100).toFixed(2);
}

/** "0123456789" -> "012 345 6789", for reading aloud; copy the raw number. */
export function groupAccountNumber(n) {
    const s = String(n || '').replace(/\s+/g, '');
    return s.length === 10 ? `${s.slice(0, 3)} ${s.slice(3, 6)} ${s.slice(6)}` : s;
}

/**
 * Create a session.
 * @param {object} o
 * @param {string} o.storageKey   unique per payable thing, e.g. `fee:<feeId>`
 * @param {() => Promise<object>} o.initiate     issue or re-show the account; resolves to the contract view
 * @param {(view: object) => Promise<object>} o.fetchStatus  read the current state (given the last view); resolves to the contract view
 */
export function createTransferSession(o) {
    const opts = {
        pollMs: 5000,
        fastPollMs: 3000,
        hiddenPollMs: 15000,
        graceMs: 2 * 60 * 1000,
        now: () => Date.now(),
        storage: safeStorage(),
        ...o,
    };
    const listeners = new Set();
    let pollTimer = null;
    let tickTimer = null;
    let stopped = false;
    let inFlight = false;

    let snap = {
        phase: 'idle',        // idle | starting | active | error
        view: null,
        error: null,
        sentAt: null,
        offsetMs: 0,          // server clock minus device clock
        nowMs: opts.now(),
        remainingMs: 0,
        displayState: null,   // view.state, with awaiting/underpaid turned to expired once time is up
        checking: false,
    };

    const serverNow = () => opts.now() + snap.offsetMs;

    function derive(next) {
        const exp = Date.parse(next.view && next.view.transfer && next.view.transfer.expiresAt);
        const now = opts.now() + next.offsetMs;
        const remainingMs = Number.isFinite(exp) ? Math.max(0, exp - now) : 0;
        let displayState = next.view ? next.view.state : null;
        if ((displayState === 'awaiting' || displayState === 'underpaid') && Number.isFinite(exp) && remainingMs <= 0) {
            displayState = 'expired';
        }
        return { ...next, nowMs: opts.now(), remainingMs, displayState };
    }

    function set(patch) {
        snap = derive({ ...snap, ...patch });
        listeners.forEach((fn) => fn());
    }

    function persist(extra = {}) {
        if (!opts.storage || !opts.storageKey || !snap.view) return;
        const prev = readSaved(opts.storageKey, opts.storage) || {};
        const value = { deferred: false, ...prev, view: snap.view, sentAt: snap.sentAt, savedAt: opts.now(), ...extra };
        try { opts.storage.setItem(STORAGE_PREFIX + opts.storageKey, JSON.stringify(value)); } catch { /* ignore */ }
    }

    function accept(view) {
        if (!view || typeof view !== 'object') return;
        // A status read may come back without transfer details (nothing issued yet).
        const merged = view.transfer && view.transfer.accountNumber ? view
            : { ...(snap.view || {}), ...view, transfer: (snap.view && snap.view.transfer) || view.transfer };
        const serverTime = Date.parse(merged.serverTime);
        const offsetMs = Number.isFinite(serverTime) ? serverTime - opts.now() : snap.offsetMs;
        set({ phase: 'active', view: merged, error: null, offsetMs });
        if (isFinal(merged.state)) {
            clearSaved(opts.storageKey, opts.storage);
            stopTimers();
        } else {
            persist();
        }
    }

    function hidden() {
        return typeof document !== 'undefined' && document.visibilityState === 'hidden';
    }

    function nextDelay() {
        if (hidden()) return opts.hiddenPollMs;
        if (snap.sentAt) return opts.fastPollMs;
        return opts.pollMs;
    }

    function stillWatching() {
        if (stopped || snap.phase !== 'active' || !snap.view) return false;
        if (isFinal(snap.view.state)) return false;
        const exp = Date.parse(snap.view.transfer && snap.view.transfer.expiresAt);
        return !Number.isFinite(exp) || serverNow() < exp + opts.graceMs;
    }

    function schedulePoll() {
        clearTimeout(pollTimer);
        if (!stillWatching()) return;
        pollTimer = setTimeout(async () => {
            await refresh();
            schedulePoll();
        }, nextDelay());
    }

    function startTicking() {
        clearInterval(tickTimer);
        tickTimer = setInterval(() => {
            if (stopped) return;
            set({}); // recompute the countdown
            if (snap.view && isFinal(snap.view.state)) clearInterval(tickTimer);
        }, 1000);
    }

    function stopTimers() {
        clearTimeout(pollTimer);
        clearInterval(tickTimer);
    }

    const onVisibility = () => {
        if (!hidden() && stillWatching()) {
            refresh().then(schedulePoll);
        }
    };

    async function refresh() {
        if (inFlight || stopped) return;
        inFlight = true;
        set({ checking: true });
        try {
            accept(await opts.fetchStatus(snap.view));
        } catch {
            // A failed poll keeps the last good view; the next poll retries.
        } finally {
            inFlight = false;
            set({ checking: false });
        }
    }

    async function begin(kind) {
        stopped = false;
        const saved = readSaved(opts.storageKey, opts.storage);
        set({
            phase: 'starting',
            error: null,
            // Show what we had while the server answers (refresh / reopen).
            view: kind === 'start' && saved && saved.view ? saved.view : snap.view,
            sentAt: kind === 'start' && saved ? saved.sentAt || null : null,
        });
        try {
            const view = await opts.initiate();
            accept(view);
            if (kind === 'renew') set({ sentAt: null });
            if (isFinal(snap.view && snap.view.state)) return; // already paid / under review
            persist({ deferred: false });
            startTicking();
            schedulePoll();
            if (typeof document !== 'undefined') {
                document.removeEventListener('visibilitychange', onVisibility);
                document.addEventListener('visibilitychange', onVisibility);
            }
        } catch (e) {
            set({ phase: 'error', error: (e && e.message) || 'Could not get payment details. Please try again.' });
        }
    }

    return {
        /** Swap in the latest initiate / fetchStatus (React re-renders). */
        setHandlers(h) {
            if (h && h.initiate) opts.initiate = h.initiate;
            if (h && h.fetchStatus) opts.fetchStatus = h.fetchStatus;
        },
        getSnapshot: () => snap,
        subscribe(fn) {
            listeners.add(fn);
            return () => listeners.delete(fn);
        },
        /** Open: issue an account, or show the live one again. */
        start: () => begin('start'),
        /** After expiry: issue a fresh account. */
        renew: () => begin('renew'),
        /** The payer says the money is on its way: poll faster, say so in the UI. */
        markSent() {
            set({ sentAt: serverNow() });
            persist();
            schedulePoll();
            refresh();
        },
        refresh: () => refresh().then(schedulePoll),
        /** "Pay later": stop watching and do not reopen by itself on the next load. */
        defer() {
            persist({ deferred: true });
            stopped = true;
            stopTimers();
        },
        /** Closed after a final state: forget it. */
        finish() {
            clearSaved(opts.storageKey, opts.storage);
            stopped = true;
            stopTimers();
        },
        /** Unmount: stop timers but keep what is saved, so a reload reopens it. */
        stop() {
            stopped = true;
            stopTimers();
            if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibility);
        },
        /** True while leaving would abandon a payment in progress. */
        isBusy() {
            return snap.phase === 'starting' || (snap.phase === 'active' && snap.view && !isFinal(snap.view.state) && snap.displayState !== 'expired');
        },
    };
}
