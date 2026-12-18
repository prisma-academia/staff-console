import PropTypes from 'prop-types';
import { useState, useEffect } from 'react';

import LoadingButton from '@mui/lab/LoadingButton';
import {
  Box,
  Alert,
  Radio,
  Stack,
  Button,
  Dialog,
  Switch,
  TextField,
  RadioGroup,
  Typography,
  DialogTitle,
  DialogActions,
  DialogContent,
  FormControlLabel,
} from '@mui/material';

import { ResultApi } from 'src/api';

import { formatDate } from 'src/sections/fee/fee-format';

const REASON_ORDER = ['failed_resit', 'missed_resit', 'malpractice', 'absent', 'other'];

const REASON_HELP = {
  failed_resit: 'The resit score was also a fail',
  missed_resit: 'The result was published and the student never took the resit',
  malpractice: 'Cheating or another breach; the score stays on record but earns nothing',
  absent: 'The student did not sit the exam',
  other: 'Anything else; say what in the note',
};

/** Why a reason can't be picked for this result yet, or null (the API checks the same). */
function reasonBlocker(reason, result) {
  if (reason === 'failed_resit' && !(result?.isResit && result.isPass === false)) {
    return 'Record the resit score first';
  }
  if (reason === 'missed_resit') {
    if (result?.isResit) return 'A resit score is recorded';
    if (!result || result.isPass || result.status !== 'published') return 'Only for a published failed course';
    if (result.resitDeadline && !result.resitClosed) return `The student can still take it until ${formatDate(result.resitDeadline)}`;
  }
  return null;
}

/**
 * A teacher's decision that a student failed a course, with the reason and whether a resit
 * is still allowed; or, for a course already failed by decision, taking that back.
 * On a published result the decision waits until someone else approves it.
 */
export default function FailDecisionDialog({
  open,
  student,
  course,
  sessionId,
  result,
  reasons,
  withdraw = false,
  onClose,
  onDone,
}) {
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [resitAllowed, setResitAllowed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const standing = result?.failDecision || null;
  useEffect(() => {
    if (!open) return;
    setReason((!withdraw && standing?.reason) || '');
    setNote((!withdraw && standing?.note) || '');
    setResitAllowed(Boolean(standing?.resitAllowed));
    setError('');
    // Only when the dialog opens: a refetch must not wipe what was typed
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, withdraw]);

  const pickReason = (value) => {
    setReason(value);
    setResitAllowed(Boolean(reasons?.[value]?.resitAllowed));
  };

  const needsNote = withdraw || Boolean(reasons?.[reason]?.needsNote);
  const published = result?.status === 'published';
  const canSubmit = (withdraw || Boolean(reason)) && (!needsNote || Boolean(note.trim())) && !busy;

  const submit = async () => {
    setBusy(true);
    setError('');
    const target = { studentId: student.studentId, courseId: course.courseId, sessionId };
    try {
      const out = withdraw
        ? await ResultApi.withdrawFailDecision({ ...target, reason: note.trim() })
        : await ResultApi.setFailDecision({ ...target, reason, note: note.trim(), resitAllowed });
      const what = withdraw ? 'Fail decision withdrawn' : `${course.courseCode} failed for ${student.regNumber}`;
      onDone(out?.pending ? 'Sent for approval: nothing changes until someone else approves it' : what, out?.warnings || []);
    } catch (err) {
      setError(err?.data?.message || err?.message || 'Could not save the decision');
    } finally {
      setBusy(false);
    }
  };

  let submitLabel = withdraw ? 'Withdraw decision' : 'Fail the course';
  if (published) submitLabel = 'Send for approval';

  return (
    <Dialog open={open} onClose={() => !busy && onClose()} maxWidth="sm" fullWidth>
      <DialogTitle>{withdraw ? 'Withdraw the fail decision' : 'Decide that the course is failed'}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          <Box>
            <Typography variant="subtitle2">
              {student?.name} · {student?.regNumber}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {[
                course?.courseCode,
                course?.courseName,
                result?.score != null && `score ${result.score}${result.grade ? ` ${result.grade}` : ''}`,
              ]
                .filter(Boolean)
                .join(' · ')}
            </Typography>
          </Box>

          {withdraw ? (
            <Typography variant="body2">
              The course was failed for: <strong>{standing?.label}</strong>
              {standing?.note ? ` (“${standing.note}”)` : ''}. Withdrawing gives the result the grade of its score again.
            </Typography>
          ) : (
            <>
              <RadioGroup value={reason} onChange={(e) => pickReason(e.target.value)}>
                {REASON_ORDER.filter((key) => reasons?.[key]).map((key) => {
                  const blocker = reasonBlocker(key, result);
                  return (
                    <FormControlLabel
                      key={key}
                      value={key}
                      disabled={Boolean(blocker)}
                      control={<Radio size="small" />}
                      sx={{ alignItems: 'flex-start', mb: 0.5 }}
                      label={
                        <Box sx={{ pt: 0.75 }}>
                          <Typography variant="body2" sx={{ fontWeight: 600 }}>
                            {reasons[key].label}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            {blocker || REASON_HELP[key]}
                          </Typography>
                        </Box>
                      }
                    />
                  );
                })}
              </RadioGroup>
              <FormControlLabel
                control={<Switch checked={resitAllowed} onChange={(e) => setResitAllowed(e.target.checked)} disabled={!reason} />}
                label={
                  <Typography variant="body2">
                    {resitAllowed
                      ? 'Resit allowed: the student may still pass the course'
                      : 'No resit: the fail is final and counts towards repeating the class'}
                  </Typography>
                }
              />
            </>
          )}

          <TextField
            label={withdraw ? 'Why is it withdrawn?' : 'Note (only staff see it)'}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            required={needsNote}
            multiline
            minRows={2}
            inputProps={{ maxLength: 1000 }}
          />
          {!withdraw && (
            <Typography variant="caption" color="text.secondary">
              Once published, the student sees the reason on the portal. Result slips and transcripts only say “Failed”.
            </Typography>
          )}
          {published && (
            <Alert severity="info">
              This result is published, so someone else has to approve the {withdraw ? 'withdrawal' : 'decision'} before it
              takes effect.
            </Alert>
          )}
          {error && <Alert severity="error">{error}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button color="inherit" onClick={onClose} disabled={busy}>
          Cancel
        </Button>
        <LoadingButton variant="contained" color={withdraw ? 'primary' : 'error'} loading={busy} disabled={!canSubmit} onClick={submit}>
          {submitLabel}
        </LoadingButton>
      </DialogActions>
    </Dialog>
  );
}

FailDecisionDialog.propTypes = {
  open: PropTypes.bool.isRequired,
  student: PropTypes.shape({ studentId: PropTypes.string, name: PropTypes.string, regNumber: PropTypes.string }),
  course: PropTypes.shape({ courseId: PropTypes.string, courseCode: PropTypes.string, courseName: PropTypes.string }),
  sessionId: PropTypes.string,
  result: PropTypes.object,
  reasons: PropTypes.object,
  withdraw: PropTypes.bool,
  onClose: PropTypes.func.isRequired,
  onDone: PropTypes.func.isRequired,
};
