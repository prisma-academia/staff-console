import { useSearchParams } from 'react-router-dom';
import { useQuery, keepPreviousData } from '@tanstack/react-query';

import Switch from '@mui/material/Switch';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import FormControlLabel from '@mui/material/FormControlLabel';

import { useRouter } from 'src/routes/hooks';

import { LmsApi } from 'src/api';

import LmsFilters from '../components/lms-filters';
import CursorTable from '../components/cursor-table';
import LmsPage, { LmsError } from '../components/lms-page';
import { RiskTags, ProgressCell } from '../components/risk';
import { fAgo, fPct, fCount, learnerName } from '../components/format';
import { LMS_STALE, freshParam, useLmsStatus, useLmsFilters, useCursorPager } from '../hooks';

const SORTS = [
  ['lastActiveAt', 'Latest activity'],
  ['avgProgress', 'Progress'],
  ['avgQuizScore', 'Quiz average'],
  ['completedCourses', 'Completed courses'],
  ['enrollments', 'Enrolments'],
  ['name', 'Name'],
];

/** Level 1–2: every learner, with our reg number, programme and level beside the LMS figures. */
export default function LmsLearnersView() {
  const router = useRouter();
  const status = useLmsStatus();
  const [params, setParams] = useSearchParams();
  const { query, carry } = useLmsFilters();
  const pager = useCursorPager();
  const risk = params.get('risk') === '1';
  const sort = params.get('sort') || 'lastActiveAt';
  const order = params.get('order') || (sort === 'name' ? 'asc' : 'desc');
  const inactiveDays = params.get('inactive') || '14';

  const set = (key, value) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set(key, value);
        else next.delete(key);
        next.delete('cursors');
        return next;
      },
      { replace: true }
    );

  const learners = useQuery({
    queryKey: ['lms', 'learners', query, risk, sort, order, inactiveDays, pager.cursor],
    queryFn: () =>
      LmsApi.learners({
        ...query,
        at_risk: risk ? true : undefined,
        inactive_days: inactiveDays,
        sort,
        order,
        limit: 25,
        cursor: pager.cursor,
        ...freshParam(),
      }),
    enabled: Boolean(status.data?.enabled),
    staleTime: LMS_STALE,
    placeholderData: keepPreviousData,
  });

  const columns = [
    {
      key: 'name',
      label: 'Learner',
      render: (r) => (
        <>
          <Typography variant="subtitle2">{learnerName(r)}</Typography>
          <Typography variant="caption" color="text.secondary">
            {r.student ? r.student.regNumber : `${r.email} · not linked to a student`}
          </Typography>
        </>
      ),
    },
    {
      key: 'programme',
      label: 'Programme · level',
      render: (r) => (r.student ? [r.student.program?.code || r.student.program?.name, r.student.classLevel?.name].filter(Boolean).join(' · ') : '—'),
    },
    { key: 'enrollments', label: 'Courses', align: 'right', render: (r) => `${fCount(r.completedCourses)} / ${fCount(r.enrollments)}` },
    { key: 'avgProgress', label: 'Progress', render: (r) => <ProgressCell value={r.avgProgress} /> },
    { key: 'lessons', label: 'Lessons (period)', align: 'right', render: (r) => `${fCount(r.lessonsCompletedInPeriod)} of ${fCount(r.lessonsCompleted)}` },
    { key: 'avgQuizScore', label: 'Quiz avg', align: 'right', render: (r) => fPct(r.avgQuizScore) },
    { key: 'certificates', label: 'Certificates', align: 'right', render: (r) => fCount(r.certificates) },
    { key: 'lastActiveAt', label: 'Last active', render: (r) => fAgo(r.lastActiveAt) },
    { key: 'risk', label: 'Status', render: (r) => (r.status === 'SUSPENDED' ? 'Suspended' : <RiskTags reasons={r.riskReasons} />) },
  ];

  return (
    <LmsPage
      title={risk ? 'Learners at risk' : 'Learners'}
      subtitle="At risk: inactive for the chosen days, enrolled over a week without opening a lesson, or failing a quiz twice."
      crumbs={[{ label: 'Learners' }]}
      filters={
        <LmsFilters>
          <FormControlLabel control={<Switch checked={risk} onChange={(e) => set('risk', e.target.checked ? '1' : '')} />} label="Only at risk" sx={{ mb: 2.5 }} />
          <TextField select size="small" label="Inactive after" value={inactiveDays} onChange={(e) => set('inactive', e.target.value)} sx={{ minWidth: 140 }} helperText=" ">
            {['7', '14', '21', '30', '60'].map((d) => (
              <MenuItem key={d} value={d}>
                {d} days
              </MenuItem>
            ))}
          </TextField>
          <TextField select size="small" label="Sort by" value={sort} onChange={(e) => set('sort', e.target.value)} sx={{ minWidth: 170 }} helperText=" ">
            {SORTS.map(([v, l]) => (
              <MenuItem key={v} value={v}>
                {l}
              </MenuItem>
            ))}
          </TextField>
          <TextField select size="small" label="Order" value={order} onChange={(e) => set('order', e.target.value)} sx={{ minWidth: 120 }} helperText=" ">
            <MenuItem value="desc">High → low</MenuItem>
            <MenuItem value="asc">Low → high</MenuItem>
          </TextField>
        </LmsFilters>
      }
    >
      <LmsError error={learners.error} />
      <CursorTable
        columns={columns}
        rows={learners.data?.data}
        rowKey="learnerId"
        meta={learners.data?.meta}
        loading={learners.isLoading}
        fetching={learners.isFetching}
        pager={pager}
        emptyText={risk ? 'No learner is at risk. 🎉' : 'No learners yet. Sync students from Cohorts, or they appear after their first sign-in.'}
        onRowClick={(r) => router.push(`/lms/learners/${r.learnerId}${carry}`)}
      />
    </LmsPage>
  );
}
