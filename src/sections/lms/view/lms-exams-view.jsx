import { useState } from 'react';
import PropTypes from 'prop-types';
import { useQuery, keepPreviousData } from '@tanstack/react-query';

import Dialog from '@mui/material/Dialog';
import Typography from '@mui/material/Typography';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';

import { LmsApi } from 'src/api';

import Label from 'src/components/label';
import Iconify from 'src/components/iconify';

import CursorTable from '../components/cursor-table';
import LmsPage, { LmsError } from '../components/lms-page';
import { fPct, fDate, fDateTime } from '../components/format';
import { LMS_STALE, freshParam, useLmsStatus, useCursorPager } from '../hooks';

function Attempts({ exam, onClose }) {
  const [cursor, setCursor] = useState([]);
  const attempts = useQuery({
    queryKey: ['lms', 'examAttempts', exam.id, cursor.at(-1)],
    queryFn: () => LmsApi.examAttempts(exam.id, { limit: 50, cursor: cursor.at(-1) }),
    staleTime: LMS_STALE,
    placeholderData: keepPreviousData,
  });
  const pager = { page: cursor.length + 1, next: (c) => setCursor((s) => [...s, c]), prev: () => setCursor((s) => s.slice(0, -1)) };
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="lg">
      <DialogTitle>{exam.title}: attempts and results</DialogTitle>
      <DialogContent>
        <LmsError error={attempts.error} />
        <CursorTable
          columns={[
            { key: 'fullName', label: 'Candidate', render: (r) => (r.student ? `${r.student.name} · ${r.student.regNumber}` : `${r.fullName} (${r.candidateNo})`) },
            { key: 'attemptNo', label: 'Attempt', align: 'right' },
            { key: 'status', label: 'Status' },
            { key: 'submittedAt', label: 'Submitted', render: (r) => fDateTime(r.submittedAt) },
            { key: 'scorePercent', label: 'Score', align: 'right', render: (r) => fPct(r.scorePercent) },
            { key: 'grade', label: 'Grade', render: (r) => r.grade || '—' },
            {
              key: 'passed',
              label: 'Result',
              render: (r) =>
                r.passed == null ? (
                  r.gradingStatus || 'Pending'
                ) : (
                  <Label color={r.passed ? 'success' : 'error'} startIcon={<Iconify icon={r.passed ? 'solar:check-circle-bold' : 'solar:close-circle-bold'} />}>
                    {r.passed ? 'Passed' : 'Failed'}
                  </Label>
                ),
            },
            { key: 'released', label: 'Released', render: (r) => (r.releasedAt ? fDate(r.releasedAt) : 'Not yet') },
            { key: 'violationCount', label: 'Flags', align: 'right', render: (r) => (r.violationCount ? <Typography color="warning.dark" variant="body2">{r.violationCount}</Typography> : '0') },
          ]}
          rows={attempts.data?.data}
          meta={attempts.data?.meta}
          loading={attempts.isLoading}
          fetching={attempts.isFetching}
          pager={pager}
          emptyText="No attempts yet."
        />
      </DialogContent>
    </Dialog>
  );
}

Attempts.propTypes = { exam: PropTypes.object.isRequired, onClose: PropTypes.func.isRequired };

/** PrismaLMS exams; a row opens its attempts and results. */
export default function LmsExamsView() {
  const status = useLmsStatus();
  const pager = useCursorPager();
  const [exam, setExam] = useState(null);
  const exams = useQuery({
    queryKey: ['lms', 'exams', pager.cursor],
    queryFn: () => LmsApi.exams({ order: 'desc', limit: 25, cursor: pager.cursor, ...freshParam() }),
    enabled: Boolean(status.data?.enabled),
    staleTime: LMS_STALE,
    placeholderData: keepPreviousData,
  });

  return (
    <LmsPage title="Exams" subtitle="Exams in PrismaLMS. Open one for its attempts and results." crumbs={[{ label: 'Exams' }]}>
      <LmsError error={exams.error} />
      <CursorTable
        columns={[
          { key: 'title', label: 'Exam', render: (r) => (r.code ? `${r.title} (${r.code})` : r.title) },
          { key: 'status', label: 'Status' },
          { key: 'kind', label: 'Kind' },
          { key: 'opensAt', label: 'Opens', render: (r) => fDateTime(r.opensAt) },
          { key: 'closesAt', label: 'Closes', render: (r) => fDateTime(r.closesAt) },
          { key: 'durationMin', label: 'Minutes', align: 'right' },
          { key: 'passMark', label: 'Pass mark', align: 'right', render: (r) => fPct(r.passMark) },
        ]}
        rows={exams.data?.data}
        meta={exams.data?.meta}
        loading={exams.isLoading}
        fetching={exams.isFetching}
        pager={pager}
        emptyText="No exams in PrismaLMS."
        onRowClick={setExam}
      />
      {exam && <Attempts exam={exam} onClose={() => setExam(null)} />}
    </LmsPage>
  );
}
