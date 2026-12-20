import { useSnackbar } from 'notistack';
import { Helmet } from 'react-helmet-async';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

import { Alert, Stack, Button, Skeleton, Container } from '@mui/material';

import config from 'src/config';
import { GradingSchemeApi } from 'src/api';

import GradingSchemeEditor from 'src/sections/grading-scheme/grading-scheme-editor';

// ----------------------------------------------------------------------

const LIST = '/grading-scheme';

/** /grading-scheme/new and /grading-scheme/:id */
export default function GradingSchemeEditPage() {
  const { id } = useParams();
  const isNew = !id;
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();

  const { data, isLoading, error } = useQuery({
    queryKey: ['grading-scheme', id],
    queryFn: () => GradingSchemeApi.getScheme(id),
    enabled: !isNew,
    // Always the server's copy on opening, then left alone so nothing typed is replaced
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

  const refreshLists = () => {
    queryClient.invalidateQueries({ queryKey: ['grading-schemes'] });
    queryClient.invalidateQueries({ queryKey: ['programs'] });
  };

  const { mutate: duplicate } = useMutation({
    mutationFn: (schemeId) => GradingSchemeApi.duplicateScheme(schemeId),
    onSuccess: (copy) => {
      refreshLists();
      enqueueSnackbar(`Created "${copy.name}"`, { variant: 'success' });
      navigate(`${LIST}/${copy._id}`);
    },
    onError: (err) =>
      enqueueSnackbar(err?.data?.message || err?.message || 'Could not duplicate the scheme', { variant: 'error' }),
  });

  const handleSaved = (saved, created) => {
    refreshLists();
    if (created) navigate(`${LIST}/${saved._id}`, { replace: true });
    else queryClient.setQueryData(['grading-scheme', id], saved);
  };

  const name = isNew ? 'New grading scheme' : data?.name || 'Grading scheme';

  return (
    <>
      <Helmet>
        <title>
          {name} | {config.appName}
        </title>
      </Helmet>

      {!isNew && isLoading && (
        <Container maxWidth="xl">
          <Stack spacing={3} sx={{ pt: 4 }}>
            <Skeleton variant="rounded" width={320} height={40} />
            <Skeleton variant="rounded" height={180} />
            <Skeleton variant="rounded" height={320} />
          </Stack>
        </Container>
      )}
      {error && (
        <Container maxWidth="xl" sx={{ pt: 4 }}>
          <Alert
            severity="error"
            action={
              <Button color="inherit" size="small" onClick={() => navigate(LIST)}>
                All grading schemes
              </Button>
            }
          >
            {error.data?.message || error.message || 'Could not load the grading scheme'}
          </Alert>
        </Container>
      )}
      {(isNew || data) && (
        <GradingSchemeEditor
          key={id || 'new'}
          scheme={isNew ? null : data}
          onBack={() => navigate(LIST)}
          onSaved={handleSaved}
          onDuplicate={duplicate}
        />
      )}
    </>
  );
}
