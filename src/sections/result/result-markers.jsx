import PropTypes from 'prop-types';
import { forwardRef } from 'react';

import { Box, Chip, Tooltip } from '@mui/material';

import Iconify from 'src/components/iconify';

// Small markers shared by the broadsheet and the student's academic record: the exam
// outcome of a sitting, the "R" beside a resit score and where a student stands on repeating.

/** The kinds of change a locked result can go through. */
export const CHANGE_KINDS = {
  correction: { label: 'Correction', color: 'info', icon: 'eva:edit-2-outline' },
  resit: { label: 'Resit', color: 'secondary', icon: 'mdi:restore' },
  fail: { label: 'Failed by decision', color: 'error', icon: 'eva:slash-outline' },
  clear_fail: { label: 'Fail withdrawn', color: 'success', icon: 'eva:undo-outline' },
  reopen: { label: 'Reopened', color: 'warning', icon: 'eva:unlock-outline' },
};

/** "Malpractice · no resit" */
export const decisionText = (decision) =>
  decision ? `${decision.label} · ${decision.resitAllowed ? 'resit allowed' : 'no resit'}` : '';

/** "once", "2 times". */
export const timesText = (n) => (n === 1 ? 'once' : `${n} times`);

/** The courses that hold a student back, with why when there is more to it than a low score. */
export const owedText = (repeat) =>
  [
    ...(repeat?.failedCourses || []).map((c) => (c.reason ? `${c.code} (${c.reasonLabel})` : c.code)),
    ...(repeat?.openCourses || []).filter((c) => c.why === 'undecided').map((c) => `${c.code} (resit deadline passed, no decision yet)`),
  ].join(', ');

/** Where a student stands on repeating the class, or null when there is nothing to show. */
export function repeatView(repeat) {
  if (!repeat) return null;
  if (repeat.decision?.status === 'confirmed') {
    const to = [repeat.decision.toClassLevel?.name, repeat.decision.toSession?.name].filter(Boolean).join(', ');
    return { label: 'Repeating', color: 'error', variant: 'filled', tip: `Repeats the class${to ? ` in ${to}` : ''}; this year does not count` };
  }
  if (repeat.decision) {
    return { label: 'May move on', color: 'info', variant: 'outlined', tip: repeat.decision.note || 'Allowed to move on' };
  }
  if (repeat.status === 'repeat') {
    return {
      label: 'Must repeat',
      color: 'error',
      variant: 'outlined',
      tip: `Failed ${repeat.failedCount} courses (limit ${repeat.threshold}), so no resits: ${owedText(repeat)}${
        repeat.limitReached ? `. Already repeated ${timesText(repeat.repeatsUsed)}, so can't repeat again` : ''
      }`,
    };
  }
  if (repeat.status === 'owing') {
    return { label: "Can't move up", color: 'warning', variant: 'outlined', tip: `Owes with no resit left: ${owedText(repeat)}` };
  }
  return null;
}

export function RepeatChip({ repeat, onClick, sx }) {
  const view = repeatView(repeat);
  if (!view) return null;
  return (
    <Tooltip title={view.tip}>
      <Chip size="small" label={view.label} color={view.color} variant={view.variant} onClick={onClick} sx={{ height: 18, ...sx }} />
    </Tooltip>
  );
}

RepeatChip.propTypes = {
  repeat: PropTypes.object,
  onClick: PropTypes.func,
  sx: PropTypes.object,
};

/** MUI palette key per exam outcome status. */
export const OUTCOME_COLORS = { pass: 'success', pass_co: 'warning', fail: 'error' };

/** The lines of an outcome's tooltip: failed count against the rule, failed courses, provisional. */
export function outcomeLines(outcome) {
  if (!outcome) return [];
  const period = outcome.scope === 'session' ? 'session' : 'semester';
  const count = `${outcome.failedCount} of ${outcome.courseCount} course${outcome.courseCount === 1 ? '' : 's'} failed`;
  const lines = [
    outcome.mustRepeat
      ? `${count} here · reached the repeat limit for the session, so no resits`
      : `${count} · ${outcome.threshold} or more fails the ${period}`,
  ];
  if (outcome.failedCourses?.length) lines.push(`Failed: ${outcome.failedCourses.join(', ')}`);
  if (outcome.message) lines.push(`Message to the student: ${outcome.message}`);
  if (outcome.provisional) {
    lines.push('Provisional: not every result counted here is published yet');
  }
  return lines;
}

/** An outcome chip (Passed / Passed with resit / Failed); outlined with a clock while provisional. */
export function OutcomeChip({ outcome, prefix, sx }) {
  if (!outcome) return null;
  const label = `${prefix ? `${prefix}: ` : ''}${outcome.label}`;
  return (
    <Tooltip
      title={
        <Box>
          {outcomeLines(outcome).map((line) => (
            <div key={line}>{line}</div>
          ))}
        </Box>
      }
    >
      <Chip
        size="small"
        label={label}
        color={OUTCOME_COLORS[outcome.status] || 'default'}
        variant={outcome.provisional ? 'outlined' : 'filled'}
        icon={outcome.provisional ? <Iconify icon="eva:clock-outline" width={14} /> : undefined}
        sx={{ height: 22, ...sx }}
      />
    </Tooltip>
  );
}

OutcomeChip.propTypes = {
  outcome: PropTypes.object,
  prefix: PropTypes.string,
  sx: PropTypes.object,
};

/**
 * The "R" beside a resit score. Forwards its ref and props so it can sit inside a
 * MUI Tooltip, or carry a native `title` where the parent already uses one.
 */
export const ResitMarker = forwardRef(({ sx, ...other }, ref) => (
  <Box
    ref={ref}
    component="span"
    aria-label="Resit score"
    {...other}
    sx={{
      display: 'inline-grid',
      placeItems: 'center',
      minWidth: 15,
      height: 15,
      px: 0.25,
      borderRadius: 0.5,
      fontSize: 10,
      fontWeight: 700,
      lineHeight: 1,
      bgcolor: 'secondary.main',
      color: 'secondary.contrastText',
      ...sx,
    }}
  >
    R
  </Box>
));

ResitMarker.propTypes = { sx: PropTypes.object };
