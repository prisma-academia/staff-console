import PropTypes from 'prop-types';
import { useSnackbar } from 'notistack';
import { useSearchParams } from 'react-router-dom';
import React, { useMemo, useState, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import LoadingButton from '@mui/lab/LoadingButton';
import {
  Box,
  Card,
  Chip,
  Menu,
  Alert,
  Stack,
  Table,
  Button,
  Dialog,
  Select,
  Switch,
  Divider,
  Tooltip,
  Checkbox,
  Collapse,
  MenuItem,
  TableRow,
  Container,
  TableBody,
  TableCell,
  TableHead,
  TextField,
  Typography,
  DialogTitle,
  DialogActions,
  DialogContent,
  InputAdornment,
  LinearProgress,
  TableContainer,
  FormControlLabel,
} from '@mui/material';

import { usePermissions } from 'src/utils/permissions';
import { toProgrammeOptions } from 'src/utils/format-programme';
import { classTone, formatGpa, gradeTone } from 'src/utils/grading';

import { PERMISSIONS } from 'src/permissions/constants';
import { ResultApi, programApi, classLevelApi } from 'src/api';

import Iconify from 'src/components/iconify';

import ReopenDialog from './reopen-dialog';
import RevisionDialog from './revision-dialog';
import { RepeatDialog } from '../repeat-dialogs';
import CourseReadiness from './course-readiness';
import FailDecisionDialog from '../fail-decision-dialog';
import { RepeatChip, OutcomeChip } from '../result-markers';
import ResultActivityDrawer from './result-activity-drawer';
import { ResultCell, ResultCellPopover } from './result-cell';
import useScoringSession from '../../assessment/use-scoring-session';
import { selectTip, courseState, studentState, selectionSummary } from './publish-selection';

const SEMESTERS = ['First Semester', 'Second Semester'];

const errorText = (err, fallback) => {
  const errors = err?.data?.errors;
  if (Array.isArray(errors) && errors.length) {
    const list = errors.map((e) => (typeof e === 'string' ? e : e.message)).slice(0, 4).join('; ');
    return `${err?.data?.message || fallback}: ${list}${errors.length > 4 ? ` (+${errors.length - 4} more)` : ''}`;
  }
  return err?.data?.message || err?.message || fallback;
};

function Step({ number, title, value, caption, action, done }) {
  return (
    <Box sx={{ flex: 1, minWidth: 190, p: 2, borderRight: { md: 1 }, borderBottom: { xs: 1, md: 0 }, borderColor: 'divider', '&:last-of-type': { border: 0 } }}>
      <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 0.5 }}>
        <Box
          sx={{
            width: 24,
            height: 24,
            borderRadius: '50%',
            display: 'grid',
            placeItems: 'center',
            typography: 'caption',
            fontWeight: 700,
            bgcolor: done ? 'success.main' : 'grey.300',
            color: done ? 'common.white' : 'text.primary',
          }}
        >
          {done ? <Iconify icon="eva:checkmark-fill" width={16} /> : number}
        </Box>
        <Typography variant="subtitle2">{title}</Typography>
      </Stack>
      <Typography variant="h5">{value}</Typography>
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', minHeight: 20 }}>
        {caption}
      </Typography>
      {action && <Box sx={{ mt: 1 }}>{action}</Box>}
    </Box>
  );
}

Step.propTypes = {
  number: PropTypes.number.isRequired,
  title: PropTypes.string.isRequired,
  value: PropTypes.node,
  caption: PropTypes.node,
  action: PropTypes.node,
  done: PropTypes.bool,
};

const CHECK_WIDTH = 44;

const STICKY = (left, header = false) => ({
  position: 'sticky',
  left,
  zIndex: header ? 4 : 2,
  bgcolor: header ? 'grey.100' : 'background.paper',
});

export default function ResultTableView() {
  const queryClient = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const { check, checkAny } = usePermissions();
  const [params, setParams] = useSearchParams();
  const { sessionId, sessions, setSessionId } = useScoringSession();

  const programId = params.get('programId') || '';
  const classId = params.get('classId') || '';
  const semester = params.get('semester') || '';
  const setParam = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  const [search, setSearch] = useState('');
  const [showBreakdown, setShowBreakdown] = useState(false);
  const [showCourses, setShowCourses] = useState(true);
  const [statusAction, setStatusAction] = useState(null); // approve | publish
  // What the status dialog acts on: the whole class, or the selected students x courses
  const [statusScope, setStatusScope] = useState({ selection: false, approveDrafts: false });
  const [selectedStudents, setSelectedStudents] = useState(() => new Set());
  const [selectedCourses, setSelectedCourses] = useState(() => new Set());
  const [reopen, setReopen] = useState(null); // { ids } preselected results, while the reopen dialog is open
  const [activityOpen, setActivityOpen] = useState(false);
  const [busy, setBusy] = useState(null);
  const [computeOpen, setComputeOpen] = useState(false);
  const [computeOptions, setComputeOptions] = useState({ includeIncomplete: false, replaceOverrides: false });
  const [computeOutcome, setComputeOutcome] = useState(null);
  const [menuAnchor, setMenuAnchor] = useState(null);
  const [popover, setPopover] = useState(null); // { anchorEl, studentId, courseId, carry }
  // While the change-score / history dialog is open: { studentId, courseId, resultId, carry, view, kind }
  const [revising, setRevising] = useState(null);
  const [failedOnly, setFailedOnly] = useState(false);
  const [repeatOnly, setRepeatOnly] = useState(false);
  const [failing, setFailing] = useState(null); // { studentId, courseId, carry, withdraw } while the fail dialog is open
  const [repeating, setRepeating] = useState(null); // students in the repeat dialog

  const permissions = {
    compute: check(PERMISSIONS.COMPUTE_RESULT),
    override: check(PERMISSIONS.OVERRIDE_RESULT),
    remove: check(PERMISSIONS.DELETE_RESULT),
    reopen: check(PERMISSIONS.REOPEN_RESULT),
    revise: check(PERMISSIONS.REVISE_RESULT),
    fail: check(PERMISSIONS.DECIDE_COURSE_FAIL),
    repeat: check(PERMISSIONS.MANAGE_REPEAT),
  };
  const canBuild = check(PERMISSIONS.BUILD_RESULT);

  const { data: classLevels } = useQuery({ queryKey: ['classLevels'], queryFn: classLevelApi.getClassLevels });
  const { data: programs } = useQuery({ queryKey: ['programs'], queryFn: programApi.getPrograms });
  const programOptions = useMemo(() => toProgrammeOptions(programs), [programs]);

  const ready = Boolean(programId && classId && semester && sessionId);
  const builderQuery = useQuery({
    queryKey: ['result-builder', programId, classId, sessionId, semester],
    queryFn: () => ResultApi.getBuilder({ classId, programId, sessionId, semester }),
    enabled: ready && canBuild,
    retry: false,
  });
  const data = ready ? builderQuery.data : null;
  const meta = data?.metadata;
  const scheme = meta?.gradingScheme || null;
  // Exam outcome per student; null when the scheme's outcome rule is off
  const outcomeSummary = meta?.outcomeSummary || null;
  const outcomeOn = Boolean(outcomeSummary);
  // Who must repeat the class; null when the scheme's repeat rule is off and nobody is repeating
  const repeatSummary = meta?.repeatSummary || null;
  const reload = () => {
    queryClient.invalidateQueries({ queryKey: ['result-builder'] });
    queryClient.invalidateQueries({ queryKey: ['result-activity'] });
    queryClient.invalidateQueries({ queryKey: ['result-changes'] });
  };

  const clearSelection = () => {
    setSelectedStudents(new Set());
    setSelectedCourses(new Set());
  };
  useEffect(() => {
    setPopover(null);
    setRevising(null);
    setFailing(null);
    setSelectedStudents(new Set());
    setSelectedCourses(new Set());
  }, [programId, classId, semester, sessionId]);

  const students = useMemo(() => data?.students ?? [], [data]);
  const courseColumns = students[0]?.courses ?? [];
  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    return students.filter(
      (s) =>
        (!term || `${s.regNumber} ${s.name}`.toLowerCase().includes(term)) &&
        (!failedOnly || !outcomeOn || s.outcome?.status === 'fail') &&
        (!repeatOnly || !repeatSummary || ['repeat', 'owing'].includes(s.repeat?.status) || s.repeat?.decision)
    );
  }, [students, search, failedOnly, outcomeOn, repeatOnly, repeatSummary]);
  const undecided = useMemo(
    () => students.filter((s) => s.repeat?.status === 'repeat' && !s.repeat.decision),
    [students]
  );
  // Below the limit, but a course has no resit left
  const owing = useMemo(
    () => students.filter((s) => s.repeat?.status === 'owing' && !s.repeat.decision),
    [students]
  );
  const provisionalOutcomes = useMemo(
    () => students.filter((s) => s.outcome?.provisional).length,
    [students]
  );
  const outcomeRule = scheme?.examOutcome;
  const outcomeLabels = {
    pass: 'Passed',
    passCarryOver: 'Passed with resit',
    fail: 'Failed',
    ...outcomeRule?.labels,
  };
  let emptyText = 'No students in this class.';
  if (students.length) {
    emptyText = 'No student matches your filters.';
    if (!search.trim() && repeatOnly && repeatSummary) emptyText = 'No student has reached the repeat limit or owes a course with no resit left.';
    else if (!search.trim() && failedOnly && outcomeOn) emptyText = 'No student failed this sitting.';
  }

  const totals = useMemo(() => {
    const t = { students: 0, complete: 0, unsaved: 0, stale: 0, draft: 0, approved: 0, published: 0, setupIssues: 0 };
    (meta?.courses || []).forEach((c) => {
      t.students += c.students;
      t.complete += c.complete;
      t.unsaved += c.unsaved;
      t.stale += c.stale;
      t.draft += c.draft;
      t.approved += c.approved;
      t.published += c.published;
      if (!c.setup.ok) t.setupIssues += 1;
    });
    return t;
  }, [meta]);
  const totalResults = totals.draft + totals.approved + totals.published;

  const carryOverRows = useMemo(
    () => visible.flatMap((stu) => (stu.carryOvers || []).map((course) => ({ stu, course }))),
    [visible]
  );

  // Publishing a selection: only students / courses whose score sheets are complete can be picked
  const canPublish = check(PERMISSIONS.PUBLISH_RESULT);
  const canApprovePublish = canPublish && check(PERMISSIONS.APPROVE_RESULT);
  const hasSelection = selectedStudents.size > 0 || selectedCourses.size > 0;
  const lead = canPublish ? CHECK_WIDTH : 0; // offset of the sticky columns after the checkbox
  const studentStates = useMemo(
    () => new Map(students.map((s) => [s.studentId, studentState(s, selectedCourses)])),
    [students, selectedCourses]
  );
  const courseStates = useMemo(
    () => new Map((meta?.courses || []).map((c) => [c.courseId, courseState(students, c.courseId, selectedStudents)])),
    [meta, students, selectedStudents]
  );
  const classPublish = useMemo(() => selectionSummary(students), [students]);
  const selectionPublish = useMemo(
    () => ({
      approvedOnly: selectionSummary(students, { selectedStudents, selectedCourses }),
      withDrafts: selectionSummary(students, { selectedStudents, selectedCourses, approveDrafts: true }),
    }),
    [students, selectedStudents, selectedCourses]
  );
  const eligibleVisible = visible.filter((s) => studentStates.get(s.studentId)?.eligible);
  const allVisibleSelected = eligibleVisible.length > 0 && eligibleVisible.every((s) => selectedStudents.has(s.studentId));
  const someVisibleSelected = visible.some((s) => selectedStudents.has(s.studentId));
  const toggleIn = (setter) => (id) =>
    setter((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const toggleStudent = toggleIn(setSelectedStudents);
  const toggleCourse = toggleIn(setSelectedCourses);
  const toggleAllVisible = () =>
    setSelectedStudents((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) visible.forEach((s) => next.delete(s.studentId));
      else eligibleVisible.forEach((s) => next.add(s.studentId));
      return next;
    });
  const openStatus = (action, scope = {}) => {
    setStatusScope({ selection: false, approveDrafts: false, ...scope });
    setStatusAction(action);
  };
  const selectionLabel = [
    selectedStudents.size && `${selectedStudents.size} student${selectedStudents.size === 1 ? '' : 's'}`,
    selectedCourses.size && `${selectedCourses.size} course${selectedCourses.size === 1 ? '' : 's'}`,
  ]
    .filter(Boolean)
    .join(' × ');
  let publishPreview = classPublish;
  if (statusScope.selection) publishPreview = statusScope.approveDrafts ? selectionPublish.withDrafts : selectionPublish.approvedOnly;

  const popoverStudent = popover && students.find((s) => s.studentId === popover.studentId);
  const popoverCourse = popoverStudent && (popover.carry ? popoverStudent.carryOvers : popoverStudent.courses).find((c) => c.courseId === popover.courseId);
  const revisingStudent = revising && students.find((s) => s.studentId === revising.studentId);
  const revisingCourse =
    revisingStudent &&
    (revising.carry ? revisingStudent.carryOvers : revisingStudent.courses).find(
      (c) => c.courseId === revising.courseId
    );

  const failingStudent = failing && students.find((s) => s.studentId === failing.studentId);
  const failingCourse =
    failingStudent &&
    (failing.carry ? failingStudent.carryOvers : failingStudent.courses).find((c) => c.courseId === failing.courseId);

  // ------------------------------------------------------------------
  // Actions

  const runCompute = async () => {
    setBusy('compute-all');
    try {
      const outcome = await ResultApi.compute({ sessionId, programId, classId, semester, ...computeOptions });
      setComputeOutcome(outcome);
      reload();
    } catch (err) {
      enqueueSnackbar(errorText(err, 'Could not compute results'), { variant: 'error' });
    } finally {
      setBusy(null);
    }
  };

  const saveComputed = async (student, course) => {
    setBusy('compute');
    try {
      await ResultApi.compute({ sessionId, courseId: course.courseId, studentIds: [student.studentId], replaceOverrides: true, includeIncomplete: true });
      enqueueSnackbar(`${student.regNumber} ${course.courseCode}: saved ${course.calculatedScore}`, { variant: 'success' });
      reload();
    } catch (err) {
      enqueueSnackbar(errorText(err, 'Could not save the result'), { variant: 'error' });
    } finally {
      setBusy(null);
    }
  };

  const saveOverride = async (student, course, score) => {
    setBusy('override');
    try {
      await ResultApi.bulkSave({ resultsData: [{ studentId: student.studentId, courseId: course.courseId, score }], sessionId, semester, programId, classId });
      enqueueSnackbar(`${student.regNumber} ${course.courseCode}: score set to ${score}`, { variant: 'success' });
      reload();
    } catch (err) {
      enqueueSnackbar(errorText(err, 'Could not save the override'), { variant: 'error' });
    } finally {
      setBusy(null);
    }
  };

  const deleteDraft = async (student, course) => {
    if (!window.confirm(`Delete the draft result of ${student.regNumber} for ${course.courseCode}?`)) return;
    setBusy('delete');
    try {
      await ResultApi.bulkDelete({ ids: [course.resultId] });
      enqueueSnackbar('Draft result deleted', { variant: 'success' });
      setPopover(null);
      reload();
    } catch (err) {
      enqueueSnackbar(errorText(err, 'Could not delete the draft'), { variant: 'error' });
    } finally {
      setBusy(null);
    }
  };

  const changeStatus = async () => {
    const action = statusAction;
    setBusy('status');
    try {
      const body = { programId, classId, sessionId, semester };
      if (statusScope.selection) {
        if (selectedStudents.size) body.studentIds = [...selectedStudents];
        if (selectedCourses.size) body.courseIds = [...selectedCourses];
      }
      if (action === 'publish' && statusScope.approveDrafts) body.approveDrafts = true;
      const result = await ResultApi[action](body);
      const verb = { approve: 'approved', publish: 'published' }[action];
      enqueueSnackbar(`${result?.count ?? 0} result(s) ${verb}`, { variant: 'success' });
      (result?.warnings || []).forEach((w) => enqueueSnackbar(w, { variant: 'warning', autoHideDuration: 10000 }));
      setStatusAction(null);
      if (statusScope.selection) clearSelection();
      reload();
    } catch (err) {
      enqueueSnackbar(errorText(err, `Could not ${action} results`), { variant: 'error' });
    } finally {
      setBusy(null);
    }
  };

  // Sends only the picked approved / published results back to draft
  const reopenResults = async (resultIds, reason) => {
    setBusy('reopen');
    try {
      const result = await ResultApi.reopen({ programId, classId, sessionId, semester, resultIds, reason });
      enqueueSnackbar(`${result?.count ?? 0} result(s) reopened`, { variant: 'success' });
      setReopen(null);
      setPopover(null);
      reload();
    } catch (err) {
      enqueueSnackbar(errorText(err, 'Could not reopen the results'), { variant: 'error' });
    } finally {
      setBusy(null);
    }
  };

  // Change a locked score in place, or look at its history ('change' | 'history');
  // kind 'resit' records a resit of a failed course, 'correction' fixes a wrong score
  const openRevision = (student, course, carry, view, kind = 'correction') => {
    setPopover(null);
    setRevising({
      studentId: student.studentId,
      courseId: course.courseId,
      resultId: course.resultId,
      carry: Boolean(carry),
      view,
      kind,
    });
  };

  const revised = (message) => {
    enqueueSnackbar(message, { variant: 'success' });
    setRevising(null);
    reload();
  };

  const exportResults = async () => {
    setMenuAnchor(null);
    try {
      const blob = await ResultApi.exportResults({ format: 'xlsx', sessionId, programId, classLevelId: classId, semester });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `results-${meta?.program?.code || 'class'}-${meta?.classLevel?.name || ''}-${semester}.xlsx`.replace(/[\\/:*?"<>|\s]+/g, '_');
      a.click();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      enqueueSnackbar(err?.message || 'Export failed', { variant: 'error' });
    }
  };

  // ------------------------------------------------------------------

  const missingFilters = [!programId && 'programme', !classId && 'class level', !semester && 'semester'].filter(Boolean);
  const pendingCompute = totals.unsaved + totals.stale;

  return (
    <Container maxWidth="xl">
      <Box sx={{ pt: 4, pb: 6 }}>
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} justifyContent="space-between" alignItems={{ md: 'flex-end' }} sx={{ mb: 3 }}>
          <Box>
            <Typography variant="h4">Results</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, maxWidth: 720 }}>
              The broadsheet of one class for one semester. Compute drafts from the assessment scores, check them, then
              approve and publish so students can see them.
            </Typography>
          </Box>
          <Select size="small" value={sessionId} onChange={(e) => setSessionId(e.target.value)} sx={{ minWidth: 200 }} startAdornment={<Iconify icon="solar:calendar-linear" width={18} sx={{ mr: 1 }} />}>
            {sessions.map((s) => (
              <MenuItem key={s._id} value={s._id}>
                {s.name || s.code}
                {s.isCurrent ? ' (current)' : ''}
              </MenuItem>
            ))}
          </Select>
        </Stack>

        <Card sx={{ p: 2, mb: 2 }}>
          <Stack direction="row" flexWrap="wrap" gap={1.5} alignItems="center">
            <TextField select size="small" label="Programme" value={programId} onChange={(e) => setParam('programId', e.target.value)} sx={{ minWidth: 240 }}>
              {programOptions.map((p) => (
                <MenuItem key={p._id} value={p._id}>
                  {p.name}
                </MenuItem>
              ))}
            </TextField>
            <TextField select size="small" label="Class level" value={classId} onChange={(e) => setParam('classId', e.target.value)} sx={{ minWidth: 160 }}>
              {(classLevels || []).map((c) => (
                <MenuItem key={c._id} value={c._id}>
                  {c.name}
                </MenuItem>
              ))}
            </TextField>
            <TextField select size="small" label="Semester" value={semester} onChange={(e) => setParam('semester', e.target.value)} sx={{ minWidth: 170 }}>
              {SEMESTERS.map((s) => (
                <MenuItem key={s} value={s}>
                  {s}
                </MenuItem>
              ))}
            </TextField>
            {ready && (
              <Button color="inherit" startIcon={<Iconify icon="eva:refresh-fill" />} onClick={reload} disabled={builderQuery.isFetching}>
                Refresh
              </Button>
            )}
            <Box sx={{ flex: 1 }} />
            {ready && meta && check(PERMISSIONS.VIEW_RESULT_ACTIVITY) && (
              <Button color="inherit" startIcon={<Iconify icon="eva:activity-outline" />} onClick={() => setActivityOpen(true)}>
                Activity
              </Button>
            )}
            {ready && meta && (
              <>
                <Button color="inherit" endIcon={<Iconify icon="eva:more-vertical-fill" />} onClick={(e) => setMenuAnchor(e.currentTarget)}>
                  More
                </Button>
                <Menu anchorEl={menuAnchor} open={Boolean(menuAnchor)} onClose={() => setMenuAnchor(null)}>
                  {checkAny([PERMISSIONS.EXPORT_RESULT]) && (
                    <MenuItem onClick={exportResults}>
                      <Iconify icon="eva:download-fill" sx={{ mr: 1 }} /> Export to Excel
                    </MenuItem>
                  )}
                  {permissions.reopen && (
                    <MenuItem
                      disabled={!totals.approved && !totals.published}
                      onClick={() => {
                        setMenuAnchor(null);
                        setReopen({ ids: [] });
                      }}
                    >
                      <Iconify icon="eva:unlock-outline" sx={{ mr: 1 }} /> Reopen for corrections
                    </MenuItem>
                  )}
                </Menu>
              </>
            )}
          </Stack>
        </Card>

        {!canBuild && (
          <Card sx={{ p: 6, textAlign: 'center', mb: 2 }}>
            <Iconify icon="eva:lock-outline" width={40} sx={{ color: 'text.disabled', mb: 1 }} />
            <Typography variant="subtitle1">You can&apos;t open the broadsheet</Typography>
            <Typography variant="body2" color="text.secondary">
              Opening a class broadsheet needs the &quot;Open the broadsheet&quot; permission. Ask an administrator if you need it.
            </Typography>
          </Card>
        )}

        {canBuild && !ready && (
          <Card sx={{ p: 6, textAlign: 'center' }}>
            <Iconify icon="eva:clipboard-outline" width={40} sx={{ color: 'text.disabled', mb: 1 }} />
            <Typography variant="subtitle1">Choose a class</Typography>
            <Typography variant="body2" color="text.secondary">
              Select the {missingFilters.join(', ')} to open its broadsheet.
            </Typography>
          </Card>
        )}

        {ready && builderQuery.isLoading && <LinearProgress />}
        {ready && builderQuery.isError && <Alert severity="warning">{errorText(builderQuery.error, 'Could not load the broadsheet')}</Alert>}

        {meta && (
          <>
            {/* Workflow */}
            <Card sx={{ mb: 2 }}>
              <Stack direction={{ xs: 'column', md: 'row' }}>
                <Step
                  number={1}
                  title="Scores"
                  done={totals.students > 0 && totals.complete === totals.students}
                  value={totals.students ? `${Math.round((totals.complete / totals.students) * 100)}%` : '—'}
                  caption={`${totals.complete} of ${totals.students} course scores complete${totals.setupIssues ? ` · ${totals.setupIssues} course(s) not set up` : ''}`}
                />
                <Step
                  number={2}
                  title="Draft results"
                  done={totalResults > 0 && pendingCompute === 0}
                  value={totalResults}
                  caption={pendingCompute ? `${totals.unsaved} not computed · ${totals.stale} out of date` : 'Up to date with the scores'}
                  action={
                    permissions.compute && (
                      <Button size="small" variant={pendingCompute ? 'contained' : 'outlined'} startIcon={<Iconify icon="mdi:calculator-variant-outline" />} onClick={() => { setComputeOutcome(null); setComputeOpen(true); }}>
                        Compute drafts
                      </Button>
                    )
                  }
                />
                <Step
                  number={3}
                  title="Approved"
                  done={totalResults > 0 && totals.draft === 0}
                  value={totals.approved + totals.published}
                  caption={totals.draft ? `${totals.draft} draft(s) waiting` : 'Approved results are locked'}
                  action={
                    check(PERMISSIONS.APPROVE_RESULT) && (
                      <Button size="small" variant={totals.draft && !pendingCompute ? 'contained' : 'outlined'} color="info" disabled={!totals.draft} onClick={() => openStatus('approve')}>
                        Approve drafts
                      </Button>
                    )
                  }
                />
                <Step
                  number={4}
                  title="Published"
                  done={totalResults > 0 && totals.published === totalResults}
                  value={totals.published}
                  caption={
                    totals.approved
                      ? `${totals.approved} approved, not yet published${classPublish.heldBack ? ` · ${classPublish.heldBack} with incomplete scores` : ''}`
                      : 'Visible on the student portal'
                  }
                  action={
                    canPublish && classPublish.approved > 0 && (
                      <Typography variant="caption" color="success.dark" sx={{ display: 'block' }}>
                        Tick students or courses below to publish them
                      </Typography>
                    )
                  }
                />
              </Stack>
              {/* Repeating the class: who reached the limit of failed courses this session */}
              {repeatSummary && (
                <>
                  <Divider />
                  <Stack direction="row" flexWrap="wrap" alignItems="center" gap={1} sx={{ px: 2, py: 1.5 }}>
                    <Typography variant="subtitle2" sx={{ mr: 0.5 }}>
                      Repeating the class
                    </Typography>
                    <Chip size="small" color={repeatSummary.repeat ? 'error' : 'default'} label={`${repeatSummary.repeat} to decide`} />
                    {repeatSummary.confirmed > 0 && <Chip size="small" variant="outlined" color="error" label={`${repeatSummary.confirmed} repeating`} />}
                    {repeatSummary.waived > 0 && <Chip size="small" variant="outlined" color="info" label={`${repeatSummary.waived} may move on`} />}
                    {owing.length > 0 && <Chip size="small" variant="outlined" color="warning" label={`${owing.length} can't move up`} />}
                    {repeatSummary.open > 0 && <Chip size="small" variant="outlined" label={`${repeatSummary.open} still open`} />}
                    <Typography variant="caption" color="text.secondary" sx={{ flex: 1, minWidth: 240 }}>
                      {scheme?.repeatRule?.enabled
                        ? `${scheme.repeatRule.failThreshold} or more published courses failed in the session, both semesters, means repeating the class: no resits until someone decides. Below that, failed courses are resat, and a student who owes one with no resit left can't move up.`
                        : 'The repeat rule is off for this programme now; earlier decisions still stand.'}
                    </Typography>
                    {permissions.repeat && undecided.length > 0 && (
                      <Button size="small" variant="contained" color="error" onClick={() => setRepeating(undecided)}>
                        Decide on {undecided.length}
                      </Button>
                    )}
                    {permissions.repeat && owing.length > 0 && (
                      <Button size="small" variant="outlined" color="warning" onClick={() => setRepeating(owing)}>
                        Review {owing.length} who can&apos;t move up
                      </Button>
                    )}
                  </Stack>
                </>
              )}
              {/* Exam outcome: how many passed, passed with courses to resit, or failed this sitting */}
              {outcomeOn && (
                <>
                  <Divider />
                  <Stack direction="row" flexWrap="wrap" alignItems="center" gap={1} sx={{ px: 2, py: 1.5 }}>
                    <Typography variant="subtitle2" sx={{ mr: 0.5 }}>
                      Exam outcome
                    </Typography>
                    <Chip size="small" color="success" label={`${outcomeSummary.pass} ${outcomeLabels.pass}`} />
                    <Chip
                      size="small"
                      color="warning"
                      label={`${outcomeSummary.pass_co} ${outcomeLabels.passCarryOver}`}
                    />
                    <Chip size="small" color="error" label={`${outcomeSummary.fail} ${outcomeLabels.fail}`} />
                    {outcomeSummary.none > 0 && (
                      <Chip size="small" variant="outlined" label={`${outcomeSummary.none} without results`} />
                    )}
                    <Typography variant="caption" color="text.secondary">
                      {outcomeRule?.failThreshold ?? 3} or more failed courses in a{' '}
                      {outcomeRule?.scope === 'session' ? 'session' : 'semester'} fails
                      {provisionalOutcomes > 0
                        ? ` · ${provisionalOutcomes} provisional until every result is published`
                        : ''}
                    </Typography>
                  </Stack>
                </>
              )}
            </Card>

            {/* Courses */}
            <Card sx={{ mb: 2 }}>
              <Stack direction="row" alignItems="center" sx={{ px: 2, py: 1.5, cursor: 'pointer' }} onClick={() => setShowCourses((v) => !v)}>
                <Typography variant="subtitle1" sx={{ flex: 1 }}>
                  Courses ({meta.courses.length})
                </Typography>
                <Iconify icon={showCourses ? 'eva:chevron-up-fill' : 'eva:chevron-down-fill'} />
              </Stack>
              <Collapse in={showCourses}>
                <Box sx={{ overflowX: 'auto' }}>
                  <CourseReadiness
                    courses={meta.courses}
                    sessionId={sessionId}
                    selected={selectedCourses}
                    onToggle={canPublish ? toggleCourse : undefined}
                    stateOf={(courseId) => courseStates.get(courseId) || { eligible: false, ready: 0, blockers: [] }}
                  />
                </Box>
              </Collapse>
            </Card>

            {/* Publish a selection */}
            {canPublish && (
              <Alert
                severity={hasSelection ? 'success' : 'info'}
                icon={<Iconify icon={hasSelection ? 'eva:checkmark-square-2-outline' : 'eva:info-outline'} />}
                sx={{ mb: 2, alignItems: 'center', position: 'sticky', top: 8, zIndex: 5 }}
                action={
                  hasSelection && (
                    <Stack direction="row" spacing={1}>
                      <Button size="small" color="inherit" onClick={clearSelection}>
                        Clear
                      </Button>
                      {canApprovePublish && selectionPublish.withDrafts.draft > 0 && (
                        <Button size="small" variant="outlined" color="success" onClick={() => openStatus('publish', { selection: true, approveDrafts: true })}>
                          Approve &amp; publish
                        </Button>
                      )}
                      <Button size="small" variant="contained" color="success" disabled={!selectionPublish.approvedOnly.approved} onClick={() => openStatus('publish', { selection: true })}>
                        Publish selected
                      </Button>
                    </Stack>
                  )
                }
              >
                {hasSelection ? (
                  <>
                    <strong>{selectionLabel} selected</strong> · {selectionPublish.withDrafts.approved} approved
                    {canApprovePublish ? ` and ${selectionPublish.withDrafts.draft} draft` : ''} result(s) ready to publish
                    {selectionPublish.withDrafts.heldBack ? ` · ${selectionPublish.withDrafts.heldBack} held back (incomplete scores)` : ''}
                  </>
                ) : (
                  'To publish only some results, tick students on the broadsheet and/or courses above. Only students and courses whose score sheets are complete can be ticked.'
                )}
              </Alert>
            )}

            {/* Broadsheet */}
            <Card>
              <Stack direction="row" flexWrap="wrap" gap={1.5} alignItems="center" sx={{ p: 2 }}>
                <Typography variant="subtitle1">Broadsheet</Typography>
                <Typography variant="body2" color="text.secondary">
                  {meta.totalStudents} students · {[meta.program?.name, meta.classLevel?.name, semester].filter(Boolean).join(' · ')}
                </Typography>
                <Box sx={{ flex: 1 }} />
                <TextField
                  size="small"
                  placeholder="Search name or reg no"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  sx={{ width: 220 }}
                  InputProps={{
                    startAdornment: (
                      <InputAdornment position="start">
                        <Iconify icon="eva:search-fill" sx={{ color: 'text.disabled' }} />
                      </InputAdornment>
                    ),
                  }}
                />
                {outcomeOn && (
                  <FormControlLabel
                    control={
                      <Switch
                        size="small"
                        color="error"
                        checked={failedOnly}
                        onChange={(e) => setFailedOnly(e.target.checked)}
                      />
                    }
                    label={`${outcomeLabels.fail} only`}
                  />
                )}
                {repeatSummary && (
                  <FormControlLabel
                    control={<Switch size="small" color="error" checked={repeatOnly} onChange={(e) => setRepeatOnly(e.target.checked)} />}
                    label="Held back only"
                  />
                )}
                <FormControlLabel control={<Switch size="small" checked={showBreakdown} onChange={(e) => setShowBreakdown(e.target.checked)} />} label="Show assessment scores" />
              </Stack>
              {scheme && (
                <Stack direction="row" spacing={0.5} alignItems="center" flexWrap="wrap" useFlexGap sx={{ px: 2, pb: 1.5 }}>
                  <Typography variant="caption" sx={{ fontWeight: 600, mr: 0.5 }}>
                    {scheme.name} · pass mark {scheme.passMark}:
                  </Typography>
                  {scheme.bands.map((b) => (
                    <Chip key={b.grade} size="small" variant="outlined" color={gradeTone(b.grade, scheme)} label={`${b.grade} ${b.minScore}–${b.maxScore}`} sx={{ height: 20 }} />
                  ))}
                  <Typography variant="caption" color="text.secondary" sx={{ ml: 1 }}>
                    Italic = computed, not saved · click a cell for details
                  </Typography>
                </Stack>
              )}
              {builderQuery.isFetching && <LinearProgress sx={{ height: 2 }} />}
              <TableContainer sx={{ maxHeight: 'calc(100vh - 220px)' }}>
                <Table stickyHeader size="small" sx={{ '& td, & th': { borderRight: 1, borderColor: 'divider', whiteSpace: 'nowrap' } }}>
                  <TableHead>
                    <TableRow>
                      {canPublish && (
                        <TableCell padding="checkbox" sx={{ ...STICKY(0, true), minWidth: CHECK_WIDTH }}>
                          <Tooltip title="Select every student whose score sheets are complete">
                            <span>
                              <Checkbox
                                size="small"
                                checked={allVisibleSelected}
                                indeterminate={someVisibleSelected && !allVisibleSelected}
                                disabled={!eligibleVisible.length && !someVisibleSelected}
                                onChange={toggleAllVisible}
                              />
                            </span>
                          </Tooltip>
                        </TableCell>
                      )}
                      <TableCell sx={{ ...STICKY(lead, true), minWidth: 44 }}>#</TableCell>
                      <TableCell sx={{ ...STICKY(lead + 44, true), minWidth: 120 }}>Reg No</TableCell>
                      <TableCell sx={{ minWidth: 180 }}>Name</TableCell>
                      {courseColumns.map((course) => (
                        <React.Fragment key={course.courseId}>
                          {showBreakdown &&
                            course.assessments.map((a) => (
                              <TableCell key={a.assessmentId} align="center" sx={{ minWidth: 56, bgcolor: 'grey.50' }}>
                                <Typography variant="caption" sx={{ fontWeight: 600 }}>
                                  {a.type}
                                </Typography>
                                <Typography variant="caption" display="block" color="text.secondary">
                                  /{a.maxScore}
                                </Typography>
                              </TableCell>
                            ))}
                          <TableCell align="center" sx={{ minWidth: 110 }}>
                            <Tooltip title={`${course.courseName} · ${course.credit} units`}>
                              <span>{course.courseCode}</span>
                            </Tooltip>
                            <Typography variant="caption" display="block" color="text.secondary">
                              {course.credit} units
                            </Typography>
                          </TableCell>
                        </React.Fragment>
                      ))}
                      <TableCell align="center" sx={{ minWidth: 64 }}>GPA</TableCell>
                      <TableCell align="center" sx={{ minWidth: 64 }}>CGPA</TableCell>
                      <TableCell sx={{ minWidth: 130 }}>Class</TableCell>
                      {outcomeOn && <TableCell sx={{ minWidth: 150 }}>Outcome</TableCell>}
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {visible.map((student, i) => {
                      const state = studentStates.get(student.studentId);
                      const checked = selectedStudents.has(student.studentId);
                      return (
                      <TableRow key={student.studentId} hover selected={checked}>
                        {canPublish && (
                          <TableCell padding="checkbox" sx={STICKY(0)}>
                            <Tooltip title={selectTip(state, checked)} placement="right">
                              <span>
                                <Checkbox size="small" checked={checked} disabled={!checked && !state.eligible} onChange={() => toggleStudent(student.studentId)} />
                              </span>
                            </Tooltip>
                          </TableCell>
                        )}
                        <TableCell sx={{ ...STICKY(lead), color: 'text.secondary' }}>{i + 1}</TableCell>
                        <TableCell sx={STICKY(lead + 44)}>{student.regNumber}</TableCell>
                        <TableCell>
                          {student.name}
                          {student.outstanding?.length > 0 && (
                            <Tooltip title={`Failed, not yet passed: ${student.outstanding.join(', ')}. Record resit scores under Courses › Resit scores.`}>
                              <Chip size="small" color="warning" variant="outlined" label={`${student.outstanding.length} to resit`} sx={{ ml: 0.75, height: 18 }} />
                            </Tooltip>
                          )}
                          {student.finallyFailed?.length > 0 && (
                            <Tooltip title={`Failed with no resit left: ${student.finallyFailed.join(', ')}`}>
                              <Chip size="small" color="error" variant="outlined" label={`${student.finallyFailed.length} failed`} sx={{ ml: 0.75, height: 18 }} />
                            </Tooltip>
                          )}
                          <RepeatChip
                            repeat={student.repeat}
                            onClick={permissions.repeat && ['repeat', 'owing'].includes(student.repeat?.status) && !student.repeat.decision ? () => setRepeating([student]) : undefined}
                            sx={{ ml: 0.75 }}
                          />
                        </TableCell>
                        {student.courses.map((course) => (
                          <React.Fragment key={course.courseId}>
                            {showBreakdown &&
                              course.assessments.map((a) => (
                                <TableCell key={a.assessmentId} align="center" sx={{ color: a.score == null ? 'text.disabled' : 'text.secondary', bgcolor: 'grey.50' }}>
                                  {a.score ?? '—'}
                                </TableCell>
                              ))}
                            <ResultCell
                              course={course}
                              scheme={scheme}
                              onOpen={(anchorEl) => setPopover({ anchorEl, studentId: student.studentId, courseId: course.courseId, carry: false })}
                              onHistory={() => openRevision(student, course, false, 'history')}
                            />
                          </React.Fragment>
                        ))}
                        <TableCell align="center" sx={{ fontWeight: 600 }}>{formatGpa(student.gpa, scheme)}</TableCell>
                        <TableCell align="center">{formatGpa(student.cgpa, scheme)}</TableCell>
                        <TableCell>
                          {student.classification ? (
                            <Chip size="small" label={student.classification.name} color={classTone(student.classification, scheme)} variant="outlined" />
                          ) : (
                            '—'
                          )}
                        </TableCell>
                        {outcomeOn && (
                          <TableCell>
                            {student.outcome ? <OutcomeChip outcome={student.outcome} /> : '—'}
                          </TableCell>
                        )}
                      </TableRow>
                      );
                    })}
                    {!visible.length && (
                      <TableRow>
                        <TableCell colSpan={(canPublish ? 7 : 6) + courseColumns.length + (outcomeOn ? 1 : 0)} sx={{ py: 5, textAlign: 'center' }}>
                          <Typography variant="body2" color="text.secondary">
                            {emptyText}
                          </Typography>
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </TableContainer>
            </Card>

            {carryOverRows.length > 0 && (
              <Card sx={{ mt: 2 }}>
                <Box sx={{ p: 2, pb: 1 }}>
                  <Typography variant="subtitle1">Earlier retakes ({carryOverRows.length})</Typography>
                  <Typography variant="body2" color="text.secondary">
                    Courses from other levels recorded in this sitting before resits replaced carry-overs. Failed courses are now resat under Courses › Resit scores and keep their original sitting.
                  </Typography>
                </Box>
                <TableContainer>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Reg No</TableCell>
                        <TableCell>Name</TableCell>
                        <TableCell>Course</TableCell>
                        <TableCell>Assessments</TableCell>
                        <TableCell align="center">Result</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {carryOverRows.map(({ stu, course }) => (
                        <TableRow key={`${stu.studentId}-${course.courseId}`} hover>
                          <TableCell>{stu.regNumber}</TableCell>
                          <TableCell>{stu.name}</TableCell>
                          <TableCell>
                            {course.courseCode} · {course.courseName}
                          </TableCell>
                          <TableCell>{course.assessments.map((a) => `${a.type} ${a.score ?? '—'}/${a.maxScore}`).join(' · ') || '—'}</TableCell>
                          <ResultCell
                            course={course}
                            scheme={scheme}
                            onOpen={(anchorEl) => setPopover({ anchorEl, studentId: stu.studentId, courseId: course.courseId, carry: true })}
                            onHistory={() => openRevision(stu, course, true, 'history')}
                          />
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              </Card>
            )}
          </>
        )}
      </Box>

      <ResultCellPopover
        anchorEl={popover?.anchorEl}
        student={popoverStudent}
        course={popoverCourse}
        scheme={scheme}
        sessionId={sessionId}
        permissions={permissions}
        busy={busy}
        onClose={() => setPopover(null)}
        onOverride={saveOverride}
        onUseComputed={saveComputed}
        onDelete={deleteDraft}
        onReopen={permissions.reopen ? (_student, course) => setReopen({ ids: [course.resultId] }) : undefined}
        onRevise={
          permissions.revise
            ? (student, course, kind) => openRevision(student, course, popover?.carry, 'change', kind)
            : undefined
        }
        onHistory={(student, course) => openRevision(student, course, popover?.carry, 'history')}
        onFail={
          permissions.fail
            ? (student, course, withdraw) => {
                setFailing({ studentId: student.studentId, courseId: course.courseId, carry: Boolean(popover?.carry), withdraw });
                setPopover(null);
              }
            : undefined
        }
      />

      <FailDecisionDialog
        open={Boolean(failing)}
        student={failingStudent || undefined}
        course={failingCourse || undefined}
        sessionId={sessionId}
        result={
          failingCourse?.resultId
            ? {
                status: failingCourse.status,
                score: failingCourse.finalScore,
                grade: failingCourse.finalGrade,
                isPass: failingCourse.isPass,
                isResit: failingCourse.isResit,
                failDecision: failingCourse.failDecision,
              }
            : null
        }
        reasons={meta?.failReasons}
        withdraw={Boolean(failing?.withdraw)}
        onClose={() => setFailing(null)}
        onDone={(message, warnings) => {
          enqueueSnackbar(message, { variant: 'success' });
          warnings.forEach((w) => enqueueSnackbar(w, { variant: 'warning', autoHideDuration: 10000 }));
          setFailing(null);
          reload();
        }}
      />

      <RepeatDialog
        open={Boolean(repeating)}
        students={repeating || []}
        classLevelId={classId}
        sessionId={sessionId}
        sessionName={meta?.session?.name}
        onClose={() => setRepeating(null)}
        onDone={reload}
      />

      <RevisionDialog
        open={Boolean(revising)}
        resultId={revising?.resultId}
        student={revisingStudent}
        course={revisingCourse}
        scheme={scheme}
        canRevise={permissions.revise}
        view={revising?.view}
        initialKind={revising?.kind || 'correction'}
        onClose={() => setRevising(null)}
        onRevised={revised}
      />

      <ReopenDialog
        open={Boolean(reopen)}
        students={students}
        initialIds={reopen?.ids}
        busy={busy === 'reopen'}
        onClose={() => setReopen(null)}
        onSubmit={reopenResults}
      />

      <ResultActivityDrawer
        open={activityOpen}
        onClose={() => setActivityOpen(false)}
        programId={programId}
        classId={classId}
        sessionId={sessionId}
        semester={semester}
        title={[meta?.program?.name, meta?.classLevel?.name, semester].filter(Boolean).join(' · ')}
        students={students}
      />

      {/* Compute drafts */}
      <Dialog open={computeOpen} onClose={() => busy !== 'compute-all' && setComputeOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Compute draft results</DialogTitle>
        <DialogContent>
          {computeOutcome ? (
            <Stack spacing={1.5} sx={{ pt: 1 }}>
              <Alert severity="success">
                {computeOutcome.created + computeOutcome.updated} draft result(s) computed ({computeOutcome.created} new, {computeOutcome.updated} updated).
              </Alert>
              {computeOutcome.notes?.map((n) => (
                <Alert key={n} severity="info">
                  {n}
                </Alert>
              ))}
              {computeOutcome.errors?.map((e) => (
                <Alert key={e} severity="error">
                  {e}
                </Alert>
              ))}
            </Stack>
          ) : (
            <Stack spacing={1.5} sx={{ pt: 1 }}>
              <Typography variant="body2">
                Works out every student&apos;s course totals from the saved assessment scores, for the class&apos;s courses, and saves them as drafts graded with {scheme?.name || 'the programme’s grading scheme'}.
                Approved and published results, resit scores and fail decisions are kept.
              </Typography>
              <FormControlLabel
                control={<Checkbox checked={computeOptions.includeIncomplete} onChange={(e) => setComputeOptions((o) => ({ ...o, includeIncomplete: e.target.checked }))} />}
                label={<Typography variant="body2">Include students with missing scores (a missing score counts as 0)</Typography>}
              />
              <FormControlLabel
                control={<Checkbox checked={computeOptions.replaceOverrides} onChange={(e) => setComputeOptions((o) => ({ ...o, replaceOverrides: e.target.checked }))} />}
                label={<Typography variant="body2">Replace scores typed in on the broadsheet with the computed totals</Typography>}
              />
            </Stack>
          )}
        </DialogContent>
        <DialogActions>
          <Button color="inherit" onClick={() => setComputeOpen(false)} disabled={busy === 'compute-all'}>
            {computeOutcome ? 'Close' : 'Cancel'}
          </Button>
          {!computeOutcome && (
            <LoadingButton variant="contained" loading={busy === 'compute-all'} onClick={runCompute}>
              Compute drafts
            </LoadingButton>
          )}
        </DialogActions>
      </Dialog>

      {/* Approve / publish / reopen */}
      <Dialog open={Boolean(statusAction)} onClose={() => busy !== 'status' && setStatusAction(null)} maxWidth="sm" fullWidth>
        <DialogTitle>
          {statusAction === 'approve' && 'Approve draft results'}
          {statusAction === 'publish' && (statusScope.approveDrafts ? 'Approve and publish results' : 'Publish results')}
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            {statusAction === 'approve' && (
              <>
                <Typography variant="body2">
                  Approve the {totals.draft} draft result(s) of this class. Approved results are locked: their scores can&apos;t
                  change unless they are reopened.
                </Typography>
                {pendingCompute > 0 && (
                  <Alert severity="warning">
                    {totals.unsaved} course total(s) have not been computed and {totals.stale} draft(s) are out of date. Compute
                    drafts first; results that are out of date or incomplete are held back.
                  </Alert>
                )}
              </>
            )}
            {statusAction === 'publish' && (
              <>
                <Typography variant="body2">
                  {statusScope.selection ? `For the ${selectionLabel} selected: publish` : 'Publish'} the {publishPreview.approved} approved result(s)
                  {statusScope.approveDrafts ? ` and approve and publish the ${publishPreview.draft} draft result(s)` : ''} whose score
                  sheets are complete. Students will see them on the student portal.
                </Typography>
                {publishPreview.heldBack > 0 && (
                  <Alert severity="info">
                    {publishPreview.heldBack} result(s) will be held back because their score sheets are incomplete or the drafts are out
                    of date. Finish the scores (and compute drafts again) to publish them later.
                  </Alert>
                )}
              </>
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button color="inherit" onClick={() => setStatusAction(null)} disabled={busy === 'status'}>
            Cancel
          </Button>
          <LoadingButton
            variant="contained"
            loading={busy === 'status'}
            onClick={changeStatus}
            color={{ approve: 'info', publish: 'success' }[statusAction] || 'primary'}
          >
            {statusAction === 'approve' && 'Approve'}
            {statusAction === 'publish' && 'Publish'}
          </LoadingButton>
        </DialogActions>
      </Dialog>
    </Container>
  );
}
