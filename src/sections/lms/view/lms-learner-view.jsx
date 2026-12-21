import { useState } from 'react';
import PropTypes from 'prop-types';
import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';

import Box from '@mui/material/Box';
import Grid from '@mui/material/Grid';
import Card from '@mui/material/Card';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import Button from '@mui/material/Button';
import Divider from '@mui/material/Divider';
import Collapse from '@mui/material/Collapse';
import TableRow from '@mui/material/TableRow';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';
import LinearProgress from '@mui/material/LinearProgress';

import { RouterLink } from 'src/routes/components';

import { LmsApi } from 'src/api';

import Label from 'src/components/label';
import Iconify from 'src/components/iconify';

import Panel from 'src/sections/dashboard/components/panel';
import KpiCard from 'src/sections/dashboard/components/kpi-card';

import LmsPage, { LmsError } from '../components/lms-page';
import { RiskTags, ProgressCell } from '../components/risk';
import { LMS_STALE, freshParam, useLmsStatus, useLmsFilters } from '../hooks';
import { fAgo, fNum, fPct, fDate, fCount, fDuration, fDateTime, learnerName } from '../components/format';

const LESSON_STATE = {
  done: { icon: 'solar:check-circle-bold', color: 'success.main', word: 'Completed' },
  open: { icon: 'solar:play-circle-bold', color: 'info.main', word: 'In progress' },
  none: { icon: 'solar:minus-circle-linear', color: 'text.disabled', word: 'Not opened' },
};
const lessonState = (l) => {
  if (l.completedAt) return LESSON_STATE.done;
  return l.startedAt ? LESSON_STATE.open : LESSON_STATE.none;
};

/** Level 4: one enrolment, lesson by lesson. Found through the learner's enrolments. */
function LessonTimeline({ learnerId, courseId }) {
  const enrolment = useQuery({
    queryKey: ['lms', 'enrollment', learnerId, courseId],
    queryFn: () => LmsApi.enrollments({ learner_id: learnerId, course_id: courseId, limit: 1 }),
    staleTime: LMS_STALE,
  });
  const enrollmentId = enrolment.data?.data?.[0]?.id;
  const progress = useQuery({
    queryKey: ['lms', 'progress', enrollmentId],
    queryFn: () => LmsApi.progress(enrollmentId),
    enabled: Boolean(enrollmentId),
    staleTime: LMS_STALE,
  });

  if (enrolment.isLoading || progress.isLoading) return <LinearProgress sx={{ my: 2 }} />;
  if (enrolment.error || progress.error) return <LmsError error={enrolment.error || progress.error} />;
  const lessons = progress.data?.lessons || [];
  if (!lessons.length) {
    return (
      <Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>
        No lesson progress recorded.
      </Typography>
    );
  }
  return (
    <Table size="small">
      <TableHead>
        <TableRow>
          <TableCell>Lesson</TableCell>
          <TableCell>Opened</TableCell>
          <TableCell>Completed</TableCell>
        </TableRow>
      </TableHead>
      <TableBody>
        {lessons.map((l) => (
          <TableRow key={l.lessonId} title={lessonState(l).word}>
            <TableCell>
              <Stack direction="row" spacing={1} alignItems="center">
                <Iconify
                  icon={lessonState(l).icon}
                  sx={{ color: lessonState(l).color }}
                  width={18}
                />
                <span>{l.title}</span>
              </Stack>
            </TableCell>
            <TableCell>{fDateTime(l.startedAt)}</TableCell>
            <TableCell>{l.completedAt ? fDateTime(l.completedAt) : lessonState(l).word}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

LessonTimeline.propTypes = { learnerId: PropTypes.string.isRequired, courseId: PropTypes.string.isRequired };

/** Level 3: one learner across every course, with our student record beside it. */
export default function LmsLearnerView() {
  const { learnerId } = useParams();
  const status = useLmsStatus();
  const { carry } = useLmsFilters();
  const [open, setOpen] = useState(null);

  const learner = useQuery({
    queryKey: ['lms', 'learner', learnerId],
    queryFn: () => LmsApi.learner(learnerId, freshParam()),
    enabled: Boolean(status.data?.enabled),
    staleTime: LMS_STALE,
  });
  const a = learner.data;
  const who = a?.learner;
  const loading = learner.isLoading;
  const courses = a?.courses || [];
  const name = who ? learnerName(who) : 'Learner';

  return (
    <LmsPage
      title={name}
      subtitle={who ? `${who.email} · last active ${fAgo(a.lastActiveAt)}${who.status === 'SUSPENDED' ? ' · suspended' : ''}` : null}
      crumbs={[{ label: 'Learners', href: `/lms/learners${carry}` }, { label: name }]}
      actions={
        who?.student ? (
          <Button component={RouterLink} href={`/student/${who.student._id}`} variant="outlined" color="inherit" startIcon={<Iconify icon="eva:person-fill" />}>
            Student record
          </Button>
        ) : null
      }
    >
      <LmsError error={learner.error} />
      {who?.student && (
        <Card sx={{ p: 2, mb: 3 }}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={{ xs: 1, sm: 4 }}>
            <Box>
              <Typography variant="caption" color="text.secondary">Reg number</Typography>
              <Typography variant="subtitle2">{who.student.regNumber}</Typography>
            </Box>
            <Box>
              <Typography variant="caption" color="text.secondary">Programme</Typography>
              <Typography variant="subtitle2">{who.student.program?.name || '—'}</Typography>
            </Box>
            <Box>
              <Typography variant="caption" color="text.secondary">Level</Typography>
              <Typography variant="subtitle2">{who.student.classLevel?.name || '—'}</Typography>
            </Box>
            <Box>
              <Typography variant="caption" color="text.secondary">School status</Typography>
              <Typography variant="subtitle2" sx={{ textTransform: 'capitalize' }}>{who.student.status}</Typography>
            </Box>
          </Stack>
        </Card>
      )}

      <Grid container spacing={3}>
        <Grid item xs={12} sm={6} lg={3}>
          <KpiCard
            label="Courses completed"
            icon="solar:diploma-verified-bold-duotone"
            value={`${fCount(courses.filter((c) => c.completedAt).length)} / ${fCount(courses.length)}`}
            caption={courses.length ? `Average progress ${fPct(courses.reduce((s, c) => s + c.progressPercent, 0) / courses.length)}` : 'Not enrolled yet'}
            loading={loading}
          />
        </Grid>
        <Grid item xs={12} sm={6} lg={3}>
          <KpiCard
            label="Quizzes"
            icon="solar:checklist-minimalistic-bold-duotone"
            value={fPct(a?.quizzes?.avgScore)}
            caption={`${fCount(a?.quizzes?.attempts)} attempts · ${fCount(a?.quizzes?.quizzesPassed)} passed · pass rate ${fPct(a?.quizzes?.passRate)}`}
            loading={loading}
          />
        </Grid>
        <Grid item xs={12} sm={6} lg={3}>
          <KpiCard
            label="Assignments"
            icon="solar:document-add-bold-duotone"
            value={fPct(a?.assignments?.avgGradePercent)}
            caption={`${fCount(a?.assignments?.graded)} graded of ${fCount(a?.assignments?.submitted)} submitted`}
            loading={loading}
          />
        </Grid>
        <Grid item xs={12} sm={6} lg={3}>
          <KpiCard
            label="Video watched"
            icon="solar:videocamera-record-bold-duotone"
            value={fDuration(a?.videoWatchedSeconds)}
            caption="The only time PrismaLMS measures"
            tone={a?.atRisk ? 'warning' : undefined}
            toneLabel={a?.atRisk ? 'At risk' : undefined}
            loading={loading}
          />
        </Grid>

        <Grid item xs={12}>
          <Panel title="Courses" subheader="Open a course to see each lesson this learner opened and completed." loading={loading} empty={!courses.length} emptyText="Not enrolled on any course.">
            <Stack divider={<Divider flexItem />}>
              {courses.map((c) => (
                <Box key={c.courseId}>
                  <Stack direction={{ xs: 'column', md: 'row' }} alignItems={{ md: 'center' }} spacing={2} sx={{ py: 1.5 }}>
                    <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                      <Typography variant="subtitle2" component={RouterLink} href={`/lms/courses/${c.courseId}${carry}`} sx={{ color: 'inherit', textDecoration: 'none', '&:hover': { textDecoration: 'underline' } }}>
                        {c.title}
                      </Typography>
                      <Typography variant="caption" color="text.secondary" component="div">
                        Enrolled {fDate(c.enrolledAt)} · {fCount(c.lessonsCompleted)} of {fCount(c.lessonsTotal)} lessons
                        {c.completedAt ? ` · completed ${fDate(c.completedAt)} (${fNum(c.daysToComplete)} days)` : ` · last activity ${fAgo(c.lastActivityAt)}`}
                        {` · quiz average ${fPct(c.avgQuizScore)}`}
                      </Typography>
                    </Box>
                    <ProgressCell value={c.progressPercent} width={180} />
                    <Box sx={{ minWidth: 150 }}>{c.completedAt ? <Label color="success" startIcon={<Iconify icon="solar:check-circle-bold" />}>Completed</Label> : <RiskTags reasons={c.riskReasons} />}</Box>
                    <IconButton onClick={() => setOpen(open === c.courseId ? null : c.courseId)} aria-label="Lesson progress">
                      <Iconify icon={open === c.courseId ? 'eva:arrow-ios-upward-fill' : 'eva:arrow-ios-downward-fill'} />
                    </IconButton>
                  </Stack>
                  <Collapse in={open === c.courseId} unmountOnExit>
                    <Box sx={{ pb: 2 }}>
                      <LessonTimeline learnerId={learnerId} courseId={c.courseId} />
                    </Box>
                  </Collapse>
                </Box>
              ))}
            </Stack>
          </Panel>
        </Grid>

        <Grid item xs={12} md={6}>
          <Panel title="Exams" loading={loading} empty={!a?.exams?.length} emptyText="No graded exam.">
            <Stack divider={<Divider flexItem />}>
              {(a?.exams || []).map((e) => (
                <Stack key={e.examId} direction="row" alignItems="center" spacing={2} sx={{ py: 1 }}>
                  <Typography variant="body2" sx={{ flexGrow: 1 }}>{e.title}</Typography>
                  <Typography variant="body2" color="text.secondary">{fCount(e.attempts)} attempts</Typography>
                  <Typography variant="subtitle2" sx={{ width: 64, textAlign: 'right' }}>{fPct(e.bestScore)}</Typography>
                  <Label color={e.passed ? 'success' : 'error'} startIcon={<Iconify icon={e.passed ? 'solar:check-circle-bold' : 'solar:close-circle-bold'} />}>
                    {e.passed ? 'Passed' : 'Not passed'}
                  </Label>
                </Stack>
              ))}
            </Stack>
          </Panel>
        </Grid>
        <Grid item xs={12} md={6}>
          <Panel title="Certificates" loading={loading} empty={!a?.certificates?.length} emptyText="No certificate yet.">
            <Stack divider={<Divider flexItem />}>
              {(a?.certificates || []).map((c) => (
                <Stack key={c.serial} direction="row" alignItems="center" spacing={2} sx={{ py: 1 }}>
                  <Iconify icon="solar:medal-ribbons-star-bold-duotone" width={22} sx={{ color: 'warning.main' }} />
                  <Box sx={{ flexGrow: 1 }}>
                    <Typography variant="body2">{c.name}</Typography>
                    <Typography variant="caption" color="text.secondary">{c.serial}</Typography>
                  </Box>
                  <Typography variant="body2" color="text.secondary">{fDate(c.issuedAt)}</Typography>
                </Stack>
              ))}
            </Stack>
          </Panel>
        </Grid>
      </Grid>
    </LmsPage>
  );
}
