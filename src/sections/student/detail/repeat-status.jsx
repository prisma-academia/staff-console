import { useState } from 'react';
import PropTypes from 'prop-types';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import { Alert, Stack, Button, AlertTitle, Typography } from '@mui/material';

import { usePermissions } from 'src/utils/permissions';

import { RepeatApi } from 'src/api';
import { PERMISSIONS } from 'src/permissions/constants';

import { RepeatDialog, UndoRepeatDialog } from 'src/sections/result/repeat-dialogs';

/**
 * Where a student stands against the repeat rule, with the decision to take or undo, and
 * the years they are repeating. `repeats` comes with the academic summary.
 */
export default function RepeatStatus({ student, repeats }) {
  const queryClient = useQueryClient();
  const { check } = usePermissions();
  const canManage = check(PERMISSIONS.MANAGE_REPEAT);
  const [deciding, setDeciding] = useState(false);
  const [undoing, setUndoing] = useState(null);
  const studentId = student?._id;

  const { data: standing } = useQuery({
    queryKey: ['student-repeat', studentId],
    queryFn: () => RepeatApi.getStudent(studentId),
    enabled: Boolean(studentId),
  });

  const refresh = () =>
    ['student-repeat', 'student-academic-summary', 'student', 'students', 'student-enrollments', 'student-fees', 'resit', 'result-builder'].forEach((key) =>
      queryClient.invalidateQueries({ queryKey: [key] })
    );

  const mustRepeat = standing?.status === 'repeat' && !standing.decision;
  const name = [student?.personalInfo?.firstName, student?.personalInfo?.lastName].filter(Boolean).join(' ');

  return (
    <>
      {mustRepeat && (
        <Alert
          severity="error"
          sx={{ mt: 2 }}
          action={
            canManage && (
              <Button color="inherit" size="small" onClick={() => setDeciding(true)}>
                Decide
              </Button>
            )
          }
        >
          <AlertTitle>{standing.label}</AlertTitle>
          Failed {standing.failedCount} courses in {standing.session.name} (limit {standing.threshold}):{' '}
          {standing.failedCourses.map((c) => `${c.code} (${c.reasonLabel})`).join(', ')}. The student can&apos;t move up until
          the repeat is confirmed or waived.
        </Alert>
      )}

      {(repeats || []).map((r) => {
        const confirmed = r.status === 'confirmed';
        return (
          <Alert
            key={r.id}
            severity={confirmed ? 'warning' : 'info'}
            sx={{ mt: 2 }}
            action={
              canManage && (
                <Button color="inherit" size="small" onClick={() => setUndoing({ _id: r.id, status: r.status })}>
                  Undo
                </Button>
              )
            }
          >
            <Stack spacing={0.25}>
              <Typography variant="body2">
                {confirmed
                  ? `Repeating ${r.classLevel?.name || 'the class'} of ${r.session?.name}: joined ${r.toClassLevel?.name} in ${r.toSession?.name}. The old year does not count.`
                  : `Reached the repeat limit in ${r.session?.name}, but may move on.`}
              </Typography>
              <Typography variant="caption">
                Failed: {r.failedCourses.join(', ')}
                {r.note ? ` · ${r.note}` : ''}
              </Typography>
            </Stack>
          </Alert>
        );
      })}

      {standing && (
        <RepeatDialog
          open={deciding}
          students={[{ studentId, regNumber: student.regNumber, name, repeat: standing }]}
          classLevelId={standing.classLevelId}
          sessionId={standing.session._id}
          sessionName={standing.session.name}
          onClose={() => setDeciding(false)}
          onDone={refresh}
        />
      )}
      <UndoRepeatDialog open={Boolean(undoing)} regNumber={student?.regNumber} decision={undoing} onClose={() => setUndoing(null)} onDone={refresh} />
    </>
  );
}

RepeatStatus.propTypes = {
  student: PropTypes.object,
  repeats: PropTypes.array,
};
