import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';

import { Tab, Tabs, Container } from '@mui/material';

import { usePermissions } from 'src/utils/permissions';

import { ResultApi } from 'src/api';
import { PERMISSIONS } from 'src/permissions/constants';

import { ResultTableView } from './table';
import ResultChangesView from './result-changes-view';

/** The Results page: class broadsheets, and changes to published results waiting for approval. */
export default function ResultsView() {
  const { check, checkAny } = usePermissions();
  const [params, setParams] = useSearchParams();
  const canSeeChanges = checkAny([PERMISSIONS.APPROVE_RESULT_CHANGE, PERMISSIONS.REVISE_RESULT, PERMISSIONS.BUILD_RESULT]);
  const canBuild = check(PERMISSIONS.BUILD_RESULT);
  const view = canSeeChanges && (!canBuild || params.get('view') === 'changes') ? 'changes' : 'broadsheet';

  // The same request as the list's first page
  const { data } = useQuery({
    queryKey: ['result-changes', 'pending', 0, 25],
    queryFn: () => ResultApi.getChanges({ status: 'pending', page: 1, limit: 25 }),
    enabled: canSeeChanges,
  });

  const show = (next) => {
    const query = new URLSearchParams(params);
    if (next === 'changes') query.set('view', 'changes');
    else query.delete('view');
    setParams(query, { replace: true });
  };

  return (
    <>
      {canSeeChanges && (
        <Container maxWidth="xl">
          <Tabs value={view} onChange={(_, next) => show(next)} sx={{ borderBottom: 1, borderColor: 'divider' }}>
            {canBuild && <Tab value="broadsheet" label="Broadsheet" />}
            <Tab value="changes" label={data?.pending ? `Waiting for approval (${data.pending})` : 'Waiting for approval'} />
          </Tabs>
        </Container>
      )}
      {view === 'changes' ? <ResultChangesView /> : <ResultTableView />}
    </>
  );
}
