import { route, action, schools, domainFor, operation, expectedDenial } from './policy.js';

const umami = 'https://umami.prismaforge.ng';
let replayRevoked = false;
const consentKey = 'prisma.replay.v1';
let config;
let cache;
let session;
let page;
let transport;
let report;
let record;
let previous;
let generation = 0;
let pendingErrors = [];
const delegated = () =>
  config?.app === 'student' &&
  (window.location.pathname === '/staff-login' || sessionStorage.getItem('delegated') === 'yes');
const context = () => ({
  app: config.app,
  school: config.school,
  session,
  delegated: delegated(),
  release: config.release,
});
const safe = (fn) => {
  try {
    return fn();
  } catch {
    return undefined;
  }
};

export function resetAnalyticsSession() {
  generation += 1;
  record?.stop();
  record = undefined;
  cache = undefined;
  previous = undefined;
  page = undefined;
  session = safe(() => crypto.randomUUID());
}

async function send(name, data) {
  if (!config?.website) return;
  const { website } = config;
  const version = generation;
  const payload = {
    website,
    hostname: window.location.hostname,
    screen: `${window.screen.width}x${window.screen.height}`,
    language: navigator.language,
    url: route(window.location.pathname),
    referrer: previous || '',
    ...(name && { name, data: { ...context(), ...data } }),
  };
  const response = await transport(`${umami}/api/send`, {
    method: 'POST',
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    keepalive: true,
    headers: {
      'Content-Type': 'application/json',
      'x-umami-website-id': website,
      'x-umami-hostname': window.location.hostname,
      ...(cache && { 'x-umami-cache': cache }),
    },
    body: JSON.stringify({ type: 'event', payload }),
  });
  if (!response.ok || version !== generation) return;
  const result = await response.json();
  if (version !== generation || !result?.cache || result.disabled) return;
  ({ cache } = result);
  if (!name) syncReplay();
}

const emit = (name, data) => {
  send(name, data).catch(() => {});
};
export function trackEvent(name) {
  if (
    [
      'payment_success',
      'payment_failed',
      'payment_pending',
      'submit_success',
      'submit_failed',
      'lms_link_missing',
    ].includes(name)
  )
    emit(name);
}
export function trackPageView() {
  if (!config || page === window.location.pathname) return;
  previous = page && route(page);
  page = window.location.pathname;
  emit();
  syncReplay();
}

export function replayChoice() {
  return safe(() => {
    if (!config?.replay || delegated()) return null;
    return replayRevoked ? 'no' : localStorage.getItem(consentKey) || 'ask';
  });
}
export function setReplayConsent(granted) {
  replayRevoked = granted !== true;
  safe(() => localStorage.setItem(consentKey, granted === true ? 'yes' : 'no'));
  syncReplay();
}
function syncReplay() {
  if (replayChoice() !== 'yes' || !cache) {
    record?.stop();
    record = undefined;
    return;
  }
  if (record) {
    safe(() => record.update());
    return;
  }
  const version = generation;
  import('./replay.js')
    .then(({ createReplay }) => {
      if (version !== generation || record || replayChoice() !== 'yes') return;
      record = createReplay({
        app: config.app,
        website: config.website,
        umami,
        transport,
        getCache: () => replayChoice() === 'yes' && cache,
      });
      record.update();
    })
    .catch(() => {});
}

const seen = new WeakSet();
export function trackError(error, kind = 'render', http = {}) {
  safe(() => {
    if (
      !config ||
      !['render', 'exception', 'rejection', 'network', 'http', 'timeout'].includes(kind)
    )
      return;
    if (error instanceof Error) {
      if (seen.has(error)) return;
      seen.add(error);
    }
    if (!http.operation) emit('browser_error', { kind });
    if (!config.dsn) return;
    const args = [
      error instanceof Error ? error : new Error(kind),
      kind,
      { ...context(), status: http.status, operation: http.operation },
      route(window.location.pathname),
    ];
    if (report) report(...args);
    else if (pendingErrors.length < 10) pendingErrors.push(args);
  });
}
export function trackApiFailure(status, op, duration, reason) {
  const kind = reason || 'http';
  emit('api_failure', { status, operation: op, duration, kind });
  trackError(new Error(kind), kind, { status, operation: op });
}

function observeApi(domain) {
  const origins = ['api.', 'api.application.', 'payment.'].map((prefix) => `https://${prefix}${domain}`);
  window.fetch = async function observedFetch(input, init) {
    const url = safe(() => new URL(input?.url || input, window.location.href));
    if (!url || !origins.includes(url.origin)) return transport(input, init);
    const op = operation(url.pathname);
    const start = performance.now();
    const duration = () => Math.round(performance.now() - start);
    const outcome = (state) => {
      if (op !== 'api') emit(`${op}_request_${state}`, { duration: duration() });
    };
    outcome('attempt');
    let response;
    try {
      response = await transport(input, init);
    } catch (error) {
      if (error?.name !== 'AbortError') {
        outcome('failed');
        trackApiFailure(0, op, duration(), error?.name === 'TimeoutError' ? 'timeout' : 'network');
      }
      throw error;
    }
    if (expectedDenial(url.pathname, response.status)) return response;
    if (!response.ok) {
      outcome('failed');
      trackApiFailure(response.status, op, duration());
    } else {
      if (Math.random() < 0.05) emit('api_timing', { operation: op, duration: duration() });
      if (op !== 'api') outcome('success');
    }
    if (op === 'logout' && response.ok) resetAnalyticsSession();
    return response;
  };
}

export function initAnalytics(options) {
  safe(() => {
    if (
      config ||
      typeof window === 'undefined' ||
      navigator.doNotTrack === '1' ||
      navigator.globalPrivacyControl
    )
      return;
    const domain = domainFor(options.app, window.location.hostname);
    if (!domain || window.location.protocol !== 'https:') return;
    const website =
      options.analytics === 'true' &&
      /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(options.website) &&
      options.website;
    const dsn =
      options.errors === 'true' &&
      /^https:\/\/[a-f\d]+@glitchtip\.prismaforge\.ng\/\d+$/i.test(options.dsn) &&
      options.dsn;
    if (!website && !dsn) return;
    config = {
      website,
      dsn,
      school: schools[domain],
      app: options.app,
      release: /^[\da-f]{7,40}$/i.test(options.release) ? options.release : 'unknown',
      replay: Boolean(website && options.replay === 'true'),
    };
    transport = window.fetch.bind(window);
    resetAnalyticsSession();
    window.addEventListener('error', (e) => {
      if (e.error) trackError(e.error, 'exception');
    });
    window.addEventListener('unhandledrejection', (e) => trackError(e.reason, 'rejection'));
    if (dsn) {
      import('./errors.js')
        .then(({ setup }) => {
          report = setup(config);
          pendingErrors.forEach((args) => report(...args));
          pendingErrors = [];
        })
        .catch(() => {
          pendingErrors = [];
        });
    }
    observeApi(domain);
    if (!website) return;
    trackPageView();
    window.addEventListener('storage', (e) => {
      if (e.key === consentKey || !e.key) syncReplay();
    });
    document.addEventListener(
      'click',
      (e) => {
        const target = action(e.target);
        if (target) emit('click', { target });
      },
      true,
    );
    import('web-vitals')
      .then(({ onCLS, onFCP, onINP, onLCP, onTTFB }) => {
        [onCLS, onFCP, onINP, onLCP, onTTFB].forEach((observe) => {
          observe(({ name, value, rating }) => emit('web_vital', { metric: name, value, rating }));
        });
      })
      .catch(() => {});
  });
}
