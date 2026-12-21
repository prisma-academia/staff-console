import { useQuery } from '@tanstack/react-query';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Table from '@mui/material/Table';
import Tooltip from '@mui/material/Tooltip';
import TableRow from '@mui/material/TableRow';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import Typography from '@mui/material/Typography';
import TableContainer from '@mui/material/TableContainer';

import { LmsApi } from 'src/api';

import { EmptyState } from 'src/sections/dashboard/components/panel';

import { fCount } from '../components/format';
import LmsFilters from '../components/lms-filters';
import LmsPage, { LmsError } from '../components/lms-page';
import { LMS_STALE, freshParam, useLmsStatus, useLmsFilters } from '../hooks';

/** Share of a cohort that has shown each competency, as a heat table. */
export default function LmsCompetenciesView() {
  const status = useLmsStatus();
  const { filters } = useLmsFilters();
  const map = useQuery({
    queryKey: ['lms', 'competencies', filters.group],
    queryFn: () => LmsApi.competencies({ group_id: filters.group || undefined, ...freshParam() }),
    enabled: Boolean(status.data?.enabled),
    staleTime: LMS_STALE,
  });
  const d = map.data;
  const competencies = d?.competencies || [];
  const groups = d?.groups || [];

  return (
    <LmsPage
      title="Competencies"
      subtitle={`A learner shows a competency by completing a mission lesson tagged with it, or by scoring at least ${d?.examMastery != null ? `${Math.round(d.examMastery * 100)}%` : 'the mastery bar'} on exam items tagged with it.`}
      crumbs={[{ label: 'Competencies' }]}
      filters={<LmsFilters period={false} />}
    >
      <LmsError error={map.error} />
      <Card>
        {!map.isLoading && (!competencies.length || !groups.length) ? (
          <EmptyState text="No competencies yet. Tag mission lessons or exam questions with a competency in PrismaLMS, and map cohorts to groups." height={240} />
        ) : (
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Cohort</TableCell>
                  <TableCell align="right">Learners</TableCell>
                  {competencies.map((c) => (
                    <TableCell key={c} align="center" sx={{ minWidth: 110 }}>
                      {c}
                    </TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {groups.map((g) => (
                  <TableRow key={g.groupId}>
                    <TableCell>
                      <Typography variant="subtitle2">{g.groupName}</Typography>
                    </TableCell>
                    <TableCell align="right">{fCount(g.learners)}</TableCell>
                    {competencies.map((name) => {
                      const c = g.competencies.find((x) => x.competency === name);
                      const share = c ? c.share : 0;
                      return (
                        <TableCell key={name} align="center" sx={{ p: 0.5 }}>
                          <Tooltip
                            title={
                              c
                                ? `${fCount(c.demonstrated)} of ${fCount(g.learners)} · ${fCount(c.byMission)} by mission, ${fCount(c.byExam)} by exam (${fCount(c.examAttempted)} attempted)`
                                : 'Nobody yet'
                            }
                          >
                            <Box
                              sx={{
                                py: 1,
                                borderRadius: 1,
                                fontVariantNumeric: 'tabular-nums',
                                fontWeight: 600,
                                bgcolor: `rgba(42, 120, 214, ${0.08 + share * 0.72})`,
                                color: share > 0.55 ? 'common.white' : 'text.primary',
                              }}
                            >
                              {Math.round(share * 100)}%
                            </Box>
                          </Tooltip>
                        </TableCell>
                      );
                    })}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Card>
    </LmsPage>
  );
}
