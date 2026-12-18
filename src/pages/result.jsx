import { Helmet } from 'react-helmet-async';

import config from 'src/config';

import ResultsView from 'src/sections/result/results-view';

// ----------------------------------------------------------------------

export default function ResultPage() {
  return (
    <>
      <Helmet>
        <title>Results | {config.appName}</title>
      </Helmet>

      <ResultsView />
    </>
  );
}
