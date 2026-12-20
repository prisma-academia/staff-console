import PropTypes from 'prop-types';
import { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';

import LoadingButton from '@mui/lab/LoadingButton';
import {
  Box,
  Alert,
  Radio,
  Stack,
  Button,
  Dialog,
  MenuItem,
  TextField,
  RadioGroup,
  Typography,
  DialogTitle,
  DialogActions,
  DialogContent,
  LinearProgress,
  FormControlLabel,
} from '@mui/material';

import { RepeatApi } from 'src/api';

import { owedText, timesText } from './result-markers';

const errorText = (err, fallback) => err?.data?.message || err?.message || fallback;

/**
 * Decides on students who reached the repeat limit: repeat the class (in which session, with
 * which class), or move on anyway with a reason. Students below the limit who owe a course with
 * no resit left, or who used up their repeats, can only be let through.
 * `students`: [{ studentId, regNumber, name, repeat }].
 */
export function RepeatDialog({ open, students, classLevelId, sessionId, sessionName, onClose, onDone }) {
  const [decision, setDecision] = useState('repeat');
  const [toSessionId, setToSessionId] = useState('');
  const [toClassLevelId, setToClassLevelId] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [outcome, setOutcome] = useState(null);

  const anyOwing = students.some((s) => s.repeat.status === 'owing');
  const mayRepeat = !anyOwing && students.some((s) => !s.repeat.limitReached);

  const targets = useQuery({
    queryKey: ['repeat-targets', classLevelId, sessionId],
    queryFn: () => RepeatApi.getTargets({ classLevelId, sessionId }),
    enabled: open && mayRepeat && Boolean(classLevelId && sessionId),
  });
  const sessions = targets.data?.sessions || [];
  const classLevels = targets.data?.classLevels || [];

  useEffect(() => {
    if (!open) return;
    setDecision(mayRepeat ? 'repeat' : 'waive');
    setNote('');
    setError('');
    setOutcome(null);
    // Only when the dialog opens: a refetch must not undo what was picked
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  useEffect(() => {
    if (!open || !targets.data) return;
    setToSessionId(targets.data.suggested?.sessionId || '');
    setToClassLevelId(targets.data.suggested?.classLevelId || '');
  }, [open, targets.data]);

  const repeating = decision === 'repeat';
  const canSubmit = !busy && (repeating ? Boolean(toSessionId && toClassLevelId) : Boolean(note.trim()));

  const submit = async () => {
    setBusy(true);
    setError('');
    const studentIds = students.map((s) => s.studentId);
    try {
      const out = repeating
        ? await RepeatApi.confirm({ studentIds, sessionId, toSessionId, toClassLevelId, note: note.trim() })
        : await RepeatApi.waive({ studentIds, sessionId, note: note.trim() });
      setOutcome(out);
      onDone();
    } catch (err) {
      const rows = err?.data?.data?.rows;
      if (Array.isArray(rows) && rows.length > 1) setOutcome(err.data.data);
      else setError(errorText(err, 'Could not save the decision'));
    } finally {
      setBusy(false);
    }
  };

  const failed = (outcome?.rows || []).filter((r) => !r.ok);
  let title = students.length === 1 ? 'Repeat the class?' : `${students.length} students reached the repeat limit`;
  if (anyOwing) title = students.length === 1 ? 'Let the student move on?' : `${students.length} students owe a failed course`;

  return (
    <Dialog open={open} onClose={() => !busy && onClose()} maxWidth="sm" fullWidth>
      <DialogTitle>{title}</DialogTitle>
      <DialogContent dividers>
        {outcome ? (
          <Stack spacing={1.5}>
            {outcome.done > 0 && (
              <Alert severity="success">
                {outcome.done} student{outcome.done === 1 ? '' : 's'} {repeating ? 'will repeat the class' : 'may move on'}.
              </Alert>
            )}
            {failed.map((r) => (
              <Alert key={r.studentId} severity="error">
                {r.message}
              </Alert>
            ))}
            {(outcome.warnings || []).map((w) => (
              <Alert key={w} severity="warning">
                {w}
              </Alert>
            ))}
          </Stack>
        ) : (
          <Stack spacing={2}>
            <Box sx={{ maxHeight: 200, overflowY: 'auto' }}>
              {students.map((s) => (
                <Box key={s.studentId} sx={{ py: 0.5 }}>
                  <Typography variant="subtitle2">
                    {s.name} · {s.regNumber}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {s.repeat.status === 'owing'
                      ? `Owes from ${sessionName || 'the session'} with no resit left: `
                      : `${s.repeat.failedCount} failed courses in ${sessionName || 'the session'} (${s.repeat.threshold} or more repeats the class): `}
                    {owedText(s.repeat)}
                  </Typography>
                  {s.repeat.limitReached && s.repeat.status === 'repeat' && (
                    <Typography variant="caption" color="error.main" component="div">
                      Already repeated {timesText(s.repeat.repeatsUsed)} (limit {s.repeat.maxRepeats}), so can&apos;t repeat again
                    </Typography>
                  )}
                </Box>
              ))}
            </Box>

            {mayRepeat && (
              <RadioGroup value={decision} onChange={(e) => setDecision(e.target.value)}>
                <FormControlLabel value="repeat" control={<Radio size="small" />} label="Repeat the whole class" />
                <FormControlLabel value="waive" control={<Radio size="small" />} label="Let them move on anyway" />
              </RadioGroup>
            )}
            {mayRepeat && !repeating && (
              <Alert severity="info">
                Their failed courses can be resat again: they can register, pay and have a resit score recorded. Letting
                them move on does not pass any course.
              </Alert>
            )}
            {anyOwing && (
              <Alert severity="info">
                They failed fewer courses than repeating the class needs, so they stay in this class until the course is
                settled. To give another chance instead, change the course&apos;s fail decision to “resit allowed”. Letting
                them move on does not pass the course.
              </Alert>
            )}

            {repeating && targets.isLoading && <LinearProgress />}
            {repeating && targets.isError && <Alert severity="error">{errorText(targets.error, 'Could not load the sessions')}</Alert>}
            {repeating && targets.data && !sessions.length && (
              <Alert severity="warning">
                There is no later session to repeat the class in yet. Create the next session first, then come back.
              </Alert>
            )}
            {repeating && sessions.length > 0 && (
              <>
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                  <TextField select fullWidth size="small" label="Session to repeat in" value={toSessionId} onChange={(e) => setToSessionId(e.target.value)}>
                    {sessions.map((s) => (
                      <MenuItem key={s._id} value={s._id}>
                        {s.name}
                        {s.isCurrent ? ' (current)' : ''}
                      </MenuItem>
                    ))}
                  </TextField>
                  <TextField select fullWidth size="small" label="Class to join" value={toClassLevelId} onChange={(e) => setToClassLevelId(e.target.value)}>
                    {classLevels.map((c) => (
                      <MenuItem key={c._id} value={c._id}>
                        {c.name}
                      </MenuItem>
                    ))}
                  </TextField>
                </Stack>
                <Alert severity="info">
                  Every course of the year is taken again, including the ones passed. The old year stays on the transcript
                  marked “Repeated” and no longer counts in the CGPA or units. Unpaid resits of that year are cancelled, and
                  the new class&apos;s fees apply. You can undo this until the new year has scores.
                </Alert>
              </>
            )}

            <TextField
              label={repeating ? 'Note (only staff see it)' : 'Why may they move on?'}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              required={!repeating}
              multiline
              minRows={2}
              inputProps={{ maxLength: 1000 }}
            />
            {error && <Alert severity="error">{error}</Alert>}
          </Stack>
        )}
      </DialogContent>
      <DialogActions>
        <Button color="inherit" onClick={onClose} disabled={busy}>
          {outcome ? 'Close' : 'Cancel'}
        </Button>
        {!outcome && (
          <LoadingButton variant="contained" color={repeating ? 'error' : 'primary'} loading={busy} disabled={!canSubmit} onClick={submit}>
            {repeating ? 'Confirm repeat' : 'Let them move on'}
          </LoadingButton>
        )}
      </DialogActions>
    </Dialog>
  );
}

RepeatDialog.propTypes = {
  open: PropTypes.bool.isRequired,
  students: PropTypes.array.isRequired,
  classLevelId: PropTypes.string,
  sessionId: PropTypes.string,
  sessionName: PropTypes.string,
  onClose: PropTypes.func.isRequired,
  onDone: PropTypes.func.isRequired,
};

/** Takes back a repeat or a "may move on". */
export function UndoRepeatDialog({ open, regNumber, decision, onClose, onDone }) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setReason('');
    setError('');
  }, [open]);

  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      await RepeatApi.undo(decision._id, reason.trim());
      onDone();
      onClose();
    } catch (err) {
      setError(errorText(err, 'Could not undo the decision'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onClose={() => !busy && onClose()} maxWidth="xs" fullWidth>
      <DialogTitle>Undo the decision for {regNumber}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <Typography variant="body2">
            {decision?.status === 'confirmed'
              ? 'The student goes back to their earlier class and the old year counts again. Resit registrations that were cancelled stay cancelled.'
              : "The student can't move up again until the courses they owe are settled or you decide again. If they reached the repeat limit, their resits close too."}
          </Typography>
          <TextField
            label="Why is it undone?"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            required
            multiline
            minRows={2}
            inputProps={{ maxLength: 1000 }}
          />
          {error && <Alert severity="error">{error}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button color="inherit" onClick={onClose} disabled={busy}>
          Cancel
        </Button>
        <LoadingButton variant="contained" loading={busy} disabled={!reason.trim()} onClick={submit}>
          Undo decision
        </LoadingButton>
      </DialogActions>
    </Dialog>
  );
}

UndoRepeatDialog.propTypes = {
  open: PropTypes.bool.isRequired,
  regNumber: PropTypes.string,
  decision: PropTypes.object,
  onClose: PropTypes.func.isRequired,
  onDone: PropTypes.func.isRequired,
};
