// Only static vocabulary may leave the browser. Never forward raw locations or labels.
const routes = new Set(
  'auth sign-in login register registration-success verify redirect logout forgot-password reset-password set-password staff-login form bio-data examination o-levels preview admission application result admin student dashboard learning academics payments payment resources profile settings home notices events memos school courses results course registration fees documents document classlevel session assessment scores program instructor fee grading-scheme mail audit studio brand user groups intake onboard sessions programmes analytics status new memo calender resit reports report help faq support about notifications timetable calendar 404'.split(
    ' ',
  ),
);
export function route(path) {
  const parts = path.split(/[?#]/)[0].toLowerCase().split('/').filter(Boolean);
  return `/${parts.map((part) => (routes.has(part) ? part : ':id')).join('/')}`;
}

export const schools = {
  'abnacnm.edu.ng': 'abnaibi',
  'almaarifcnm.edu.ng': 'almaarifcnm',
  'almaarifhst.edu.ng': 'almaarifhst',
};
export function domainFor(app, host) {
  const prefix = { staff: 'console.', student: 'portal.', applicant: 'application.' }[app];
  return Object.keys(schools).find((domain) => host === prefix + domain);
}

export function replayAllowed(app, location, delegated) {
  if (delegated || location.search || location.hash) return false;
  const safe = {
    student: ['/', '/learning', '/resources'],
    staff: ['/dashboard', '/program', '/course'],
    applicant: ['/'],
  };
  return safe[app]?.includes(location.pathname) === true;
}

const operations = [
  [/\/me\/lms\/launch/, 'lms_sso'],
  [/student-sso\/start/, 'delegate'],
  [/student-sso\/exchange/, 'delegate_exchange'],
  [/logout|sign-out/, 'logout'],
  [/login|sign-in/, 'login'],
  [/course.*reg|reg.*course|course-form/, 'course_registration'],
  [/register|sign-up/, 'register'],
  [/verify.*pay|pay.*verify|transaction\/verify/, 'payment_verify'],
  [/payment|checkout|transaction|bank-transfer|paystack|yusr/, 'payment'],
  [/upload|passport|photo/, 'upload'],
  [/submit|finali[sz]e/, 'submit'],
  [/admission.*(letter|pdf)/, 'admission_letter'],
  [/download|pdf|receipt|document/, 'document'],
  [/result|grade|score/, 'results'],
  [/report|export/, 'report'],
  [/admission/, 'admission'],
  [/application|applicant/, 'application'],
  [/student/, 'student'],
  [/fee/, 'fees'],
];
export function operation(path) {
  return operations.find(([pattern]) => pattern.test(path.toLowerCase()))?.[1] || 'api';
}

// Signed-out visitors get 401 or 403 from the session check. That is not a failure.
export function expectedDenial(path, status) {
  return [401, 403].includes(status) && /\/session(?:\/current)?\/?$/.test(path);
}

export function safeFrame(frame, origin) {
  try {
    const url = new URL(frame.filename);
    if (
      url.origin !== origin ||
      !/^\/(?:_next\/static\/chunks|assets|static\/js)\/[\w./-]+\.js$/.test(url.pathname)
    )
      return null;
    return { filename: origin + url.pathname, lineno: frame.lineno, colno: frame.colno, in_app: true };
  } catch {
    return null;
  }
}

export function action(target) {
  const el = target?.closest?.('button,a,[role="button"],input[type="submit"]');
  if (!el) return null;
  const label = el.textContent?.trim().toLowerCase();
  const names = [
    'login',
    'sign in',
    'sign out',
    'apply',
    'apply now',
    'register',
    'submit',
    'continue',
    'pay',
    'pay now',
    'download',
    'save',
    'next',
    'previous',
    'back',
    'open prismalms',
    'login as student',
    'print',
    'edit',
    'delete',
    'approve',
    'reject',
    'search',
    'cancel',
    'view',
    'upload',
    'export',
    'retry',
  ];
  if (names.includes(label)) return label.replaceAll(' ', '_');
  return el.tagName === 'A' ? 'link' : 'button';
}
