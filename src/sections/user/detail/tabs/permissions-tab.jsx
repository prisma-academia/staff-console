import PropTypes from 'prop-types';

import { Box, Card, Chip, Grid, Alert, Stack, Typography } from '@mui/material';

import PermissionChecklist from '../../permission-checklist';
import { PERMISSION_CATEGORIES } from '../../permissions-config';

/** A user's permissions: what they have, or the checklist to change them. */
export default function PermissionsTab({ formik, editMode, isNew = false }) {
  const selected = formik.values.permission || [];

  if (!editMode) {
    return (
      <Box>
        <Typography variant="h6" sx={{ mb: 3 }}>
          User Permissions
        </Typography>
        <Chip
          label={`${selected.length} permission${selected.length !== 1 ? 's' : ''} assigned`}
          color="primary"
          sx={{ mb: 3 }}
        />
        <Grid container spacing={2}>
          {PERMISSION_CATEGORIES.map((category) => (
            <Grid item xs={12} key={category.label}>
              <Card
                sx={{
                  p: 2,
                  boxShadow: (thm) => thm.shadows[1],
                  borderRadius: 2,
                }}
              >
                <Typography variant="subtitle1" fontWeight={600} sx={{ mb: 1 }}>
                  {category.label}
                </Typography>
                <Stack direction="row" flexWrap="wrap" spacing={1}>
                  {category.permissions
                    .filter((perm) => selected.includes(perm.id))
                    .map((perm) => (
                      <Chip key={perm.id} label={perm.label} size="small" color="primary" />
                    ))}
                  {category.permissions.filter((perm) =>
                    selected.includes(perm.id)
                  ).length === 0 && (
                    <Typography variant="body2" color="text.secondary">
                      No permissions assigned
                    </Typography>
                  )}
                </Stack>
              </Card>
            </Grid>
          ))}
        </Grid>
      </Box>
    );
  }

  return (
    <Box>
      <Typography variant="h6" sx={{ mb: 2 }}>
        Manage Permissions
      </Typography>
      {!isNew && (
        <Alert severity="info" sx={{ mb: 2 }}>
          The person has to sign out and in again before a change here reaches their menu and buttons.
        </Alert>
      )}
      <PermissionChecklist
        value={selected}
        onChange={(next) => formik.setFieldValue('permission', next)}
        maxHeight={600}
      />
    </Box>
  );
}

PermissionsTab.propTypes = {
  formik: PropTypes.object.isRequired,
  editMode: PropTypes.bool.isRequired,
  isNew: PropTypes.bool,
};

