import PropTypes from 'prop-types';
import { useSnackbar } from 'notistack';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

import Autocomplete from '@mui/material/Autocomplete';
import TextField from '@mui/material/TextField';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Divider from '@mui/material/Divider';
import Typography from '@mui/material/Typography';
import LoadingButton from '@mui/lab/LoadingButton';
import LinearProgress from '@mui/material/LinearProgress';

import { RouterLink } from 'src/routes/components';

import { usePermissions } from 'src/utils/permissions';

import { LmsApi } from 'src/api';
import { PERMISSIONS } from 'src/permissions/constants';

import Label from 'src/components/label';
import Iconify from 'src/components/iconify';

import { RiskTags, ProgressCell } from 'src/sections/lms/components/risk';
import { fAgo, fPct, fDate, fCount, fDuration } from 'src/sections/lms/components/format';

/** The student's PrismaLMS account: link status, learning figures and controls. */
export default function LmsTab({ studentId }) {
  const { enqueueSnackbar } = useSnackbar();
  const queryClient = useQueryClient();
  const { check } = usePermissions();
  const canManage = check(PERMISSIONS.MANAGE_LMS);

  const record = useQuery({ queryKey: ['lms', 'student', studentId], queryFn: () => LmsApi.student(studentId) });
  const enrolled = useQuery({
    queryKey: ['lms', 'enrolled', studentId],
    enabled: Boolean(record.data?.linked),
    queryFn: () => LmsApi.enrollmentsFor(studentId),
  });
  const catalogue = useQuery({
    queryKey: ['lms', 'published-catalogue'],
    enabled: canManage && Boolean(record.data?.linked),
    queryFn: async () => {
      const rows = [];
      let cursor;
      do {
        // Each page requires the cursor returned by its predecessor.
        // eslint-disable-next-line no-await-in-loop
        const page = await LmsApi.courseList({ status: 'PUBLISHED', limit: 100, cursor });
        rows.push(...page.data);
        cursor = page.meta?.nextCursor;
      } while (cursor);
      return rows;
    },
  });
  const change = useMutation({
    mutationFn: ({ courseId, remove }) => remove ? LmsApi.removeCourse(studentId, remove) : LmsApi.addCourse(studentId, courseId),
    onSuccess: () => {
      enqueueSnackbar('Course enrolments updated', { variant: 'success' });
      queryClient.invalidateQueries({ queryKey: ['lms'] });
    },
    onError: error => enqueueSnackbar(error.message, { variant: 'error' }),
  });
  const act = useMutation({
    mutationFn: (action) => LmsApi.studentAction(studentId, action),
    onSuccess: (_, action) => {
      const words = { sync: 'Synced to the LMS', suspend: 'LMS account suspended', reactivate: 'LMS account reactivated', 'sign-out': 'Signed out of the LMS everywhere' };
      enqueueSnackbar(words[action], { variant: 'success' });
      queryClient.invalidateQueries({ queryKey: ['lms', 'student', studentId] });
    },
    onError: (e) => enqueueSnackbar(e.message, { variant: 'error' }),
  });

  if (record.isLoading) return <LinearProgress />;
  if (record.error) return <Alert severity="error">{record.error.message}</Alert>;

  const { linked, link, analytics: a, analyticsError } = record.data || {};
  const busy = (action) => act.isPending && act.variables === action;

  if (!linked) {
    return (
      <Stack spacing={2} alignItems="flex-start">
        <Alert severity="info">This student has no LMS account yet. It is created the first time they open the LMS from the portal, or when you sync them.</Alert>
        {canManage && (
          <LoadingButton variant="contained" loading={busy('sync')} onClick={() => act.mutate('sync')} startIcon={<Iconify icon="solar:user-plus-bold" />}>
            Create LMS account now
          </LoadingButton>
        )}
      </Stack>
    );
  }

  const suspended = link.status === 'SUSPENDED';
  const courses = a?.courses || [];

  return (
    <Stack spacing={3}>
      <Stack spacing={1.5} sx={{ order: 1 }}>
        <Typography variant="h6">Course enrolments</Typography>
        {(enrolled.error || catalogue.error) && <Alert severity="warning">{(enrolled.error || catalogue.error).message}</Alert>}
        {canManage && <Autocomplete
          value={null}
          disabled={change.isPending || !enrolled.data}
          loading={catalogue.isLoading}
          options={(catalogue.data || []).filter(c => !enrolled.data?.some(row => row.courseId === c.id))}
          getOptionLabel={c => c.title}
          onChange={(_, c) => {
            if (c && window.confirm( `Enrol this student in ${c.title}?`)) change.mutate({ courseId: c.id });
          }}
          renderInput={params => <TextField {...params} label="Search courses to enrol" />}
        />}
        {enrolled.data?.map(row => {
          const title = courses.find(c => c.courseId === row.courseId)?.title || catalogue.data?.find(c => c.id === row.courseId)?.title || row.courseId;
          return (
            <Stack key={row.id} direction="row" alignItems="center" spacing={1}>
              <Typography sx={{ flexGrow: 1 }}>{title} ({row.progressPercent}%) {row.automatic && ' ? Automatic'}</Typography>
              {canManage && <Button color="error" disabled={change.isPending} onClick={() => {
                const warning = row.automatic ? ' The cohort will enrol this student again on sign-in.' : '';
                if (window.confirm(`Remove from ${title}? This permanently deletes course progress.${warning}`)) change.mutate({ remove: row.id });
              }}>Remove</Button>}
            </Stack>
          );
        })}
      </Stack>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems={{ md: 'center' }}>
        <Box sx={{ flexGrow: 1 }}>
          <Stack direction="row" spacing={1} alignItems="center">
            <Typography variant="h6">LMS account</Typography>
            <Label color={suspended ? 'warning' : 'success'} startIcon={<Iconify icon={suspended ? 'solar:pause-circle-bold' : 'solar:check-circle-bold'} />}>
              {suspended ? 'Suspended' : 'Active'}
            </Label>
            {a && <RiskTags reasons={a.riskReasons} />}
          </Stack>
          <Typography variant="body2" color="text.secondary">
            Last synced {fAgo(link.syncedAt)}
            {link.lastLaunchAt ? ` · last opened from the portal ${fAgo(link.lastLaunchAt)}` : ''}
            {a ? ` · last active ${fAgo(a.lastActiveAt)}` : ''}
          </Typography>
        </Box>
        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
          <Button component={RouterLink} href={`/lms/learners/${link.learnerId}`} variant="outlined" color="inherit" startIcon={<Iconify icon="solar:chart-square-bold" />}>
            Learning analytics
          </Button>
          {canManage && (
            <>
              <LoadingButton variant="outlined" loading={busy('sync')} onClick={() => act.mutate('sync')}>
                Sync
              </LoadingButton>
              <LoadingButton variant="outlined" color={suspended ? 'success' : 'warning'} loading={busy(suspended ? 'reactivate' : 'suspend')} onClick={() => act.mutate(suspended ? 'reactivate' : 'suspend')}>
                {suspended ? 'Reactivate' : 'Suspend'}
              </LoadingButton>
              <LoadingButton variant="outlined" color="inherit" loading={busy('sign-out')} onClick={() => act.mutate('sign-out')}>
                Sign out everywhere
              </LoadingButton>
            </>
          )}
        </Stack>
      </Stack>

      {analyticsError && <Alert severity="warning">{analyticsError}</Alert>}

      {a && (
        <>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={4} divider={<Divider orientation="vertical" flexItem />}>
            <Box>
              <Typography variant="caption" color="text.secondary">Courses completed</Typography>
              <Typography variant="h5">
                {fCount(courses.filter((c) => c.completedAt).length)} / {fCount(courses.length)}
              </Typography>
            </Box>
            <Box>
              <Typography variant="caption" color="text.secondary">Quiz average</Typography>
              <Typography variant="h5">{fPct(a.quizzes?.avgScore)}</Typography>
            </Box>
            <Box>
              <Typography variant="caption" color="text.secondary">Certificates</Typography>
              <Typography variant="h5">{fCount(a.certificates?.length)}</Typography>
            </Box>
            <Box>
              <Typography variant="caption" color="text.secondary">Video watched</Typography>
              <Typography variant="h5">{fDuration(a.videoWatchedSeconds)}</Typography>
            </Box>
          </Stack>
          <Stack divider={<Divider flexItem />}>
            {courses.map((c) => (
              <Stack key={c.courseId} direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }} sx={{ py: 1.25 }}>
                <Box sx={{ flexGrow: 1 }}>
                  <Typography variant="subtitle2">{c.title}</Typography>
                  <Typography variant="caption" color="text.secondary">
                    Enrolled {fDate(c.enrolledAt)} · {fCount(c.lessonsCompleted)} of {fCount(c.lessonsTotal)} lessons
                  </Typography>
                </Box>
                <ProgressCell value={c.progressPercent} width={200} />
              </Stack>
            ))}
            {!courses.length && (
              <Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>
                Not enrolled on any course yet.
              </Typography>
            )}
          </Stack>
        </>
      )}
    </Stack>
  );
}

LmsTab.propTypes = { studentId: PropTypes.string.isRequired };
