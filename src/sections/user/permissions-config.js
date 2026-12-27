export const PERMISSION_CATEGORIES = [
  {
    label: 'Student Management',
    permissions: [
      { id: 'login_as_student', label: 'Login as Student' },
      { id: 'view_student_login_history', label: 'View Student Login History' },
      { id: 'add_student', label: 'Add Student' },
      { id: 'edit_student', label: 'Edit Student' },
      { id: 'delete_student', label: 'Delete Student' },
      { id: 'view_student', label: 'View Student' },
      { id: 'view_reg_number', label: 'View Registration Number' },
      { id: 'edit_reg_number', label: 'Edit Registration Number' },
    ],
  },
  {
    label: 'Fee Management',
    permissions: [
      { id: 'add_fee', label: 'Add Fee' },
      { id: 'edit_fee', label: 'Edit Fee' },
      { id: 'delete_fee', label: 'Delete Fee' },
      { id: 'view_fee', label: 'View Fee' },
      { id: 'view_student_fee', label: 'View Student Fee' },
    ],
  },
  {
    label: 'Payment Management',
    permissions: [
      { id: 'add_payment', label: 'Add Payment' },
      { id: 'delete_payment', label: 'Delete Payment' },
      { id: 'view_payment', label: 'View Payment' },
      { id: 'initialize_payment', label: 'Initialize Payment' },
    ],
  },
  {
    label: 'Application & Admission Management',
    permissions: [
      { id: 'view_application', label: 'View Application' },
      { id: 'edit_application', label: 'Edit Application' },
      { id: 'export_application', label: 'Export Application' },
      { id: 'onboard_applicant', label: 'Onboard Applicant' },
      { id: 'view_admission', label: 'View Admission' },
      { id: 'add_admission', label: 'Add Admission' },
      { id: 'edit_admission', label: 'Edit Admission' },
      { id: 'delete_admission', label: 'Delete Admission' },
    ],
  },
  {
    label: 'Application Sessions & Programmes',
    permissions: [
      { id: 'view_app_session', label: 'View App Session' },
      { id: 'add_app_session', label: 'Add App Session' },
      { id: 'edit_app_session', label: 'Edit App Session' },
      { id: 'delete_app_session', label: 'Delete App Session' },
      { id: 'view_app_programme', label: 'View App Programme' },
      { id: 'add_app_programme', label: 'Add App Programme' },
      { id: 'edit_app_programme', label: 'Edit App Programme' },
      { id: 'delete_app_programme', label: 'Delete App Programme' },
    ],
  },
  {
    label: 'Program Management',
    permissions: [
      { id: 'add_program', label: 'Add Program' },
      { id: 'edit_program', label: 'Edit Program' },
      { id: 'delete_program', label: 'Delete Program' },
      { id: 'view_program', label: 'View Program' },
    ],
  },
  {
    label: 'Course Management',
    permissions: [
      { id: 'add_course', label: 'Add Course' },
      { id: 'edit_course', label: 'Edit Course' },
      { id: 'delete_course', label: 'Delete Course' },
      { id: 'view_course', label: 'View Course' },
      { id: 'view_course_form', label: 'View Course Form' },
    ],
  },
  {
    label: 'Instructor Management',
    permissions: [
      { id: 'add_instructor', label: 'Add Instructor' },
      { id: 'edit_instructor', label: 'Edit Instructor' },
      { id: 'delete_instructor', label: 'Delete Instructor' },
      { id: 'view_instructor', label: 'View Instructor' },
    ],
  },
  {
    label: 'Class Level Management',
    permissions: [
      { id: 'add_classlevel', label: 'Add Class Level' },
      { id: 'edit_classlevel', label: 'Edit Class Level' },
      { id: 'delete_classlevel', label: 'Delete Class Level' },
      { id: 'view_classlevel', label: 'View Class Level' },
    ],
  },
  {
    label: 'Session Management',
    permissions: [
      { id: 'add_session', label: 'Add Session' },
      { id: 'edit_session', label: 'Edit Session' },
      { id: 'delete_session', label: 'Delete Session' },
      { id: 'view_session', label: 'View Session' },
    ],
  },
  // ---- Exams & results, in the order the work is done. The shared start of the labels keeps
  // them together, and lets a search for "exam" or "result" find all of them.
  {
    label: 'Exams & results: exam setup',
    description: 'What each course is marked on, and how scores become grades.',
    permissions: [
      { id: 'view_assessment', label: 'View assessments', description: "See every course's CA and exam setup" },
      { id: 'add_assessment', label: 'Add assessments', description: 'Add a CA or exam to a course' },
      { id: 'edit_assessment', label: 'Edit assessments', description: "Change a course's CA and exam weights and maximum scores" },
      { id: 'delete_assessment', label: 'Delete assessments', description: 'Remove a CA or exam from a course' },
      { id: 'view_grading_scheme', label: 'View grading schemes', description: 'Open Grading Schemes: grades, GPA, and the limit of failed courses that repeats the class' },
      { id: 'add_grading_scheme', label: 'Add grading schemes', description: 'Create or duplicate a scheme. Also needs “View grading schemes”' },
      { id: 'edit_grading_scheme', label: 'Edit grading schemes', description: 'Change a scheme, including the repeat limit. Also needs “View grading schemes”' },
      { id: 'delete_grading_scheme', label: 'Delete grading schemes', description: 'Also needs “View grading schemes”' },
    ],
  },
  {
    label: 'Exams & results: from scores to published results',
    description: 'Each step of turning exam scores into published results. Give a person only the steps they are responsible for.',
    permissions: [
      { id: 'view_assessment_scores', label: '1. View score sheets', description: 'Opens Assessments and the course score sheets (instructors only see their own courses)' },
      { id: 'edit_assessment_scores', label: '1. Enter scores', description: 'Type and save CA and exam scores. Also needs “View score sheets”' },
      { id: 'build_result', label: '2. Open the broadsheet', description: 'Opens Results and the class broadsheet. Every step below is done there' },
      { id: 'compute_result', label: '2. Compute drafts', description: 'Turn saved scores into draft results. Also needs “Open the broadsheet”' },
      { id: 'override_result', label: '2. Override a score', description: 'Type a course total on the broadsheet instead of the computed one' },
      { id: 'delete_result', label: '2. Delete drafts', description: 'Remove draft results (approved and published results are locked)' },
      { id: 'approve_result', label: '3. Approve drafts', description: 'Lock complete drafts as approved. Also needs “Open the broadsheet”' },
      { id: 'publish_result', label: '4. Publish results', description: 'Release selected students or courses to the student portal. Also needs “Open the broadsheet”' },
      { id: 'reopen_result', label: 'Reopen for corrections', description: 'Send approved or published results back to draft, with a reason' },
    ],
  },
  {
    label: 'Exams & results: changes, failing and repeating',
    description: 'What happens after results are locked. A published result only changes when a second person approves.',
    permissions: [
      { id: 'revise_result', label: 'Change a published score', description: 'Ask for a correction, or record a resit score. Recording resits also needs “View resits”' },
      { id: 'approve_result_change', label: 'Approve changes', description: 'Approve or reject corrections, resit scores and fail decisions that someone else asked for' },
      { id: 'decide_course_fail', label: 'Fail any course', description: 'Decide that a student failed a course and why, e.g. malpractice (instructors can always do this for their own courses)' },
      { id: 'manage_repeat', label: 'Decide who repeats the class', description: 'For students who reached the limit of failed courses: confirm the repeat, or let them move on. Also needs “Open the broadsheet”, or “View Student” and “View results”' },
    ],
  },
  {
    label: 'Exams & results: resits',
    description: 'Resit fees and registrations for failed courses, under Courses. Students at the repeat limit have no resits.',
    permissions: [
      { id: 'view_resit', label: 'View resits', description: 'Opens resit prices, registrations and score sheets under Courses' },
      { id: 'manage_resit_price', label: 'Set resit prices', description: 'The default and per-session price of each resit. Also needs “View resits”' },
      { id: 'manage_resit', label: 'Manage registrations', description: 'Register a student for a resit, waive the fee or cancel. Also needs “View resits”, and “View Student” to find them' },
    ],
  },
  {
    label: 'Exams & results: records & reports',
    permissions: [
      { id: 'view_result', label: 'View results', description: "Students' result records, GPA, transcripts and result slips" },
      { id: 'add_result', label: 'Add a single result', description: 'Create one result record directly (outside the broadsheet)' },
      { id: 'edit_result', label: 'Edit results', description: 'Change result records directly; also opens any course score sheet' },
      { id: 'export_result', label: 'Export results', description: 'Download result sheets as Excel or PDF' },
      { id: 'view_result_activity', label: 'View results activity log', description: 'See who computed, overrode, approved, published or reopened results' },
    ],
  },
  {
    label: 'Memo Management',
    permissions: [
      { id: 'add_memo', label: 'Add Memo' },
      { id: 'edit_memo', label: 'Edit Memo' },
      { id: 'delete_memo', label: 'Delete Memo' },
      { id: 'view_memo', label: 'View Memo' },
      { id: 'view_student_memo', label: 'View Student Memo' },
    ],
  },
  {
    label: 'Document Management',
    permissions: [
      { id: 'add_document', label: 'Add Document' },
      { id: 'edit_document', label: 'Edit Document' },
      { id: 'delete_document', label: 'Delete Document' },
      { id: 'view_document', label: 'View Document' },
    ],
  },
  {
    label: 'Event Management',
    permissions: [
      { id: 'add_event', label: 'Add Event' },
      { id: 'edit_event', label: 'Edit Event' },
      { id: 'delete_event', label: 'Delete Event' },
      { id: 'view_event', label: 'View Event' },
      { id: 'view_student_event', label: 'View Student Event' },
    ],
  },
  {
    label: 'Dashboard & Analytics',
    permissions: [
      { id: 'view_analytics', label: 'View Dashboard & Analytics', description: 'Opens the Dashboard and the figures on the home page' },
    ],
  },
  {
    label: 'LMS (PrismaLMS)',
    permissions: [
      { id: 'view_lms', label: 'View LMS analytics', description: 'Learning analytics, courses, learners, certificates and exams' },
      { id: 'manage_lms', label: 'Manage LMS learners', description: 'Sync students, cohort groups, enrolment, suspend learners and send announcements' },
      { id: 'configure_lms', label: 'Configure LMS', description: 'Switch the module on and set the PrismaLMS API key' },
    ],
  },
  {
    label: 'User Management',
    permissions: [
      { id: 'add_user', label: 'Add User' },
      { id: 'edit_user', label: 'Edit User' },
      { id: 'delete_user', label: 'Delete User' },
      { id: 'view_user', label: 'View User' },
      { id: 'reset_user_password', label: 'Reset User Password' },
      { id: 'assign_admin_role', label: 'Assign Admin Role' },
    ],
  },
  {
    label: 'User Group Management',
    permissions: [
      { id: 'add_user_group', label: 'Add User Group' },
      { id: 'edit_user_group', label: 'Edit User Group' },
      { id: 'delete_user_group', label: 'Delete User Group' },
      { id: 'view_user_group', label: 'View User Group' },
    ],
  },
  {
    label: 'Role Permission Management',
    permissions: [
      { id: 'add_role_permission', label: 'Add Role Permission' },
      { id: 'edit_role_permission', label: 'Edit Role Permission' },
      { id: 'delete_role_permission', label: 'Delete Role Permission' },
      { id: 'view_role_permission', label: 'View Role Permission' },
    ],
  },
  {
    label: 'Settings',
    permissions: [
      { id: 'view_settings', label: 'View Settings' },
      { id: 'edit_settings', label: 'Edit Settings' },
      { id: 'reset_settings', label: 'Reset Settings' },
    ],
  },
  {
    label: 'Audit',
    permissions: [
      { id: 'view_audit', label: 'View Audit' },
      { id: 'delete_audit', label: 'Delete Audit' },
    ],
  },
  {
    label: 'Template Studio',
    permissions: [
      { id: 'view_doc_studio', label: 'View Template Studio' },
      { id: 'edit_doc_template', label: 'Edit template drafts' },
      { id: 'publish_doc_template', label: 'Publish templates' },
      { id: 'test_send_template', label: 'Send test emails / SMS' },
      { id: 'manage_brand_kit', label: 'Manage the Brand Kit' },
    ],
  },
  {
    label: 'Mail',
    permissions: [
      { id: 'view_mails', label: 'View Mails' },
      { id: 'compose_mail', label: 'Compose Mail' },
      { id: 'delete_mail', label: 'Delete Mail' },
    ],
  },
  {
    label: 'Mail Account Management',
    permissions: [
      { id: 'view_mail_accounts', label: 'View Mail Accounts' },
      { id: 'add_mail_account', label: 'Add Mail Account' },
      { id: 'edit_mail_account', label: 'Edit Mail Account' },
      { id: 'delete_mail_account', label: 'Delete Mail Account' },
      { id: 'assign_mail_account', label: 'Assign Mail Account' },
    ],
  },
];

