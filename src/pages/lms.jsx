import PropTypes from 'prop-types';

import {
  LmsExamsView,
  LmsCourseView,
  LmsAcademyView,
  LmsCohortsView,
  LmsCoursesView,
  LmsLearnerView,
  LmsLearnersView,
  LmsMessagesView,
  LmsOverviewView,
  LmsSettingsView,
  LmsCertificatesView,
  LmsCompetenciesView,
} from 'src/sections/lms/view';

// ----------------------------------------------------------------------

const VIEWS = {
  overview: LmsOverviewView,
  courses: LmsCoursesView,
  course: LmsCourseView,
  learners: LmsLearnersView,
  learner: LmsLearnerView,
  competencies: LmsCompetenciesView,
  cohorts: LmsCohortsView,
  messages: LmsMessagesView,
  certificates: LmsCertificatesView,
  exams: LmsExamsView,
  settings: LmsSettingsView,
  academy: LmsAcademyView,
};

/** The PrismaLMS module. Each view sets its own <title>. */
export default function LmsPage({ view }) {
  const View = VIEWS[view] || LmsOverviewView;
  return <View />;
}

LmsPage.propTypes = { view: PropTypes.oneOf(Object.keys(VIEWS)).isRequired };
