import { record } from 'rrweb';

import { replayAllowed } from './policy.js';

// Umami 3 /api/record expects rrweb events. Apply a second, structural filter after
// rrweb masking: attributes, inline scripts, CSS URLs and input values may contain PII.
function skeleton(node) {
  const { type, id } = node;
  if (type === 0) return { type, id, childNodes: node.childNodes.map(skeleton) };
  if (type === 1) return { type, id, name: 'html', publicId: '', systemId: '' };
  if (type !== 2) return { type: 3, id, textContent: node.textContent?.trim() ? '•••' : ' ' };
  const tagName =
    /^(html|head|body|main|nav|header|footer|section|aside|div|span|p|h[1-6]|ul|ol|li|a|table|tr|td|th|thead|tbody|button|label|input|br|hr|article|strong|form|select|option)$/.test(
      node.tagName,
    )
      ? node.tagName
      : 'div';
  const attributes = {};
  ['rr_width', 'rr_height'].forEach((key) => {
    const value = node.attributes?.[key];
    if (/^\d+(\.\d+)?px$/.test(value)) attributes[key] = value;
  });
  // Preserve layout without copying original classes, images or stylesheets.
  const el = record.mirror.getNode(id);
  if (el?.getBoundingClientRect && !['html', 'head', 'body'].includes(tagName)) {
    const rect = el.getBoundingClientRect();
    attributes.style = `box-sizing:border-box;overflow:hidden;width:${Math.round(
      rect.width,
    )}px;height:${Math.round(rect.height)}px;display:${getComputedStyle(el).display}`;
  }
  return { type, id, tagName, attributes, childNodes: (node.childNodes || []).map(skeleton) };
}

export function cleanEvent(event) {
  const { type, timestamp, data } = event;
  if (type === 4)
    return {
      type,
      timestamp,
      data: {
        href: window.location.origin + window.location.pathname,
        width: window.innerWidth,
        height: window.innerHeight,
      },
    };
  if (type === 2)
    return { type, timestamp, data: { node: skeleton(data.node), initialOffset: data.initialOffset } };
  if (type !== 3) return null;
  if (data.source === 0) {
    return {
      type,
      timestamp,
      data: {
        source: 0,
        texts: data.texts.map(({ id }) => ({ id, value: '•••' })),
        attributes: [],
        removes: data.removes,
        adds: data.adds.map(({ parentId, nextId, node }) => ({
          parentId,
          nextId,
          node: skeleton(node),
        })),
      },
    };
  }
  // Mouse movement, interactions, scroll, viewport resize and touch movement only.
  return [1, 2, 3, 4, 6].includes(data.source) ? { type, timestamp, data } : null;
}

let lastBatch = 0;
export function createReplay({ app, website, umami, transport, getCache }) {
  let stopRecording;
  let controller;
  let current;
  let timer;
  let deadline;
  let expired = false;
  let events = [];
  let heatmap = [];
  const eligible = () => !expired && getCache() && replayAllowed(app, window.location, false);
  const send = (type, items) => {
    if (!items.length || !getCache()) return;
    const timestamp = Math.max(lastBatch + 1, Math.floor(Date.now() / 1000));
    lastBatch = timestamp;
    const body = JSON.stringify({ type, payload: { website, events: items, timestamp } });
    const { size } = new Blob([body]);
    if (size > 490000) {
      if (items.length === 1) return;
      const half = Math.ceil(items.length / 2);
      send(type, items.slice(0, half));
      send(type, items.slice(half));
      return;
    }
    transport(`${umami}/api/record`, {
      method: 'POST',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      keepalive: size < 60000,
      headers: { 'Content-Type': 'application/json', 'x-umami-cache': getCache() },
      body,
    }).catch(() => {});
  };
  function flush() {
    send('record', events.splice(0));
    send('heatmap', heatmap.splice(0));
  }
  function stop() {
    controller?.abort();
    controller = null;
    clearInterval(timer);
    clearTimeout(deadline);
    try { stopRecording?.(); } catch { /* never interrupt navigation */ }
    stopRecording = null;
    current = null;
    events = [];
    heatmap = [];
  }
  function update() {
    if (current === window.location.href && eligible()) return;
    stop();
    if (!eligible()) return;
    current = window.location.href;
    controller = new AbortController();
    const { signal } = controller;
    transport(`${umami}/api/websites/${website}/recorder`, {
      signal,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    })
      .then((res) => res.ok && res.json())
      .then((settings) => {
        if (
          signal.aborted ||
          !eligible() ||
          current !== window.location.href ||
          !settings?.enabled ||
          settings.maskLevel !== 'strict'
        )
          return;
        const valid = () => !signal.aborted && current === window.location.href && eligible();
        if (settings.replayEnabled && Math.random() < settings.sampleRate) {
          stopRecording = record({
            maskAllInputs: true,
            maskTextSelector: '*',
            inlineStylesheet: false,
            recordCanvas: false,
            blockSelector:
              '[data-private],form,input,textarea,select,img,video,audio,canvas,iframe,object,embed,svg,[role=dialog],[contenteditable],script,style,link',
            slimDOMOptions: 'all',
            sampling: { mousemove: 150, scroll: 300 },
            emit(event) {
              if (!valid()) return;
              try {
                const item = cleanEvent(event);
                if (item) events.push(item);
                if (events.length >= 100) flush();
              } catch {
                /* drop unrecognized event shapes */
              }
            },
          });
        }
        if (settings.heatmapEnabled && Math.random() < settings.heatmapSampleRate) {
          const heat = (e) => {
            if (!valid() || !e.isTrusted || e.target?.closest?.('[data-private],form,[role=dialog]'))
              return;
            const pageH = Math.max(window.innerHeight, document.documentElement.scrollHeight);
            const dimensions = {
              url: window.location.origin + window.location.pathname,
              timestamp: Date.now(),
              pageH,
              pageW: document.documentElement.scrollWidth,
              viewportW: window.innerWidth,
              viewportH: window.innerHeight,
            };
            if (e.type === 'click')
              heatmap.push({
                ...dimensions,
                type: 'click',
                x: e.clientX,
                y: e.clientY,
                pageX: e.pageX,
                pageY: e.pageY,
              });
            else {
              const pct = Math.min(
                100,
                Math.round((100 * (window.scrollY + window.innerHeight)) / pageH),
              );
              if (pct > maxScroll) {
                maxScroll = pct;
                heatmap.push({ ...dimensions, type: 'scroll', scrollPct: pct });
              }
            }
          };
          let maxScroll = 0;
          window.addEventListener('click', heat, { capture: true, signal });
          window.addEventListener('scroll', heat, { passive: true, signal });
        }
        window.addEventListener('pagehide', flush, { signal });
        timer = setInterval(() => (valid() ? flush() : stop()), 2000);
        deadline = setTimeout(
          () => {
            flush();
            expired = true;
            stop();
          },
          Math.min(settings.maxDuration || 300000, 300000),
        );
      })
      .catch(() => {
        if (!signal.aborted) stop();
      });
  }
  return { update, stop };
}
