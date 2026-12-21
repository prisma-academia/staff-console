import PropTypes from 'prop-types';
import { useSnackbar } from 'notistack';
import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import Tooltip from '@mui/material/Tooltip';
import MenuItem from '@mui/material/MenuItem';
import TableRow from '@mui/material/TableRow';
import Checkbox from '@mui/material/Checkbox';
import TextField from '@mui/material/TextField';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';
import LoadingButton from '@mui/lab/LoadingButton';
import DialogTitle from '@mui/material/DialogTitle';
import Autocomplete from '@mui/material/Autocomplete';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import TableContainer from '@mui/material/TableContainer';
import LinearProgress from '@mui/material/LinearProgress';

import { usePermissions } from 'src/utils/permissions';

import { LmsApi } from 'src/api';
import { PERMISSIONS } from 'src/permissions/constants';

import Label from 'src/components/label';
import Iconify from 'src/components/iconify';

import { LMS_STALE, useLmsStatus } from '../hooks';
import LmsPage, { LmsError } from '../components/lms-page';
import { fAgo, fCount, fDateTime } from '../components/format';

const CREATE = '__create__';

const JOB_ICON = { running: 'svg-spinners:180-ring', done: 'solar:check-circle-bold', failed: 'solar:close-circle-bold' };

/** Published PrismaLMS courses and programmes, for the pickers. */
function useCatalogue(enabled) {
  const courses = useQuery({
    queryKey: ['lms', 'catalogue', 'courses'],
    queryFn: () => LmsApi.courseList({ status: 'PUBLISHED', limit: 100 }),
    enabled,
    staleTime: 5 * 60 * 1000,
  });
  const programmes = useQuery({
    queryKey: ['lms', 'catalogue', 'programmes'],
    queryFn: () => LmsApi.programmes({ status: 'PUBLISHED', limit: 100 }),
    enabled,
    staleTime: 5 * 60 * 1000,
  });
  const groups = useQuery({
    queryKey: ['lms', 'groups', 'all'],
    queryFn: () => LmsApi.groups({ limit: 100 }),
    enabled,
    staleTime: 60 * 1000,
  });
  return {
    courses: courses.data?.data || [],
    programmes: programmes.data?.data || [],
    groups: groups.data?.data || [],
    loading: courses.isLoading || programmes.isLoading || groups.isLoading,
  };
}

function MapDialog({ row, onClose, catalogue }) {
  const { enqueueSnackbar } = useSnackbar();
  const queryClient = useQueryClient();
  const [groupId, setGroupId] = useState(row?.cohort?.groupId || CREATE);
  const [courseIds, setCourseIds] = useState(row?.cohort?.autoCourseIds || []);
  const save = useMutation({
    mutationFn: () =>
      LmsApi.saveCohort({
        program: row.program._id,
        classLevel: row.classLevel._id,
        groupId: groupId === CREATE ? undefined : groupId,
        autoCourseIds: courseIds,
      }),
    onSuccess: () => {
      enqueueSnackbar('Cohort mapped', { variant: 'success' });
      queryClient.invalidateQueries({ queryKey: ['lms', 'cohorts'] });
      queryClient.invalidateQueries({ queryKey: ['lms', 'groups'] });
      onClose();
    },
  });

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>
        {row.program.name} · {row.classLevel.name}
      </DialogTitle>
      <DialogContent>
        <Stack spacing={2.5} sx={{ pt: 1 }}>
          <TextField select label="PrismaLMS group" value={groupId} onChange={(e) => setGroupId(e.target.value)} helperText="Students of this programme and level join this group when they sign in or are synced.">
            <MenuItem value={CREATE}>Create or reuse “{row.program.name} – {row.classLevel.name}”</MenuItem>
            {catalogue.groups.map((g) => (
              <MenuItem key={g.id} value={g.id}>
                {g.name}
                {g.memberCount != null ? ` (${g.memberCount} learners)` : ''}
              </MenuItem>
            ))}
          </TextField>
          <Autocomplete
            multiple
            options={catalogue.courses.map((c) => c.id)}
            value={courseIds}
            onChange={(_, v) => setCourseIds(v)}
            getOptionLabel={(id) => catalogue.courses.find((c) => c.id === id)?.title || id}
            disableCloseOnSelect
            renderOption={(props, id, { selected }) => (
              <li {...props}>
                <Checkbox checked={selected} size="small" sx={{ mr: 1 }} />
                {catalogue.courses.find((c) => c.id === id)?.title || id}
              </li>
            )}
            renderInput={(params) => <TextField {...params} label="Enrol automatically on sign-in" helperText="Published courses every student of this cohort is enrolled on when they open the LMS." />}
          />
          {save.error && <Alert severity="error">{save.error.message}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button color="inherit" onClick={onClose}>
          Cancel
        </Button>
        <LoadingButton variant="contained" loading={save.isPending} onClick={() => save.mutate()}>
          Save
        </LoadingButton>
      </DialogActions>
    </Dialog>
  );
}

MapDialog.propTypes = { row: PropTypes.object.isRequired, onClose: PropTypes.func.isRequired, catalogue: PropTypes.object.isRequired };

function EnrolDialog({ row, onClose, onStarted, catalogue }) {
  const [courseIds, setCourseIds] = useState([]);
  const [programmeIds, setProgrammeIds] = useState([]);
  const enrol = useMutation({
    mutationFn: () => LmsApi.enrolCohort(row.cohort._id, { courseIds, programmeIds }),
    onSuccess: (job) => {
      onStarted(job);
      onClose();
    },
  });
  const label = (list, id) => list.find((x) => x.id === id)?.title || id;

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>Enrol {row.program.name} · {row.classLevel.name}</DialogTitle>
      <DialogContent>
        <Stack spacing={2.5} sx={{ pt: 1 }}>
          <Alert severity="info">
            Enrols the {fCount(row.linked)} students who already have an LMS account. Sync the cohort first to include the other {fCount(Math.max(row.students - row.linked, 0))}. Enrolling twice is harmless.
          </Alert>
          <Autocomplete
            multiple
            options={catalogue.courses.map((c) => c.id)}
            value={courseIds}
            onChange={(_, v) => setCourseIds(v)}
            getOptionLabel={(id) => label(catalogue.courses, id)}
            renderInput={(params) => <TextField {...params} label="Courses" />}
          />
          <Autocomplete
            multiple
            options={catalogue.programmes.map((p) => p.id)}
            value={programmeIds}
            onChange={(_, v) => setProgrammeIds(v)}
            getOptionLabel={(id) => label(catalogue.programmes, id)}
            renderInput={(params) => <TextField {...params} label="Programmes" />}
          />
          {enrol.error && <Alert severity="error">{enrol.error.message}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button color="inherit" onClick={onClose}>
          Cancel
        </Button>
        <LoadingButton variant="contained" loading={enrol.isPending} disabled={!courseIds.length && !programmeIds.length} onClick={() => enrol.mutate()}>
          Enrol {fCount(row.linked)} learners
        </LoadingButton>
      </DialogActions>
    </Dialog>
  );
}

EnrolDialog.propTypes = { row: PropTypes.object.isRequired, onClose: PropTypes.func.isRequired, onStarted: PropTypes.func.isRequired, catalogue: PropTypes.object.isRequired };

/** Live progress of a sync or enrolment, polled until it ends. */
function JobCard({ jobId, onDone }) {
  const queryClient = useQueryClient();
  const job = useQuery({
    queryKey: ['lms', 'job', jobId],
    queryFn: () => LmsApi.job(jobId),
    refetchInterval: (q) => (q.state.data?.status === 'running' ? 2000 : false),
  });
  const j = job.data;
  const finished = Boolean(j && j.status !== 'running');
  // Refresh the cohort counts once, when the job ends.
  useEffect(() => {
    if (!finished) return;
    queryClient.invalidateQueries({ queryKey: ['lms', 'cohorts'] });
    if (onDone) onDone();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished, jobId]);
  if (!j) return <LinearProgress />;
  let pct = finished ? 100 : 0;
  if (j.total) pct = (j.done / j.total) * 100;
  return (
    <Card sx={{ p: 2.5, mb: 3 }}>
      <Stack direction="row" alignItems="center" spacing={1.5} sx={{ mb: 1.5 }}>
        <Iconify icon={JOB_ICON[j.status] || JOB_ICON.failed} width={22} sx={{ color: j.status === 'failed' ? 'error.main' : 'primary.main' }} />
        <Typography variant="subtitle1" sx={{ flexGrow: 1 }}>
          {j.kind === 'enrol' ? 'Enrolling cohort' : 'Syncing students'} · {j.status === 'running' ? `${fCount(j.done)} of ${fCount(j.total)}` : j.status}
        </Typography>
      </Stack>
      <LinearProgress variant="determinate" value={pct} sx={{ height: 8, borderRadius: 1, mb: 1.5 }} />
      {j.message && <Typography variant="body2">{j.message}</Typography>}
      {j.failures?.length > 0 && (
        <Box sx={{ mt: 1.5, maxHeight: 200, overflow: 'auto' }}>
          {j.failures.map((f, i) => (
            <Typography key={`${f.student}-${i}`} variant="caption" component="div" color="text.secondary">
              {f.regNumber || f.student || '—'}: {f.message}
            </Typography>
          ))}
        </Box>
      )}
    </Card>
  );
}

JobCard.propTypes = { jobId: PropTypes.string.isRequired, onDone: PropTypes.func };

/** Controls: programme + level ↔ PrismaLMS group, bulk sync and cohort enrolment. */
export default function LmsCohortsView() {
  const { enqueueSnackbar } = useSnackbar();
  const queryClient = useQueryClient();
  const { check } = usePermissions();
  const canManage = check(PERMISSIONS.MANAGE_LMS);
  const status = useLmsStatus();
  const enabled = Boolean(status.data?.enabled);
  const catalogue = useCatalogue(enabled && canManage);
  const [mapRow, setMapRow] = useState(null);
  const [enrolRow, setEnrolRow] = useState(null);
  const [jobId, setJobId] = useState(null);

  const cohorts = useQuery({ queryKey: ['lms', 'cohorts'], queryFn: LmsApi.cohorts, enabled, staleTime: LMS_STALE });
  const jobs = useQuery({ queryKey: ['lms', 'jobs'], queryFn: LmsApi.jobs, enabled, staleTime: LMS_STALE });

  const started = (job, message) => {
    setJobId(job._id);
    enqueueSnackbar(message || (job.status === 'running' ? 'Started' : 'Done'), { variant: 'info' });
    queryClient.invalidateQueries({ queryKey: ['lms', 'jobs'] });
  };
  const sync = useMutation({
    mutationFn: (scope) => LmsApi.startSync(scope),
    onSuccess: (job) => started(job, 'Sync started'),
    onError: (e) => enqueueSnackbar(e.message, { variant: 'error' }),
  });
  const unmap = useMutation({
    mutationFn: (id) => LmsApi.removeCohort(id),
    onSuccess: () => {
      enqueueSnackbar('Mapping removed. The PrismaLMS group is kept.', { variant: 'success' });
      queryClient.invalidateQueries({ queryKey: ['lms', 'cohorts'] });
    },
    onError: (e) => enqueueSnackbar(e.message, { variant: 'error' }),
  });

  const rows = cohorts.data || [];
  const running = (jobs.data || []).find((j) => j.status === 'running');
  const activeJob = jobId || running?._id;
  const totals = rows.reduce((t, r) => ({ students: t.students + r.students, linked: t.linked + r.linked }), { students: 0, linked: 0 });

  return (
    <LmsPage
      title="Cohorts"
      subtitle="Map each programme and level to a PrismaLMS group, then sync students and enrol them on courses."
      crumbs={[{ label: 'Cohorts' }]}
      actions={
        canManage ? (
          <LoadingButton variant="contained" loading={sync.isPending} disabled={Boolean(running)} onClick={() => sync.mutate({})} startIcon={<Iconify icon="solar:users-group-two-rounded-bold" />}>
            Sync all students
          </LoadingButton>
        ) : null
      }
    >
      {activeJob && <JobCard jobId={activeJob} onDone={() => queryClient.invalidateQueries({ queryKey: ['lms', 'jobs'] })} />}
      <LmsError error={cohorts.error} />
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
        {fCount(totals.linked)} of {fCount(totals.students)} active students have an LMS account.
      </Typography>
      <Card>
        {cohorts.isFetching && <LinearProgress sx={{ height: 2 }} />}
        <TableContainer>
          <Table size="small" sx={{ minWidth: 820 }}>
            <TableHead>
              <TableRow>
                <TableCell>Programme · level</TableCell>
                <TableCell align="right">Students</TableCell>
                <TableCell>LMS accounts</TableCell>
                <TableCell>Group</TableCell>
                <TableCell>Auto-enrol</TableCell>
                <TableCell>Last sync</TableCell>
                {canManage && <TableCell align="right">Actions</TableCell>}
              </TableRow>
            </TableHead>
            <TableBody>
              {!cohorts.isLoading && !rows.length && (
                <TableRow>
                  <TableCell colSpan={7} sx={{ py: 6, textAlign: 'center', color: 'text.secondary' }}>
                    No active students yet.
                  </TableCell>
                </TableRow>
              )}
              {rows.map((r) => {
                const pct = r.students ? (r.linked / r.students) * 100 : 0;
                return (
                  <TableRow key={`${r.program._id}-${r.classLevel._id}`}>
                    <TableCell>
                      <Typography variant="subtitle2">{r.program.name}</Typography>
                      <Typography variant="caption" color="text.secondary">
                        {r.classLevel.name}
                      </Typography>
                    </TableCell>
                    <TableCell align="right">{fCount(r.students)}</TableCell>
                    <TableCell sx={{ minWidth: 160 }}>
                      <Stack direction="row" alignItems="center" spacing={1}>
                        <LinearProgress variant="determinate" value={pct} sx={{ flexGrow: 1, height: 6, borderRadius: 1 }} />
                        <Typography variant="body2" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                          {fCount(r.linked)}
                        </Typography>
                      </Stack>
                    </TableCell>
                    <TableCell>
                      {r.cohort ? (
                        <Label color="primary" startIcon={<Iconify icon="solar:link-bold" />}>
                          {r.cohort.groupName || r.cohort.groupId}
                        </Label>
                      ) : (
                        <Typography variant="body2" color="text.disabled">
                          Not mapped
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell>{r.cohort?.autoCourseIds?.length ? `${r.cohort.autoCourseIds.length} course(s)` : '—'}</TableCell>
                    <TableCell>
                      <Tooltip title={fDateTime(r.cohort?.lastSyncedAt)}>
                        <span>{r.cohort?.lastSyncedAt ? fAgo(r.cohort.lastSyncedAt) : '—'}</span>
                      </Tooltip>
                    </TableCell>
                    {canManage && (
                      <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                        <Button size="small" onClick={() => setMapRow(r)} startIcon={<Iconify icon="solar:link-bold" />}>
                          {r.cohort ? 'Edit' : 'Map'}
                        </Button>
                        <Button size="small" disabled={Boolean(running) || !r.students} onClick={() => sync.mutate({ program: r.program._id, classLevel: r.classLevel._id })} startIcon={<Iconify icon="solar:refresh-bold" />}>
                          Sync
                        </Button>
                        <Button size="small" disabled={!r.cohort || !r.linked || Boolean(running)} onClick={() => setEnrolRow(r)} startIcon={<Iconify icon="solar:book-bookmark-bold" />}>
                          Enrol
                        </Button>
                        {r.cohort && (
                          <Tooltip title="Remove the mapping (the PrismaLMS group stays)">
                            <IconButton size="small" onClick={() => unmap.mutate(r.cohort._id)}>
                              <Iconify icon="solar:link-broken-bold" />
                            </IconButton>
                          </Tooltip>
                        )}
                      </TableCell>
                    )}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      </Card>

      {(jobs.data || []).length > 0 && (
        <Card sx={{ mt: 3 }}>
          <Typography variant="subtitle1" sx={{ px: 2.5, pt: 2.5 }}>
            Recent syncs and enrolments
          </Typography>
          <Table size="small">
            <TableBody>
              {jobs.data.slice(0, 10).map((j) => (
                <TableRow key={j._id} hover onClick={() => setJobId(j._id)} sx={{ cursor: 'pointer' }}>
                  <TableCell>{fDateTime(j.createdAt)}</TableCell>
                  <TableCell>{j.kind === 'enrol' ? 'Enrolment' : 'Sync'}</TableCell>
                  <TableCell>{j.status}</TableCell>
                  <TableCell>{j.message || `${fCount(j.done)} of ${fCount(j.total)}`}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}

      {mapRow && <MapDialog row={mapRow} catalogue={catalogue} onClose={() => setMapRow(null)} />}
      {enrolRow && <EnrolDialog row={enrolRow} catalogue={catalogue} onClose={() => setEnrolRow(null)} onStarted={(job) => started(job, 'Enrolment started')} />}
    </LmsPage>
  );
}
