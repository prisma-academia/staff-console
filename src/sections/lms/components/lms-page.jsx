import PropTypes from 'prop-types';
import { Helmet } from 'react-helmet-async';
import { useIsFetching } from '@tanstack/react-query';

import Box from '@mui/material/Box';
import Link from '@mui/material/Link';
import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Container from '@mui/material/Container';
import Typography from '@mui/material/Typography';
import Breadcrumbs from '@mui/material/Breadcrumbs';
import LinearProgress from '@mui/material/LinearProgress';

import { RouterLink } from 'src/routes/components';

import { usePermissions } from 'src/utils/permissions';

import config from 'src/config';
import { PERMISSIONS } from 'src/permissions/constants';

import Iconify from 'src/components/iconify';

import { useLmsStatus, useLmsRefresh } from '../hooks';

const VIEW_ANY = [PERMISSIONS.VIEW_LMS, PERMISSIONS.MANAGE_LMS, PERMISSIONS.CONFIGURE_LMS];

/**
 * Frame for every LMS page: title, breadcrumbs, Refresh, and the gates (permission,
 * module switched off). `settings` pages render even when the module is off.
 */
export default function LmsPage({ title, subtitle, crumbs = [], actions, filters, permission, settings = false, children }) {
  const { check, checkAny } = usePermissions();
  const status = useLmsStatus();
  const refresh = useLmsRefresh();
  const fetching = useIsFetching({ queryKey: ['lms'] });

  const allowed = permission ? check(permission) : checkAny(VIEW_ANY);
  const enabled = Boolean(status.data?.enabled);

  let body = children;
  if (!allowed) {
    body = <Alert severity="warning">You do not have permission to open this LMS page.</Alert>;
  } else if (!settings && status.isLoading) {
    body = <LinearProgress />;
  } else if (!settings && !enabled) {
    body = (
      <Alert
        severity="info"
        icon={<Iconify icon="solar:power-bold" />}
        action={
          check(PERMISSIONS.CONFIGURE_LMS) ? (
            <Button component={RouterLink} href="/lms/settings" color="inherit" size="small">
              LMS settings
            </Button>
          ) : null
        }
      >
        The LMS module is switched off for this school.{' '}
        {check(PERMISSIONS.CONFIGURE_LMS) ? 'Add the PrismaLMS API key and switch it on in LMS settings.' : 'Ask an administrator to switch it on.'}
      </Alert>
    );
  }

  return (
    <>
      <Helmet>
        <title>
          {title} | LMS | {config.appName}
        </title>
      </Helmet>
      <Container maxWidth="xl">
        <Breadcrumbs sx={{ mb: 1 }}>
          <Link component={RouterLink} href="/lms" underline="hover" color="inherit">
            LMS
          </Link>
          {crumbs.map((c) =>
            c.href ? (
              <Link key={c.label} component={RouterLink} href={c.href} underline="hover" color="inherit">
                {c.label}
              </Link>
            ) : (
              <Typography key={c.label} color="text.primary" variant="body2">
                {c.label}
              </Typography>
            )
          )}
        </Breadcrumbs>
        <Stack direction={{ xs: 'column', md: 'row' }} alignItems={{ md: 'center' }} spacing={2} sx={{ mb: 3 }}>
          <Box sx={{ flexGrow: 1, minWidth: 0 }}>
            <Typography variant="h4">{title}</Typography>
            {subtitle && (
              <Typography variant="body2" color="text.secondary">
                {subtitle}
              </Typography>
            )}
          </Box>
          <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
            {actions}
            {!settings && enabled && allowed && (
              <Button
                variant="outlined"
                color="inherit"
                onClick={refresh}
                disabled={fetching > 0}
                startIcon={<Iconify icon="solar:refresh-bold" />}
              >
                Refresh
              </Button>
            )}
          </Stack>
        </Stack>
        {!settings && enabled && allowed && filters && <Box sx={{ mb: 3 }}>{filters}</Box>}
        {body}
      </Container>
    </>
  );
}

LmsPage.propTypes = {
  title: PropTypes.node.isRequired,
  subtitle: PropTypes.node,
  crumbs: PropTypes.array,
  actions: PropTypes.node,
  filters: PropTypes.node,
  permission: PropTypes.string,
  settings: PropTypes.bool,
  children: PropTypes.node,
};

/** An LMS request that failed: the PrismaLMS message, inline, never a modal. */
export function LmsError({ error }) {
  if (!error) return null;
  return (
    <Alert severity="error" sx={{ mb: 2 }}>
      {error.message || 'The LMS did not answer.'}
    </Alert>
  );
}

LmsError.propTypes = { error: PropTypes.object };
