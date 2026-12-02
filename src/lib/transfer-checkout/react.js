/* eslint-disable */
// GENERATED from shared/transfer-checkout — DO NOT EDIT HERE. Edit the canonical copy and run: node tools/sync-transfer-checkout.js
/**
 * React bindings for transfer-checkout (React 18+). Vendored with index.js;
 * edit the canonical copy in <repo>/shared/transfer-checkout.
 */
import { useEffect, useState, useSyncExternalStore } from 'react';
import { createTransferSession } from './index.js';

/**
 * One session per storageKey. initiate/fetchStatus may change between renders;
 * the latest ones are always used.
 * @returns {[object, object]} [snapshot, session]
 */
export function useTransferSession({ storageKey, initiate, fetchStatus }) {
    const [session] = useState(() => createTransferSession({ storageKey, initiate, fetchStatus }));
    // Calls happen in timers and handlers after commit, so an effect is soon enough.
    useEffect(() => {
        session.setHandlers({ initiate, fetchStatus });
    });
    const snap = useSyncExternalStore(session.subscribe, session.getSnapshot, session.getSnapshot);
    useEffect(() => () => session.stop(), [session]);
    return [snap, session];
}

/** Ask before the tab closes or reloads while `active` (the browser shows its own wording). */
export function useLeaveGuard(active) {
    useEffect(() => {
        if (!active) return undefined;
        const onBeforeUnload = (e) => {
            e.preventDefault();
            e.returnValue = '';
            return '';
        };
        window.addEventListener('beforeunload', onBeforeUnload);
        return () => window.removeEventListener('beforeunload', onBeforeUnload);
    }, [active]);
}

/** Copy text; true on success. Falls back to a hidden textarea on old WebViews. */
export async function copyText(text) {
    try {
        if (navigator.clipboard && window.isSecureContext) {
            await navigator.clipboard.writeText(text);
            return true;
        }
    } catch { /* fall through */ }
    try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(ta);
        return ok;
    } catch {
        return false;
    }
}
