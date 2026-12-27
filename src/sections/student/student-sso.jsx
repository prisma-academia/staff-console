import { useState } from 'react';
import PropTypes from 'prop-types';

import { Stack, Alert, Button, Dialog, TextField, DialogTitle, DialogContent, DialogActions } from '@mui/material';

import { usePermissions } from 'src/utils/permissions';

import { apiClient } from 'src/api';

export function StudentLogin({ student }) {
  const { check } = usePermissions();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  if (!check('login_as_student')) return null;

  const start = async () => {
    const tab = window.open('about:blank', '_blank');
    if (!tab) {
      setError('Allow pop-ups to open the student portal.');
      return;
    }
    tab.opener = null;
    setBusy(true);
    try {
      const { url } = await apiClient.post('student-sso/start', { studentId: student._id, reason: reason.trim() });
      tab.location.replace(url);
      setReason('');
      setOpen(false);
    } catch {
      tab.close();
      setError('Unable to start a student session. Check your access and try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button size="small" onClick={(e) => { e.stopPropagation(); setError(''); setOpen(true); }}>Login as Student</Button>
      <Dialog open={open} onClick={(e) => e.stopPropagation()} onClose={() => !busy && setOpen(false)}>
        <DialogTitle>Login as Student</DialogTitle>
        <DialogContent>
          <strong>{student.personalInfo?.firstName} {student.personalInfo?.lastName} &middot; {student.regNumber}</strong>
          <p>All actions will be recorded under your staff account. Access expires after 30 minutes.</p>
          <TextField fullWidth required label="Reason for access" inputProps={{ maxLength: 300 }}
            value={reason} onChange={(e) => setReason(e.target.value)} />
          {error && <Alert severity="error">{error}</Alert>}
        </DialogContent>
        <DialogActions>
          <Button disabled={busy} onClick={() => setOpen(false)}>Cancel</Button>
          <Button variant="contained" disabled={busy || !reason.trim()} onClick={() => start()}>Open portal</Button>
        </DialogActions>
      </Dialog>
    </>
  );
}

StudentLogin.propTypes = {
  student: PropTypes.shape({
    _id: PropTypes.string.isRequired,
    personalInfo: PropTypes.shape({ firstName: PropTypes.string, lastName: PropTypes.string }),
    regNumber: PropTypes.string,
  }).isRequired,
};

export function StudentLoginHistory() {
  const { check } = usePermissions();
  const [open, setOpen] = useState(false);
  const [filters, setFilters] = useState({});
  const [rows, setRows] = useState([]);
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  if (!check('view_student_login_history')) return null;

  async function load(index) {
    setBusy(true);
    setError(false);
    setRows([]);
    try {
      const params = new URLSearchParams({ ...filters, page: index });
      setRows(await apiClient.get(`student-sso/history?${params}`));
      setPage(index);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button onClick={() => { setOpen(true); load(0); }}>Student Login History</Button>
      <Dialog open={open} onClose={() => setOpen(false)} fullWidth maxWidth="lg">
        <DialogTitle>Student Login History</DialogTitle>
        <DialogContent>
          <Stack direction={{ xs: 'column', md: 'row' }} spacing={1} sx={{ my: 2 }}>
            {Object.entries({staffName: 'Staff', regNumber: 'Reg. number', date: 'Date', 'events.action': 'Action', session: 'Session ID'}).map(([key, label]) => (
              <TextField key={key} label={label} type={key === 'date' ? 'date' : 'text'} size="small"
                InputLabelProps={{ shrink: true }} value={filters[key] || ''}
                onChange={(e) => setFilters({ ...filters, [key]: e.target.value })} />
            ))}
            <Button disabled={busy} onClick={() => load(0)}>Search</Button>
          </Stack>
          {error && <Alert severity="error">Unable to fetch history.</Alert>}
          {!busy && !error && !rows.length && 'No matching sessions.'}
          {rows.map((row) => (
            <details key={row._id} style={{ marginBottom: 16, overflowWrap: 'anywhere' }}>
              <summary>{new Date(row.createdAt).toLocaleString()} &middot; {row.staffName} &middot; {row.studentName} ({row.regNumber}) &middot; {row.state}</summary>
              <p>{row.staffEmail} &middot; {row.role} &middot; {row.school} &middot; Session {row._id}</p>
              <p>Reason for access &middot; {row.reason}</p>
              {row.events.map((entry, index) => (
                <p key={index}>
                  {new Date(entry.at).toLocaleString()} &middot; {entry.action} {entry.outcome} {entry.fee} {entry.id}
                  {entry.fields && Object.entries(entry.fields).map(([key, values]) => <span key={key}> {key} {values.join(' -> ')}</span>)}
                  <br /><small>{entry.ip} {entry.browser}</small>
                </p>
              ))}
            </details>
          ))}
        </DialogContent>
        <DialogActions>
          <Button disabled={busy || !page} onClick={() => load(page - 1)}>Previous</Button>
          <Button disabled={busy || rows.length < 20} onClick={() => load(page + 1)}>Next</Button>
          <Button onClick={() => setOpen(false)}>Close</Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
