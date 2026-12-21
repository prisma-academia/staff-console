import { useParams } from 'react-router-dom';
import { useQuery, keepPreviousData } from '@tanstack/react-query';

import Grid from '@mui/material/Grid';
import Card from '@mui/material/Card';
import Table from '@mui/material/Table';
import Stack from '@mui/material/Stack';
import TableRow from '@mui/material/TableRow';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import Typography from '@mui/material/Typography';
import TableContainer from '@mui/material/TableContainer';

import { useRouter } from 'src/routes/hooks';

import { LmsApi } from 'src/api';

import Panel from 'src/sections/dashboard/components/panel';
import { ordinalSteps } from 'src/sections/dashboard/utils';
import KpiCard from 'src/sections/dashboard/components/kpi-card';
import { BarChart, TrendChart } from 'src/sections/dashboard/components/charts';

import LmsFilters from '../components/lms-filters';
import CursorTable from '../components/cursor-table';
import LmsPage, { LmsError } from '../components/lms-page';
import { RiskTags, ProgressCell } from '../components/risk';
import { fAgo, fNum, fPct, fWeek, fCount, learnerName } from '../components/format';
import { LMS_STALE, freshParam, useLmsStatus, useLmsFilters, useCursorPager } from '../hooks';

const BUCKETS = ['0', '1-25', '26-50', '51-75', '76-99', '100'];

/** Level 2: one course, lesson by lesson, with its learners. */
export default function LmsCourseView() {
  const { courseId } = useParams();
  const router = useRouter();
  const status = useLmsStatus();
  const { query, carry } = useLmsFilters();
  const pager = useCursorPager();
  const enabled = Boolean(status.data?.enabled);

  const course = useQuery({
    queryKey: ['lms', 'course', courseId, query],
    queryFn: () => LmsApi.course(courseId, { ...query, ...freshParam() }),
    enabled,
    staleTime: LMS_STALE,
  });
  const learners = useQuery({
    queryKey: ['lms', 'learners', 'course', courseId, query, pager.cursor],
    queryFn: () => LmsApi.learners({ ...query, course_id: courseId, sort: 'avgProgress', order: 'asc', limit: 25, cursor: pager.cursor, ...freshParam() }),
    enabled,
    staleTime: LMS_STALE,
    placeholderData: keepPreviousData,
  });

  const c = course.data;
  const s = c?.summary;
  const loading = course.isLoading;
  const lessons = c?.lessons || [];
  const quizzes = c?.quizzes || [];
  const weekly = c?.weekly || [];
  const dist = BUCKETS.map((b) => (c?.progressDistribution || []).find((d) => d.bucket === b)?.count || 0);
  // The biggest drop-off is where the course loses learners.
  const worst = lessons.reduce((w, l) => ((l.dropOffFromPrevious || 0) > (w?.dropOffFromPrevious || 0) ? l : w), null);

  return (
    <LmsPage
      title={s?.title || 'Course'}
      subtitle={s ? `${s.status} · last activity ${fAgo(s.lastActivityAt)}` : null}
      crumbs={[{ label: 'Courses', href: `/lms/courses${carry}` }, { label: s?.title || 'Course' }]}
      filters={<LmsFilters />}
    >
      <LmsError error={course.error} />
      <Grid container spacing={3}>
        <Grid item xs={12} sm={6} lg={3}>
          <KpiCard label="Enrolled" icon="solar:users-group-rounded-bold-duotone" value={fCount(s?.enrollments)} caption={`${fCount(s?.newEnrollments)} new · ${fCount(s?.activeLearners)} active in the period`} loading={loading} />
        </Grid>
        <Grid item xs={12} sm={6} lg={3}>
          <KpiCard label="Completed" icon="solar:diploma-verified-bold-duotone" value={fPct(s?.completionRate)} progress={s?.completionRate} caption={`${fCount(s?.completions)} learners · median ${fNum(s?.medianDaysToComplete)} days`} loading={loading} />
        </Grid>
        <Grid item xs={12} sm={6} lg={3}>
          <KpiCard label="Average progress" icon="solar:chart-2-bold-duotone" value={fPct(s?.avgProgress)} progress={s?.avgProgress} caption={`Quiz average ${fPct(s?.avgQuizScore)} · pass ${fPct(s?.quizPassRate)}`} loading={loading} />
        </Grid>
        <Grid item xs={12} sm={6} lg={3}>
          <KpiCard label="At risk" icon="solar:danger-triangle-bold-duotone" value={fCount(c?.atRiskLearners)} tone={c?.atRiskLearners ? 'warning' : 'good'} caption="Inactive, not started or failing quizzes" loading={loading} />
        </Grid>

        <Grid item xs={12} lg={7}>
          <Panel
            title="Lesson funnel"
            subheader={worst?.dropOffFromPrevious ? `Biggest drop: ${fCount(worst.dropOffFromPrevious)} learners stop before “${worst.title}”.` : 'Learners who started and completed each lesson, in course order.'}
            loading={loading}
            empty={!lessons.length}
            emptyText="This course has no lessons yet."
          >
            <TableContainer sx={{ maxHeight: 460 }}>
              <Table size="small" stickyHeader>
                <TableHead>
                  <TableRow>
                    <TableCell>#</TableCell>
                    <TableCell>Lesson</TableCell>
                    <TableCell align="right">Started</TableCell>
                    <TableCell>Completed</TableCell>
                    <TableCell align="right">Drop-off</TableCell>
                    <TableCell align="right">Video watched</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {lessons.map((l) => (
                    <TableRow key={l.lessonId} sx={worst && worst.lessonId === l.lessonId ? { bgcolor: 'warning.lighter' } : undefined}>
                      <TableCell sx={{ color: 'text.secondary' }}>{l.position}</TableCell>
                      <TableCell>
                        <Typography variant="body2">{l.title}</Typography>
                        <Typography variant="caption" color="text.secondary">
                          {[l.module, l.contentType].filter(Boolean).join(' · ')}
                        </Typography>
                      </TableCell>
                      <TableCell align="right">{fCount(l.started)}</TableCell>
                      <TableCell>
                        <ProgressCell value={l.completionRate} width={110} />
                      </TableCell>
                      <TableCell align="right" sx={{ color: l.dropOffFromPrevious > 0 ? 'warning.dark' : 'text.secondary' }}>
                        {l.dropOffFromPrevious == null ? '—' : fCount(l.dropOffFromPrevious)}
                      </TableCell>
                      <TableCell align="right">{fPct(l.avgVideoWatchPercent)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Panel>
        </Grid>
        <Grid item xs={12} lg={5}>
          <Stack spacing={3}>
            <Panel title="Where learners are" subheader="Enrolments by progress" loading={loading} empty={!dist.some(Boolean)}>
              <BarChart categories={BUCKETS.map((b) => `${b}%`)} series={[{ name: 'Learners', data: dist }]} distributed colors={ordinalSteps(BUCKETS.length)} height={220} />
            </Panel>
            <Panel title="Weekly activity" loading={loading} empty={!weekly.length} emptyText="No activity in this period.">
              <TrendChart
                categories={weekly.map((w) => fWeek(w.weekStart))}
                series={[
                  { name: 'Active learners', data: weekly.map((w) => w.activeLearners) },
                  { name: 'Completions', data: weekly.map((w) => w.completions) },
                ]}
                type="line"
                height={220}
              />
            </Panel>
          </Stack>
        </Grid>

        {quizzes.length > 0 && (
          <Grid item xs={12}>
            <Card>
              <Typography variant="subtitle1" sx={{ px: 2.5, pt: 2.5 }}>
                Quizzes
              </Typography>
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Quiz</TableCell>
                      <TableCell align="right">Learners</TableCell>
                      <TableCell align="right">Attempts</TableCell>
                      <TableCell align="right">Average</TableCell>
                      <TableCell align="right">Pass rate</TableCell>
                      <TableCell align="right">Attempts to pass</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {quizzes.map((q) => (
                      <TableRow key={q.quizId}>
                        <TableCell>{q.title}</TableCell>
                        <TableCell align="right">{fCount(q.learners)}</TableCell>
                        <TableCell align="right">{fCount(q.attempts)}</TableCell>
                        <TableCell align="right">{fPct(q.avgScore)}</TableCell>
                        <TableCell align="right">{fPct(q.passRate)}</TableCell>
                        <TableCell align="right" sx={{ color: q.avgAttemptsToPass > 2 ? 'warning.dark' : undefined }}>
                          {fNum(q.avgAttemptsToPass)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </Card>
          </Grid>
        )}

        <Grid item xs={12}>
          <LmsError error={learners.error} />
          <CursorTable
            title="Learners on this course"
            columns={[
              {
                key: 'name',
                label: 'Learner',
                render: (r) => (
                  <>
                    <Typography variant="subtitle2">{learnerName(r)}</Typography>
                    <Typography variant="caption" color="text.secondary">
                      {r.student ? [r.student.regNumber, r.student.classLevel?.name].filter(Boolean).join(' · ') : r.email}
                    </Typography>
                  </>
                ),
              },
              { key: 'avgProgress', label: 'Progress', render: (r) => <ProgressCell value={r.avgProgress} /> },
              { key: 'avgQuizScore', label: 'Quiz average', align: 'right', render: (r) => fPct(r.avgQuizScore) },
              { key: 'lastActiveAt', label: 'Last active', render: (r) => fAgo(r.lastActiveAt) },
              { key: 'risk', label: 'Status', render: (r) => <RiskTags reasons={r.riskReasons} /> },
            ]}
            rows={learners.data?.data}
            rowKey="learnerId"
            meta={learners.data?.meta}
            loading={learners.isLoading}
            fetching={learners.isFetching}
            pager={pager}
            emptyText="Nobody is enrolled yet."
            onRowClick={(r) => router.push(`/lms/learners/${r.learnerId}${carry}`)}
          />
        </Grid>
      </Grid>
    </LmsPage>
  );
}
