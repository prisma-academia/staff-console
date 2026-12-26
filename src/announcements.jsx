'use client';

import { useRef, useState, useEffect, useCallback } from 'react';

import { useAuthStore } from 'src/store';

import { base as BASE } from './portal-tools';

export default function Announcements() {
  const token = useAuthStore((s) => s.token);
  const [items, set] = useState([]);
  const ref = useRef(null);
  const p = items[0];
  useEffect(() => {
    if (!token) return undefined;
    let alive = true;
    const headers = { Authorization: `Bearer ${  token}` };
    const load = async () => {
      if (
        /payment|checkout|exam|assessment/i.test(window.location.pathname) ||
        document.querySelector('dialog[open],[role=dialog]')
      )
        return;
      const r = await fetch(`${BASE  }/memo/popups/active`, { headers });
      if (!r.ok) return;
      const list = await r.json();
      if (alive)
        set(list.filter((x) => !sessionStorage.getItem(`popup:${  x._id  }:${  token.slice(-16)}`)));
    };
    load().catch(() => {});
    const timer = setInterval(() => load().catch(() => {}), 60000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [token]);
  const record = useCallback((event) => fetch(`${BASE  }/memo/popups/${  p._id  }/interaction`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${  token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ event }),
    }), [p,token]);
  useEffect(() => {
    if (p) {
      ref.current?.showModal();
      record('view').catch(() => {});
    }
  }, [p,record]);
  async function close() {
    try {
      if (!(await record(p.required ? 'ack' : 'dismiss')).ok) throw Error();
      sessionStorage.setItem(`popup:${  p._id  }:${  token.slice(-16)}`, '1');
      set(items.slice(1));
    } catch {
      if (p.required) alert('Unable to save acknowledgement. Please retry.');
      else set(items.slice(1));
    }
  }
  if (!p || !token) return null;
  return (
    <dialog
      ref={ref}
      aria-labelledby="popupTitle"
      onCancel={(e) => {
        e.preventDefault();
        if (!p.required) close();
      }}
      style={{
        margin: 'auto',
        padding: 26,
        border: 0,
        borderRadius: 18,
        width: 'min(440px,90vw)',
        maxHeight: '85vh',
        boxShadow: '0 20px 90px #0004',
      }}
    >
      {p.image && <img style={{ width: '100%', borderRadius: 10 }} alt="" src={p.image} />}
      <small>{p.category}</small>
      <h2 id="popupTitle" style={{ fontSize: 23, fontWeight: 700 }}>
        {p.title}
      </h2>
      <p style={{ whiteSpace: 'pre-wrap', margin: '18px 0' }}>{p.message}</p>
      {p.link && (
        <a
          href={p.link}
          target="_blank"
          rel="noreferrer"
          onClick={() => record('click').catch(() => {})}
        >
          {p.label || 'Learn more'}
        </a>
      )}
      <button type="button"
        style={{
          float: 'right',
          background: '#116655',
          color: 'white',
          padding: '10px 20px',
          border: 0,
          borderRadius: 8,
        }}
        onClick={close}
      >
        {p.required ? 'Acknowledge' : 'Got it'}
      </button>
    </dialog>
  );
}
