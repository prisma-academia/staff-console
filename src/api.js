// apiClient.js
import config from './config';
import { useAuthStore } from './store';
import { useErrorStore } from './store/error-store';

const baseHeaders = {
  'Content-Type': 'application/json',
};

const handleResponse = async (response) => {
  let result;
  try {
    const text = await response.text();
    result = text ? JSON.parse(text) : {};
  } catch (parseError) {
    // If response is not valid JSON, create a basic error structure
    result = {
      ok: false,
      message: response.statusText || 'An error occurred',
    };
  }

  if (response.ok && result.ok) {
    return result.data;
  }
  
  // Create a structured error object
  const errorMessage = result.message || result.error || response.statusText || 'An error occurred';
  const error = new Error(errorMessage);
  error.status = response.status;
  error.data = result;
  
  // Show error modal for critical errors
  const { showError, showPermissionError } = useErrorStore.getState();
  
  // 403 Forbidden - Permission denied
  if (response.status === 403) {
    showPermissionError({
      title: 'Access Denied',
      message: errorMessage,
      details: result,
    });
  }
  // 500+ Server errors - Critical errors
  else if (response.status >= 500) {
    showError({
      title: 'Server Error',
      message: errorMessage,
      details: result,
    });
  }
  // 401 is handled separately in createRequest for token refresh
  // Other errors (400, 404, etc.) will be thrown and can be handled by components
  
  throw error;
};

// Returns full result { ok, data, pagination } for endpoints that need pagination (does not strip to result.data).
const handleResponseFull = async (response) => {
  let result;
  try {
    const text = await response.text();
    result = text ? JSON.parse(text) : {};
  } catch (parseError) {
    result = { ok: false, message: response.statusText || 'An error occurred' };
  }
  if (response.ok && result.ok) {
    return result;
  }
  const errorMessage = result.message || result.error || response.statusText || 'An error occurred';
  const error = new Error(errorMessage);
  error.status = response.status;
  error.data = result;
  const { showError, showPermissionError } = useErrorStore.getState();
  if (response.status === 403) {
    showPermissionError({ title: 'Access Denied', message: errorMessage, details: result });
  } else if (response.status >= 500) {
    showError({ title: 'Server Error', message: errorMessage, details: result });
  }
  throw error;
};

let isRefreshing = false;
let refreshSubscribers = [];

const onRefreshed = (token) => {
  refreshSubscribers.map((callback) => callback(token));
  refreshSubscribers = [];
};

const addRefreshSubscriber = (callback) => {
  refreshSubscribers.push(callback);
};

const createRequest = async (endpoint, options = {}, retry = true) => {
  const { token, refreshToken, user, setToken, logOut } = useAuthStore.getState();
  
  // Remove leading slash from apiVersion if present, and ensure endpoint doesn't have leading slash
  const apiVersion = config.apiVersion.startsWith('/') ? config.apiVersion : `/${config.apiVersion}`;
  const cleanEndpoint = endpoint.startsWith('/') ? endpoint.slice(1) : endpoint;
  const url = `${config.baseUrl}${apiVersion}/${cleanEndpoint}`;

  let response;
  try {
    response = await fetch(url, {
      ...options,
      headers: {
        ...baseHeaders,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers,
      },
    });
  } catch (networkError) {
    // Network error - show error modal with retry option
    const { showError } = useErrorStore.getState();
    showError({
      title: 'Network Error',
      message: 'Unable to connect to the server. Please check your internet connection and try again.',
      details: networkError.message,
      retry: () => createRequest(endpoint, options, retry),
    });
    throw networkError;
  }

  if (response.status === 401 && retry && refreshToken && user) {
    if (!isRefreshing) {
      isRefreshing = true;
      try {
        const refreshResponse = await fetch(`${config.baseUrl}${apiVersion}/user/refresh-token`, {
          method: 'POST',
          headers: baseHeaders,
          body: JSON.stringify({
            email: user.email,
            refreshToken,
          }),
        });

        const refreshResult = await refreshResponse.json();

        if (refreshResult.ok) {
          const newToken = refreshResult.data.token;
          setToken(newToken);
          isRefreshing = false;
          onRefreshed(newToken);
          
          // Retry the original request with the new token
          return createRequest(endpoint, options, false);
        }
        
        // If refresh fails, show error modal and log out
        const { showError } = useErrorStore.getState();
        showError({
          title: 'Session Expired',
          message: 'Your session has expired. Please log in again.',
          onClose: () => {
            logOut();
          },
        });
        logOut();
        throw new Error('Session expired. Please log in again.');
      } catch (error) {
        isRefreshing = false;
        logOut();
        throw error;
      }
    } else {
      // Wait for the token to be refreshed
      return new Promise((resolve) => {
        addRefreshSubscriber((newToken) => {
          resolve(createRequest(endpoint, options, false));
        });
      });
    }
  }

  return handleResponse(response);
};

// Same as createRequest but returns full result { ok, data, pagination } for paginated list endpoints.
const createRequestFullResult = async (endpoint, options = {}, retry = true) => {
  const { token, refreshToken, user, setToken, logOut } = useAuthStore.getState();
  const apiVersion = config.apiVersion.startsWith('/') ? config.apiVersion : `/${config.apiVersion}`;
  const cleanEndpoint = endpoint.startsWith('/') ? endpoint.slice(1) : endpoint;
  const url = `${config.baseUrl}${apiVersion}/${cleanEndpoint}`;
  let response;
  try {
    response = await fetch(url, {
      ...options,
      headers: {
        ...baseHeaders,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers,
      },
    });
  } catch (networkError) {
    const { showError } = useErrorStore.getState();
    showError({
      title: 'Network Error',
      message: 'Unable to connect to the server. Please check your internet connection and try again.',
      details: networkError.message,
      retry: () => createRequestFullResult(endpoint, options, retry),
    });
    throw networkError;
  }
  if (response.status === 401 && retry && refreshToken && user) {
    if (!isRefreshing) {
      isRefreshing = true;
      try {
        const refreshResponse = await fetch(`${config.baseUrl}${apiVersion}/user/refresh-token`, {
          method: 'POST',
          headers: baseHeaders,
          body: JSON.stringify({ email: user.email, refreshToken }),
        });
        const refreshResult = await refreshResponse.json();
        if (refreshResult.ok) {
          const newToken = refreshResult.data.token;
          setToken(newToken);
          isRefreshing = false;
          onRefreshed(newToken);
          return createRequestFullResult(endpoint, options, false);
        }
        const { showError } = useErrorStore.getState();
        showError({
          title: 'Session Expired',
          message: 'Your session has expired. Please log in again.',
          onClose: () => logOut(),
        });
        logOut();
        throw new Error('Session expired. Please log in again.');
      } catch (error) {
        isRefreshing = false;
        logOut();
        throw error;
      }
    }
    return new Promise((resolve) => {
      addRefreshSubscriber((newToken) => {
        resolve(createRequestFullResult(endpoint, options, false));
      });
    });
  }
  return handleResponseFull(response);
};

export const apiClient = {
  get: (endpoint) => createRequest(endpoint),

  post: (endpoint, data) =>
    createRequest(endpoint, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  put: (endpoint, data) =>
    createRequest(endpoint, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  patch: (endpoint, data) =>
    createRequest(endpoint, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  delete: (endpoint) =>
    createRequest(endpoint, {
      method: 'DELETE',
    }),
};

// API function exports
export const UserApi = {
  login: (data) => apiClient.post('user/login', data),
  register: (data) => apiClient.post('user/register', data),
  getMe: () => apiClient.get('user/profile/me'),
  getUsers: (params = '') => {
    const q = String(params).replace(/^\?/, '').trim();
    return apiClient.get(q ? `user?${q}` : 'user');
  },
  getUsersPage: (params = {}) => apiClient.get(`user?${buildQueryString(params)}`),
  getUserById: (id) => apiClient.get(`user/${id}`),
  updateUser: (id, data) => apiClient.put(`user/${id}`, data),
  updateMyProfile: (data) => apiClient.patch('user/profile/me', data),
  deleteUser: (id) => apiClient.delete(`user/${id}`),
  adminResetPassword: (userId, data) => apiClient.post(`user/admin/reset-password/${userId}`, data),
  forgotPassword: (data) => apiClient.post('user/forgot-password', data),
  changePassword: (data) => apiClient.post('user/reset-password', data),
  checkPermission: (action) => apiClient.post('user/check-permission', { action }),
  uploadProfilePicture: async (file) => {
    const { token } = useAuthStore.getState();
    const apiVersion = config.apiVersion.startsWith('/') ? config.apiVersion : `/${config.apiVersion}`;
    const url = `${config.baseUrl}${apiVersion}/user/profile/me/picture`;

    const formData = new FormData();
    formData.append('picture', file);

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: formData,
    });

    const result = await response.json();

    if (!response.ok || !result.ok) {
      const errorMessage = result.message || result.error || 'Failed to upload picture';
      const error = new Error(errorMessage);
      error.status = response.status;
      error.data = result;
      if (response.status === 403) {
        useErrorStore.getState().showPermissionError({
          title: 'Access Denied',
          message: errorMessage,
          details: result,
        });
      } else if (response.status >= 500) {
        useErrorStore.getState().showError({
          title: 'Server Error',
          message: errorMessage,
          details: result,
        });
      }
      throw error;
    }

    return result.data;
  },
};

export const programApi = {
  getPrograms: () => apiClient.get('program'),
  getProgramsPage: (params = {}) => apiClient.get(`program?${buildQueryString(params)}`),
  getProgramById: (id) => apiClient.get(`program/${id}`),
  createProgram: (data) => apiClient.post('program', data),
  updateProgram: (id, data) => apiClient.put(`program/${id}`, data),
  deleteProgram: (id) => apiClient.delete(`program/${id}`),
};

export const classLevelApi = {
  getClassLevels: () => apiClient.get('classlevel'),
  getClassLevelsPage: (params = {}) => apiClient.get(`classlevel?${buildQueryString(params)}`),
  getClassLevelById: (id) => apiClient.get(`classlevel/${id}`),
  createClassLevel: (data) => apiClient.post('classlevel', data),
  updateClassLevel: (id, data) => apiClient.put(`classlevel/${id}`, data),
  deleteClassLevel: (id) => apiClient.delete(`classlevel/${id}`),
};

export const courseApi = {
  getCourses: () => apiClient.get('course'),
  getCoursesPage: (params = {}) => apiClient.get(`course?${buildQueryString(params)}`),
  createCourse: (data) => apiClient.post('course', data),
  updateCourse: (id, data) => apiClient.put(`course/${id}`, data),
  deleteCourse: (id) => apiClient.delete(`course/${id}`),
  // A student's course form PDF (blob): { studentId, semester, yearId } (yearId = level, e.g. 100).
  getCourseFormPdf: (params = {}) => downloadBlob('course/forms', params, 'Failed to load the course form'),
};

export const FeeApi = {
  // Lightweight list for dropdowns (no stats). Optional { session }.
  getFees: (params = {}) => apiClient.get(`fee/options?${buildQueryString(params)}`),
  getFeesPage: (params = {}) => apiClient.get(`fee?${buildQueryString(params)}`),
  getFeeById: (id) => apiClient.get(`fee/${id}`),
  getFeeStudents: (id, params = {}) => apiClient.get(`fee/${id}/students?${buildQueryString(params)}`),
  getFeeBreakdown: (id, params = {}) => apiClient.get(`fee/${id}/breakdown?${buildQueryString(params)}`),
  getEligibleStudentsForPayment: (feeId) =>
    apiClient.get(`fee/${feeId}/eligible-students`),
  createFee: (data) => apiClient.post('fee', data),
  updateFee: (id, data) => apiClient.put(`fee/${id}`, data),
  deleteFee: (id) => apiClient.delete(`fee/${id}`),
  /**
   * Copy fees into another session: { fromSession, toSession, feeIds?, dueDateShiftDays?, dryRun? }.
   * Resolves to { from, to, shiftDays, create, skip, created, createdIds?, dryRun }.
   */
  copySession: (body) => apiClient.post('fee/copy-session', body),
};

export const InstructorApi = {
  getInstructors: () => apiClient.get('instructor/instructors'),
  getInstructorsPage: (params = {}) =>
    apiClient.get(`instructor/instructors?${buildQueryString(params)}`),
  createInstructor: (data) => apiClient.post('instructor/instructors', data),
  updateInstructor: (id, data) => apiClient.put(`instructor/instructors/${id}`, data),
  deleteInstructor: (id) => apiClient.delete(`instructor/instructors/${id}`),
};


export const EventApi = {
  getEvents: () => apiClient.get('event'),
  createEvent: (data) => apiClient.post('event', data),
  updateEvent: (id, data) => apiClient.put(`event/${id}`, data),
  deleteEvent: (id) => apiClient.delete(`event/${id}`),
};

export const MemoApi = {
  getMemos: () => apiClient.get('memo'),
  getMemosPage: (params = {}) => apiClient.get(`memo?${buildQueryString(params)}`),
  createMemo: (data) => apiClient.post('memo', data),
  updateMemo: (id, data) => apiClient.put(`memo/${id}`, data),
  deleteMemo: (id) => apiClient.delete(`memo/${id}`),
};

export const DocumentApi = {
  getDocumentsPage: (params = {}) => apiClient.get(`document?${buildQueryString(params)}`),
};

export const AppApi = {
  getVersion: () => apiClient.get('version'),
};

// Executive dashboard sections; `session` '' means all sessions.
export const AnalyticsApi = {
  /** Every section (finance, students, academics, operations) in one payload. */
  getSummary: (session = '') => apiClient.get(`analytics?${buildQueryString({ session })}`),
  getFinance: (session = '') => apiClient.get(`analytics/finance?${buildQueryString({ session })}`),
  getStudents: (session = '') => apiClient.get(`analytics/students?${buildQueryString({ session })}`),
  getAcademics: (session = '') => apiClient.get(`analytics/academics?${buildQueryString({ session })}`),
  getOperations: (session = '') => apiClient.get(`analytics/operations?${buildQueryString({ session })}`),
};

export const paymentApi = {
  getPayments: (params = {}) => {
    const queryString = buildQueryString(params);
    return apiClient.get(`payment${queryString ? `?${queryString}` : ''}`);
  },
  getPaymentsWithPagination: (params = {}) => {
    const queryString = buildQueryString(params);
    return createRequestFullResult(`payment${queryString ? `?${queryString}` : ''}`);
  },
  getPaymentById: (id) => apiClient.get(`payment/${id}`),
  exportPayments: (params = {}) => downloadBlob('payment/export', params, 'Failed to export payments'),
  getReceiptPdf: async (id) => {
    const { token } = useAuthStore.getState();
    const apiVersion = config.apiVersion.startsWith('/') ? config.apiVersion : `/${config.apiVersion}`;
    const url = `${config.baseUrl}${apiVersion}/payment/receipt/${id}`;
    const res = await fetch(url, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      let errorMessage = 'Failed to load receipt';
      try {
        const contentType = res.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
          const errorJson = await res.json();
          errorMessage = errorJson.message || errorJson.error || errorMessage;
        } else {
          const errorText = await res.text();
          if (errorText) errorMessage = errorText;
        }
      } catch {
        errorMessage = res.statusText || errorMessage;
      }
      const err = new Error(errorMessage);
      err.status = res.status;
      throw err;
    }
    return res.blob();
  },
  initializePaymentForStudent: (body) => apiClient.post('payment/admin/initialize', body),
  /** Bank transfer (Yusr): current state of a payment's transfer, in the modal's shape. */
  transferStatus: (paymentId) => apiClient.get(`payment/${paymentId}/transfer-status`),
  /** Close a transfer that needs review: { outcome: 'accepted' | 'refunded', note }. */
  resolveReview: (paymentId, body) => apiClient.post(`payment/${paymentId}/resolve-review`, body),
  verifyPayment: (paymentId, reference) => {
    const body = {};
    if (paymentId) body.paymentId = paymentId;
    if (reference) body.reference = reference;
    return apiClient.post('payment/verify', body);
  },
};

export const userGroupApi = {
  getGroups: () => apiClient.get('usergroup'),
  getGroupsPage: (params = {}) => apiClient.get(`usergroup?${buildQueryString(params)}`),
  getGroupById: (id) => apiClient.get(`usergroup/${id}`),
  createGroup: (data) => apiClient.post('usergroup', data),
  updateGroup: (id, data) => apiClient.put(`usergroup/${id}`, data),
  deleteGroup: (id) => apiClient.delete(`usergroup/${id}`),
  addMembers: (id, userIds) => apiClient.post(`usergroup/${id}/users`, { userIds }),
  removeMembers: (id, userIds) =>
    createRequest(`usergroup/${id}/users`, {
      method: 'DELETE',
      body: JSON.stringify({ userIds }),
    }),
};

export const RolePermissionApi = {
  getRolePermissions: () => apiClient.get('role-permission'),
  getRolePermissionsPage: (params = {}) =>
    apiClient.get(`role-permission?${buildQueryString(params)}`),
  getRolePermissionById: (id) => apiClient.get(`role-permission/${id}`),
  getRolePermissionByRole: (role) => apiClient.get(`role-permission/role/${role}`),
  createRolePermission: (data) => apiClient.post('role-permission', data),
  updateRolePermission: (id, data) => apiClient.put(`role-permission/${id}`, data),
  deleteRolePermission: (id) => apiClient.delete(`role-permission/${id}`),
};

export const SettingsApi = {
  getSettings: () => apiClient.get('settings'),
  updateSettings: (data) => apiClient.put('settings', data),
  resetSettings: () => apiClient.post('settings/reset'),
};

const withQuery = (path, params = {}) => {
  const qs = buildQueryString(params);
  return qs ? `${path}?${qs}` : path;
};

/**
 * PrismaLMS module. The core API holds the school's PrismaLMS key and proxies it.
 * Lists come back whole ({ data, meta: { nextCursor, hasMore } }) so pages can page by cursor.
 */
export const LmsApi = {
  webhookStatus: () => apiClient.get('lms/webhooks/status'),
  enrollmentsFor: (id) => apiClient.get('lms/students/' + id + '/enrollments'),
  addCourse: (id, courseId) => apiClient.post('lms/students/' + id + '/enrollments', { courseId }),
  removeCourse: (id, enrollment) => apiClient.delete('lms/students/' + id + '/enrollments/' + enrollment),
  status: () => apiClient.get('lms/status'),
  getConfig: () => apiClient.get('lms/config'),
  updateConfig: (data) => apiClient.put('lms/config', data),
  testConnection: () => apiClient.post('lms/config/test', {}),

  // The academy in PrismaLMS: profile, global settings, modules, tutor, branding.
  academy: () => apiClient.get('lms/academy'),
  updateAcademy: (data) => apiClient.patch('lms/academy', data),
  useSchoolLogo: () => apiClient.post('lms/academy/logo/from-school', {}),
  removeFavicon: () => apiClient.delete('lms/academy/favicon'),
  uploadAcademyImage: async (kind, file) => {
    const { token } = useAuthStore.getState();
    const apiVersion = config.apiVersion.startsWith('/') ? config.apiVersion : `/${config.apiVersion}`;
    const formData = new FormData();
    formData.append('file', file);
    const response = await fetch(`${config.baseUrl}${apiVersion}/lms/academy/${kind}`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: formData,
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.ok) {
      const error = new Error(result.message || 'The image could not be uploaded.');
      error.status = response.status;
      throw error;
    }
    return result.data;
  },

  overview: (params) => apiClient.get(withQuery('lms/analytics/overview', params)),
  courses: (params) => createRequestFullResult(withQuery('lms/analytics/courses', params)),
  course: (id, params) => apiClient.get(withQuery(`lms/analytics/courses/${encodeURIComponent(id)}`, params)),
  learners: (params) => createRequestFullResult(withQuery('lms/analytics/learners', params)),
  learner: (id, params) => apiClient.get(withQuery(`lms/analytics/learners/${encodeURIComponent(id)}`, params)),
  competencies: (params) => apiClient.get(withQuery('lms/analytics/competencies', params)),
  progress: (enrollmentId) => apiClient.get(`lms/enrollments/${encodeURIComponent(enrollmentId)}/progress`),
  enrollments: (params) => createRequestFullResult(withQuery('lms/enrollments', params)),

  courseList: (params) => createRequestFullResult(withQuery('lms/courses', params)),
  programmes: (params) => createRequestFullResult(withQuery('lms/programmes', params)),
  groups: (params) => createRequestFullResult(withQuery('lms/groups', params)),
  certificates: (params) => createRequestFullResult(withQuery('lms/certificates', params)),
  verifyCertificate: (serial) => apiClient.get(`lms/certificates/verify/${encodeURIComponent(serial)}`),
  exams: (params) => createRequestFullResult(withQuery('lms/exams', params)),
  examAttempts: (id, params) => createRequestFullResult(withQuery(`lms/exams/${encodeURIComponent(id)}/attempts`, params)),

  student: (studentId, params) => apiClient.get(withQuery(`lms/students/${studentId}`, params)),
  studentAction: (studentId, action) => apiClient.post(`lms/students/${studentId}/${action}`, {}),

  cohorts: () => apiClient.get('lms/cohorts'),
  saveCohort: (data) => apiClient.put('lms/cohorts', data),
  removeCohort: (id) => apiClient.delete(`lms/cohorts/${id}`),
  enrolCohort: (id, data) => apiClient.post(`lms/cohorts/${id}/enrol`, data),
  startSync: (data) => apiClient.post('lms/sync', data),
  jobs: () => apiClient.get('lms/sync'),
  job: (id) => apiClient.get(`lms/sync/${id}`),

  sendMessage: (data) => apiClient.post('lms/messages', data),
};

const buildQueryString = (params) => {
  const searchParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== null && value !== undefined && value !== '') {
      if (value instanceof Date) {
        searchParams.append(key, value.toISOString());
      } else {
        searchParams.append(key, value);
      }
    }
  });
  return searchParams.toString();
};

// Authenticated GET that returns a file blob (exports); JSON error bodies become the Error message.
const downloadBlob = async (path, params = {}, fallbackMessage = 'Download failed') => {
  const { token } = useAuthStore.getState();
  const apiVersion = config.apiVersion.startsWith('/') ? config.apiVersion : `/${config.apiVersion}`;
  const query = buildQueryString(params);
  const res = await fetch(`${config.baseUrl}${apiVersion}/${path}${query ? `?${query}` : ''}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    let errorMessage = fallbackMessage;
    try {
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const errorJson = await res.json();
        errorMessage = errorJson.message || errorJson.error || errorMessage;
      } else {
        const errorText = await res.text();
        if (errorText) errorMessage = errorText;
      }
    } catch {
      errorMessage = res.statusText || errorMessage;
    }
    const err = new Error(errorMessage);
    err.status = res.status;
    throw err;
  }
  return res.blob();
};

export const AuditApi = {
  getStats: (params) => {
    const queryString = params ? buildQueryString(params) : '';
    return apiClient.get(`audit/stats${queryString ? `?${queryString}` : ''}`);
  },
  getAuditLogs: (params) => {
    const queryString = params ? buildQueryString(params) : '';
    return apiClient.get(`audit${queryString ? `?${queryString}` : ''}`);
  },
  getMyAuditLogs: (params) => {
    const queryString = params ? buildQueryString(params) : '';
    return apiClient.get(`audit/me${queryString ? `?${queryString}` : ''}`);
  },
  getAuditLogById: (id) => apiClient.get(`audit/${id}`),
  getAuditLogsByEntity: (entityType, entityId, params) => {
    const queryString = params ? buildQueryString(params) : '';
    return apiClient.get(`audit/entity/${entityType}/${entityId}${queryString ? `?${queryString}` : ''}`);
  },
  getAuditLogsByActor: (actorId, params) => {
    const queryString = params ? buildQueryString(params) : '';
    return apiClient.get(`audit/actor/${actorId}${queryString ? `?${queryString}` : ''}`);
  },
  createAuditLog: (data) => apiClient.post('audit', data),
  deleteAuditLog: (id) => apiClient.delete(`audit/${id}`),
};

// export const AdmissionApi = {
//   getAdmissions: () => apiClient.get('admission'),
// };

export const StudentApi = {
  getStudents: (params) => {
    let queryString = '';
    if (params) {
      if (typeof params === 'string') {
        queryString = params;
      } else if (typeof params === 'object') {
        // Filter out React Query internal parameters
        const filteredParams = {};
        Object.entries(params).forEach(([key, value]) => {
          // Only include actual query parameters, not React Query internals
          if (!['client', 'queryKey', 'signal', 'meta', 'pageParam'].includes(key)) {
            filteredParams[key] = value;
          }
        });
        if (Object.keys(filteredParams).length > 0) {
          queryString = buildQueryString(filteredParams);
        }
      }
    }
    return apiClient.get(`student${queryString ? `?${queryString}` : ''}`);
  },
  // Server-paginated list (requires `page`): resolves to { data: [...], pagination }.
  getStudentsPage: (params = {}) => apiClient.get(`student?${buildQueryString(params)}`),
  // Every student matching the list filters: resolves to { columns, rows, total }.
  exportStudentsByFilter: (params = {}) => apiClient.get(`student/admin/export?${buildQueryString(params)}`),
  getStudentById: (id) => apiClient.get(`student/${id}`),
  // Fees with totals by fee type and session: session = 'all' or a session id.
  // Resolves to { fees, summary: { totals, byFeeType, bySession } }.
  // Programme / class level per session, newest first
  getEnrollments: (id) => apiClient.get(`student/${id}/enrollments`),
  getStudentFees: (id, session = 'all') =>
    apiClient.get(`student/${id}/fees?${buildQueryString({ session: session || 'all' })}`),
  adminEditStudent: (id, data) => apiClient.put(`student/admin/edit/${id}`, data),
  adminEditRegNumber: (id, data) => apiClient.put(`student/admin/reg-number/${id}`, data),
  adminDisableStudent: (id) => apiClient.put(`student/admin/disable/${id}`),
  adminResetPassword: (id, data) => apiClient.post(`student/admin/reset-password/${id}`, data),
  adminRevertStudentToSetup: (id, data) => apiClient.post(`student/admin/revert-to-setup/${id}`, data),
  generateRegNumber: (programId) => apiClient.get(`student/reg-number/${programId}`),
  register: (data) => apiClient.post('student/add-student', data),
  // Bulk action methods
  bulkMoveStudents: (data) => apiClient.post('student/admin/bulk/move', data),
  bulkUpdateStudentStatus: (data) => apiClient.post('student/admin/bulk/status', data),
  bulkDeleteStudents: (data) => apiClient.post('student/admin/bulk/delete', data),
  // Returns a blob, so it bypasses apiClient (which unwraps JSON).
  bulkExportStudents: async ({ studentIds, format = 'xlsx' }) => {
    const { token } = useAuthStore.getState();
    const apiVersion = config.apiVersion.startsWith('/') ? config.apiVersion : `/${config.apiVersion}`;
    const url = `${config.baseUrl}${apiVersion}/student/admin/bulk/export`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ studentIds, format }),
    });
    if (!res.ok) {
      let errorMessage = 'Failed to export students';
      try {
        const contentType = res.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
          const errorJson = await res.json();
          errorMessage = errorJson.message || errorJson.error || errorMessage;
        } else {
          const errorText = await res.text();
          if (errorText) errorMessage = errorText;
        }
      } catch {
        errorMessage = res.statusText || errorMessage;
      }
      const err = new Error(errorMessage);
      err.status = res.status;
      throw err;
    }
    return res.blob();
  },

  // Bulk upload methods
  downloadBulkUploadTemplate: async (format = 'xlsx') => {
    const { token } = useAuthStore.getState();
    const apiVersion = config.apiVersion.startsWith('/') ? config.apiVersion : `/${config.apiVersion}`;
    const url = `${config.baseUrl}${apiVersion}/student/bulk-upload/template?format=${format}`;
    
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    if (!response.ok) {
      let errorMessage = 'Failed to download template';
      try {
        const errorText = await response.text();
        const errorJson = JSON.parse(errorText);
        errorMessage = errorJson.message || errorMessage;
        
        // Handle permission errors
        if (response.status === 403) {
          const { showPermissionError } = useErrorStore.getState();
          showPermissionError({
            title: 'Access Denied',
            message: errorMessage,
            details: errorJson,
          });
        } else if (response.status >= 500) {
          const { showError } = useErrorStore.getState();
          showError({
            title: 'Server Error',
            message: errorMessage,
            details: errorJson,
          });
        }
      } catch {
        // If response is not JSON, use status text
        errorMessage = response.statusText || errorMessage;
      }
      
      const error = new Error(errorMessage);
      error.status = response.status;
      throw error;
    }

    // Return blob for download handling
    return response.blob();
  },
  validateBulkUpload: async (file) => {
    const { token } = useAuthStore.getState();
    const apiVersion = config.apiVersion.startsWith('/') ? config.apiVersion : `/${config.apiVersion}`;
    const url = `${config.baseUrl}${apiVersion}/student/bulk-upload/validate`;
    
    const formData = new FormData();
    formData.append('file', file);

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: formData,
    });

    const result = await response.json();

    // On 400 with validation details (students/errors/summary), return data so UI can show errors
    if (response.status === 400 && result.data && typeof result.data.summary === 'object') {
      return result.data;
    }

    if (!response.ok || !result.ok) {
      const errorMessage = result.message || result.error || 'Failed to validate file';
      const error = new Error(errorMessage);
      error.status = response.status;
      error.data = result;
      
      // Handle specific error cases
      if (response.status === 403) {
        const { showPermissionError } = useErrorStore.getState();
        showPermissionError({
          title: 'Access Denied',
          message: errorMessage,
          details: result,
        });
      } else if (response.status >= 500) {
        const { showError } = useErrorStore.getState();
        showError({
          title: 'Server Error',
          message: errorMessage,
          details: result,
        });
      }
      
      throw error;
    }

    return result.data;
  },
  bulkInsertStudents: async (data) => {
    const { token } = useAuthStore.getState();
    const apiVersion = config.apiVersion.startsWith('/') ? config.apiVersion : `/${config.apiVersion}`;
    const url = `${config.baseUrl}${apiVersion}/student/bulk-insert`;

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(data),
    });

    const result = await response.json();

    if (!response.ok || !result.ok) {
      const errorMessage = result.message || result.error || 'Bulk insert failed';
      const error = new Error(errorMessage);
      error.status = response.status;
      error.data = result;
      if (response.status === 403) {
        const { showPermissionError } = useErrorStore.getState();
        showPermissionError({
          title: 'Access Denied',
          message: errorMessage,
          details: result,
        });
      } else if (response.status >= 500) {
        const { showError } = useErrorStore.getState();
        showError({
          title: 'Server Error',
          message: errorMessage,
          details: result,
        });
      }
      throw error;
    }

    return result;
  },
};

export const MailApi = {
  getMailAccounts: () => apiClient.get('mail/accounts'),
  getMails: (params = {}) => {
    const { folder = 'inbox', ...rest } = params;
    const queryString = buildQueryString(rest);
    return createRequestFullResult(`mail/folder/${folder}${queryString ? `?${queryString}` : ''}`);
  },
  searchMails: (params = {}) => {
    const queryString = buildQueryString(params);
    return createRequestFullResult(`mail/search${queryString ? `?${queryString}` : ''}`);
  },
  getStats: (email) => apiClient.get(`mail/stats${email ? `?email=${encodeURIComponent(email)}` : ''}`),
  getUnreadCount: (folder, email) =>
    apiClient.get(`mail/unread-count/${folder}${email ? `?email=${encodeURIComponent(email)}` : ''}`),
  getSuggestions: (query = '', limit = 10) =>
    apiClient.get(`mail/suggestions?query=${encodeURIComponent(query)}&limit=${limit}`),
  getMailById: (id, mailboxEmail) => {
    const q = mailboxEmail ? `?email=${encodeURIComponent(mailboxEmail)}` : '';
    return apiClient.get(`mail/${id}${q}`);
  },
  sendMail: async (data) => {
    const { token } = useAuthStore.getState();
    const apiVersion = config.apiVersion.startsWith('/') ? config.apiVersion : `/${config.apiVersion}`;
    const url = `${config.baseUrl}${apiVersion}/mail/send`;
    const formData = new FormData();
    const { attachments, from, to, cc, bcc, ...rest } = data;
    formData.append('from', typeof from === 'object' ? JSON.stringify(from) : from);
    formData.append('to', typeof to === 'object' ? JSON.stringify(to) : to);
    if (cc) formData.append('cc', typeof cc === 'object' ? JSON.stringify(cc) : cc);
    if (bcc) formData.append('bcc', typeof bcc === 'object' ? JSON.stringify(bcc) : bcc);
    Object.entries(rest).forEach(([k, v]) => { if (v !== undefined && v !== null) formData.append(k, v); });
    if (attachments) attachments.forEach((f) => formData.append('attachments', f));
    const response = await fetch(url, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: formData,
    });
    const result = await response.json();
    if (!response.ok || !result.ok) throw new Error(result.message || 'Failed to send mail');
    return result.data;
  },
  saveDraft: async (data) => {
    const { token } = useAuthStore.getState();
    const apiVersion = config.apiVersion.startsWith('/') ? config.apiVersion : `/${config.apiVersion}`;
    const url = `${config.baseUrl}${apiVersion}/mail/draft`;
    const formData = new FormData();
    const { attachments, from, to, cc, bcc, ...rest } = data;
    if (from) formData.append('from', typeof from === 'object' ? JSON.stringify(from) : from);
    if (to) formData.append('to', typeof to === 'object' ? JSON.stringify(to) : to);
    if (cc) formData.append('cc', typeof cc === 'object' ? JSON.stringify(cc) : cc);
    if (bcc) formData.append('bcc', typeof bcc === 'object' ? JSON.stringify(bcc) : bcc);
    Object.entries(rest).forEach(([k, v]) => { if (v !== undefined && v !== null) formData.append(k, v); });
    if (attachments) attachments.forEach((f) => formData.append('attachments', f));
    const response = await fetch(url, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: formData,
    });
    const result = await response.json();
    if (!response.ok || !result.ok) throw new Error(result.message || 'Failed to save draft');
    return result.data;
  },
  markRead: (id) => apiClient.put(`mail/${id}/read`),
  markUnread: (id) => apiClient.put(`mail/${id}/unread`),
  star: (id) => apiClient.put(`mail/${id}/star`),
  unstar: (id) => apiClient.put(`mail/${id}/unstar`),
  move: (id, folder) => apiClient.put(`mail/${id}/move`, { folder }),
  deleteMail: (id) => apiClient.delete(`mail/${id}`),
  bulkRead: (ids) => apiClient.put('mail/bulk/read', { ids }),
  bulkUnread: (ids) => apiClient.put('mail/bulk/unread', { ids }),
  bulkMove: (ids, folder) => apiClient.put('mail/bulk/move', { ids, folder }),
  bulkDelete: (ids) => apiClient.put('mail/bulk/delete', { ids }),
};

export const MailAccountApi = {
  getAccounts: () => apiClient.get('mail-account'),
  getAccountById: (id) => apiClient.get(`mail-account/${id}`),
  createAccount: (data) => apiClient.post('mail-account', data),
  updateAccount: (id, data) => apiClient.put(`mail-account/${id}`, data),
  deleteAccount: (id) => apiClient.delete(`mail-account/${id}`),
  setAssignments: (id, userIds) => apiClient.put(`mail-account/${id}/assignments`, { userIds }),
};

export const MailDomainApi = {
  getDomains: () => apiClient.get('mail-domain'),
  getDomainById: (id) => apiClient.get(`mail-domain/${id}`),
  createDomain: (data) => apiClient.post('mail-domain', data),
  updateDomain: (id, data) => apiClient.put(`mail-domain/${id}`, data),
  deleteDomain: (id) => apiClient.delete(`mail-domain/${id}`),
};

export const AssessmentApi = {
  getAssessments: (params) => {
    const queryString = params ? buildQueryString(params) : '';
    return apiClient.get(`assessment${queryString ? `?${queryString}` : ''}`);
  },
  getAssessmentById: (id) => apiClient.get(`assessment/${id}`),
  createAssessment: (data) => apiClient.post('assessment', data),
  updateAssessment: (id, data) => apiClient.put(`assessment/${id}`, data),
  deleteAssessment: (id) => apiClient.delete(`assessment/${id}`),
  getScoreSheet: (params) => {
    const queryString = params ? buildQueryString(params) : '';
    return apiClient.get(`assessment/score-sheet${queryString ? `?${queryString}` : ''}`);
  },
  saveScoreSheet: (body) => apiClient.put('assessment/score-sheet', body),
  /** Courses with their assessment setup, score progress and result status for a session. */
  getCourseOverview: (params = {}) => apiClient.get(`assessment/courses?${buildQueryString(params)}`),
  /**
   * Replace a course's assessment split: { assessments: [{ type, maxScore, weight }], confirmDeleteScores,
   * sessionId, startNewSplit }. startNewSplit keeps the old split for sessions before sessionId.
   */
  saveCourseSetup: (courseId, body) => apiClient.put(`assessment/course/${courseId}`, body),
  /** Apply one split to many courses: { courseIds, assessments, overwrite } */
  applyTemplate: (body) => apiClient.post('assessment/apply-template', body),
};

export const SessionApi = {
  getSessions: () => apiClient.get('session'),
  getSessionsPage: (params = {}) => apiClient.get(`session?${buildQueryString(params)}`),
  getSessionById: (id) => apiClient.get(`session/${id}`),
  getCurrentSession: () => apiClient.get('session/current'),
  createSession: (data) => apiClient.post('session', data),
  updateSession: (id, data) => apiClient.put(`session/${id}`, data),
  // Makes this the current session; the api clears the previous one.
  setCurrentSession: (id) => apiClient.put(`session/${id}`, { isCurrent: true }),
  deleteSession: (id) => apiClient.delete(`session/${id}`),
};

// Blob fetch helper for result file downloads (export, template, student PDF)
const resultBlobFetch = async (path, searchParams = {}) => {
  const { token } = useAuthStore.getState();
  const apiVersion = config.apiVersion.startsWith('/') ? config.apiVersion : `/${config.apiVersion}`;
  const query = new URLSearchParams(searchParams).toString();
  const url = `${config.baseUrl}${apiVersion}/result/${path}${query ? `?${query}` : ''}`;

  const response = await fetch(url, {
    method: 'GET',
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!response.ok) {
    let errorMessage = 'Request failed';
    try {
      const errorJson = await response.json();
      errorMessage = errorJson.message || errorMessage;
      if (response.status === 403) {
        useErrorStore.getState().showPermissionError({
          title: 'Access Denied',
          message: errorMessage,
          details: errorJson,
        });
      } else if (response.status >= 500) {
        useErrorStore.getState().showError({
          title: 'Server Error',
          message: errorMessage,
          details: errorJson,
        });
      }
    } catch {
      errorMessage = response.statusText || errorMessage;
    }
    const err = new Error(errorMessage);
    err.status = response.status;
    throw err;
  }
  return response.blob();
};

export const ResultApi = {
  getAll: (params) => {
    const queryString = params ? buildQueryString(params) : '';
    return apiClient.get(`result${queryString ? `?${queryString}` : ''}`);
  },
  getById: (id) => apiClient.get(`result/${id}`),
  create: (data) => apiClient.post('result', data),
  update: (id, data) => apiClient.put(`result/${id}`, data),
  delete: (id) => apiClient.delete(`result/${id}`),
  getBuilder: (params) => {
    const queryString = buildQueryString(params);
    return apiClient.get(`result/builder${queryString ? `?${queryString}` : ''}`);
  },
  /** Compute draft results from assessment scores: { sessionId, courseId } or { sessionId, programId, classId, semester } */
  compute: (body) => apiClient.post('result/compute', body),
  /** Save broadsheet overrides: { resultsData: [{ studentId, courseId, score }], sessionId, semester } */
  bulkSave: (body) => apiClient.post('result/bulk-save', body),
  bulkUpdate: (body) => apiClient.put('result/bulk', body),
  bulkDelete: (body) =>
    createRequest('result/bulk', {
      method: 'DELETE',
      body: JSON.stringify(body),
    }),
  exportResults: async (params) => resultBlobFetch('export', params),
  getByStudentId: (studentId) => apiClient.get(`result/student/${studentId}`),
  getByStudentSemester: (studentId, semester) =>
    apiClient.get(`result/student/${studentId}/semester/${encodeURIComponent(semester)}`),
  getStudentGpa: (studentId, params) => {
    const queryString = params ? buildQueryString(params) : '';
    return apiClient.get(
      `result/student/${studentId}/gpa${queryString ? `?${queryString}` : ''}`
    );
  },
  // sessionId picks the sitting when the student sat the level more than once
  downloadStudentResultPdf: async (studentId, classLevelId, semester, sessionId) => {
    const path = `student/${studentId}/classLevel/${classLevelId}/semester/${encodeURIComponent(semester)}`;
    return resultBlobFetch(path, sessionId ? { sessionId } : {});
  },
  // Academic record: sittings, GPA, CGPA, class of award, failed courses still to resit
  getStudentSummary: (studentId) => apiClient.get(`result/student/${studentId}/summary`),
  downloadTranscript: async (studentId) => resultBlobFetch(`student/${studentId}/transcript`),
  // Lifecycle: body { programId, classId, sessionId, semester, studentIds?, courseIds?, reason? }
  approve: (body) => apiClient.post('result/approve', body),
  publish: (body) => apiClient.post('result/publish', body),
  // Reopen needs the exact results: body { ...sitting, resultIds, reason }
  reopen: (body) => apiClient.post('result/reopen', body),
  // Activity log of a broadsheet: { data, pagination }
  getActivity: (params = {}) => {
    const queryString = buildQueryString(params);
    return createRequestFullResult(`result/activity${queryString ? `?${queryString}` : ''}`);
  },
  // History of a locked result and whether a resit score may be recorded:
  // { result, revisions, pendingChange, resit: { required, entitled, registration, message } | null }
  getRevisions: (id) => apiClient.get(`result/${id}/revisions`),
  // Change an approved / published score in place: { score, reason, kind: 'correction' | 'resit' }.
  // A published result only changes once someone else approves: the answer then has pending: true
  revise: (id, body) => apiClient.post(`result/${id}/revise`, body),
  // A teacher decides a course is failed: { studentId, courseId, sessionId, reason, note, resitAllowed }
  setFailDecision: (body) => apiClient.post('result/fail-decision', body),
  // ... or takes that back: { studentId, courseId, sessionId, reason }
  withdrawFailDecision: (body) => apiClient.post('result/fail-decision/withdraw', body),
  // Changes to published results: { status, page, limit } -> { pending, rows, pagination }
  getChanges: (params = {}) => apiClient.get(`result/changes?${buildQueryString(params)}`),
  // action 'approve' | 'reject' | 'cancel', body { ids, note } -> { done, failed, rows }
  decideChanges: (action, body) => apiClient.post(`result/changes/${action}`, body),
};

// Repeating a class after failing too many courses (the grading scheme's repeat rule)
export const RepeatApi = {
  // { classLevelId, sessionId } -> { sessions, classLevels, suggested }
  getTargets: (params) => apiClient.get(`repeat/targets?${buildQueryString(params)}`),
  getStudent: (studentId) => apiClient.get(`repeat/student/${studentId}`),
  // { studentIds, sessionId, toSessionId, toClassLevelId, note }
  confirm: (body) => apiClient.post('repeat/confirm', body),
  // { studentIds, sessionId, note }
  waive: (body) => apiClient.post('repeat/waive', body),
  undo: (id, reason) => apiClient.post(`repeat/${id}/undo`, { reason }),
};

// Resits of failed courses: prices and student registrations
export const ResitApi = {
  // { sessionId, programId, classLevelId, semester, search }
  getPrices: (params = {}) => apiClient.get(`resit/prices?${buildQueryString(params)}`),
  // prices: [{ courseId, sessionId (null = default), amount (null = clear) }]
  savePrices: (prices) => apiClient.put('resit/prices', { prices }),
  // { sessionId, courseId, state, search, page, limit } -> { data, counts, amounts, pagination, truncated }
  getRegistrations: (params = {}) => apiClient.get(`resit/registrations?${buildQueryString(params)}`),
  // A student's failed courses and registrations: { session, courses, registrations }
  getStudent: (studentId) => apiClient.get(`resit/students/${studentId}`),
  // Register on a student's behalf: { studentId, resultIds, waiveReason? }
  register: (body) => apiClient.post('resit/registrations', body),
  waive: (id, reason) => apiClient.post(`resit/registrations/${id}/waive`, { reason }),
  cancel: (id) => apiClient.post(`resit/registrations/${id}/cancel`, {}),
  // One course's resit score sheet: { course, session, price, rows, counts, schemes }
  getSheet: (courseId) => apiClient.get(`resit/sheet?${buildQueryString({ courseId })}`),
  // Record resit scores: { reason, entries: [{ resultId, score }] } -> { recorded, failed, rows }
  saveScores: (body) => apiClient.post('resit/scores', body),
};

export const GradingSchemeApi = {
  getSchemes: (params = {}) => {
    const queryString = buildQueryString(params);
    return apiClient.get(`grading-scheme${queryString ? `?${queryString}` : ''}`);
  },
  getScheme: (id) => apiClient.get(`grading-scheme/${id}`),
  getPresets: () => apiClient.get('grading-scheme/presets'),
  createScheme: (data) => apiClient.post('grading-scheme', data),
  createFromPreset: (data) => apiClient.post('grading-scheme/from-preset', data),
  updateScheme: (id, data) => apiClient.put(`grading-scheme/${id}`, data),
  duplicateScheme: (id, data = {}) => apiClient.post(`grading-scheme/${id}/duplicate`, data),
  deleteScheme: (id) => apiClient.delete(`grading-scheme/${id}`),
  preview: (data) => apiClient.post('grading-scheme/preview', data),
};