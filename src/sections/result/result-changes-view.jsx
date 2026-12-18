import PropTypes from 'prop-types';
import { useSnackbar } from 'notistack';
import { useMemo, useState, useEffect } from 'react';
import { useQuery, useQueryClient, keepPreviousData } from '@tanstack/react-query';

import LoadingButton from '@mui/lab/LoadingButton';
import {
  Box,
  Card,
  Chip,
  Alert,
  Stack,
  Table,
  Button,
  Dialog,
  Tooltip,
  Checkbox,
  TableRow,
  Container,
  TableBody,
  TableCell,
  TableHead,
  TextField,
  Typography,
  DialogTitle,
  DialogActions,
  DialogContent,
  LinearProgress,
  TableContainer,
  TablePagination,
} from '@mui/material';

import { usePermissions } from 'src/utils/permissions';
import { fToNow, fDateTime } from 'src/utils/format-time';

import { ResultApi } from 'src/api';
import { PERMISSIONS } from 'src/permissions/constants';

import Iconify from 'src/components/iconify';

import { CHANGE_KINDS } from './result-markers';

const STATUSES = [
  { value: 'pending', label: 'Waiting' },
  { value: 'applied', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'cancelled', label: 'Withdrawn' },
];

const gradeText = (snapshot) =>
  snapshot
    ? `${snapshot.score ?? '—'} ${snapshot.grade || ''} (${snapshot.isPass ? 'pass' : 'fail'})`
    : '—';

/** Changes to published results: each waits here until someone other than its author approves it. */
export default function ResultChangesView() {
  const queryClient = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const { check } = usePermissions();
  const canApprove = check(PERMISSIONS.APPROVE_RESULT_CHANGE);

  const [status, setStatus] = useState('pending');
  const [page, setPage] = useState(0);
  const [limit, setLimit] = useState(25);
  const [selected, setSelected] = useState(() => new Set());
  const [deciding, setDeciding] = useState(null); // { action, ids }
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState([]);

  const query = useQuery({
    queryKey: ['result-changes', status, page, limit],
    queryFn: () => ResultApi.getChanges({ status, page: page + 1, limit }),
    placeholderData: keepPreviousData,
  });
  const rows = useMemo(() => query.data?.rows ?? [], [query.data]);
  const total = query.data?.pagination?.total ?? 0;
  const waiting = status === 'pending';

  useEffect(() => {
    setSelected(new Set());
  }, [status, page, limit]);

  const selectable = canApprove && waiting ? rows.filter((r) => !r.isMine) : [];
  const picked = selectable.filter((r) => selected.has(r._id)).map((r) => r._id);
  const toggle = (id) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const open = (action, ids) => {
    setNote('');
    setDeciding({ action, ids });
  };

  const decide = async () => {
    const { action, ids } = deciding;
    setBusy(true);
    let out;
    try {
      out = await ResultApi.decideChanges(action, { ids, note: note.trim() });
    } catch (err) {
      out = err?.data?.data?.rows ? err.data.data : null;
      if (!out) enqueueSnackbar(err?.data?.message || err?.message || 'Could not save the decision', { variant: 'error' });
    }
    if (out) {
      const word = { approve: 'approved', reject: 'rejected', cancel: 'withdrawn' }[action];
      if (out.done) enqueueSnackbar(`${out.done} change${out.done === 1 ? '' : 's'} ${word}`, { variant: 'success' });
      const named = new Map(rows.map((r) => [r._id, `${r.student?.regNumber || ''} ${r.course?.code || ''}`.trim()]));
      setProblems(out.rows.filter((r) => !r.ok).map((r) => ({ id: r.id, text: `${named.get(r.id) || 'Request'}: ${r.message}` })));
      setDeciding(null);
      setSelected(new Set());
      ['result-changes', 'result-builder', 'result-activity', 'result-revisions', 'student-academic-summary', 'resit', 'score-sheet'].forEach(
        (key) => queryClient.invalidateQueries({ queryKey: [key] })
      );
    }
    setBusy(false);
  };

  const columns = 6 + (canApprove && waiting ? 1 : 0);

  return (
    <Container maxWidth="xl">
      <Box sx={{ pt: 3, pb: 6 }}>
        <Typography variant="h4">Changes to published results</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, mb: 3, maxWidth: 720 }}>
          A corrected score, a resit score or a fail decision on a published result takes effect when someone else approves
          it. Until then students keep seeing the old result.
        </Typography>

        {problems.length > 0 && (
          <Alert severity="warning" sx={{ mb: 2 }} onClose={() => setProblems([])}>
            {problems.map((p) => (
              <div key={p.id}>{p.text}</div>
            ))}
          </Alert>
        )}
        {query.isError && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {query.error?.data?.message || query.error?.message || 'Could not load the changes'}
          </Alert>
        )}

        <Card>
          <Stack direction="row" alignItems="center" flexWrap="wrap" gap={1} sx={{ p: 2 }}>
            {STATUSES.map((s) => (
              <Chip
                key={s.value}
                label={s.value === 'pending' && query.data ? `${s.label} · ${query.data.pending}` : s.label}
                color={status === s.value ? 'primary' : 'default'}
                variant={status === s.value ? 'filled' : 'outlined'}
                onClick={() => {
                  setStatus(s.value);
                  setPage(0);
                }}
              />
            ))}
            <Box sx={{ flex: 1 }} />
            {picked.length > 0 && (
              <>
                <Button size="small" color="inherit" onClick={() => open('reject', picked)}>
                  Reject {picked.length}
                </Button>
                <Button size="small" variant="contained" color="success" onClick={() => open('approve', picked)}>
                  Approve {picked.length}
                </Button>
              </>
            )}
          </Stack>
          {query.isFetching && <LinearProgress sx={{ height: 2 }} />}
          <TableContainer>
            <Table size="small" sx={{ minWidth: 960 }}>
              <TableHead>
                <TableRow>
                  {canApprove && waiting && (
                    <TableCell padding="checkbox">
                      <Checkbox
                        size="small"
                        inputProps={{ 'aria-label': 'Select every change you can approve' }}
                        disabled={!selectable.length}
                        checked={selectable.length > 0 && picked.length === selectable.length}
                        indeterminate={picked.length > 0 && picked.length < selectable.length}
                        onChange={() => setSelected(picked.length === selectable.length ? new Set() : new Set(selectable.map((r) => r._id)))}
                      />
                    </TableCell>
                  )}
                  <TableCell>Student</TableCell>
                  <TableCell>Course</TableCell>
                  <TableCell>Change</TableCell>
                  <TableCell>Reason</TableCell>
                  <TableCell>Asked by</TableCell>
                  <TableCell align="right" />
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.map((row) => {
                  const kind = CHANGE_KINDS[row.kind] || { label: row.kind, color: 'default' };
                  const keepsScore = row.kind === 'resit' && row.score != null && row.proposed?.score !== row.score && row.proposed?.score === row.base?.score;
                  return (
                    <TableRow key={row._id} hover selected={selected.has(row._id)}>
                      {canApprove && waiting && (
                        <TableCell padding="checkbox">
                          <Tooltip title={row.isMine ? 'You asked for this change, so someone else has to approve it' : ''}>
                            <span>
                              <Checkbox size="small" disabled={row.isMine} checked={selected.has(row._id)} onChange={() => toggle(row._id)} />
                            </span>
                          </Tooltip>
                        </TableCell>
                      )}
                      <TableCell>
                        <Typography variant="subtitle2">{row.student?.name || 'Unknown'}</Typography>
                        <Typography variant="caption" color="text.secondary">
                          {row.student?.regNumber}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2">{row.course?.code}</Typography>
                        <Typography variant="caption" color="text.secondary">
                          {[row.session?.name, row.semester, row.classLevel?.name].filter(Boolean).join(' · ')}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Chip size="small" variant="outlined" color={kind.color} label={kind.label} sx={{ height: 20, mb: 0.5 }} />
                        <Typography variant="body2" noWrap>
                          {gradeText(row.base)} → <strong>{gradeText(row.proposed)}</strong>
                        </Typography>
                        {row.decision && (
                          <Typography variant="caption" color="text.secondary">
                            {row.decision.label} · {row.decision.resitAllowed ? 'resit allowed' : 'no resit'}
                          </Typography>
                        )}
                        {keepsScore && (
                          <Typography variant="caption" color="text.secondary">
                            Resit score {row.score}; the higher score stays
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell sx={{ maxWidth: 280 }}>
                        <Typography variant="body2" sx={{ whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>
                          {row.reason}
                        </Typography>
                        {row.decisionNote && (
                          <Typography variant="caption" color="text.secondary">
                            {row.decidedBy?.name ? `${row.decidedBy.name}: ` : ''}
                            {row.decisionNote}
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2" noWrap>
                          {row.isMine ? 'You' : row.requestedBy?.name || 'Someone'}
                        </Typography>
                        <Tooltip title={fDateTime(row.requestedAt)}>
                          <Typography variant="caption" color="text.secondary" noWrap>
                            {fToNow(row.requestedAt)}
                          </Typography>
                        </Tooltip>
                      </TableCell>
                      <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                        {waiting && row.isMine && (
                          <Button size="small" color="inherit" onClick={() => open('cancel', [row._id])}>
                            Withdraw
                          </Button>
                        )}
                        {waiting && canApprove && !row.isMine && (
                          <>
                            <Button size="small" color="inherit" onClick={() => open('reject', [row._id])}>
                              Reject
                            </Button>
                            <Button size="small" color="success" onClick={() => open('approve', [row._id])}>
                              Approve
                            </Button>
                          </>
                        )}
                        {!waiting && row.decidedBy && (
                          <Typography variant="caption" color="text.secondary">
                            by {row.decidedBy.name}
                          </Typography>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
                {!rows.length && !query.isLoading && (
                  <TableRow>
                    <TableCell colSpan={columns} sx={{ py: 6, textAlign: 'center' }}>
                      <Iconify icon="eva:checkmark-circle-2-outline" width={36} sx={{ color: 'text.disabled' }} />
                      <Typography variant="body2" color="text.secondary">
                        {waiting ? 'Nothing is waiting for approval.' : 'No changes here.'}
                      </Typography>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
          <TablePagination
            component="div"
            count={total}
            page={page}
            rowsPerPage={limit}
            rowsPerPageOptions={[25, 50, 100]}
            onPageChange={(_, next) => setPage(next)}
            onRowsPerPageChange={(e) => {
              setLimit(Number(e.target.value));
              setPage(0);
            }}
          />
        </Card>
      </Box>

      <DecideDialog deciding={deciding} note={note} busy={busy} onNote={setNote} onClose={() => setDeciding(null)} onSubmit={decide} />
    </Container>
  );
}

const DECISIONS = {
  approve: { title: 'Approve', button: 'Approve', color: 'success', text: 'Students see the new result straight away.' },
  reject: { title: 'Reject', button: 'Reject', color: 'error', text: 'The published result stays as it is.' },
  cancel: { title: 'Withdraw', button: 'Withdraw', color: 'primary', text: 'The published result stays as it is.' },
};

function DecideDialog({ deciding, note, busy, onNote, onClose, onSubmit }) {
  const view = DECISIONS[deciding?.action] || DECISIONS.approve;
  const count = deciding?.ids.length || 0;
  const needsNote = deciding?.action === 'reject';
  return (
    <Dialog open={Boolean(deciding)} onClose={() => !busy && onClose()} maxWidth="xs" fullWidth>
      <DialogTitle>
        {view.title} {count === 1 ? 'this change' : `${count} changes`}
      </DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <Typography variant="body2">{view.text}</Typography>
          {deciding?.action !== 'approve' && (
            <TextField
              label={needsNote ? 'Why is it rejected?' : 'Note (optional)'}
              value={note}
              onChange={(e) => onNote(e.target.value)}
              required={needsNote}
              multiline
              minRows={2}
              inputProps={{ maxLength: 1000 }}
            />
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button color="inherit" onClick={onClose} disabled={busy}>
          Cancel
        </Button>
        <LoadingButton variant="contained" color={view.color} loading={busy} disabled={needsNote && !note.trim()} onClick={onSubmit}>
          {view.button}
        </LoadingButton>
      </DialogActions>
    </Dialog>
  );
}

DecideDialog.propTypes = {
  deciding: PropTypes.object,
  note: PropTypes.string,
  busy: PropTypes.bool,
  onNote: PropTypes.func.isRequired,
  onClose: PropTypes.func.isRequired,
  onSubmit: PropTypes.func.isRequired,
};
