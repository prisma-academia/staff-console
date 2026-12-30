import { initAnalytics } from './analytics';

initAnalytics({
  app: 'staff',
  analytics: import.meta.env.VITE_ANALYTICS_ENABLED,
  errors: import.meta.env.VITE_ERRORS_ENABLED,
  replay: import.meta.env.VITE_REPLAY_ENABLED,
  website: import.meta.env.VITE_UMAMI_WEBSITE_ID,
  dsn: import.meta.env.VITE_GLITCHTIP_DSN,
  release: import.meta.env.VITE_RELEASE_SHA || import.meta.env.VITE_VERCEL_GIT_COMMIT_SHA,
});
