import * as Yup from 'yup';
import PropTypes from 'prop-types';
import { useFormik } from 'formik';
import { useSnackbar } from 'notistack';
import { useMemo, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

import { Add, Delete } from '@mui/icons-material';
import LoadingButton from '@mui/lab/LoadingButton';
import {
  Box,
  Grid,
  Fade,
  Modal,
  Stack,
  Table,
  Paper,
  Select,
  Button,
  Divider,
  Backdrop,
  useTheme,
  MenuItem,
  TableRow,
  TextField,
  TableBody,
  TableCell,
  TableHead,
  Typography,
  InputLabel,
  IconButton,
  FormControl,
  useMediaQuery,
  FormHelperText,
  TableContainer,
} from '@mui/material';

import useActiveSession from 'src/hooks/use-active-session';

import { toProgrammeOptions } from 'src/utils/format-programme';

import CustomSelect from 'src/components/select';

import { FeeApi, StudentApi, programApi, classLevelApi } from '../../api';

const FEE_TYPE = [
  { name: 'Tuition', _id: 'Tuition' },
  { name: 'Hostel', _id: 'Hostel' },
  { name: 'Laboratory', _id: 'Laboratory' },
  { name: 'Others', _id: 'Others' },
];

const SEMESTER_OPTIONS = [
  { name: 'First Semester', _id: 'First Semester' },
  { name: 'Second Semester', _id: 'Second Semester' },
];

const GATEWAY_OPTIONS = [
  { name: 'Paystack', _id: 'Paystack' },
  { name: 'Yusr (bank transfer)', _id: 'Yusr' },
  { name: 'Flutterwave', _id: 'Flutterwave' },
  { name: 'Paypal', _id: 'Paypal' },
  { name: 'Stripe', _id: 'Stripe' },
];

const AddFee = ({ open, setOpen }) => {
  const queryClient = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
  const { sessionId: activeSessionId, sessions } = useActiveSession();
  const sessionOptions = useMemo(
    () => sessions.map((s) => ({ _id: s._id, name: `${s.name || s.code}${s.isCurrent ? ' (current)' : ''}` })),
    [sessions]
  );

  const { data: programOptions } = useQuery({
    queryKey: ['programs'],
    queryFn: programApi.getPrograms,
  });

  const programSelectData = useMemo(() => toProgrammeOptions(programOptions), [programOptions]);

  const { data: classLevelOptions } = useQuery({
    queryKey: ['classlevel'],
    queryFn: classLevelApi.getClassLevels,
  });

  const { data: studentOptions } = useQuery({
    queryKey: ['students'],
    queryFn: () => StudentApi.getStudents(),
  });

  const formattedStudentOptions = useMemo(() => {
    if (!studentOptions) {
      return [];
    }

    return studentOptions.map((student) => {
      const identifier = student?._id || student?.id;
      const regNumber = student?.regNumber || student?.registrationNumber;
      const fullName =
        [student?.firstName, student?.lastName].filter(Boolean).join(' ') ||
        student?.email ||
        identifier;
      const displayName = regNumber ? `${fullName} (${regNumber})` : fullName;

      return {
        _id: identifier,
        name: displayName,
        regNumber,
      };
    });
  }, [studentOptions]);

  const { mutate, isPending } = useMutation({
    mutationFn: FeeApi.createFee,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['fees'] });
      enqueueSnackbar({ message: 'Fee added successfully', variant: 'success' });
      formik.resetForm();
      setOpen(false);
    },
    onError: (error) => {
      const errorMessage = error.message || 'An error occurred while creating the fee';
      enqueueSnackbar({ message: errorMessage, variant: 'error' });
    },
  });

  const validationSchema = Yup.object({
    name: Yup.string().required('Fee name is required'),
    description: Yup.string(),
    items: Yup.array()
      .of(
        Yup.object().shape({
          name: Yup.string().required('Item name is required'),
          quantity: Yup.number().required('Quantity is required').min(0.01, 'Quantity must be greater than 0'),
          price: Yup.number().required('Price is required').min(0, 'Price must be non-negative'),
        })
      )
      .min(1, 'Add at least one item'),
    dueDate: Yup.date().required('Due date is required'),
    session: Yup.string().required('Session is required'),
    programs: Yup.array().required('Program(s) are required'),
    classLevels: Yup.array().required('Class level(s) are required'),
    feeType: Yup.string().required('Fee type is required'),
    status: Yup.string(),
    semester: Yup.string().oneOf(['First Semester', 'Second Semester'], 'Invalid semester'),
    gateway: Yup.array().of(Yup.string().oneOf(['Paystack', 'Yusr', 'Flutterwave', 'Paypal', 'Stripe'], 'Invalid gateway')),
    students: Yup.array().of(Yup.string()),
    users: Yup.array().of(Yup.string()),
  });

  const formik = useFormik({
    initialValues: {
      name: '',
      description: '',
      amount: '',
      dueDate: '',
      session: '',
      programs: [],
      classLevels: [],
      feeType: '',
      status: '',
      semester: '',
      gateway: ['Paystack'],
      currentItem: { name: '', quantity: '', price: '' },
      items: [],
      students: [],
      users: [],
    },
    validationSchema,
    onSubmit: (values) => {
      const { students, users, items, amount, currentItem, ...rest } = values;

      const payload = {
        ...rest,
        students: students.filter((student) => student && student.trim() !== ''),
        users: users.filter((user) => user && user.trim() !== ''),
        items: items.map((item) => ({
          name: item.name,
          quantity: Number(item.quantity),
          price: Number(item.price),
        })),
      };

      mutate(payload);
    },
  });

  // New fees default to the session selected in the header (or the current one).
  useEffect(() => {
    const fallback = activeSessionId || sessions.find((s) => s.isCurrent)?._id || '';
    if (open && !formik.values.session && fallback) formik.setFieldValue('session', fallback);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, activeSessionId, sessions]);

  const totalFromItems = useMemo(() => {
    const items = formik?.values?.items || [];
    return items.reduce((sum, item) => sum + Number(item.quantity || 0) * Number(item.price || 0), 0);
  }, [formik.values.items]);

  const addItem = () => {
    const { name, quantity, price } = formik.values.currentItem;
    
    // Validate item before adding
    if (!name || !name.trim()) {
      enqueueSnackbar({ message: 'Item name is required', variant: 'error' });
      return;
    }
    
    const numQuantity = Number(quantity);
    const numPrice = Number(price);
    
    if (!quantity || numQuantity <= 0) {
      enqueueSnackbar({ message: 'Quantity must be greater than 0', variant: 'error' });
      return;
    }
    
    if (price === '' || numPrice < 0) {
      enqueueSnackbar({ message: 'Price must be non-negative', variant: 'error' });
      return;
    }
    
    // Add validated item. One setValues call so validation sees the new item (two
    // setFieldValue calls validate the second against stale values).
    formik.setValues({
      ...formik.values,
      items: [...formik.values.items, { name: name.trim(), quantity: numQuantity, price: numPrice }],
      currentItem: { name: '', quantity: '', price: '' },
    });
  };

  const itemsError = formik.submitCount > 0 && typeof formik.errors.items === 'string' ? formik.errors.items : '';

  const handleModalClose = () => {
    setOpen(false);
    formik.resetForm(); // Reset form when modal closes
  };

  const modalStyle = {
    position: 'absolute',
    top: '50%',
    left: '50%',
    transform: 'translate(-50%, -50%)',
    width: isMobile ? '90%' : '60%',
    maxWidth: '800px',
    bgcolor: 'background.paper',
    boxShadow: 24,
    p: 4,
    maxHeight: '90vh',
    overflow: 'auto',
  };

  return (
    <Modal
        open={open}
        onClose={handleModalClose}
        closeAfterTransition
        keepMounted={false}
        slots={{ backdrop: Backdrop }}
        slotProps={{ backdrop: { timeout: 500 } }}
      >
        <Fade in={open}>
          <Box sx={modalStyle}>
            <Typography variant="h5" align="center" gutterBottom>
              Add New Fee
            </Typography>
            <Box component="form" onSubmit={formik.handleSubmit}>
              <Stack spacing={4}>
                <Grid container spacing={2}>
                  <Grid item xs={12} sm={6}>
                    <TextField
                      label="Fee Name"
                      name="name"
                      fullWidth
                      value={formik.values.name}
                      onChange={formik.handleChange}
                      error={formik.touched.name && Boolean(formik.errors.name)}
                      helperText={formik.touched.name && formik.errors.name}
                    />
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <TextField
                      label="Description"
                      name="description"
                      fullWidth
                      multiline
                      value={formik.values.description}
                      onChange={formik.handleChange}
                      error={formik.touched.description && Boolean(formik.errors.description)}
                      helperText={formik.touched.description && formik.errors.description}
                    />
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <TextField
                      label="Total amount"
                      name="amount"
                      type="text"
                      fullWidth
                      InputLabelProps={{ shrink: true }}
                      value={
                        formik.values.items.length
                          ? totalFromItems.toLocaleString(undefined, {
                              minimumFractionDigits: 0,
                              maximumFractionDigits: 2,
                            })
                          : ''
                      }
                      placeholder="—"
                      error={Boolean(itemsError)}
                      helperText={
                        itemsError || 'Quantity × price per row. Only line items are sent; amount is set on the server.'
                      }
                      disabled
                      sx={{
                        '& .MuiInputBase-input.Mui-disabled': {
                          WebkitTextFillColor: theme.palette.text.primary,
                          color: theme.palette.text.primary,
                        },
                      }}
                    />
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <TextField
                      label="Due Date"
                      name="dueDate"
                      type="date"
                      fullWidth
                      InputLabelProps={{ shrink: true }}
                      value={formik.values.dueDate}
                      onChange={formik.handleChange}
                      error={formik.touched.dueDate && Boolean(formik.errors.dueDate)}
                      helperText={formik.touched.dueDate && formik.errors.dueDate}
                    />
                  </Grid>

                  <Grid item xs={12} sm={6}>
                    <CustomSelect
                      data={programSelectData}
                      label="Program(s)"
                      name="programs"
                      formik={formik}
                      multiple
                    />
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <CustomSelect
                      data={classLevelOptions}
                      label="ClassLevel(s)"
                      name="classLevels"
                      formik={formik}
                      multiple
                    />
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <CustomSelect
                      data={formattedStudentOptions}
                      label="Student(s)"
                      name="students"
                      formik={formik}
                      multiple
                      showSelectedCount
                      disabled={!formattedStudentOptions.length}
                    />
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <CustomSelect data={sessionOptions} label="Session" name="session" formik={formik} />
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <CustomSelect data={FEE_TYPE} label="Fee Type" name="feeType" formik={formik} />
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <FormControl
                      fullWidth
                      error={formik.touched.status && Boolean(formik.errors.status)}
                    >
                      <InputLabel>Status</InputLabel>
                      <Select
                        label="Status"
                        name="status"
                        value={formik.values.status}
                        onChange={formik.handleChange}
                      >
                        <MenuItem value="Pending">Pending</MenuItem>
                        <MenuItem value="Active">Active</MenuItem>
                        <MenuItem value="Overdue">Overdue</MenuItem>
                      </Select>
                      <FormHelperText>
                        {formik.touched.status && formik.errors.status}
                      </FormHelperText>
                    </FormControl>
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <CustomSelect
                      data={SEMESTER_OPTIONS}
                      label="Semester"
                      name="semester"
                      formik={formik}
                    />
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <CustomSelect
                      data={GATEWAY_OPTIONS}
                      label="Payment Gateway(s)"
                      name="gateway"
                      formik={formik}
                      multiple
                      showSelectedCount
                    />
                  </Grid>
                  <Divider sx={{ my: 5 }} />

                  <Grid item xs={12}>
                    <Typography variant="h6" gutterBottom>
                      Items (add at least one; total amount is calculated from the list below)
                    </Typography>

                    <Stack direction="row" spacing={2} alignItems="center">
                      <TextField
                        label="Item Name"
                        name="currentItem.name"
                        fullWidth
                        value={formik.values.currentItem.name}
                        onChange={formik.handleChange}
                      />
                      <TextField
                        label="Quantity"
                        name="currentItem.quantity"
                        type="number"
                        fullWidth
                        value={formik.values.currentItem.quantity}
                        onChange={formik.handleChange}
                      />
                      <TextField
                        label="Price"
                        name="currentItem.price"
                        type="number"
                        fullWidth
                        value={formik.values.currentItem.price}
                        onChange={formik.handleChange}
                      />
                      <IconButton color="primary" onClick={addItem}>
                        <Add />
                      </IconButton>
                    </Stack>

                    <TableContainer
                      component={Paper}
                      sx={{ marginTop: 2, borderRadius: 2, boxShadow: 1 }}
                    >
                      <Table size="small">
                        <TableHead>
                          <TableRow>
                            <TableCell>Item Name</TableCell>
                            <TableCell align="center">Quantity</TableCell>
                            <TableCell align="center">Price</TableCell>
                            <TableCell align="center">Actions</TableCell>
                          </TableRow>
                        </TableHead>
                        <TableBody>
                          {formik.values.items.map((item, index) => (
                            <TableRow key={index}>
                              <TableCell>{item.name}</TableCell>
                              <TableCell align="center">{item.quantity}</TableCell>
                              <TableCell align="center">{item.price}</TableCell>
                              <TableCell align="center">
                                <IconButton
                                  color="error"
                                  onClick={() => {
                                    const updatedItems = formik.values.items.filter(
                                      (_, i) => i !== index
                                    );
                                    formik.setFieldValue('items', updatedItems);
                                  }}
                                >
                                  <Delete />
                                </IconButton>
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </TableContainer>
                  </Grid>
                </Grid>

                <Stack direction="row" justifyContent="flex-end" spacing={2} mt={4}>
                  <Button onClick={handleModalClose}>Cancel</Button>
                  <LoadingButton loading={isPending} variant="contained" type="submit">
                    Add Fee
                  </LoadingButton>
                </Stack>
              </Stack>
            </Box>
          </Box>
        </Fade>
      </Modal>
  );
};

AddFee.propTypes = {
  open: PropTypes.bool.isRequired,
  setOpen: PropTypes.func.isRequired,
};

export default AddFee;
