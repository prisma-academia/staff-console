import { useSearchParams } from 'react-router-dom';
import { useQuery, keepPreviousData } from '@tanstack/react-query';

import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';

import { useRouter } from 'src/routes/hooks';

import { LmsApi } from 'src/api';

import { ProgressCell } from '../components/risk';
import LmsFilters from '../components/lms-filters';
import CursorTable from '../components/cursor-table';
import LmsPage, { LmsError } from '../components/lms-page';
import { fAgo, fNum, fPct, fCount } from '../components/format';
import { LMS_STALE, freshParam, useLmsStatus, useLmsFilters, useCursorPager } from '../hooks';

const SORTS = [
  ['enrollments', 'Most enrolments'],
  ['completionRate', 'Completion rate'],
  ['avgProgress', 'Average progress'],
  ['activeLearners', 'Active learners'],
  ['lastActivityAt', 'Latest activity'],
  ['title', 'Title'],
];

/** Level 1: every course with its headline figures. A row opens the course. */
export default function LmsCoursesView() {
  const router = useRouter();
  const status = useLmsStatus();
  const [params, setParams] = useSearchParams();
  const { query, carry } = useLmsFilters();
  const pager = useCursorPager();
  const sort = params.get('sort') || 'enrollments';
  const courseStatus = params.get('status') || '';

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

  const courses = useQuery({
    queryKey: ['lms', 'courses', query, sort, courseStatus, pager.cursor],
    queryFn: () =>
      LmsApi.courses({
        ...query,
        sort,
        order: sort === 'title' ? 'asc' : 'desc',
        status: courseStatus || undefined,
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
      key: 'title',
      label: 'Course',
      render: (r) => (
        <>
          <Typography variant="subtitle2">{r.title}</Typography>
          <Typography variant="caption" color="text.secondary">
            {r.status}
          </Typography>
        </>
      ),
    },
    { key: 'enrollments', label: 'Enrolled', align: 'right', render: (r) => fCount(r.enrollments) },
    { key: 'activeLearners', label: 'Active', align: 'right', render: (r) => fCount(r.activeLearners) },
    { key: 'avgProgress', label: 'Avg progress', render: (r) => <ProgressCell value={r.avgProgress} /> },
    { key: 'completionRate', label: 'Completed', align: 'right', render: (r) => `${fPct(r.completionRate)} (${fCount(r.completions)})` },
    { key: 'medianDaysToComplete', label: 'Median days', align: 'right', render: (r) => fNum(r.medianDaysToComplete) },
    { key: 'quizPassRate', label: 'Quiz pass', align: 'right', render: (r) => fPct(r.quizPassRate) },
    { key: 'lastActivityAt', label: 'Last activity', render: (r) => fAgo(r.lastActivityAt) },
  ];

  return (
    <LmsPage
      title="Courses"
      subtitle="Enrolment, progress and completion per course. Open a course to see where learners drop off."
      crumbs={[{ label: 'Courses' }]}
      filters={
        <LmsFilters>
          <TextField select size="small" label="Sort by" value={sort} onChange={(e) => set('sort', e.target.value)} sx={{ minWidth: 180 }} helperText=" ">
            {SORTS.map(([v, l]) => (
              <MenuItem key={v} value={v}>
                {l}
              </MenuItem>
            ))}
          </TextField>
          <TextField select size="small" label="Status" value={courseStatus} onChange={(e) => set('status', e.target.value)} sx={{ minWidth: 150 }} helperText=" ">
            <MenuItem value="">All</MenuItem>
            <MenuItem value="PUBLISHED">Published</MenuItem>
            <MenuItem value="DRAFT">Draft</MenuItem>
            <MenuItem value="ARCHIVED">Archived</MenuItem>
          </TextField>
        </LmsFilters>
      }
    >
      <LmsError error={courses.error} />
      <CursorTable
        columns={columns}
        rows={courses.data?.data}
        rowKey="courseId"
        meta={courses.data?.meta}
        loading={courses.isLoading}
        fetching={courses.isFetching}
        pager={pager}
        emptyText="No courses match."
        onRowClick={(r) => router.push(`/lms/courses/${r.courseId}${carry}`)}
      />
    </LmsPage>
  );
}
