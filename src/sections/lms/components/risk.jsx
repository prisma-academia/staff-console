import PropTypes from 'prop-types';

import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import LinearProgress from '@mui/material/LinearProgress';

import Label from 'src/components/label';
import Iconify from 'src/components/iconify';

// Status is always an icon and a word, never colour alone.
export const RISK = {
  inactive: { icon: 'solar:sleeping-bold', label: 'Inactive', hint: 'No lesson progress or quiz attempt for a while' },
  not_started: { icon: 'solar:play-circle-linear', label: 'Not started', hint: 'Enrolled over 7 days ago and has not opened a lesson' },
  failing_quizzes: { icon: 'solar:danger-triangle-bold', label: 'Failing quizzes', hint: 'Two or more failed attempts at one quiz, no pass' },
};

export function RiskTags({ reasons }) {
  if (!reasons?.length) {
    return (
      <Stack direction="row" alignItems="center" spacing={0.5} sx={{ color: 'success.dark' }}>
        <Iconify icon="solar:check-circle-bold" width={16} />
        <Typography variant="caption" fontWeight={600}>
          On track
        </Typography>
      </Stack>
    );
  }
  return (
    <Stack direction="row" flexWrap="wrap" gap={0.5}>
      {reasons.map((r) => (
        <Label
          key={r}
          color="warning"
          variant="soft"
          startIcon={<Iconify icon={RISK[r]?.icon || 'solar:danger-circle-bold'} />}
          title={RISK[r]?.hint}
        >
          {RISK[r]?.label || r}
        </Label>
      ))}
    </Stack>
  );
}

RiskTags.propTypes = { reasons: PropTypes.array };

/** A progress meter with its figure, for table cells. */
export function ProgressCell({ value, width = 120 }) {
  if (value == null) {
    return (
      <Typography variant="body2" color="text.disabled">
        —
      </Typography>
    );
  }
  return (
    <Stack direction="row" alignItems="center" spacing={1} sx={{ minWidth: width }}>
      <Box sx={{ flexGrow: 1 }}>
        <LinearProgress variant="determinate" value={Math.min(Math.max(value, 0), 100)} sx={{ height: 6, borderRadius: 1 }} />
      </Box>
      <Typography variant="body2" sx={{ fontVariantNumeric: 'tabular-nums', width: 44, textAlign: 'right' }}>
        {Math.round(value)}%
      </Typography>
    </Stack>
  );
}

ProgressCell.propTypes = { value: PropTypes.number, width: PropTypes.number };
