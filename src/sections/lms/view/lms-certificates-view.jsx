import { useState } from 'react';
import { useQuery, useMutation, keepPreviousData } from '@tanstack/react-query';

import Card from '@mui/material/Card';
import Stack from '@mui/material/Stack';
import Alert from '@mui/material/Alert';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import LoadingButton from '@mui/lab/LoadingButton';

import { useRouter } from 'src/routes/hooks';

import { LmsApi } from 'src/api';

import { fDate } from '../components/format';
import CursorTable from '../components/cursor-table';
import LmsPage, { LmsError } from '../components/lms-page';
import { LMS_STALE, freshParam, useLmsStatus, useCursorPager } from '../hooks';

/** Issued certificates (newest first) and a serial check. */
export default function LmsCertificatesView() {
  const router = useRouter();
  const status = useLmsStatus();
  const pager = useCursorPager();
  const [serial, setSerial] = useState('');

  const list = useQuery({
    queryKey: ['lms', 'certificates', pager.cursor],
    queryFn: () => LmsApi.certificates({ order: 'desc', limit: 25, cursor: pager.cursor, ...freshParam() }),
    enabled: Boolean(status.data?.enabled),
    staleTime: LMS_STALE,
    placeholderData: keepPreviousData,
  });
  const verify = useMutation({ mutationFn: () => LmsApi.verifyCertificate(serial.trim()) });
  const v = verify.data;

  return (
    <LmsPage title="Certificates" subtitle="Certificates PrismaLMS has issued to learners." crumbs={[{ label: 'Certificates' }]}>
      <Card sx={{ p: 2.5, mb: 3 }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'flex-start' }}>
          <TextField size="small" label="Verify a serial" value={serial} onChange={(e) => setSerial(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && serial.trim() && verify.mutate()} sx={{ minWidth: 280 }} />
          <LoadingButton variant="outlined" loading={verify.isPending} disabled={!serial.trim()} onClick={() => verify.mutate()}>
            Verify
          </LoadingButton>
          <Stack sx={{ flexGrow: 1 }}>
            {verify.error && <Alert severity="error">{verify.error.status === 404 ? 'No certificate has this serial.' : verify.error.message}</Alert>}
            {v && (
              <Alert severity={v.valid === false || v.revoked ? 'warning' : 'success'}>
                <Typography variant="body2" component="pre" sx={{ m: 0, whiteSpace: 'pre-wrap', fontFamily: 'inherit' }}>
                  {Object.entries(v)
                    .filter(([, val]) => val !== null && typeof val !== 'object')
                    .map(([k, val]) => `${k}: ${val}`)
                    .join('\n')}
                </Typography>
              </Alert>
            )}
          </Stack>
        </Stack>
      </Card>
      <LmsError error={list.error} />
      <CursorTable
        columns={[
          { key: 'certificateName', label: 'Certificate' },
          {
            key: 'learner',
            label: 'Learner',
            render: (r) => (r.student ? `${r.student.name} · ${r.student.regNumber}` : r.learnerId),
          },
          { key: 'serial', label: 'Serial' },
          { key: 'issuedAt', label: 'Issued', render: (r) => fDate(r.issuedAt) },
        ]}
        rows={list.data?.data}
        meta={list.data?.meta}
        loading={list.isLoading}
        fetching={list.isFetching}
        pager={pager}
        emptyText="No certificates issued yet."
        onRowClick={(r) => router.push(`/lms/learners/${r.learnerId}`)}
      />
    </LmsPage>
  );
}
