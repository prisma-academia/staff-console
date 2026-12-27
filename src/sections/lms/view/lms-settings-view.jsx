import PropTypes from 'prop-types';
import { useSnackbar } from 'notistack';
import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Chip from '@mui/material/Chip';
import Stack from '@mui/material/Stack';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Switch from '@mui/material/Switch';
import Divider from '@mui/material/Divider';
import TextField from '@mui/material/TextField';
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';
import LoadingButton from '@mui/lab/LoadingButton';
import InputAdornment from '@mui/material/InputAdornment';
import LinearProgress from '@mui/material/LinearProgress';
import FormControlLabel from '@mui/material/FormControlLabel';

import { RouterLink } from 'src/routes/components';

import { LmsApi } from 'src/api';
import { PERMISSIONS } from 'src/permissions/constants';

import Iconify from 'src/components/iconify';

import LmsPage from '../components/lms-page';
import { fDateTime } from '../components/format';

function TestResult({ result }) {
  if (!result) return null;
  if (result.ok === false) return <Alert severity="error">{result.message}</Alert>;
  return (
    <Alert severity={result.missingScopes?.length ? 'warning' : 'success'}>
      Connected to <strong>{result.tenant?.name}</strong>
      {result.academyUrl ? ` (${result.academyUrl})` : ''}
      {result.keyName ? ` with key “${result.keyName}”` : ''}.
      {result.missingScopes?.length ? (
        <Box sx={{ mt: 1 }}>
          The key lacks these scopes, so some features will not work:{' '}
          {result.missingScopes.map((s) => (
            <Chip key={s} label={s} size="small" sx={{ mr: 0.5, mb: 0.5 }} />
          ))}
        </Box>
      ) : (
        ' The key has every scope the integration uses.'
      )}
    </Alert>
  );
}

TestResult.propTypes = { result: PropTypes.object };

/** Switch the module on, store the PrismaLMS key (sealed on the server) and test it. */
export default function LmsSettingsView() {
  const { enqueueSnackbar } = useSnackbar();
  const queryClient = useQueryClient();
  const config = useQuery({ queryKey: ['lms', 'config'], queryFn: LmsApi.getConfig });
  const c = config.data;
  const [secret, setSecret] = useState('');
  const health = useQuery({ queryKey: ['lms', 'webhook'], queryFn: LmsApi.webhookStatus, refetchInterval: 30000 });

  const [form, setForm] = useState(null);
  const [apiKey, setApiKey] = useState('');
  const [show, setShow] = useState(false);
  const [test, setTest] = useState(null);

  useEffect(() => {
    if (!c) return;
    setForm({
      enabled: c.enabled,
      baseUrl: c.baseUrl,
      academyUrl: c.academyUrl || '',
      studentPageEnabled: c.studentPageEnabled,
      redirectPath: c.sso.redirectPath,
      expiresInMinutes: c.sso.expiresInMinutes,
      managedExternally: c.sso.managedExternally,
    });
  }, [c]);

  const refreshAll = () => {
    queryClient.invalidateQueries({ queryKey: ['lms', 'config'] });
    queryClient.invalidateQueries({ queryKey: ['lms', 'status'] });
  };

  const save = useMutation({
    mutationFn: (body) => LmsApi.updateConfig(body),
    onSuccess: (data) => {
      enqueueSnackbar('LMS settings saved', { variant: 'success' });
      setApiKey('');
      setSecret('');
      health.refetch();
      if (data.test) setTest(data.test);
      refreshAll();
    },
  });
  const testIt = useMutation({
    mutationFn: LmsApi.testConnection,
    onSuccess: (data) => {
      setTest(data);
      refreshAll();
    },
    onError: (e) => setTest({ ok: false, message: e.message }),
  });

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));

  const submit = () =>
    save.mutate({
      ...(secret.trim() ? { webhookSecret: secret.trim() } : {}),
      enabled: form.enabled,
      baseUrl: form.baseUrl,
      academyUrl: form.academyUrl,
      studentPageEnabled: form.studentPageEnabled,
      sso: { redirectPath: form.redirectPath, expiresInMinutes: Number(form.expiresInMinutes), managedExternally: form.managedExternally },
      ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {}),
    });

  return (
    <LmsPage title="LMS settings" subtitle="Connect this school's PrismaLMS academy." crumbs={[{ label: 'Settings' }]} permission={PERMISSIONS.CONFIGURE_LMS} settings>
      {config.isLoading || !form ? (
        <LinearProgress />
      ) : (
        <Stack spacing={3} sx={{ maxWidth: 860 }}>
          {config.error && <Alert severity="error">{config.error.message}</Alert>}
          {!c.secretsReady && (
            <Alert severity="warning">
              The server has no <code>SECRETS_KEY</code>, so it cannot store an API key safely. Add a 32-byte <code>SECRETS_KEY</code> to this school&apos;s api deployment, then come back.
            </Alert>
          )}

          <Card sx={{ p: 3 }}>
            <Stack spacing={2.5}>
              <Stack direction="row" alignItems="center" spacing={2}>
                <Box sx={{ flexGrow: 1 }}>
                  <Typography variant="h6">LMS module</Typography>
                  <Typography variant="body2" color="text.secondary">
                    When on, staff see the LMS pages and students get My Learning with one-click sign-in.
                  </Typography>
                </Box>
                <FormControlLabel control={<Switch checked={form.enabled} onChange={set('enabled')} disabled={!c.configured && !apiKey.trim()} />} label={form.enabled ? 'On' : 'Off'} />
              </Stack>
              <Divider />
              <TextField
                label="PrismaLMS API key"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                type={show ? 'text' : 'password'}
                autoComplete="off"
                placeholder={c.apiKeyMasked || 'plms_live_…'}
                helperText={
                  c.configured
                    ? `Saved as ${c.apiKeyMasked}. Paste a new key only to replace it. The key is encrypted and never shown again.`
                    : 'Create a Developer API key in PrismaLMS (Settings → Developer) with the scopes listed below.'
                }
                InputProps={{
                  endAdornment: (
                    <InputAdornment position="end">
                      <IconButton onClick={() => setShow((v) => !v)} edge="end">
                        <Iconify icon={show ? 'eva:eye-off-fill' : 'eva:eye-fill'} />
                      </IconButton>
                    </InputAdornment>
                  ),
                }}
              />
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                <TextField fullWidth label="API address" value={form.baseUrl} onChange={set('baseUrl')} helperText="Usually https://prismalms.com/api/v1" />
                <TextField fullWidth label="Academy site" value={form.academyUrl} onChange={set('academyUrl')} helperText="Filled in by Test connection, e.g. https://abnacnm.prismalms.com" />
              </Stack>
            </Stack>
          </Card>

          <Card sx={{ p: 3 }}>
            <Typography variant="h6" sx={{ mb: 0.5 }}>
              Students
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              The portal button signs a student straight into the academy. Their LMS account is created on the first click.
            </Typography>
            <Stack spacing={2}>
              <FormControlLabel control={<Switch checked={form.studentPageEnabled} onChange={set('studentPageEnabled')} />} label="Show My Learning and the Open LMS button in the student portal" />
              <FormControlLabel
                control={<Switch checked={form.managedExternally} onChange={set('managedExternally')} />}
                label="Names, email and phone are managed here (read-only for students in the academy)"
              />
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                <TextField fullWidth label="Landing page after sign-in" value={form.redirectPath} onChange={set('redirectPath')} helperText="A path on the academy site, e.g. /dashboard" />
                <TextField
                  type="number"
                  label="Sign-in link lifetime (minutes)"
                  value={form.expiresInMinutes}
                  onChange={set('expiresInMinutes')}
                  inputProps={{ min: 1, max: 60 }}
                  sx={{ minWidth: 240 }}
                  helperText="1 to 60. Links are single use."
                />
              </Stack>
            </Stack>
          </Card>

          <Stack spacing={2}>
            <Typography variant="h6">Signed webhooks</Typography>
            <TextField label="Callback URL" value={c.webhookUrl || ''} InputProps={{ readOnly: true }}
              onFocus={(e) => e.target.select()} helperText="Register this address in PrismaLMS under Developers, then paste the signing secret below." />
            <Button onClick={async () => {
              try {
                await navigator.clipboard.writeText(c.webhookUrl);
                enqueueSnackbar('Callback URL copied');
              } catch { enqueueSnackbar('Select the callback address and copy it manually.'); }
            }}>Copy callback URL</Button>
            <TextField type="password" autoComplete="new-password" label={c.webhookConfigured ? 'Replace signing secret' : 'Signing secret'}
              value={secret} placeholder={c.webhookConfigured ? '********' : 'whsec_...'} onChange={e => setSecret(e.target.value)} />
            <Alert severity={health.error || health.data?.failed ? 'warning' : 'info'}>
              {health.error ? health.error.message : health.data?.last ? 'Last delivery (' + health.data.type + ') ' + new Date(health.data.last).toLocaleString() : 'No successful delivery recorded.'}
              {health.data?.failed ? ' Failed deliveries awaiting retry: ' + health.data.failed : ''}
            </Alert>
          </Stack>
          {save.error && <Alert severity="error">{save.error.message}</Alert>}
          <Stack direction="row" spacing={2} justifyContent="flex-end">
            <LoadingButton variant="outlined" loading={testIt.isPending} disabled={!c.configured} onClick={() => testIt.mutate()} startIcon={<Iconify icon="solar:plug-circle-bold" />}>
              Test connection
            </LoadingButton>
            <LoadingButton variant="contained" loading={save.isPending} onClick={submit} startIcon={<Iconify icon="solar:diskette-bold" />}>
              Save
            </LoadingButton>
          </Stack>
          <TestResult result={test} />

          <Card sx={{ p: 3 }}>
            <Typography variant="subtitle1" sx={{ mb: 1 }}>
              Connection
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {c.tenant ? `Academy: ${c.tenant.name} (${c.tenant.slug}). ` : 'Not tested yet. '}
              {c.lastTestedAt ? `Last tested ${fDateTime(c.lastTestedAt)}.` : ''}
              {c.rateLimitPerMin ? ` Rate limit ${c.rateLimitPerMin} requests a minute.` : ''}
            </Typography>
            {c.lastError && (
              <Alert severity="error" sx={{ mt: 1.5 }}>
                {c.lastError}
              </Alert>
            )}
            <Typography variant="subtitle2" sx={{ mt: 2, mb: 1 }}>
              Scopes the key needs
            </Typography>
            <Stack direction="row" flexWrap="wrap" gap={0.75}>
              {c.requiredScopes.map((s) => {
                const missing = c.missingScopes.includes(s);
                const known = Boolean(c.lastTestedAt);
                let color = 'default';
                if (known) color = missing ? 'warning' : 'success';
                return (
                  <Chip
                    key={s}
                    size="small"
                    label={s}
                    color={color}
                    variant={known ? 'filled' : 'outlined'}
                    icon={known ? <Iconify icon={missing ? 'solar:danger-triangle-bold' : 'solar:check-circle-bold'} width={16} /> : undefined}
                  />
                );
              })}
            </Stack>
            <Divider sx={{ my: 2 }} />
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ sm: 'center' }} justifyContent="space-between">
              <Typography variant="body2" color="text.secondary">
                To manage the academy&apos;s profile, global settings, modules and branding from here, the key also needs{' '}
                {(c.academyScopes || []).join(' and ')}
                {c.lastTestedAt && c.missingAcademyScopes?.length ? ' (missing now).' : '.'}
              </Typography>
              <Button component={RouterLink} href="/lms/academy" variant="outlined" size="small" sx={{ flexShrink: 0 }}>
                Academy settings
              </Button>
            </Stack>
          </Card>
        </Stack>
      )}
    </LmsPage>
  );
}
