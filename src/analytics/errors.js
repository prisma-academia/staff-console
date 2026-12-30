import { init, captureException } from '@sentry/browser';

import { safeFrame } from './policy.js';

export function setup({ dsn, release }) {
  init({
    dsn,
    release,
    transportOptions: { fetchOptions: { referrerPolicy: 'no-referrer', credentials: 'omit' } },
    environment: 'production',
    defaultIntegrations: false,
    sendDefaultPii: false,
    sendClientReports: false,
    autoSessionTracking: false,
    maxBreadcrumbs: 0,
    beforeSend(event) {
      const error = event.exception?.values?.[0];
      if (!error) return null;
      const frames = error.stacktrace?.frames
        ?.map((f) => safeFrame(f, window.location.origin))
        .filter(Boolean);
      // Rebuild from scratch. SDK defaults, URLs, exception messages and arbitrary context are private.
      return {
        debug_meta: event.debug_meta,
        event_id: event.event_id,
        timestamp: event.timestamp,
        release,
        platform: 'javascript',
        environment: 'production',
        level: 'error',
        tags: event.tags,
        exception: {
          values: [
            {
              type: 'Error',
              value: event.tags?.kind || 'exception',
              ...(frames?.length && { stacktrace: { frames } }),
            },
          ],
        },
      };
    },
  });
  return (error, kind, context, path) => {
    try {
      captureException(error, { tags: { ...context, kind, path } });
    } catch {
      /* optional telemetry */
    }
  };
}
