import * as Yup from 'yup';
import PropTypes from 'prop-types';
import { useSnackbar } from 'notistack';
import { useMemo, useState, useEffect } from 'react';
import { Form, getIn, Formik, FieldArray, useFormikContext } from 'formik';

import LoadingButton from '@mui/lab/LoadingButton';
import {
  Box,
  Card,
  Chip,
  Grid,
  Alert,
  Stack,
  Table,
  Button,
  Dialog,
  Switch,
  Checkbox,
  MenuItem,
  TableRow,
  TableBody,
  TableCell,
  TableHead,
  Container,
  TextField,
  IconButton,
  Typography,
  DialogTitle,
  DialogActions,
  DialogContent,
  TableContainer,
  FormControlLabel,
  DialogContentText,
} from '@mui/material';

import { usePermissions } from 'src/utils/permissions';

import { GradingSchemeApi } from 'src/api';
import { PERMISSIONS } from 'src/permissions/constants';

import Iconify from 'src/components/iconify';

// ----------------------------------------------------------------------

const ASSESSMENT_TYPES = ['Exam', 'CA1', 'CA2', 'CA3'];

const CARD = { p: { xs: 2, md: 3 } };

// Narrow cells, so a remark or class name has room beside the numbers
const TABLE = { minWidth: 600, '& .MuiTableCell-root': { px: 0.75 } };

const BLANK_SCHEME = {
  name: '',
  code: '',
  description: '',
  maxPoint: 4,
  scoreRounding: { mode: 'round', decimals: 0 },
  gpaDecimals: 2,
  gpaRounding: 'round',
  retakePolicy: 'latest',
  bands: [
    { grade: 'A', minScore: 70, maxScore: 100, point: 4, remark: 'Excellent', isPass: true },
    { grade: 'B', minScore: 60, maxScore: 69, point: 3, remark: 'Very Good', isPass: true },
    { grade: 'C', minScore: 50, maxScore: 59, point: 2, remark: 'Good', isPass: true },
    { grade: 'D', minScore: 40, maxScore: 49, point: 1, remark: 'Pass', isPass: true },
    { grade: 'F', minScore: 0, maxScore: 39, point: 0, remark: 'Fail', isPass: false },
  ],
  classes: [
    { name: 'Distinction', minGpa: 3.5, maxGpa: 4, isPass: true },
    { name: 'Upper Credit', minGpa: 3, maxGpa: 3.49, isPass: true },
    { name: 'Lower Credit', minGpa: 2.5, maxGpa: 2.99, isPass: true },
    { name: 'Pass', minGpa: 2, maxGpa: 2.49, isPass: true },
    { name: 'Fail', minGpa: 0, maxGpa: 1.99, isPass: false },
  ],
  assessmentWeights: [],
  isDefault: false,
  isActive: true,
};

const RETAKE_HELP = {
  latest: 'Only the latest attempt of a retaken course counts in the CGPA.',
  best: 'The best attempt of a retaken course counts in the CGPA.',
  all: 'Every attempt, including failed ones, counts in the CGPA.',
};

const num = (value) => (value === '' || value === null || value === undefined ? value : Number(value));

// The exam-outcome rule of a scheme that has none yet (as the API defaults it)
const OUTCOME_DEFAULTS = {
  enabled: false,
  scope: 'semester',
  failThreshold: 3,
  countCarryOvers: true,
  labels: { pass: 'Passed', passCarryOver: 'Passed with resit', fail: 'Failed' },
  failMessage: '',
};

const validThreshold = (value) => Number.isInteger(value) && value >= 1 && value <= 50;

function toOutcomeValues(rule) {
  const source = rule || {};
  const labels = source.labels || {};
  return {
    enabled: Boolean(source.enabled),
    scope: source.scope === 'session' ? 'session' : 'semester',
    failThreshold: source.failThreshold ?? OUTCOME_DEFAULTS.failThreshold,
    countCarryOvers: source.countCarryOvers !== false,
    labels: {
      pass: labels.pass || OUTCOME_DEFAULTS.labels.pass,
      // The old default reads as today's (failed courses are resat, not carried over)
      passCarryOver:
        labels.passCarryOver && labels.passCarryOver !== 'Passed with carry-over'
          ? labels.passCarryOver
          : OUTCOME_DEFAULTS.labels.passCarryOver,
      fail: labels.fail || OUTCOME_DEFAULTS.labels.fail,
    },
    failMessage: source.failMessage || '',
  };
}

function toOutcomePayload(rule) {
  const threshold = num(rule.failThreshold);
  return {
    enabled: Boolean(rule.enabled),
    scope: rule.scope,
    // While the rule is off, an unfinished threshold falls back to the default instead of blocking the save
    failThreshold: rule.enabled || validThreshold(threshold) ? threshold : OUTCOME_DEFAULTS.failThreshold,
    countCarryOvers: Boolean(rule.countCarryOvers),
    labels: {
      pass: String(rule.labels.pass || '').trim(),
      passCarryOver: String(rule.labels.passCarryOver || '').trim(),
      fail: String(rule.labels.fail || '').trim(),
    },
    failMessage: String(rule.failMessage || '').trim(),
  };
}

/** "A student who fails 3 or more courses in a semester is marked Failed; 1–2 failed courses is ..." */
function outcomeExample(rule) {
  const threshold = Number(rule.failThreshold);
  if (rule.failThreshold === '' || !validThreshold(threshold)) {
    return 'Enter how many failed courses fail the exam (1 to 50).';
  }
  const period = rule.scope === 'session' ? 'session' : 'semester';
  const label = (key) => String(rule.labels[key] || '').trim() || OUTCOME_DEFAULTS.labels[key];
  const parts = [
    `A student who fails ${threshold} or more courses in a ${period} is marked ${label('fail')}`,
  ];
  if (threshold === 2) parts.push(`1 failed course is ${label('passCarryOver')}`);
  if (threshold > 2) parts.push(`1–${threshold - 1} failed courses is ${label('passCarryOver')}`);
  parts.push(`no failed course is ${label('pass')}`);
  return `${parts.join('; ')}. A course passed at a resit no longer counts as failed.`;
}

// The repeat rule of a scheme that has none yet (as the API defaults it)
const REPEAT_DEFAULTS = { enabled: false, failThreshold: 3, maxRepeats: '', label: 'Repeat the class', message: '' };

const toRepeatValues = (rule) => ({
  enabled: Boolean(rule?.enabled),
  failThreshold: rule?.failThreshold ?? REPEAT_DEFAULTS.failThreshold,
  maxRepeats: rule?.maxRepeats ?? REPEAT_DEFAULTS.maxRepeats,
  label: rule?.label || REPEAT_DEFAULTS.label,
  message: rule?.message || '',
});

const validMaxRepeats = (value) => Number.isInteger(value) && value >= 1 && value <= 10;

function toRepeatPayload(rule) {
  const threshold = num(rule.failThreshold);
  const maxRepeats = String(rule.maxRepeats ?? '').trim() === '' ? null : Number(rule.maxRepeats);
  return {
    enabled: Boolean(rule.enabled),
    failThreshold: rule.enabled || validThreshold(threshold) ? threshold : REPEAT_DEFAULTS.failThreshold,
    // Empty = no limit
    maxRepeats: rule.enabled || validMaxRepeats(maxRepeats) ? maxRepeats : null,
    label: String(rule.label || '').trim(),
    message: String(rule.message || '').trim(),
  };
}

/** A worked example of the repeat rule with the number typed in. */
function repeatExample(rule) {
  const threshold = Number(rule.failThreshold);
  if (rule.failThreshold === '' || !validThreshold(threshold)) {
    return 'Enter how many failed courses make a student repeat (1 to 50).';
  }
  const scored = threshold + 1;
  const counted = `${threshold} ${threshold === 1 ? 'course is' : 'courses are'}`;
  const max = Number(rule.maxRepeats);
  const limit = validMaxRepeats(max) ? ` A student who has already repeated ${max === 1 ? 'once' : `${max} times`} can't repeat again.` : '';
  return `Example: a student scores below the pass mark in ${scored} courses in a session, across both semesters. They resit first. They pass 1 resit, and a teacher decides the other ${counted} failed, each with a reason. That is ${threshold}, so the student must repeat the class. A low score nobody has decided on never counts.${limit}`;
}

/** Form values -> API payload (numbers as numbers, weights as a list). */
function toPayload(values) {
  return {
    name: values.name.trim(),
    code: values.code.trim().toUpperCase(),
    description: values.description || '',
    maxPoint: num(values.maxPoint),
    scoreRounding: { mode: values.scoreRounding.mode, decimals: num(values.scoreRounding.decimals) },
    gpaDecimals: num(values.gpaDecimals),
    gpaRounding: values.gpaRounding,
    retakePolicy: values.retakePolicy,
    bands: values.bands.map((b) => ({
      grade: String(b.grade || '').trim().toUpperCase(),
      minScore: num(b.minScore),
      maxScore: num(b.maxScore),
      point: num(b.point),
      remark: b.remark || '',
      isPass: Boolean(b.isPass),
    })),
    classes: values.classes.map((c) => ({
      name: String(c.name || '').trim(),
      minGpa: num(c.minGpa),
      maxGpa: num(c.maxGpa),
      isPass: Boolean(c.isPass),
    })),
    assessmentWeights: ASSESSMENT_TYPES
      .map((type) => ({ type, weight: num(values.weights[type]) || 0 }))
      .filter((w) => w.weight > 0),
    examOutcome: toOutcomePayload(values.examOutcome),
    repeatRule: toRepeatPayload(values.repeatRule),
    isDefault: Boolean(values.isDefault),
    isActive: Boolean(values.isActive),
  };
}

function toFormValues(scheme) {
  const source = scheme || BLANK_SCHEME;
  const weights = Object.fromEntries(ASSESSMENT_TYPES.map((type) => [type, '']));
  (source.assessmentWeights || []).forEach((w) => { weights[w.type] = w.weight; });
  return {
    name: source.name || '',
    code: source.code || '',
    description: source.description || '',
    maxPoint: source.maxPoint ?? 4,
    scoreRounding: { mode: source.scoreRounding?.mode || 'round', decimals: source.scoreRounding?.decimals ?? 0 },
    gpaDecimals: source.gpaDecimals ?? 2,
    gpaRounding: source.gpaRounding || 'round',
    retakePolicy: source.retakePolicy || 'latest',
    bands: [...(source.bands || [])].sort((a, b) => b.minScore - a.minScore).map((b) => ({ remark: '', ...b })),
    classes: [...(source.classes || [])].sort((a, b) => b.minGpa - a.minGpa),
    weights,
    // Missing on schemes made before the rule existed
    examOutcome: toOutcomeValues(source.examOutcome),
    repeatRule: toRepeatValues(source.repeatRule),
    isDefault: Boolean(source.isDefault),
    isActive: source.isActive !== false,
  };
}

const validationSchema = Yup.object({
  name: Yup.string().trim().required('Name is required'),
  code: Yup.string().trim().max(40).required('Code is required'),
  maxPoint: Yup.number().typeError('Must be a number').positive('Must be positive').required('Required'),
  bands: Yup.array().of(Yup.object({
    grade: Yup.string().trim().required('Required').max(4, 'Max 4 characters'),
    minScore: Yup.number().typeError('Number').min(0).max(100).required('Required'),
    maxScore: Yup.number().typeError('Number').min(0).max(100).required('Required'),
    point: Yup.number().typeError('Number').min(0).required('Required'),
  })).min(2, 'At least two bands'),
  classes: Yup.array().of(Yup.object({
    name: Yup.string().trim().required('Required'),
    minGpa: Yup.number().typeError('Number').min(0).required('Required'),
    maxGpa: Yup.number().typeError('Number').min(0).required('Required'),
  })).min(1, 'At least one class'),
  examOutcome: Yup.object({
    failThreshold: Yup.mixed().when('enabled', {
      is: true,
      then: () =>
        Yup.number()
          .typeError('Enter a whole number')
          .integer('Enter a whole number')
          .min(1, 'From 1 to 50')
          .max(50, 'From 1 to 50')
          .required('Required'),
    }),
    labels: Yup.object({
      pass: Yup.string().max(40, 'At most 40 characters'),
      passCarryOver: Yup.string().max(40, 'At most 40 characters'),
      fail: Yup.string().max(40, 'At most 40 characters'),
    }),
    failMessage: Yup.string().max(500, 'At most 500 characters'),
  }),
  repeatRule: Yup.object({
    failThreshold: Yup.mixed().when('enabled', {
      is: true,
      then: () =>
        Yup.number()
          .typeError('Enter a whole number')
          .integer('Enter a whole number')
          .min(1, 'From 1 to 50')
          .max(50, 'From 1 to 50')
          .required('Required'),
    }),
    maxRepeats: Yup.mixed().when('enabled', {
      is: true,
      then: () =>
        Yup.number()
          .transform((value, original) => (String(original ?? '').trim() === '' ? null : value))
          .nullable()
          .typeError('Enter a whole number')
          .integer('Enter a whole number')
          .min(1, 'From 1 to 10, or empty')
          .max(10, 'From 1 to 10, or empty'),
    }),
    label: Yup.string().max(40, 'At most 40 characters'),
    message: Yup.string().max(500, 'At most 500 characters'),
  }),
});

// ----------------------------------------------------------------------

/**
 * Live check of the draft against the server's own rules (the same
 * validateScheme the API runs on save) plus a score -> grade tester.
 */
function SchemeChecker({ values }) {
  const [samples, setSamples] = useState('39.5, 44, 49.5, 59, 69.5, 70');
  const [result, setResult] = useState(null);
  const payload = useMemo(() => toPayload(values), [values]);

  useEffect(() => {
    const scores = samples.split(/[\s,]+/).map(Number).filter((n) => !Number.isNaN(n)).slice(0, 30);
    const timer = setTimeout(() => {
      GradingSchemeApi.preview({ scheme: payload, scores })
        .then(setResult)
        .catch(() => setResult(null));
    }, 400);
    return () => clearTimeout(timer);
  }, [payload, samples]);

  return (
    <Stack spacing={1.5}>
      {result && !result.valid && (
        <Alert severity="warning">
          <Typography variant="subtitle2" gutterBottom>Fix these before saving:</Typography>
          {result.errors.map((e) => <div key={e}>• {e}</div>)}
        </Alert>
      )}
      {result?.valid && (
        <Alert severity="success">Scheme is valid. Pass mark: {result.passMark}.</Alert>
      )}
      <TextField
        size="small"
        label="Try scores (comma separated)"
        value={samples}
        onChange={(e) => setSamples(e.target.value)}
      />
      <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
        {(result?.scores || []).map((s, i) => {
          let color = 'default';
          if (s.grade) color = s.isPass ? 'success' : 'error';
          return (
          <Chip
            key={`${s.input}-${i}`}
            size="small"
            color={color}
            variant="outlined"
            label={s.grade ? `${s.input} → ${s.score} ${s.grade} (${s.point})` : `${s.input} → —`}
          />
          );
        })}
      </Stack>
    </Stack>
  );
}

SchemeChecker.propTypes = { values: PropTypes.object.isRequired };

// ----------------------------------------------------------------------

/** Warns before the tab closes on unsaved edits, and brings the first mistake into view after a refused save. */
function FormGuard() {
  const { dirty, submitCount, isValid, isSubmitting } = useFormikContext();

  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  useEffect(() => {
    if (!submitCount || isSubmitting || isValid) return;
    document.querySelector('form [aria-invalid="true"]')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    // Only right after a save was tried, not while typing
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [submitCount, isSubmitting]);

  return null;
}

/**
 * The grading scheme page: a new scheme, or an existing one to view or edit.
 * `onSaved(saved, isNew)` runs after every save; `onBack` and `onDuplicate` leave the page,
 * after asking when there are unsaved edits.
 */
export default function GradingSchemeEditor({ scheme, onBack, onSaved, onDuplicate }) {
  const { enqueueSnackbar } = useSnackbar();
  const { check } = usePermissions();
  const isNew = !scheme?._id;
  const canSave = check(isNew ? PERMISSIONS.ADD_GRADING_SCHEME : PERMISSIONS.EDIT_GRADING_SCHEME);
  const locked = Boolean(scheme?.locked);
  const [serverErrors, setServerErrors] = useState([]);
  const [leaving, setLeaving] = useState(null); // what to do once unsaved edits are given up
  const initialValues = useMemo(() => toFormValues(scheme), [scheme]);
  const programmes = scheme?.programmes || [];

  const handleSubmit = async (values, { setSubmitting, resetForm }) => {
    setServerErrors([]);
    try {
      const payload = toPayload(values);
      const saved = isNew
        ? await GradingSchemeApi.createScheme(payload)
        : await GradingSchemeApi.updateScheme(scheme._id, payload);
      enqueueSnackbar(isNew ? `Created "${saved.name}"` : `Saved "${saved.name}"`, { variant: 'success' });
      resetForm({ values: toFormValues(saved) });
      onSaved(saved, isNew);
    } catch (error) {
      const errors = error.data?.errors;
      if (Array.isArray(errors)) {
        setServerErrors(errors.map((e) => (typeof e === 'string' ? e : `${e.field || ''} ${e.message}`.trim())));
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      enqueueSnackbar(error.data?.message || error.message || 'Could not save the scheme', { variant: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  const gradingDisabled = locked || !canSave;

  return (
    // Leaving a field redraws the icons; a click that began on one would be lost, so the button takes it
    <Container maxWidth="xl" sx={{ '& button svg': { pointerEvents: 'none' } }}>
      <Formik initialValues={initialValues} validationSchema={validationSchema} onSubmit={handleSubmit} enableReinitialize>
        {({ dirty, values, errors, touched, resetForm, handleChange, handleBlur, setFieldValue, isSubmitting }) => {
          const leave = (go) => (dirty ? setLeaving(() => go) : go());
          const fieldProps = (name, extra = {}) => ({
            name,
            size: 'small',
            value: getIn(values, name) ?? '',
            onChange: handleChange,
            onBlur: handleBlur,
            error: Boolean(getIn(touched, name) && getIn(errors, name)),
            helperText: getIn(touched, name) && getIn(errors, name),
            ...extra,
          });
          const weightTotal = ASSESSMENT_TYPES.reduce((sum, type) => sum + (Number(values.weights[type]) || 0), 0);
          // The exam outcome stays editable on a locked scheme: it never changes a grade
          const outcomeDisabled = !canSave || !values.examOutcome.enabled;
          const repeatDisabled = !canSave || !values.repeatRule.enabled;
          const repeatError = (name) => getIn(touched, `repeatRule.${name}`) && getIn(errors, `repeatRule.${name}`);
          const thresholdError =
            getIn(touched, 'examOutcome.failThreshold') && getIn(errors, 'examOutcome.failThreshold');

          return (
            <Form noValidate>
              <FormGuard />
              <Stack direction="row" spacing={1.5} alignItems="flex-start" sx={{ pt: { xs: 2, md: 4 }, mb: 3 }}>
                <IconButton onClick={() => leave(onBack)} aria-label="Back to grading schemes" sx={{ mt: 0.25 }}>
                  <Iconify icon="eva:arrow-back-fill" />
                </IconButton>
                <Box sx={{ minWidth: 0 }}>
                  <Typography variant="h4" fontWeight="700" sx={{ wordBreak: 'break-word' }}>
                    {isNew ? 'New grading scheme' : scheme.name}
                  </Typography>
                  <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap sx={{ mt: 1 }}>
                    {!isNew && <Chip size="small" variant="outlined" label={scheme.code} />}
                    {scheme?.isDefault && <Chip size="small" color="primary" label="Default" />}
                    {scheme?.isActive === false && <Chip size="small" label="Inactive" />}
                    {locked && <Chip size="small" color="warning" icon={<Iconify icon="eva:lock-fill" />} label="Locked" />}
                    <Typography variant="body2" color="text.secondary">
                      How scores become grades, grade points and classes of award
                    </Typography>
                  </Stack>
                </Box>
              </Stack>

              <Grid container spacing={3} alignItems="flex-start">
                <Grid item xs={12} lg={8}>
                  <Stack spacing={3}>
                    {locked && (
                      <Alert
                        severity="warning"
                        action={canSave && (
                          <Button color="inherit" size="small" onClick={() => leave(() => onDuplicate(scheme._id))}>
                            Duplicate
                          </Button>
                        )}
                      >
                        This scheme grades approved or published results, so its bands, classes and rules can no longer change.
                        Duplicate it, edit the copy and assign the copy to the programmes. Name, description, default,
                        default assessment split, the exam outcome rule and the repeat rule can still be edited.
                      </Alert>
                    )}
                    {serverErrors.length > 0 && (
                      <Alert severity="error">
                        {serverErrors.map((e) => <div key={e}>• {e}</div>)}
                      </Alert>
                    )}

                    {/* Details */}
                    <Card sx={CARD}>
                      <Typography variant="subtitle1" sx={{ mb: 2 }}>
                        Details
                      </Typography>
                      <Grid container spacing={2}>
                        <Grid item xs={12} md={5}>
                          <TextField fullWidth label="Name" {...fieldProps('name')} disabled={!canSave} />
                        </Grid>
                        <Grid item xs={6} md={3}>
                          <TextField fullWidth label="Code" {...fieldProps('code')} disabled={!canSave} inputProps={{ style: { textTransform: 'uppercase' } }} />
                        </Grid>
                        <Grid item xs={6} md={2}>
                          <TextField fullWidth type="number" label="Max grade point" {...fieldProps('maxPoint')} disabled={gradingDisabled} inputProps={{ step: 0.5, min: 1 }} />
                        </Grid>
                        <Grid item xs={12} md={2}>
                          <Stack>
                            <FormControlLabel
                              control={<Switch checked={values.isDefault} onChange={(e) => setFieldValue('isDefault', e.target.checked)} disabled={!canSave} />}
                              label="Default"
                            />
                            <FormControlLabel
                              control={<Switch checked={values.isActive} onChange={(e) => setFieldValue('isActive', e.target.checked)} disabled={!canSave} />}
                              label="Active"
                            />
                          </Stack>
                        </Grid>
                        <Grid item xs={12}>
                          <TextField fullWidth multiline minRows={1} label="Description" {...fieldProps('description')} disabled={!canSave} />
                        </Grid>
                      </Grid>
                    </Card>

                    {/* Bands */}
                    <Card sx={CARD}>
                      <Typography variant="subtitle1">Grade bands</Typography>
                      <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                        Score ranges (0–100) after rounding, highest first. Bands must not overlap or leave gaps. Ticked bands are passes.
                      </Typography>
                      <FieldArray name="bands">
                        {({ push, remove }) => (
                          <>
                            <TableContainer>
                              <Table size="small" sx={TABLE}>
                                <TableHead>
                                  <TableRow>
                                    <TableCell>Grade</TableCell>
                                    <TableCell>Min score</TableCell>
                                    <TableCell>Max score</TableCell>
                                    <TableCell>Grade point</TableCell>
                                    <TableCell>Remark</TableCell>
                                    <TableCell align="center">Pass</TableCell>
                                    <TableCell />
                                  </TableRow>
                                </TableHead>
                                <TableBody>
                                  {values.bands.map((band, index) => (
                                    <TableRow key={index}>
                                      <TableCell sx={{ width: 76 }}>
                                        <TextField {...fieldProps(`bands.${index}.grade`)} disabled={gradingDisabled} inputProps={{ style: { textTransform: 'uppercase' } }} />
                                      </TableCell>
                                      <TableCell sx={{ width: 96 }}>
                                        <TextField type="number" {...fieldProps(`bands.${index}.minScore`)} disabled={gradingDisabled} />
                                      </TableCell>
                                      <TableCell sx={{ width: 96 }}>
                                        <TextField type="number" {...fieldProps(`bands.${index}.maxScore`)} disabled={gradingDisabled} />
                                      </TableCell>
                                      <TableCell sx={{ width: 96 }}>
                                        <TextField type="number" {...fieldProps(`bands.${index}.point`)} disabled={gradingDisabled} inputProps={{ step: 0.25 }} />
                                      </TableCell>
                                      <TableCell>
                                        <TextField fullWidth {...fieldProps(`bands.${index}.remark`)} disabled={gradingDisabled} />
                                      </TableCell>
                                      <TableCell align="center">
                                        <Checkbox
                                          checked={Boolean(band.isPass)}
                                          onChange={(e) => setFieldValue(`bands.${index}.isPass`, e.target.checked)}
                                          disabled={gradingDisabled}
                                        />
                                      </TableCell>
                                      <TableCell align="right">
                                        <IconButton size="small" color="error" onClick={() => remove(index)} disabled={gradingDisabled || values.bands.length <= 2}>
                                          <Iconify icon="eva:trash-2-outline" />
                                        </IconButton>
                                      </TableCell>
                                    </TableRow>
                                  ))}
                                </TableBody>
                              </Table>
                            </TableContainer>
                            {!gradingDisabled && (
                              <Button size="small" sx={{ mt: 1 }} startIcon={<Iconify icon="eva:plus-fill" />}
                                onClick={() => push({ grade: '', minScore: '', maxScore: '', point: '', remark: '', isPass: true })}>
                                Add band
                              </Button>
                            )}
                          </>
                        )}
                      </FieldArray>
                    </Card>

                    {/* Classes */}
                    <Card sx={CARD}>
                      <Typography variant="subtitle1">Classes of award</Typography>
                      <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                        CGPA ranges from 0 to the max grade point (e.g. Distinction, Upper Credit, Lower Credit, Pass, Fail).
                      </Typography>
                      <FieldArray name="classes">
                        {({ push, remove }) => (
                          <>
                            <TableContainer>
                              <Table size="small" sx={TABLE}>
                                <TableHead>
                                  <TableRow>
                                    <TableCell>Class</TableCell>
                                    <TableCell>Min CGPA</TableCell>
                                    <TableCell>Max CGPA</TableCell>
                                    <TableCell align="center">Pass</TableCell>
                                    <TableCell />
                                  </TableRow>
                                </TableHead>
                                <TableBody>
                                  {values.classes.map((c, index) => (
                                    <TableRow key={index}>
                                      <TableCell>
                                        <TextField fullWidth {...fieldProps(`classes.${index}.name`)} disabled={gradingDisabled} />
                                      </TableCell>
                                      <TableCell sx={{ width: 130 }}>
                                        <TextField type="number" {...fieldProps(`classes.${index}.minGpa`)} disabled={gradingDisabled} inputProps={{ step: 0.01 }} />
                                      </TableCell>
                                      <TableCell sx={{ width: 130 }}>
                                        <TextField type="number" {...fieldProps(`classes.${index}.maxGpa`)} disabled={gradingDisabled} inputProps={{ step: 0.01 }} />
                                      </TableCell>
                                      <TableCell align="center">
                                        <Checkbox
                                          checked={Boolean(c.isPass)}
                                          onChange={(e) => setFieldValue(`classes.${index}.isPass`, e.target.checked)}
                                          disabled={gradingDisabled}
                                        />
                                      </TableCell>
                                      <TableCell align="right">
                                        <IconButton size="small" color="error" onClick={() => remove(index)} disabled={gradingDisabled || values.classes.length <= 1}>
                                          <Iconify icon="eva:trash-2-outline" />
                                        </IconButton>
                                      </TableCell>
                                    </TableRow>
                                  ))}
                                </TableBody>
                              </Table>
                            </TableContainer>
                            {!gradingDisabled && (
                              <Button size="small" sx={{ mt: 1 }} startIcon={<Iconify icon="eva:plus-fill" />}
                                onClick={() => push({ name: '', minGpa: '', maxGpa: '', isPass: true })}>
                                Add class
                              </Button>
                            )}
                          </>
                        )}
                      </FieldArray>
                    </Card>

                    {/* Rules */}
                    <Card sx={CARD}>
                      <Typography variant="subtitle1" sx={{ mb: 2 }}>
                        Rounding and retaken courses
                      </Typography>
                      <Grid container spacing={2}>
                        <Grid item xs={12} sm={6} md={3}>
                          <TextField select fullWidth label="Score rounding" {...fieldProps('scoreRounding.mode')} disabled={gradingDisabled}
                            helperText="Applied to the course total before banding">
                            <MenuItem value="round">Round half up (69.5 → 70)</MenuItem>
                            <MenuItem value="floor">Round down (69.9 → 69)</MenuItem>
                            <MenuItem value="none">No rounding</MenuItem>
                          </TextField>
                        </Grid>
                        <Grid item xs={6} md={2}>
                          <TextField select fullWidth label="Score decimals" {...fieldProps('scoreRounding.decimals')} disabled={gradingDisabled}>
                            {[0, 1, 2].map((d) => <MenuItem key={d} value={d}>{d}</MenuItem>)}
                          </TextField>
                        </Grid>
                        <Grid item xs={6} md={2}>
                          <TextField select fullWidth label="GPA decimals" {...fieldProps('gpaDecimals')} disabled={gradingDisabled}>
                            {[1, 2, 3].map((d) => <MenuItem key={d} value={d}>{d}</MenuItem>)}
                          </TextField>
                        </Grid>
                        <Grid item xs={6} md={2}>
                          <TextField select fullWidth label="GPA rounding" {...fieldProps('gpaRounding')} disabled={gradingDisabled}>
                            <MenuItem value="round">Round</MenuItem>
                            <MenuItem value="truncate">Truncate</MenuItem>
                          </TextField>
                        </Grid>
                        <Grid item xs={6} md={3}>
                          <TextField select fullWidth label="Retaken courses" {...fieldProps('retakePolicy')} disabled={gradingDisabled}
                            helperText={RETAKE_HELP[values.retakePolicy]}>
                            <MenuItem value="latest">Latest attempt counts</MenuItem>
                            <MenuItem value="best">Best attempt counts</MenuItem>
                            <MenuItem value="all">All attempts count</MenuItem>
                          </TextField>
                        </Grid>
                      </Grid>
                    </Card>

                    {/* Assessment split */}
                    <Card sx={CARD}>
                      <Typography variant="subtitle1">Starting split for new courses (optional)</Typography>
                      <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                        New courses of these programmes start with these assessments, each marked out of its weight (e.g. CA1 /20 +
                        CA2 /20 + Exam /60). Each course&apos;s split can then be changed on the Assessments page. Leave empty to set
                        up every course there.
                      </Typography>
                      <Stack direction="row" spacing={2} alignItems="center" flexWrap="wrap" useFlexGap>
                        {ASSESSMENT_TYPES.map((type) => (
                          <TextField key={type} type="number" label={`${type} %`} sx={{ width: 110 }} {...fieldProps(`weights.${type}`)} disabled={!canSave} />
                        ))}
                        <Chip
                          label={`Total ${weightTotal}%`}
                          color={weightTotal === 0 || weightTotal === 100 ? 'default' : 'error'}
                        />
                      </Stack>
                    </Card>

                    {/* Exam outcome */}
                    <Card sx={CARD}>
                      <Stack direction="row" alignItems="flex-start" justifyContent="space-between" spacing={2}>
                        <Box>
                          <Typography variant="subtitle1">Exam outcome</Typography>
                          <Typography variant="body2" color="text.secondary">
                            Marks each student&apos;s sitting as passed, passed with resit or failed by
                            how many courses they failed. It shows on the broadsheet, the student portal,
                            result slips and transcripts, and never changes a grade.
                          </Typography>
                        </Box>
                        <FormControlLabel
                          control={
                            <Switch
                              checked={values.examOutcome.enabled}
                              onChange={(e) => setFieldValue('examOutcome.enabled', e.target.checked)}
                              disabled={!canSave}
                            />
                          }
                          label={values.examOutcome.enabled ? 'On' : 'Off'}
                          sx={{ flexShrink: 0, mr: 0 }}
                        />
                      </Stack>
                      {locked && canSave && (
                        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                          Still editable on this locked scheme: the outcome only labels sittings, so changing
                          it leaves every approved and published grade as it is.
                        </Typography>
                      )}
                      <Grid container spacing={2} sx={{ mt: 0.5 }}>
                        <Grid item xs={12} sm={6}>
                          <TextField
                            select
                            fullWidth
                            label="Counted"
                            {...fieldProps('examOutcome.scope')}
                            disabled={outcomeDisabled}
                            helperText="Which failed courses add up"
                          >
                            <MenuItem value="semester">Per semester</MenuItem>
                            <MenuItem value="session">Per session</MenuItem>
                          </TextField>
                        </Grid>
                        <Grid item xs={12} sm={6}>
                          <TextField
                            fullWidth
                            type="number"
                            label="Failed courses that fail"
                            {...fieldProps('examOutcome.failThreshold')}
                            helperText={thresholdError || 'Failing this many courses or more fails the exam'}
                            disabled={outcomeDisabled}
                            inputProps={{ min: 1, max: 50, step: 1 }}
                          />
                        </Grid>
                        <Grid item xs={12} sm={4}>
                          <TextField
                            fullWidth
                            label="Label: passed"
                            {...fieldProps('examOutcome.labels.pass')}
                            disabled={outcomeDisabled}
                            inputProps={{ maxLength: 40 }}
                          />
                        </Grid>
                        <Grid item xs={12} sm={4}>
                          <TextField
                            fullWidth
                            label="Label: passed with resit"
                            {...fieldProps('examOutcome.labels.passCarryOver')}
                            disabled={outcomeDisabled}
                            inputProps={{ maxLength: 40 }}
                          />
                        </Grid>
                        <Grid item xs={12} sm={4}>
                          <TextField
                            fullWidth
                            label="Label: failed"
                            {...fieldProps('examOutcome.labels.fail')}
                            disabled={outcomeDisabled}
                            inputProps={{ maxLength: 40 }}
                          />
                        </Grid>
                        <Grid item xs={12}>
                          <TextField
                            fullWidth
                            multiline
                            minRows={2}
                            label="Message for students who fail"
                            {...fieldProps('examOutcome.failMessage')}
                            helperText={
                              getIn(touched, 'examOutcome.failMessage') && getIn(errors, 'examOutcome.failMessage')
                                ? getIn(errors, 'examOutcome.failMessage')
                                : `Shown to students who fail · ${values.examOutcome.failMessage.length}/500`
                            }
                            disabled={outcomeDisabled}
                            inputProps={{ maxLength: 500 }}
                          />
                        </Grid>
                      </Grid>
                      <Alert severity="info" icon={<Iconify icon="eva:bulb-outline" />} sx={{ mt: 2 }}>
                        {values.examOutcome.enabled
                          ? outcomeExample(values.examOutcome)
                          : `Off: no outcome is shown. When on: ${outcomeExample(values.examOutcome)}`}
                      </Alert>
                    </Card>

                    {/* Repeating the class */}
                    <Card sx={CARD}>
                      <Stack direction="row" alignItems="flex-start" justifyContent="space-between" spacing={2}>
                        <Box>
                          <Typography variant="subtitle1">Repeat the class</Typography>
                          <Typography variant="body2" color="text.secondary">
                            Makes a student redo the whole class after failing too many courses in a session. Only courses a
                            teacher decided are failed count, after the resit. Staff confirm each student before anything
                            changes. A student who fails fewer, but still owes a course with no resit left, can&apos;t move
                            up until staff allow it.
                          </Typography>
                        </Box>
                        <FormControlLabel
                          control={
                            <Switch
                              checked={values.repeatRule.enabled}
                              onChange={(e) => setFieldValue('repeatRule.enabled', e.target.checked)}
                              disabled={!canSave}
                            />
                          }
                          label={values.repeatRule.enabled ? 'On' : 'Off'}
                          sx={{ flexShrink: 0, mr: 0 }}
                        />
                      </Stack>
                      <Grid container spacing={2} sx={{ mt: 0.5 }}>
                        <Grid item xs={12} sm={6}>
                          <TextField
                            fullWidth
                            type="number"
                            label="Failed courses that mean repeating"
                            {...fieldProps('repeatRule.failThreshold')}
                            helperText={repeatError('failThreshold') || 'This many or more, over both semesters of a session'}
                            disabled={repeatDisabled}
                            inputProps={{ min: 1, max: 50, step: 1 }}
                          />
                        </Grid>
                        <Grid item xs={12} sm={6}>
                          <TextField
                            fullWidth
                            type="number"
                            label="Times a student may repeat"
                            {...fieldProps('repeatRule.maxRepeats')}
                            helperText={repeatError('maxRepeats') || 'In the whole programme. Leave empty for no limit'}
                            disabled={repeatDisabled}
                            inputProps={{ min: 1, max: 10, step: 1 }}
                          />
                        </Grid>
                        <Grid item xs={12}>
                          <TextField
                            fullWidth
                            label="Label students see"
                            {...fieldProps('repeatRule.label')}
                            disabled={repeatDisabled}
                            inputProps={{ maxLength: 40 }}
                          />
                        </Grid>
                        <Grid item xs={12}>
                          <TextField
                            fullWidth
                            multiline
                            minRows={2}
                            label="Message for students who repeat"
                            {...fieldProps('repeatRule.message')}
                            helperText={repeatError('message') || `Shown once the repeat is confirmed · ${values.repeatRule.message.length}/500`}
                            disabled={repeatDisabled}
                            inputProps={{ maxLength: 500 }}
                          />
                        </Grid>
                      </Grid>
                      <Alert severity="info" icon={<Iconify icon="eva:bulb-outline" />} sx={{ mt: 2 }}>
                        {values.repeatRule.enabled ? repeatExample(values.repeatRule) : `Off: nobody is asked to repeat. ${repeatExample(values.repeatRule)}`}
                      </Alert>
                      {values.repeatRule.enabled &&
                        values.examOutcome.enabled &&
                        Number(values.repeatRule.failThreshold) !== Number(values.examOutcome.failThreshold) && (
                          <Alert severity="warning" sx={{ mt: 1 }}>
                            The exam outcome fails at {values.examOutcome.failThreshold} courses and repeating starts at{' '}
                            {values.repeatRule.failThreshold}. That is allowed, but a student can be marked{' '}
                            {values.examOutcome.labels.fail || 'Failed'} without repeating, or the other way round.
                          </Alert>
                        )}
                    </Card>

                  </Stack>
                </Grid>

                {/* Beside the form on wide screens, below it on small ones */}
                <Grid item xs={12} lg={4} sx={{ position: { lg: 'sticky' }, top: { lg: 88 } }}>
                  <Stack spacing={3}>
                    <Card sx={CARD}>
                      <Typography variant="subtitle1" sx={{ mb: 2 }}>
                        Check the scheme
                      </Typography>
                      <SchemeChecker values={values} />
                    </Card>
                    {!isNew && (
                      <Card sx={CARD}>
                        <Typography variant="subtitle1" sx={{ mb: 1 }}>
                          Programmes using it
                        </Typography>
                        {programmes.map((p) => (
                          <Typography key={p._id || p.id || p.name} variant="body2">
                            {[p.type, p.name?.trim()].filter(Boolean).join(' ')}
                          </Typography>
                        ))}
                        {!programmes.length && (
                          <Typography variant="body2" color="text.secondary">
                            None assigned. Assign it on the programme.
                          </Typography>
                        )}
                        {scheme.isDefault && scheme.defaultForCount > 0 && (
                          <Typography variant="caption" color="text.secondary">
                            Plus {scheme.defaultForCount} without a scheme of their own, as the default
                          </Typography>
                        )}
                      </Card>
                    )}
                  </Stack>
                </Grid>
              </Grid>

              {/* Stays in view, so saving never needs a scroll to the end */}
              <Card sx={{ position: 'sticky', bottom: 16, zIndex: 5, mt: 3, mb: 4, px: { xs: 2, md: 3 }, py: 1.5, boxShadow: (theme) => theme.customShadows?.z16 }}>
                <Stack direction="row" spacing={1.5} alignItems="center" justifyContent="flex-end">
                  {canSave && dirty && (
                    <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>
                      Unsaved changes
                    </Typography>
                  )}
                  <Button color="inherit" onClick={() => leave(onBack)} disabled={isSubmitting}>
                    {canSave && dirty ? 'Cancel' : 'Back'}
                  </Button>
                  {canSave && (
                    <LoadingButton type="submit" variant="contained" loading={isSubmitting} disabled={!isNew && !dirty}>
                      {isNew ? 'Create scheme' : 'Save changes'}
                    </LoadingButton>
                  )}
                </Stack>
              </Card>

              <Dialog open={Boolean(leaving)} onClose={() => setLeaving(null)}>
                <DialogTitle>Leave without saving?</DialogTitle>
                <DialogContent>
                  <DialogContentText>Your changes to this grading scheme will be lost.</DialogContentText>
                </DialogContent>
                <DialogActions>
                  <Button onClick={() => setLeaving(null)}>Keep editing</Button>
                  <Button
                    color="error"
                    variant="contained"
                    onClick={() => {
                      const go = leaving;
                      setLeaving(null);
                      resetForm();
                      go();
                    }}
                  >
                    Leave
                  </Button>
                </DialogActions>
              </Dialog>
            </Form>
          );
        }}
      </Formik>
    </Container>
  );
}

GradingSchemeEditor.propTypes = {
  scheme: PropTypes.object,
  onBack: PropTypes.func.isRequired,
  onSaved: PropTypes.func.isRequired,
  onDuplicate: PropTypes.func.isRequired,
};
