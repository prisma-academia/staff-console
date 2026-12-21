import PropTypes from 'prop-types';
import { useQuery } from '@tanstack/react-query';

import Card from '@mui/material/Card';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';

import { LmsApi } from 'src/api';

import { useLmsFilters } from '../hooks';

/** Period (from / to) and cohort (PrismaLMS group). Empty period = the last 30 days. */
export default function LmsFilters({ period = true, cohort = true, children }) {
  const { filters, setFilter } = useLmsFilters();
  const groups = useQuery({
    queryKey: ['lms', 'groups', 'all'],
    queryFn: () => LmsApi.groups({ limit: 100 }),
    enabled: cohort,
    staleTime: 5 * 60 * 1000,
  });
  const anySet = filters.from || filters.to || filters.group;

  return (
    <Card sx={{ p: 2 }}>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }} flexWrap="wrap" useFlexGap>
        {period && (
          <>
            <TextField
              type="date"
              size="small"
              label="From"
              value={filters.from}
              onChange={(e) => setFilter('from', e.target.value)}
              InputLabelProps={{ shrink: true }}
              helperText={!filters.from && !filters.to ? 'Last 30 days' : ' '}
            />
            <TextField
              type="date"
              size="small"
              label="To"
              value={filters.to}
              onChange={(e) => setFilter('to', e.target.value)}
              InputLabelProps={{ shrink: true }}
              helperText=" "
            />
          </>
        )}
        {cohort && (
          <TextField
            select
            size="small"
            label="Cohort (group)"
            value={filters.group}
            onChange={(e) => setFilter('group', e.target.value)}
            sx={{ minWidth: 240 }}
            helperText=" "
          >
            <MenuItem value="">All learners</MenuItem>
            {(groups.data?.data || []).map((g) => (
              <MenuItem key={g.id} value={g.id}>
                {g.name}
                {g.memberCount != null ? ` (${g.memberCount})` : ''}
              </MenuItem>
            ))}
          </TextField>
        )}
        {children}
        {anySet && (
          <Button
            color="inherit"
            onClick={() => {
              setFilter('from', '');
              setFilter('to', '');
              setFilter('group', '');
            }}
            sx={{ mb: 2.5 }}
          >
            Clear
          </Button>
        )}
      </Stack>
    </Card>
  );
}

LmsFilters.propTypes = { period: PropTypes.bool, cohort: PropTypes.bool, children: PropTypes.node };
