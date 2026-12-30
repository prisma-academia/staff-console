import PropTypes from 'prop-types';
import { useRef, useState, useEffect } from 'react';

import Box from '@mui/material/Box';
import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import Divider from '@mui/material/Divider';
import Typography from '@mui/material/Typography';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import CircularProgress from '@mui/material/CircularProgress';

import { trackEvent } from 'src/analytics';
import { copyText, useLeaveGuard, useTransferSession } from 'src/lib/transfer-checkout/react';
import {
  amountForCopy,
  formatCountdown,
  formatNairaFromKobo,
} from 'src/lib/transfer-checkout';

// ----------------------------------------------------------------------

const FINAL = ['paid', 'late', 'failed', 'review'];

/**
 * In-app bank transfer (Yusr) for a payment staff start on a student's behalf:
 * a one-time account to read out or send to the payer, a countdown, and automatic
 * confirmation. It does not close on Escape or a backdrop click while money is
 * expected; "Close" asks first.
 *
 * Props: storageKey, title, label, initialView (already issued), issue() -> view
 * (to get a new account after expiry), status(view) -> view, onPaid(), onClose().
 */
export default function BankTransferDialog({ storageKey, title, label, initialView, issue, status, onPaid, onClose }) {
  const first = useRef(initialView);
  const [snap, session] = useTransferSession({
    storageKey,
    initiate: async () => {
      const ready = first.current;
      first.current = undefined;
      if (ready) return ready;
      const data = await issue();
      if (!data || data.mode !== 'bank_transfer') throw new Error('Payment details did not come back.');
      return data;
    },
    fetchStatus: (view) => status(view),
  });

  useEffect(() => {
    session.start();
  }, [session]);

  const state = snap.displayState;
  const { view } = snap;
  const paidOnce = useRef(false);
  useEffect(() => {
    if (state === 'failed') trackEvent('payment_failed');
  }, [state]);
  useEffect(() => {
    if (state === 'paid' && !paidOnce.current) {
      paidOnce.current = true;
      trackEvent('payment_success');
      if (onPaid) onPaid();
    }
  }, [state, onPaid]);

  const busy = session.isBusy();
  useLeaveGuard(busy);
  const [confirmLeave, setConfirmLeave] = useState(false);

  const close = () => {
    if (FINAL.includes(state)) session.finish();
    else session.defer();
    onClose();
  };

  const t = view?.transfer;
  const expired = state === 'expired';
  const underpaid = state === 'underpaid';
  const received = view?.amountReceivedKobo || 0;
  const remainingKobo = Math.max(0, (t?.amountKobo || 0) - received);
  const amountToSend = underpaid ? remainingKobo : t?.amountKobo;
  let timerBg = 'background.neutral';
  if (expired) timerBg = 'error.lighter';
  else if (snap.remainingMs < 5 * 60 * 1000) timerBg = 'warning.lighter';

  const renderActions = () => {
    if (confirmLeave) {
      return (
        <>
          <Button color="inherit" onClick={close}>
            Close anyway
          </Button>
          <Button variant="contained" onClick={() => setConfirmLeave(false)} autoFocus>
            Keep open
          </Button>
        </>
      );
    }
    if (snap.phase === 'error') {
      return (
        <>
          <Button color="inherit" onClick={close}>
            Close
          </Button>
          <Button variant="contained" onClick={() => session.start()}>
            Try again
          </Button>
        </>
      );
    }
    if (FINAL.includes(state)) {
      return (
        <Button variant="contained" onClick={close}>
          Done
        </Button>
      );
    }
    if (expired) {
      return (
        <>
          <Button color="inherit" onClick={close}>
            Close
          </Button>
          <Button variant="contained" onClick={() => session.renew()}>
            Get a new account
          </Button>
        </>
      );
    }
    return (
      <>
        <Button color="inherit" onClick={() => setConfirmLeave(true)}>
          Close
        </Button>
        <Button variant="contained" disabled={snap.phase !== 'active' || Boolean(snap.sentAt)} onClick={() => session.markSent()}>
          {snap.sentAt ? 'Watching for the transfer…' : 'Payer has sent it'}
        </Button>
      </>
    );
  };

  return (
    <Dialog
      open
      fullWidth
      maxWidth="xs"
      disableEscapeKeyDown={busy}
      onClose={(_, reason) => {
        if (busy) setConfirmLeave(true);
        else if (reason !== 'backdropClick') close();
      }}
    >
      <DialogTitle sx={{ pb: 0.5 }}>{state === 'paid' ? 'Payment received' : title || 'Pay by bank transfer'}</DialogTitle>
      <DialogContent>
        {label && (
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            {label}
          </Typography>
        )}

        {snap.phase === 'error' && <Alert severity="error">{snap.error}</Alert>}

        {snap.phase !== 'error' && !view && (
          <Stack alignItems="center" spacing={1.5} sx={{ py: 4 }}>
            <CircularProgress size={28} />
            <Typography variant="body2">Getting the payment account…</Typography>
          </Stack>
        )}

        {view && state === 'paid' && (
          <Alert severity="success">
            Received <strong>{formatNairaFromKobo(received || t?.amountKobo)}</strong>. The payment is complete.
          </Alert>
        )}

        {view && (state === 'late' || state === 'review') && (
          <Alert severity="warning">
            Received <strong>{formatNairaFromKobo(received)}</strong>, but it
            {state === 'late' ? ' arrived after the account expired' : ' does not match the fee'}. The payment is waiting
            in <strong>Needs review</strong> for the bursary to accept or refund.
          </Alert>
        )}

        {view && state === 'failed' && <Alert severity="error">This payment could not be completed.</Alert>}

        {view && t && !FINAL.includes(state) && (
          <Stack spacing={2}>
            <Box
              role="timer"
              sx={{
                px: 2,
                py: 1.25,
                borderRadius: 1.5,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                bgcolor: timerBg,
              }}
            >
              <Typography variant="subtitle2">{expired ? 'This account has expired' : 'Account expires in'}</Typography>
              {!expired && (
                <Typography variant="h4" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                  {formatCountdown(snap.remainingMs)}
                </Typography>
              )}
            </Box>

            {underpaid && (
              <Alert severity="warning">
                Received {formatNairaFromKobo(received)}. {formatNairaFromKobo(remainingKobo)} is still to be sent to the same
                account.
              </Alert>
            )}

            <Typography variant="body2" color="text.secondary">
              {expired
                ? 'Money already sent will still be matched; checking continues for a few minutes. Otherwise get a new account. Do not send to this one any more.'
                : 'The payer transfers exactly this amount from any bank app. The account is for this payment only.'}
            </Typography>

            <Box sx={{ border: 1, borderColor: 'divider', borderRadius: 1.5, opacity: expired ? 0.55 : 1 }}>
              <Detail label="Bank" value={t.bankName} />
              <Divider />
              <Detail
                label="Account number"
                value={t.accountNumber}
                big
                copy={expired ? null : t.accountNumber}
              />
              <Divider />
              <Detail label="Account name" value={t.accountName} copy={expired ? null : t.accountName} />
              <Divider />
              <Detail
                label={underpaid ? 'Amount left to send' : 'Amount'}
                value={formatNairaFromKobo(amountToSend)}
                big
                copy={expired ? null : amountForCopy(amountToSend)}
              />
            </Box>

            {!expired && (
              <Stack direction="row" spacing={1} alignItems="center">
                {snap.checking ? <CircularProgress size={14} /> : null}
                <Typography variant="caption" color="text.secondary">
                  Confirms here by itself once the transfer arrives.
                </Typography>
              </Stack>
            )}
          </Stack>
        )}

        {confirmLeave && (
          <Alert severity="info" sx={{ mt: 2 }}>
            <strong>Close this payment?</strong> The account stays valid for {formatCountdown(snap.remainingMs)}, and money
            sent to it is still matched to the student. You can follow it on the payment record.
          </Alert>
        )}
      </DialogContent>

      <DialogActions>{renderActions()}</DialogActions>
    </Dialog>
  );
}

BankTransferDialog.propTypes = {
  storageKey: PropTypes.string.isRequired,
  title: PropTypes.string,
  label: PropTypes.node,
  initialView: PropTypes.object,
  issue: PropTypes.func.isRequired,
  status: PropTypes.func.isRequired,
  onPaid: PropTypes.func,
  onClose: PropTypes.func.isRequired,
};

function Detail({ label, value, big, copy }) {
  const [copied, setCopied] = useState(false);
  return (
    <Stack direction="row" alignItems="center" spacing={1} sx={{ px: 2, py: 1.25 }}>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography variant="caption" color="text.secondary">
          {label}
        </Typography>
        <Typography
          variant={big ? 'h5' : 'subtitle2'}
          sx={{ fontVariantNumeric: 'tabular-nums', wordBreak: 'break-word', whiteSpace: 'pre-wrap', textTransform: 'none' }}
        >
          {value}
        </Typography>
      </Box>
      {copy && (
        <Button
          size="small"
          variant="outlined"
          color="inherit"
          aria-label={`Copy ${label.toLowerCase()}`}
          onClick={async () => {
            const ok = await copyText(copy);
            setCopied(ok);
            if (ok) setTimeout(() => setCopied(false), 1800);
          }}
        >
          {copied ? 'Copied' : 'Copy'}
        </Button>
      )}
    </Stack>
  );
}

Detail.propTypes = {
  label: PropTypes.string,
  value: PropTypes.node,
  big: PropTypes.bool,
  copy: PropTypes.string,
};
