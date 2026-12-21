import PropTypes from 'prop-types';
import { lazy, Suspense } from 'react';
import { Outlet, Navigate, useRoutes, useSearchParams } from 'react-router-dom';

import { useAuthStore } from 'src/store';
import DashboardLayout from 'src/layouts/dashboard';
import ApplicationPage from 'src/pages/application';

import Loader from 'src/components/loader';

import { AuditDetailView } from 'src/sections/audit/view';
import { ResetPasswordView } from 'src/sections/reset-password';
import { ForgotPasswordView } from 'src/sections/forget-password';


const HomePage = lazy(() => import('src/pages/home'));
const DashboardPage = lazy(() => import('src/pages/app'));
const UserPage = lazy(() => import('src/pages/user'));
const UserDetailPage = lazy(() => import('src/sections/user/detail/user-detail-page'));
const UserAddPage = lazy(() => import('src/sections/user/add/user-add-page'));
const GroupsPage = lazy(() => import('src/pages/groups'));
const AdmissionPage = lazy(() => import('src/pages/admission'));
const StudentPage = lazy(() => import('src/pages/student'));
const StudentIntakePage = lazy(() => import('src/pages/student-intake'));
const StudentDetailPage = lazy(() => import('src/sections/student/detail/student-detail-page'));
const SettingsPage = lazy(() => import('src/pages/settings'));
const AppSettingsPage = lazy(() => import('src/pages/app-settings'));
const LmsPage = lazy(() => import('src/pages/lms'));
const LoginPage = lazy(() => import('src/pages/login'));
const ProgramPage = lazy(() => import('src/pages/program'));
const PaymentPage = lazy(() => import('src/pages/payment'));
const PaymentStatusPage = lazy(() => import('src/pages/payment-status'));
const PaymentNewPage = lazy(() => import('src/pages/payment-new'));
const PaymentDetailPage = lazy(() => import('src/sections/payment/detail/payment-detail-page'));
const InstructorPage = lazy(() => import('src/pages/instructor'));
const MemoPage = lazy(() => import('src/pages/memo'));
const DocumentPage = lazy(() => import('src/pages/document'));
const CalenderPage = lazy(() => import('src/pages/calender'));
const ApplicationSessionsPage = lazy(() => import('../pages/application-sessions'));
const ApplicationProgrammesPage = lazy(() => import('../pages/application-programmes'));
const ApplicationAnalyticsPage = lazy(() => import('../pages/application-analytics'));
const ApplicationOnboardPage = lazy(() => import('../pages/application-onboard'));
const ResultPage = lazy(() => import('src/pages/result'));
const AssessmentPage = lazy(() => import('src/pages/assessment'));
const AssessmentScoresPage = lazy(() => import('src/pages/assessment-scores'));
const CoursePage = lazy(() => import('src/pages/course'));
const ClassLevelPage = lazy(() => import('src/pages/classlevel'));
const SessionPage = lazy(() => import('src/pages/session'));
const GradingSchemePage = lazy(() => import('src/pages/grading-scheme'));
const GradingSchemeEditPage = lazy(() => import('src/pages/grading-scheme-edit'));
const FeePage = lazy(() => import('src/pages/fee'));
const FeeDetailPage = lazy(() => import('src/pages/fee-detail'));
const MailPage = lazy(() => import('src/pages/mail'));
const MailAccountPage = lazy(() => import('src/pages/mail-account'));
const MailControlPage = lazy(() => import('src/pages/mail-control'));
const MailControlAccountPage = lazy(() => import('src/pages/mail-control-account'));
const AuditPage = lazy(() => import('src/pages/audit'));
const RolePermissionPage = lazy(() => import('src/pages/role-permission'));
const DocStudioPage = lazy(() => import('src/pages/doc-studio'));
const DocStudioEditorPage = lazy(() => import('src/pages/doc-studio-editor'));
const BrandKitPage = lazy(() => import('src/pages/brand-kit'));
const ApplicationDetailPage = lazy(() => import('src/sections/application/detail/application-detail-page'));
const Page404 = lazy(() => import('src/pages/page-not-found'));

// PrivateRoute Component
const RESIT_TABS = { prices: 'resit-fees', registrations: 'resit-registrations', scores: 'resit-scores' };

function ResitRedirect() {
  const [params] = useSearchParams();
  const next = new URLSearchParams({ tab: RESIT_TABS[params.get('tab')] || 'resit-fees' });
  if (params.get('course')) next.set('course', params.get('course'));
  return <Navigate to={`/course?${next}`} replace />;
}

function PrivateRoute({ children }) {
  const user = useAuthStore((state) => state.user);
  return user ? children : <Navigate to="/auth/login" />;
}
PrivateRoute.propTypes = {
  children: PropTypes.node,
};

// ----------------------------------------------------------------------



export default function Router() {
  const routes = useRoutes([
    {
      element: (
        <DashboardLayout>
          <Suspense
            fallback={
              <Loader />
            }
          >
            <Outlet />
          </Suspense>
        </DashboardLayout>
      ),
      children: [
        {
          element: (
            <PrivateRoute>
              <HomePage />
            </PrivateRoute>
          ),
          index: true,
        },
        {
          path: 'dashboard',
          element: (
            <PrivateRoute>
              <DashboardPage />
            </PrivateRoute>
          ),
        },
        {
          path: 'user',
          element: (
            <PrivateRoute>
              <UserPage />
            </PrivateRoute>
          ),
        },
        {
          path: 'user/new',
          element: (
            <PrivateRoute>
              <UserAddPage />
            </PrivateRoute>
          ),
        },
        {
          path: 'user/:id',
          element: (
            <PrivateRoute>
              <UserDetailPage />
            </PrivateRoute>
          ),
        },
        {
          path: 'groups',
          element: (
            <PrivateRoute>
              <GroupsPage />
            </PrivateRoute>
          ),
        },
        {
          path: 'application',
          element: (
            <PrivateRoute>
              <ApplicationPage />
            </PrivateRoute>
          ),
        },
        {
          path: 'application/onboard',
          element: (
            <PrivateRoute>
              <ApplicationOnboardPage />
            </PrivateRoute>
          ),
        },
        {
          path: 'application/:id',
          element: (
            <PrivateRoute>
              <ApplicationDetailPage />
            </PrivateRoute>
          ),
        },
        {
          path: 'admission',
          element: (
            <PrivateRoute>
              <AdmissionPage />
            </PrivateRoute>
          ),
        },
        // The letter editor moved into the Template Studio.
        { path: 'admission/letter-settings', element: <Navigate to="/studio/admissions/admission-letter" replace /> },
        {
          path: 'student',
          element: (
            <PrivateRoute>
              <StudentPage />
            </PrivateRoute>
          ),
        },
        {
          path: 'student/intake',
          element: (
            <PrivateRoute>
              <StudentIntakePage />
            </PrivateRoute>
          ),
        },
        {
          path: 'student/:id',
          element: (
            <PrivateRoute>
              <StudentDetailPage />
            </PrivateRoute>
          ),
        },
        {
          path: 'program',
          element: (
            <PrivateRoute>
              <ProgramPage />
            </PrivateRoute>
          ),
        },
        {
          path: 'payment',
          element: (
            <PrivateRoute>
              <PaymentPage />
            </PrivateRoute>
          ),
        },
        {
          path: 'payment/status',
          element: (
            <PrivateRoute>
              <PaymentStatusPage />
            </PrivateRoute>
          ),
        },
        {
          path: 'payment/new',
          element: (
            <PrivateRoute>
              <PaymentNewPage />
            </PrivateRoute>
          ),
        },
        {
          path: 'payment/:id',
          element: (
            <PrivateRoute>
              <PaymentDetailPage />
            </PrivateRoute>
          ),
        },
        {
          path: 'application/sessions',
          element: (
            <PrivateRoute>
              <ApplicationSessionsPage />
            </PrivateRoute>
          ),
        },
        {
          path: 'application/programmes',
          element: (
            <PrivateRoute>
              <ApplicationProgrammesPage />
            </PrivateRoute>
          ),
        },
        {
          path: 'application/analytics',
          element: (
            <PrivateRoute>
              <ApplicationAnalyticsPage />
            </PrivateRoute>
          ),
        },
        {
          path: 'memo',
          element: (
            <PrivateRoute>
              <MemoPage />
            </PrivateRoute>
          ),
        },
        {
          path: 'instructor',
          element: (
            <PrivateRoute>
              <InstructorPage />
            </PrivateRoute>
          ),
        },
        {
          path: 'fee',
          element: (
            <PrivateRoute>
              <FeePage />
            </PrivateRoute>
          ),
        },
        {
          path: 'fee/:id',
          element: (
            <PrivateRoute>
              <FeeDetailPage />
            </PrivateRoute>
          ),
        },
        // Resits now live on the Courses page; old links and bookmarks land on the same tab
        { path: 'resit', element: <ResitRedirect /> },
        {
          path: 'document',
          element: (
            <PrivateRoute>
              <DocumentPage />
            </PrivateRoute>
          ),
        },
        {
          path: 'course',
          element: (
            <PrivateRoute>
              <CoursePage />
            </PrivateRoute>
          ),
        },
        {
          path: 'classlevel',
          element: (
            <PrivateRoute>
              <ClassLevelPage />
            </PrivateRoute>
          ),
        },
        {
          path: 'session',
          element: (
            <PrivateRoute>
              <SessionPage />
            </PrivateRoute>
          ),
        },
        {
          path: 'grading-scheme',
          element: (
            <PrivateRoute>
              <GradingSchemePage />
            </PrivateRoute>
          ),
        },
        {
          path: 'grading-scheme/new',
          element: (
            <PrivateRoute>
              <GradingSchemeEditPage />
            </PrivateRoute>
          ),
        },
        {
          path: 'grading-scheme/:id',
          element: (
            <PrivateRoute>
              <GradingSchemeEditPage />
            </PrivateRoute>
          ),
        },
        {
          path: 'calender',
          element: (
            <PrivateRoute>
              <CalenderPage />
            </PrivateRoute>
          ),
        },
        {
          path: 'result',
          element: (
            <PrivateRoute>
              <ResultPage />
            </PrivateRoute>
          ),
        },
        {
          path: 'assessment',
          element: (
            <PrivateRoute>
              <AssessmentPage />
            </PrivateRoute>
          ),
        },
        {
          path: 'assessment/scores',
          element: (
            <PrivateRoute>
              <AssessmentScoresPage />
            </PrivateRoute>
          ),
        },
        // Old assessment pages now live on the Assessments page
        { path: 'assessment/courses', element: <Navigate to="/assessment" replace /> },
        { path: 'assessment/course/:courseId', element: <Navigate to="/assessment" replace /> },
        {
          path: 'mail',
          element: (
            <PrivateRoute>
              <MailPage />
            </PrivateRoute>
          ),
        },
        {
          path: 'mail-account',
          element: (
            <PrivateRoute>
              <MailAccountPage />
            </PrivateRoute>
          ),
        },
        {
          path: 'mail-control',
          element: (
            <PrivateRoute>
              <MailControlPage />
            </PrivateRoute>
          ),
        },
        {
          path: 'mail-control/accounts/:id',
          element: (
            <PrivateRoute>
              <MailControlAccountPage />
            </PrivateRoute>
          ),
        },
        {
          path: 'settings',
          element: (
            <PrivateRoute>
              <SettingsPage />
            </PrivateRoute>
          ),
        },
        {
          path: 'lms',
          element: (
            <PrivateRoute>
              <LmsPage view="overview" />
            </PrivateRoute>
          ),
        },
        {
          path: 'lms/courses',
          element: (
            <PrivateRoute>
              <LmsPage view="courses" />
            </PrivateRoute>
          ),
        },
        {
          path: 'lms/courses/:courseId',
          element: (
            <PrivateRoute>
              <LmsPage view="course" />
            </PrivateRoute>
          ),
        },
        {
          path: 'lms/learners',
          element: (
            <PrivateRoute>
              <LmsPage view="learners" />
            </PrivateRoute>
          ),
        },
        {
          path: 'lms/learners/:learnerId',
          element: (
            <PrivateRoute>
              <LmsPage view="learner" />
            </PrivateRoute>
          ),
        },
        {
          path: 'lms/competencies',
          element: (
            <PrivateRoute>
              <LmsPage view="competencies" />
            </PrivateRoute>
          ),
        },
        {
          path: 'lms/cohorts',
          element: (
            <PrivateRoute>
              <LmsPage view="cohorts" />
            </PrivateRoute>
          ),
        },
        {
          path: 'lms/messages',
          element: (
            <PrivateRoute>
              <LmsPage view="messages" />
            </PrivateRoute>
          ),
        },
        {
          path: 'lms/certificates',
          element: (
            <PrivateRoute>
              <LmsPage view="certificates" />
            </PrivateRoute>
          ),
        },
        {
          path: 'lms/exams',
          element: (
            <PrivateRoute>
              <LmsPage view="exams" />
            </PrivateRoute>
          ),
        },
        {
          path: 'lms/settings',
          element: (
            <PrivateRoute>
              <LmsPage view="settings" />
            </PrivateRoute>
          ),
        },
        {
          path: 'lms/academy',
          element: (
            <PrivateRoute>
              <LmsPage view="academy" />
            </PrivateRoute>
          ),
        },
        {
          path: 'app-settings',
          element: (
            <PrivateRoute>
              <AppSettingsPage />
            </PrivateRoute>
          ),
        },
        {
          path: 'role-permission',
          element: (
            <PrivateRoute>
              <RolePermissionPage />
            </PrivateRoute>
          ),
        },
        {
          path: 'audit',
          element: (
            <PrivateRoute>
              <AuditPage />
            </PrivateRoute>
          ),
        },
        {
          path: 'audit/:id',
          element: (
            <PrivateRoute>
              <AuditDetailView />
            </PrivateRoute>
          ),
        },
        {
          path: 'studio',
          element: (
            <PrivateRoute>
              <DocStudioPage />
            </PrivateRoute>
          ),
        },
        {
          path: 'studio/brand',
          element: (
            <PrivateRoute>
              <BrandKitPage />
            </PrivateRoute>
          ),
        },
        {
          path: 'studio/:service/:key',
          element: (
            <PrivateRoute>
              <DocStudioEditorPage />
            </PrivateRoute>
          ),
        },
        // The old EJS template manager was retired in favour of the Studio.
        { path: 'template', element: <Navigate to="/studio" replace /> },
        { path: 'template/*', element: <Navigate to="/studio" replace /> },
      ],
    },
    {
      path: 'auth',
      element: <Outlet />,
      children: [
        {
          path: 'login',
          index: true,
          element: <LoginPage />,
        },
        {
          path: 'reset-password',
          element: <ResetPasswordView />,
        },
        {
          path: 'forgot-password',
          element: <ForgotPasswordView />,
        },
      ],
    },
    {
      path: '404',
      element: <Page404 />,
    },
    {
      path: '*',
      element: <Navigate to="/404" replace />,
    },
  ]);

  return routes;
}
