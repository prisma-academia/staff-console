import { useState } from 'react';
import PropTypes from 'prop-types';

import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import TextField from '@mui/material/TextField';
import AlertTitle from '@mui/material/AlertTitle';
import Typography from '@mui/material/Typography';
import LoadingButton from '@mui/lab/LoadingButton';
import DialogTitle from '@mui/material/DialogTitle';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';

import { formatNairaFromKobo } from 'src/lib/transfer-checkout';

// ----------------------------------------------------------------------

const REASON_TEXT = {
  underpaid: 'Less than the fee was transferred.',
  late: 'The money arrived after the payment account had expired.',
  duplicate: 'Money arrived for a payment that was already complete.',
};

const when = (d) => (d ? new Date(d).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : '');

/**
 * A bank transfer (Yusr) that did not match the fee waits here for the bursary.
 * Accept credits it as paid (except a duplicate, which is only noted); Refunded
 * records that the money was sent back from the Yusr dashboard.
 *
 * `review` is the record's payment.review; `expectedKobo` the fee in kobo.
 * `onResolve({ outcome, note })` returns a promise; `canResolve` gates the buttons.
 */
export default function PaymentReviewPanel({ review, expectedKobo, onResolve, canResolve = true }) {
  const [outcome, setOutcome] = useState(null);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  if (!review?.reason) return null;

  if (review.resolvedAt) {
    return (
      <Alert severity="info" sx={{ mb: 3 }}>
        <AlertTitle>Transfer review closed</AlertTitle>
        {REASON_TEXT[review.reason]} Marked <strong>{review.outcome}</strong> on {when(review.resolvedAt)}
        {review.note ? `: ${review.note}` : '.'}
      </Alert>
    );
  }

  const duplicate = review.reason === 'duplicate';
  let confirmTitle = 'Mark as refunded?';
  let confirmText = 'Refund the money from the Yusr dashboard first. This only records it; the fee stays unpaid.';
  if (outcome === 'accepted' && duplicate) {
    confirmTitle = 'Mark as noted?';
    confirmText = 'The payment stays complete; this only closes the review.';
  } else if (outcome === 'accepted') {
    confirmTitle = 'Accept as paid?';
    confirmText = `The fee is marked paid with ${formatNairaFromKobo(review.amountReceivedKobo)} received.`;
  }
  const submit = async () => {
    setSaving(true);
    try {
      await onResolve({ outcome, note: note.trim() || undefined });
      setOutcome(null);
      setNote('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Alert
        severity="warning"
        sx={{ mb: 3 }}
        action={
          canResolve && (
            <Stack direction="row" spacing={1}>
              <Button color="inherit" size="small" onClick={() => setOutcome('refunded')}>
                Refunded
              </Button>
              <Button color="warning" variant="contained" size="small" onClick={() => setOutcome('accepted')}>
                {duplicate ? 'Noted' : 'Accept as paid'}
              </Button>
            </Stack>
          )
        }
      >
        <AlertTitle>Needs review</AlertTitle>
        {REASON_TEXT[review.reason]} Received <strong>{formatNairaFromKobo(review.amountReceivedKobo)}</strong>
        {expectedKobo ? (
          <>
            {' '}
            against <strong>{formatNairaFromKobo(expectedKobo)}</strong>
          </>
        ) : null}
        {review.payerName ? ` from ${review.payerName}` : ''}
        {review.payerBank ? ` (${review.payerBank})` : ''}
        {review.flaggedAt ? `, ${when(review.flaggedAt)}` : ''}.
        {review.reference && (
          <Typography variant="caption" component="div" sx={{ mt: 0.5 }}>
            Reference {review.reference}
          </Typography>
        )}
      </Alert>

      <Dialog open={Boolean(outcome)} onClose={() => !saving && setOutcome(null)} maxWidth="xs" fullWidth>
        <DialogTitle>{confirmTitle}</DialogTitle>
        <DialogContent>
          <Typography variant="body2" sx={{ mb: 2 }}>
            {confirmText}
          </Typography>
          <TextField
            fullWidth
            multiline
            minRows={2}
            label="Note (optional)"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            inputProps={{ maxLength: 1000 }}
          />
        </DialogContent>
        <DialogActions>
          <Button color="inherit" disabled={saving} onClick={() => setOutcome(null)}>
            Cancel
          </Button>
          <LoadingButton variant="contained" loading={saving} onClick={submit}>
            Confirm
          </LoadingButton>
        </DialogActions>
      </Dialog>
    </>
  );
}

PaymentReviewPanel.propTypes = {
  review: PropTypes.object,
  expectedKobo: PropTypes.number,
  onResolve: PropTypes.func.isRequired,
  canResolve: PropTypes.bool,
};
