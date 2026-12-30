'use client';

import React, { useState, useEffect } from 'react';

import { trackError, replayChoice, setReplayConsent } from './index.js';

export function ReplayControl() {
  const [choice, setChoice] = useState(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const read = () => setChoice(replayChoice());
    read();
    window.addEventListener('storage', read);
    return () => window.removeEventListener('storage', read);
  }, []);
  if (!choice) return null;
  const decide = (granted) => {
    setReplayConsent(granted);
    setChoice(replayChoice());
    setOpen(false);
  };
  const button = {
    padding: '6px 10px',
    border: '1px solid #94a3b8',
    borderRadius: 8,
    cursor: 'pointer',
    background: 'white',
    color: '#172554',
  };
  return (
    <aside
      data-private=""
      aria-label="Playback privacy"
      style={{
        position: 'fixed',
        left: 10,
        bottom: 10,
        zIndex: 1200,
        font: '14px/1.5 system-ui',
        color: '#172554',
      }}
    >
      {open || choice === 'ask' ? (
        <div
          style={{
            padding: 16,
            background: 'white',
            border: '1px solid #cbd5e1',
            borderRadius: 12,
            maxWidth: 'min(350px, 92vw)',
            boxShadow: '0 6px 24px #0002',
          }}
        >
          <strong>Help us improve this site?</strong>
          <p style={{ margin: '8px 0 12px' }}>
            Allow Prisma support to replay clicks and scrolling on selected pages. Text and inputs are
            hidden. You can change this choice under Privacy.
          </p>
          <button type="button" style={button} onClick={() => decide(false)}>
            Decline
          </button>{' '}
          <button type="button" style={button} onClick={() => decide(true)}>
            Allow playback
          </button>
        </div>
      ) : (
        <button type="button" style={button} onClick={() => setOpen(true)}>
          Privacy
        </button>
      )}
    </aside>
  );
}

export class AnalyticsBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error) {
    trackError(error);
  }

  render() {
    const { failed } = this.state;
    const { children } = this.props;
    return failed ? (
      <div role="alert">
        This page could not load.{' '}
        <button type="button" onClick={() => window.location.reload()}>
          Reload
        </button>
      </div>
    ) : (
      children
    );
  }
}

AnalyticsBoundary.propTypes = {
    children: (props) => (props.children === undefined ? new Error('Missing app') : null),
  };
