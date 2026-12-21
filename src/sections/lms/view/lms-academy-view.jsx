import PropTypes from 'prop-types';
import { useSnackbar } from 'notistack';
import { useRef, useMemo, useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Grid from '@mui/material/Grid';
import Stack from '@mui/material/Stack';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Switch from '@mui/material/Switch';
import Checkbox from '@mui/material/Checkbox';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import LoadingButton from '@mui/lab/LoadingButton';
import LinearProgress from '@mui/material/LinearProgress';
import FormControlLabel from '@mui/material/FormControlLabel';

import { LmsApi } from 'src/api';
import { PERMISSIONS } from 'src/permissions/constants';

import Iconify from 'src/components/iconify';

import LmsPage from '../components/lms-page';

// From the PrismaLMS spec (PATCH /settings).
const THEMES = ['modern-minimal', 'clean-slate', 'supabase', 'ocean-breeze', 'nature', 'claude', 'vintage-paper', 'amber-minimal', 'midnight-bloom', 'neo-brutalism'];
const MODULES = [
  ['users', 'Learners'],
  ['clients', 'Clients'],
  ['groups', 'Groups'],
  ['courses', 'Courses'],
  ['programmes', 'Programmes'],
  ['enrollments', 'Enrolments'],
  ['assignments', 'Assignments'],
  ['quizzes', 'Quizzes'],
  ['certificates', 'Certificates'],
  ['events', 'Events'],
  ['messages', 'Messages'],
  ['library', 'Library'],
  ['roles', 'Roles'],
  ['templates', 'Templates'],
  ['activity', 'Activity log'],
  ['billing', 'Billing'],
  ['fees', 'Fees'],
  ['site', 'Website'],
];

const PROFILE_FIELDS = [
  ['name', 'Academy name'],
  ['companyEmail', 'Contact email'],
  ['companyPhone', 'Contact phone'],
  ['website', 'Website'],
  ['addressLine1', 'Address line 1'],
  ['addressLine2', 'Address line 2'],
  ['city', 'City'],
  ['region', 'State / region'],
  ['postalCode', 'Postal code'],
  ['country', 'Country (2 letters)'],
];
const GLOBAL_FIELDS = [
  ['tagline', 'Tagline'],
  ['timezone', 'Time zone', 'e.g. Africa/Lagos'],
  ['locale', 'Language', 'e.g. en'],
  ['currency', 'Currency', 'e.g. NGN'],
  ['metaTitle', 'Search title (SEO)'],
  ['metaDescription', 'Search description (SEO)'],
  ['emailInstruction', 'Email footer note'],
];

/** The form as PrismaLMS returns it. Fields it doesn't return start empty. */
function fromAcademy(a) {
  return {
    name: a.name || '',
    companyEmail: a.contact?.email || '',
    companyPhone: a.contact?.phone || '',
    website: a.contact?.website || '',
    addressLine1: '',
    addressLine2: '',
    city: '',
    region: '',
    postalCode: '',
    country: a.contact?.country || '',
    tagline: a.tagline || '',
    timezone: a.timezone || '',
    locale: a.locale || '',
    currency: a.currency || '',
    metaTitle: a.seo?.metaTitle || '',
    metaDescription: a.seo?.metaDescription || '',
    emailInstruction: '',
    primaryColor: a.branding?.primaryColor || '#0f172a',
    themePreset: a.branding?.themePreset || 'modern-minimal',
    themePrimaryOverride: Boolean(a.branding?.themePrimaryOverride),
    enabledModules: a.enabledModules || [],
    tutorEnabled: true,
    tutorDailyLimit: '',
  };
}

const SETTINGS_KEYS = ['tagline', 'timezone', 'locale', 'currency', 'metaTitle', 'metaDescription', 'emailInstruction', 'primaryColor', 'themePreset', 'themePrimaryOverride'];

/** Only what changed goes to PrismaLMS. */
function diff(initial, form, touched) {
  const body = {};
  const settings = {};
  PROFILE_FIELDS.forEach(([k]) => {
    if (form[k] !== initial[k]) body[k] = form[k].trim();
  });
  SETTINGS_KEYS.forEach((k) => {
    if (form[k] !== initial[k]) settings[k] = typeof form[k] === 'string' ? form[k].trim() : form[k];
  });
  if ([...form.enabledModules].sort().join() !== [...initial.enabledModules].sort().join()) settings.enabledModules = form.enabledModules;
  if (touched.tutor) {
    settings.lessonTutor = { enabled: form.tutorEnabled };
    if (form.tutorDailyLimit !== '') settings.lessonTutor.dailyLimit = Number(form.tutorDailyLimit);
  }
  if (Object.keys(settings).length) body.settings = settings;
  return body;
}

function Section({ title, subtitle, children }) {
  return (
    <Card sx={{ p: 3 }}>
      <Typography variant="h6">{title}</Typography>
      {subtitle ? (
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          {subtitle}
        </Typography>
      ) : (
        <Box sx={{ mb: 2 }} />
      )}
      {children}
    </Card>
  );
}

Section.propTypes = { title: PropTypes.string, subtitle: PropTypes.node, children: PropTypes.node };

function ImageSlot({ label, url, kind, onDone, extra }) {
  const { enqueueSnackbar } = useSnackbar();
  const input = useRef(null);
  const upload = useMutation({
    mutationFn: (file) => LmsApi.uploadAcademyImage(kind, file),
    onSuccess: (data) => {
      enqueueSnackbar(`${label} updated`, { variant: 'success' });
      onDone(data);
    },
    onError: (e) => enqueueSnackbar(e.message, { variant: 'error' }),
  });
  return (
    <Stack direction="row" spacing={2} alignItems="center">
      <Box
        sx={{
          width: 72,
          height: 72,
          borderRadius: 1.5,
          border: (t) => `1px dashed ${t.palette.divider}`,
          display: 'grid',
          placeItems: 'center',
          overflow: 'hidden',
          flexShrink: 0,
          bgcolor: 'background.neutral',
        }}
      >
        {url ? <Box component="img" src={url} alt={label} sx={{ maxWidth: '100%', maxHeight: '100%' }} /> : <Iconify icon="solar:gallery-bold-duotone" width={28} />}
      </Box>
      <Stack spacing={1}>
        <Typography variant="subtitle2">{label}</Typography>
        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
          <input
            ref={input}
            type="file"
            hidden
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) upload.mutate(file);
            }}
          />
          <LoadingButton size="small" variant="outlined" loading={upload.isPending} onClick={() => input.current?.click()} startIcon={<Iconify icon="solar:upload-bold" />}>
            Upload
          </LoadingButton>
          {extra}
        </Stack>
        <Typography variant="caption" color="text.secondary">
          PNG, JPEG or WebP, up to 5 MB. SVG is not accepted.
        </Typography>
      </Stack>
    </Stack>
  );
}

ImageSlot.propTypes = { label: PropTypes.string, url: PropTypes.string, kind: PropTypes.string, onDone: PropTypes.func, extra: PropTypes.node };

/** The school's academy in PrismaLMS: profile, global settings, modules, lesson tutor and branding. */
export default function LmsAcademyView() {
  const { enqueueSnackbar } = useSnackbar();
  const queryClient = useQueryClient();
  const academy = useQuery({ queryKey: ['lms', 'academy'], queryFn: LmsApi.academy, retry: false });
  const a = academy.data;
  const initial = useMemo(() => (a ? fromAcademy(a) : null), [a]);
  const [form, setForm] = useState(null);
  const [touched, setTouched] = useState({});

  useEffect(() => {
    if (initial) {
      setForm(initial);
      setTouched({});
    }
  }, [initial]);

  const setAcademy = (data) => queryClient.setQueryData(['lms', 'academy'], data);
  const body = form && initial ? diff(initial, form, touched) : {};
  const dirty = Object.keys(body).length > 0;

  const save = useMutation({
    mutationFn: () => LmsApi.updateAcademy(body),
    onSuccess: (data) => {
      enqueueSnackbar('Academy settings saved in PrismaLMS', { variant: 'success' });
      setAcademy(data);
      queryClient.invalidateQueries({ queryKey: ['lms', 'status'] });
      queryClient.invalidateQueries({ queryKey: ['lms', 'config'] });
    },
    onError: (e) => enqueueSnackbar(e.message, { variant: 'error' }),
  });
  const schoolLogo = useMutation({
    mutationFn: LmsApi.useSchoolLogo,
    onSuccess: (data) => {
      enqueueSnackbar('The school logo is now the academy logo', { variant: 'success' });
      setAcademy(data);
    },
    onError: (e) => enqueueSnackbar(e.message, { variant: 'error' }),
  });
  const dropFavicon = useMutation({
    mutationFn: LmsApi.removeFavicon,
    onSuccess: (data) => {
      enqueueSnackbar('Favicon removed: the icon made from the logo is used', { variant: 'success' });
      setAcademy(data);
    },
    onError: (e) => enqueueSnackbar(e.message, { variant: 'error' }),
  });

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const field = ([k, label, helper]) => (
    <Grid item xs={12} sm={6} key={k}>
      <TextField fullWidth size="small" label={label} value={form[k]} onChange={set(k)} helperText={helper} />
    </Grid>
  );
  const toggleModule = (m) =>
    setForm((f) => ({ ...f, enabledModules: f.enabledModules.includes(m) ? f.enabledModules.filter((x) => x !== m) : [...f.enabledModules, m] }));

  const actions = (
    <Stack direction="row" spacing={1}>
      {a?.url ? (
        <Button variant="outlined" href={a.url} target="_blank" rel="noopener" endIcon={<Iconify icon="solar:arrow-right-up-linear" />}>
          Open academy
        </Button>
      ) : null}
      <LoadingButton variant="contained" disabled={!dirty} loading={save.isPending} onClick={() => save.mutate()}>
        Save changes
      </LoadingButton>
    </Stack>
  );

  let content;
  if (academy.isPending) content = <LinearProgress />;
  else if (academy.isError) {
    content = (
      <Alert severity="warning">
        {academy.error.message} The key needs the <strong>settings:read</strong> and <strong>settings:write</strong> scopes to manage the academy from here.
      </Alert>
    );
  } else if (form) {
    content = (
      <Stack spacing={3}>
        <Section title="Academy profile" subtitle="How the academy names and presents this school.">
          <Grid container spacing={2}>
            {PROFILE_FIELDS.map(field)}
          </Grid>
          {a.contact?.address ? (
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1.5 }}>
              Address on file: {a.contact.address}. The address fields only change what you type in them.
            </Typography>
          ) : null}
        </Section>

        <Section title="Global settings" subtitle="Academy-wide language, time zone, currency, search text and email footer.">
          <Grid container spacing={2}>
            {GLOBAL_FIELDS.map(field)}
          </Grid>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1.5 }}>
            PrismaLMS does not send back the email footer note, so it starts empty. Leave it empty to keep the current one.
          </Typography>
        </Section>

        <Section title="Branding" subtitle="Colours and images learners see in the academy.">
          <Stack spacing={3}>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }}>
              <TextField
                size="small"
                type="color"
                label="Primary colour"
                value={form.primaryColor}
                onChange={set('primaryColor')}
                sx={{ width: 140 }}
              />
              <TextField select size="small" label="Theme" value={form.themePreset} onChange={set('themePreset')} sx={{ minWidth: 200 }}>
                {THEMES.map((t) => (
                  <MenuItem key={t} value={t}>
                    {t.replace(/-/g, ' ')}
                  </MenuItem>
                ))}
              </TextField>
              <FormControlLabel
                control={<Switch checked={form.themePrimaryOverride} onChange={(e) => setForm((f) => ({ ...f, themePrimaryOverride: e.target.checked }))} />}
                label="Use the primary colour over the theme's"
              />
            </Stack>
            <ImageSlot
              label="Logo"
              kind="logo"
              url={a.branding?.logoUrl}
              onDone={setAcademy}
              extra={
                <LoadingButton size="small" loading={schoolLogo.isPending} onClick={() => schoolLogo.mutate()}>
                  Use the school logo
                </LoadingButton>
              }
            />
            <ImageSlot
              label="Favicon"
              kind="favicon"
              url={a.branding?.faviconUrl}
              onDone={setAcademy}
              extra={
                a.branding?.faviconUrl ? (
                  <LoadingButton size="small" color="error" loading={dropFavicon.isPending} onClick={() => dropFavicon.mutate()}>
                    Remove
                  </LoadingButton>
                ) : null
              }
            />
            <Typography variant="caption" color="text.secondary">
              A new logo also makes the favicon, app icon and share image, unless a favicon is uploaded here.
            </Typography>
          </Stack>
        </Section>

        <Section title="Modules" subtitle="Features switched on in the academy. Saving replaces the whole list.">
          <Grid container>
            {MODULES.map(([m, label]) => (
              <Grid item xs={6} sm={4} md={3} key={m}>
                <FormControlLabel control={<Checkbox checked={form.enabledModules.includes(m)} onChange={() => toggleModule(m)} />} label={label} />
              </Grid>
            ))}
          </Grid>
        </Section>

        <Section
          title="Lesson tutor"
          subtitle="The AI tutor inside lessons. PrismaLMS doesn't report its current setting, so it is only changed when you edit it here."
        >
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }}>
            <FormControlLabel
              control={
                <Switch
                  checked={form.tutorEnabled}
                  onChange={(e) => {
                    setForm((f) => ({ ...f, tutorEnabled: e.target.checked }));
                    setTouched((t) => ({ ...t, tutor: true }));
                  }}
                />
              }
              label="Tutor on"
            />
            <TextField
              size="small"
              type="number"
              label="Questions per learner per day"
              value={form.tutorDailyLimit}
              inputProps={{ min: 1, max: 500 }}
              onChange={(e) => {
                setForm((f) => ({ ...f, tutorDailyLimit: e.target.value }));
                setTouched((t) => ({ ...t, tutor: true }));
              }}
              helperText="1 to 500 (PrismaLMS default 30)"
            />
          </Stack>
        </Section>
      </Stack>
    );
  }

  return (
    <LmsPage
      title="Academy settings"
      subtitle={a ? `${a.name} on PrismaLMS` : "This school's academy on PrismaLMS."}
      crumbs={[{ label: 'Academy settings' }]}
      permission={PERMISSIONS.CONFIGURE_LMS}
      settings
      actions={actions}
    >
      {content}
    </LmsPage>
  );
}
