import { useMemo } from 'react';

import { PERMISSIONS } from 'src/permissions/constants';

import Iconify from 'src/components/iconify';

import { useLmsStatus } from 'src/sections/lms/hooks';

const VIEW_LMS_ANY = [PERMISSIONS.VIEW_LMS, PERMISSIONS.MANAGE_LMS, PERMISSIONS.CONFIGURE_LMS];

const useNavConfig = () => {
  // The LMS pages appear once the module is on; its settings page always does, for configurators.
  const lmsOn = Boolean(useLmsStatus().data?.enabled);

  const navConfig = useMemo(() => [
    {
      title: 'Home',
      path: '/',
      icon: <Iconify icon="eva:home-fill" width={24} />,
      permission: null,
      public: true,
    },
    {
      title: 'Dashboard',
      path: '/dashboard',
      icon: <Iconify icon="eva:pie-chart-2-fill" width={24} />,
      permission: PERMISSIONS.VIEW_ANALYTICS,
    },
    {
      title: 'Users',
      path: '/user',
      icon: <Iconify icon="eva:people-fill" width={24} />,
      permission: PERMISSIONS.VIEW_USER,
    },
    {
      title: 'User Groups',
      path: '/groups',
      icon: <Iconify icon="mdi:account-group" width={24} />,
      permission: PERMISSIONS.VIEW_USER_GROUP,
    },
    {
      title: 'Role Permissions',
      path: '/role-permission',
      icon: <Iconify icon="eva:shield-fill" width={24} />,
      permission: PERMISSIONS.VIEW_ROLE_PERMISSION,
    },
    {
      title: 'Audit Logs',
      path: '/audit',
      icon: <Iconify icon="mdi:history" width={24} />,
      permission: PERMISSIONS.VIEW_AUDIT,
    },
    {
      title: 'Application Settings',
      path: '/app-settings',
      icon: <Iconify icon="eva:settings-2-fill" width={24} />,
      permission: PERMISSIONS.VIEW_SETTINGS,
    },
    {
      title: 'Applications & admissions',
      icon: <Iconify icon="mdi:form-select" width={24} />,
      children: [
        {
          title: 'Application',
          path: '/application',
          icon: <Iconify icon="mdi:form-select" width={24} />,
          permission: PERMISSIONS.VIEW_APPLICATION,
        },
        {
          title: 'Onboard Applicant',
          path: '/application/onboard',
          icon: <Iconify icon="eva:person-add-outline" width={24} />,
          permission: PERMISSIONS.ONBOARD_APPLICANT,
        },
        {
          title: 'Admission',
          path: '/admission',
          icon: <Iconify icon="eva:person-add-fill" width={24} />,
          permission: PERMISSIONS.VIEW_ADMISSION,
        },
        {
          title: 'Admission Letter',
          path: '/studio/admissions/admission-letter',
          icon: <Iconify icon="eva:file-text-fill" width={24} />,
          permission: PERMISSIONS.VIEW_DOC_STUDIO,
        },
        {
          title: 'Session',
          path: '/application/sessions',
          icon: <Iconify icon="eva:calendar-fill" width={24} />,
          permission: PERMISSIONS.VIEW_APP_SESSION,
        },
        {
          title: 'Programme',
          path: '/application/programmes',
          icon: <Iconify icon="eva:book-fill" width={24} />,
          permission: PERMISSIONS.VIEW_APP_PROGRAMME,
        },
        {
          title: 'Analytics',
          path: '/application/analytics',
          icon: <Iconify icon="eva:bar-chart-fill" width={24} />,
          permission: PERMISSIONS.VIEW_ANALYTICS,
        },
      ],
    },
    {
      title: 'Student',
      path: '/student',
      icon: <Iconify icon="mdi:school" width={24} />,
      permission: PERMISSIONS.VIEW_STUDENT,
    },
    {
      title: 'Programs',
      path: '/program',
      icon: <Iconify icon="eva:book-fill" width={24} />,
      permission: PERMISSIONS.VIEW_PROGRAM,
    },
    {
      title: 'Payments',
      path: '/payment',
      icon: <Iconify icon="eva:credit-card-fill" width={24} />,
      permission: PERMISSIONS.VIEW_PAYMENT,
    },
    {
      title: 'Memos',
      path: '/memo',
      icon: <Iconify icon="eva:message-square-fill" width={24} />,
      permission: PERMISSIONS.VIEW_MEMO,
    },
    {
      title: 'Fees',
      path: '/fee',
      icon: <Iconify icon="mdi:receipt" width={24} />,
      permission: PERMISSIONS.VIEW_FEE,
    },
    {
      title: 'Documents',
      path: '/document',
      icon: <Iconify icon="eva:file-fill" width={24} />,
      permission: PERMISSIONS.VIEW_DOCUMENT,
    },
    {
      title: 'Courses',
      path: '/course',
      icon: <Iconify icon="eva:book-open-fill" width={24} />,
      // The course list, and the resits of failed courses (fees, registrations, scores)
      anyOf: [PERMISSIONS.VIEW_COURSE, PERMISSIONS.VIEW_RESIT],
    },
    {
      title: 'Class Levels',
      path: '/classlevel',
      icon: <Iconify icon="eva:layers-fill" width={24} />,
      permission: PERMISSIONS.VIEW_CLASSLEVEL,
    },
    {
      title: 'Sessions',
      path: '/session',
      icon: <Iconify icon="eva:calendar-fill" width={24} />,
      permission: PERMISSIONS.VIEW_SESSION,
    },
    {
      title: 'Calendar',
      path: '/calender',
      icon: <Iconify icon="eva:calendar-outline" width={24} />,
      permission: PERMISSIONS.VIEW_CALENDAR,
    },
    {
      title: 'Assessments',
      path: '/assessment',
      icon: <Iconify icon="mdi:clipboard-check" width={24} />,
      permission: PERMISSIONS.VIEW_ASSESSMENT_SCORES,
    },
    {
      title: 'Score entry',
      path: '/assessment/scores',
      icon: <Iconify icon="mdi:table" width={24} />,
      permission: PERMISSIONS.VIEW_ASSESSMENT_SCORES,
    },
    {
      title: 'Results',
      path: '/result',
      icon: <Iconify icon="eva:clipboard-fill" width={24} />,
      // The broadsheet needs build_result; approvers who lack it get the approval list
      anyOf: [PERMISSIONS.BUILD_RESULT, PERMISSIONS.APPROVE_RESULT_CHANGE],
    },
    {
      title: 'Grading Schemes',
      path: '/grading-scheme',
      icon: <Iconify icon="mdi:scale-balance" width={24} />,
      permission: PERMISSIONS.VIEW_GRADING_SCHEME,
    },
    {
      title: 'Template Studio',
      path: '/studio',
      icon: <Iconify icon="mdi:palette-swatch-variant" width={24} />,
      permission: PERMISSIONS.VIEW_DOC_STUDIO,
    },
    {
      title: 'LMS',
      icon: <Iconify icon="solar:square-academic-cap-bold-duotone" width={24} />,
      children: [
        {
          title: 'Learning overview',
          path: '/lms',
          icon: <Iconify icon="solar:chart-square-bold-duotone" width={24} />,
          anyOf: VIEW_LMS_ANY,
          module: 'lms',
        },
        {
          title: 'Courses',
          path: '/lms/courses',
          icon: <Iconify icon="solar:book-2-bold-duotone" width={24} />,
          anyOf: VIEW_LMS_ANY,
          module: 'lms',
        },
        {
          title: 'Learners',
          path: '/lms/learners',
          icon: <Iconify icon="solar:users-group-rounded-bold-duotone" width={24} />,
          anyOf: VIEW_LMS_ANY,
          module: 'lms',
        },
        {
          title: 'Competencies',
          path: '/lms/competencies',
          icon: <Iconify icon="solar:target-bold-duotone" width={24} />,
          anyOf: VIEW_LMS_ANY,
          module: 'lms',
        },
        {
          title: 'Cohorts & sync',
          path: '/lms/cohorts',
          icon: <Iconify icon="solar:link-round-bold-duotone" width={24} />,
          anyOf: VIEW_LMS_ANY,
          module: 'lms',
        },
        {
          title: 'Announcements',
          path: '/lms/messages',
          icon: <Iconify icon="solar:chat-round-dots-bold-duotone" width={24} />,
          permission: PERMISSIONS.MANAGE_LMS,
          module: 'lms',
        },
        {
          title: 'Certificates',
          path: '/lms/certificates',
          icon: <Iconify icon="solar:medal-ribbons-star-bold-duotone" width={24} />,
          anyOf: VIEW_LMS_ANY,
          module: 'lms',
        },
        {
          title: 'Exams',
          path: '/lms/exams',
          icon: <Iconify icon="solar:document-text-bold-duotone" width={24} />,
          anyOf: VIEW_LMS_ANY,
          module: 'lms',
        },
        {
          title: 'LMS settings',
          path: '/lms/settings',
          icon: <Iconify icon="solar:settings-bold-duotone" width={24} />,
          permission: PERMISSIONS.CONFIGURE_LMS,
        },
        {
          title: 'Academy settings',
          path: '/lms/academy',
          icon: <Iconify icon="solar:widget-5-bold-duotone" width={24} />,
          permission: PERMISSIONS.CONFIGURE_LMS,
        },
      ].filter((item) => lmsOn || item.module !== 'lms'),
    },
    {
      title: 'Mail',
      icon: <Iconify icon="solar:inbox-bold-duotone" width={24} />,
      children: [
        {
          title: 'Inbox',
          path: '/mail',
          icon: <Iconify icon="solar:letter-bold-duotone" width={24} />,
          permission: PERMISSIONS.VIEW_MAILS,
        },
        {
          title: 'Mail control',
          path: '/mail-control',
          icon: <Iconify icon="solar:mailbox-bold-duotone" width={24} />,
          permission: PERMISSIONS.VIEW_MAIL_ACCOUNTS,
        },
      ],
    },
  ], [lmsOn]);

  return navConfig;
};

export default useNavConfig;
