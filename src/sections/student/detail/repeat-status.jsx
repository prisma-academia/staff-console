import { useState } from 'react';
import PropTypes from 'prop-types';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import { Alert, Stack, Button, AlertTitle, Typography } from '@mui/material';

import { usePermissions } from 'src/utils/permissions';

import { RepeatApi } from 'src/api';
import { PERMISSIONS } from 'src/permissions/constants';

import { owedText, timesText } from 'src/sections/result/result-markers';
import { RepeatDialog, UndoRepeatDialog } from 'src/sections/result/repeat-dialogs';

/**
 * Where a student stands against the repeat rule, with the decision to take or undo, and
 * the years they are repeating. `repeats` and `mustRepeat` come with the academic summary.
 */
export default function RepeatStatus({ student, repeats, mustRepeat: atLimit = [] }) {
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
  const owing = standing?.status === 'owing' && !standing.decision;
  // The decision above is about the latest session; an earlier one can still be open
  const earlier = atLimit.filter((m) => m.session.id !== standing?.session?._id);
  const name = [student?.personalInfo?.firstName, student?.personalInfo?.lastName].filter(Boolean).join(' ');

  return (
    <>
      {(mustRepeat || owing) && (
        <Alert
          severity={mustRepeat ? 'error' : 'warning'}
          sx={{ mt: 2 }}
          action={
            canManage && (
              <Button color="inherit" size="small" onClick={() => setDeciding(true)}>
                Decide
              </Button>
            )
          }
        >
          <AlertTitle>{mustRepeat ? standing.label : "Can't move up yet"}</AlertTitle>
          {mustRepeat
            ? `Failed ${standing.failedCount} courses in ${standing.session.name} (limit ${standing.threshold}): ${owedText(standing)}. `
            : `Owes from ${standing.session.name} with no resit left: ${owedText(standing)}. `}
          {mustRepeat && standing.limitReached
            ? `The student already repeated ${timesText(standing.repeatsUsed)} (limit ${standing.maxRepeats}), so can't repeat again. `
            : ''}
          {mustRepeat
            ? "No course can be resat and the student can't move up until this is decided."
            : 'Allow another resit by changing the fail decision, or let the student move on with a reason.'}
        </Alert>
      )}

      {standing !== undefined &&
        earlier.map((m) => (
          <Alert key={m.session.id} severity="error" sx={{ mt: 2 }}>
            <AlertTitle>{m.label}</AlertTitle>
            {`Failed ${m.failedCount} courses in ${m.session.name} (limit ${m.threshold}): ${m.courses.join(', ')}. None can be resat until someone decides on the student from that session's broadsheet, under Results.`}
          </Alert>
        ))}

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
                  : `${r.failedCourses.length < r.threshold ? 'Owed a failed course' : 'Reached the repeat limit'} in ${r.session?.name}, but may move on.`}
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
  mustRepeat: PropTypes.array,
};
