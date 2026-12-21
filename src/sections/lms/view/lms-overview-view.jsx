import { useQuery } from '@tanstack/react-query';

import Grid from '@mui/material/Grid';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';

import { useRouter } from 'src/routes/hooks';
import { RouterLink } from 'src/routes/components';

import { LmsApi } from 'src/api';

import Iconify from 'src/components/iconify';

import Panel from 'src/sections/dashboard/components/panel';
import KpiCard, { MiniStat } from 'src/sections/dashboard/components/kpi-card';
import { BarChart, TrendChart } from 'src/sections/dashboard/components/charts';

import LmsFilters from '../components/lms-filters';
import LmsPage, { LmsError } from '../components/lms-page';
import { fPct, fWeek, fDate, fCount } from '../components/format';
import { LMS_STALE, freshParam, useLmsStatus, useLmsFilters } from '../hooks';

/** Level 0: the academy at a glance, with every figure a way into the detail. */
export default function LmsOverviewView() {
  const router = useRouter();
  const status = useLmsStatus();
  const { query, carry } = useLmsFilters();
  const enabled = Boolean(status.data?.enabled);

  const overview = useQuery({
    queryKey: ['lms', 'overview', query],
    queryFn: () => LmsApi.overview({ ...query, ...freshParam() }),
    enabled,
    staleTime: LMS_STALE,
  });
  const atRisk = useQuery({
    queryKey: ['lms', 'learners', 'atRiskCount', query],
    queryFn: () => LmsApi.learners({ ...query, at_risk: true, limit: 100, ...freshParam() }),
    enabled,
    staleTime: LMS_STALE,
  });
  const topCourses = useQuery({
    queryKey: ['lms', 'courses', 'top', query],
    queryFn: () => LmsApi.courses({ ...query, sort: 'enrollments', order: 'desc', limit: 8, ...freshParam() }),
    enabled,
    staleTime: LMS_STALE,
  });

  const o = overview.data;
  const loading = overview.isLoading;
  const weekly = o?.weekly || [];
  const riskCount = atRisk.data?.data?.length ?? 0;
  const riskMore = Boolean(atRisk.data?.meta?.hasMore);
  const courses = topCourses.data?.data || [];

  return (
    <LmsPage
      title="Learning overview"
      subtitle={
        status.data?.tenant?.name
          ? `${status.data.tenant.name}${o?.period ? ` · ${fDate(o.period.from)} – ${fDate(o.period.to)}` : ''}`
          : 'PrismaLMS'
      }
      filters={<LmsFilters />}
      actions={
        status.data?.academyUrl ? (
          <Button
            variant="outlined"
            color="inherit"
            href={status.data.academyUrl}
            target="_blank"
            rel="noopener"
            endIcon={<Iconify icon="eva:external-link-fill" />}
          >
            Open academy
          </Button>
        ) : null
      }
    >
      <LmsError error={overview.error} />
      <Grid container spacing={3}>
        <Grid item xs={12} sm={6} lg={3}>
          <KpiCard
            label="Learners"
            icon="solar:users-group-rounded-bold-duotone"
            value={fCount(o?.learners?.total)}
            caption={`${fCount(o?.learners?.activeInPeriod)} active in the period`}
            progress={o?.learners?.total ? (o.learners.activeInPeriod / o.learners.total) * 100 : null}
            loading={loading}
            onClick={() => router.push(`/lms/learners${carry}`)}
          />
        </Grid>
        <Grid item xs={12} sm={6} lg={3}>
          <KpiCard
            label="Course completion"
            icon="solar:diploma-verified-bold-duotone"
            value={fPct(o?.enrollments?.completionRate)}
            caption={`${fCount(o?.enrollments?.completed)} of ${fCount(o?.enrollments?.total)} enrolments`}
            progress={o?.enrollments?.completionRate}
            loading={loading}
            onClick={() => router.push(`/lms/courses${carry}`)}
          />
        </Grid>
        <Grid item xs={12} sm={6} lg={3}>
          <KpiCard
            label="Average progress"
            icon="solar:chart-2-bold-duotone"
            value={fPct(o?.enrollments?.avgProgress)}
            caption={`${fCount(o?.enrollments?.newInPeriod)} new enrolments in the period`}
            progress={o?.enrollments?.avgProgress}
            loading={loading}
            onClick={() => router.push(`/lms/courses${carry}`)}
          />
        </Grid>
        <Grid item xs={12} sm={6} lg={3}>
          <KpiCard
            label="Learners at risk"
            icon="solar:danger-triangle-bold-duotone"
            value={atRisk.isLoading ? '…' : `${fCount(riskCount)}${riskMore ? '+' : ''}`}
            caption="Inactive, not started or failing quizzes"
            tone={riskCount ? 'warning' : 'good'}
            loading={atRisk.isLoading}
            onClick={() => router.push(`/lms/learners${carry}${carry ? '&' : '?'}risk=1`)}
          />
        </Grid>

        <Grid item xs={12} lg={8}>
          <Panel
            title="Weekly activity"
            subheader="Active learners, new enrolments and completions per week (weeks start Monday)"
            loading={loading}
            empty={!weekly.length}
            emptyText="No activity in this period."
          >
            <TrendChart
              categories={weekly.map((w) => fWeek(w.weekStart))}
              series={[
                { name: 'Active learners', data: weekly.map((w) => w.activeLearners) },
                { name: 'Enrolments', data: weekly.map((w) => w.enrollments) },
                { name: 'Completions', data: weekly.map((w) => w.completions) },
              ]}
              type="line"
            />
          </Panel>
        </Grid>
        <Grid item xs={12} lg={4}>
          <Panel title="Assessments and certificates" subheader="In the period" loading={loading}>
            <Stack spacing={2.5}>
              <MiniStat
                label="Quiz pass rate"
                value={fPct(o?.quizzes?.passRate)}
                caption={`${fCount(o?.quizzes?.attemptsInPeriod)} attempts · average ${fPct(o?.quizzes?.avgScore)}`}
              />
              <MiniStat
                label="Exam pass rate"
                value={fPct(o?.exams?.passRate)}
                caption={`${fCount(o?.exams?.gradedAttemptsInPeriod)} graded · average ${fPct(o?.exams?.avgScore)}`}
              />
              <MiniStat label="Certificates issued" value={fCount(o?.certificates?.issuedInPeriod)} />
              <MiniStat
                label="Courses"
                value={fCount(o?.courses?.published)}
                caption={`published · ${fCount(o?.courses?.withEnrollments)} with learners`}
              />
            </Stack>
          </Panel>
        </Grid>

        <Grid item xs={12}>
          <Panel
            title="Busiest courses"
            subheader="Enrolments and completions. Open a course for its lesson funnel."
            loading={topCourses.isLoading}
            empty={!courses.length}
            emptyText="No course has learners yet."
            action={
              <Button component={RouterLink} href={`/lms/courses${carry}`} size="small" endIcon={<Iconify icon="eva:arrow-ios-forward-fill" />}>
                All courses
              </Button>
            }
          >
            <BarChart
              horizontal
              categories={courses.map((c) => c.title)}
              series={[
                { name: 'Enrolments', data: courses.map((c) => c.enrollments) },
                { name: 'Completions', data: courses.map((c) => c.completions) },
              ]}
              height={Math.max(220, courses.length * 44)}
            />
            <Typography variant="caption" color="text.secondary">
              Learners count as active after any lesson, video, quiz, assignment, exam or sign-in in the period.
            </Typography>
          </Panel>
        </Grid>
      </Grid>
    </LmsPage>
  );
}
