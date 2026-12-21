import { useState } from 'react';
import { useSnackbar } from 'notistack';
import { useQuery, useMutation } from '@tanstack/react-query';

import Card from '@mui/material/Card';
import Stack from '@mui/material/Stack';
import Alert from '@mui/material/Alert';
import MenuItem from '@mui/material/MenuItem';
import Checkbox from '@mui/material/Checkbox';
import TextField from '@mui/material/TextField';
import LoadingButton from '@mui/lab/LoadingButton';
import FormControlLabel from '@mui/material/FormControlLabel';

import { LmsApi } from 'src/api';
import { PERMISSIONS } from 'src/permissions/constants';

import Iconify from 'src/components/iconify';

import { useLmsStatus } from '../hooks';
import LmsPage from '../components/lms-page';

const newKey = () => (window.crypto?.randomUUID ? window.crypto.randomUUID() : `${Date.now()}-${Math.random()}`);

/** Announcements to a cohort, a course or everyone, delivered by PrismaLMS (inbox, bell, email). */
export default function LmsMessagesView() {
  const { enqueueSnackbar } = useSnackbar();
  const status = useLmsStatus();
  const enabled = Boolean(status.data?.enabled);
  const [form, setForm] = useState({ audience: 'COHORT', cohortId: '', courseId: '', category: 'ANNOUNCEMENT', subject: '', body: '', confirmAll: false });
  // One key per message: a double click or a retry never sends it twice.
  const [key, setKey] = useState(newKey);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));

  const cohorts = useQuery({ queryKey: ['lms', 'cohorts'], queryFn: LmsApi.cohorts, enabled });
  const courses = useQuery({ queryKey: ['lms', 'catalogue', 'courses'], queryFn: () => LmsApi.courseList({ status: 'PUBLISHED', limit: 100 }), enabled });
  const mapped = (cohorts.data || []).filter((r) => r.cohort);

  const send = useMutation({
    mutationFn: () => LmsApi.sendMessage({ ...form, idempotencyKey: key }),
    onSuccess: () => {
      enqueueSnackbar('Message sent', { variant: 'success' });
      setForm((f) => ({ ...f, subject: '', body: '', confirmAll: false }));
      setKey(newKey());
    },
  });

  const ready =
    form.subject.trim() &&
    form.body.trim() &&
    ((form.audience === 'COHORT' && form.cohortId) || (form.audience === 'COURSE' && form.courseId) || (form.audience === 'ALL' && form.confirmAll));

  return (
    <LmsPage
      title="Announcements"
      subtitle="Delivered to each learner's PrismaLMS inbox and notification bell, and by email where they allow it."
      crumbs={[{ label: 'Announcements' }]}
      permission={PERMISSIONS.MANAGE_LMS}
    >
      <Card sx={{ p: 3, maxWidth: 760 }}>
        <Stack spacing={2.5}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <TextField select label="Send to" value={form.audience} onChange={set('audience')} sx={{ minWidth: 200 }}>
              <MenuItem value="COHORT">A cohort</MenuItem>
              <MenuItem value="COURSE">Learners on a course</MenuItem>
              <MenuItem value="ALL">Every learner in the academy</MenuItem>
            </TextField>
            {form.audience === 'COHORT' && (
              <TextField select fullWidth label="Cohort" value={form.cohortId} onChange={set('cohortId')} helperText={!mapped.length ? 'Map a cohort to a group first (Cohorts).' : ' '}>
                {mapped.map((r) => (
                  <MenuItem key={r.cohort._id} value={r.cohort._id}>
                    {r.program.name} · {r.classLevel.name} ({r.linked} learners)
                  </MenuItem>
                ))}
              </TextField>
            )}
            {form.audience === 'COURSE' && (
              <TextField select fullWidth label="Course" value={form.courseId} onChange={set('courseId')}>
                {(courses.data?.data || []).map((c) => (
                  <MenuItem key={c.id} value={c.id}>
                    {c.title}
                  </MenuItem>
                ))}
              </TextField>
            )}
          </Stack>
          {form.audience === 'ALL' && (
            <Alert severity="warning">
              <FormControlLabel control={<Checkbox checked={form.confirmAll} onChange={set('confirmAll')} />} label="I understand this goes to every learner in the academy, including anyone who is not our student." />
            </Alert>
          )}
          <TextField select label="Type" value={form.category} onChange={set('category')} sx={{ maxWidth: 240 }}>
            <MenuItem value="ANNOUNCEMENT">Announcement</MenuItem>
            <MenuItem value="REMINDER">Reminder</MenuItem>
            <MenuItem value="MESSAGE">Message</MenuItem>
          </TextField>
          <TextField label="Subject" value={form.subject} onChange={set('subject')} inputProps={{ maxLength: 200 }} />
          <TextField label="Message" value={form.body} onChange={set('body')} multiline minRows={6} inputProps={{ maxLength: 10000 }} helperText="Plain text." />
          {send.error && <Alert severity="error">{send.error.message}</Alert>}
          <Stack direction="row" justifyContent="flex-end">
            <LoadingButton variant="contained" loading={send.isPending} disabled={!ready} onClick={() => send.mutate()} startIcon={<Iconify icon="solar:plain-2-bold" />}>
              Send
            </LoadingButton>
          </Stack>
        </Stack>
      </Card>
    </LmsPage>
  );
}
