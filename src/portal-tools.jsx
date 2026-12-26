import PropTypes from 'prop-types';
import { useState, useEffect } from 'react';

import {
  Stack,
  Button,
  Dialog,

  TextField,
  DialogTitle,
  DialogContent,
} from '@mui/material';

import config from './config';
import { useAuthStore } from './store';

export const base = `${config.baseUrl  }/${  config.apiVersion.replace(/^\/|\/$/g, '')}`;
async function api(path, body, method = body ? 'POST' : 'GET') {
  const r = await fetch(base + path, {
    method,
    headers: {
      Authorization: `Bearer ${  useAuthStore.getState().token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  const data = await r.json();
  if (!r.ok) throw Error(data.message || 'Request failed');
  return data;
}
const report = (e) => alert(e.message);
export function Access({ studentId }) {
  const [rights, set] = useState(null);
    const [logs, show] = useState(null);
  useEffect(() => {
    api('/portal-access/permissions')
      .then(set)
      .catch(() => {});
  }, []);
  async function open() {
    const origin = import.meta.env.VITE_STUDENT_PORTAL_URL;
    if (!origin) throw Error('Set VITE_STUDENT_PORTAL_URL in the staff console build');
    const url = new URL('/staff-access', origin);
    if (url.protocol !== 'https:' && url.hostname !== 'localhost')
      throw Error('HTTPS portal required');
    const reason = prompt(
      `Student ${ 
        studentId 
        } / 15 minutes\n${ 
        rights.permissions.join(', ') 
        }\nReason for access`
    );
    if (!reason?.trim()) return;
    const tab = window.open('about:blank', '_blank');
    if (!tab) throw Error('Allow pop-ups to open the student portal');
    tab.opener = null;
    try {
      const { code } = await api(`/student/${  studentId  }/portal-access`, { reason });
      url.hash = code;
      tab.location.replace(url.href);
    } catch (e) {
      tab.close();
      throw e;
    }
  }
  return (
    <>
      {rights?.eligible && (
        <Button variant="contained" onClick={() => open().catch(report)}>
          Login as student
        </Button>
      )}
      {rights?.permissions.includes('portal_view_access_history') &&
        ['history', 'active'].map((k) => (
          <Button
            key={k}
            onClick={() =>
              api(`/portal-access/${  k  }?student=${  studentId}`)
                .then(show)
                .catch(report)
            }
          >
            Portal {k}
          </Button>
        ))}
      <Dialog open={!!logs} onClose={() => show(null)}>
        <DialogTitle>Portal access</DialogTitle>
        <DialogContent>
          {logs?.map((l) => (
            <p key={l._id}>
              {l.at || l.started} / {l.actor} / {l.action} / {l.reason}{' '}
              {l.expires && rights.permissions.includes('portal_revoke_session') && (
                <Button
                  onClick={() =>
                    api(`/portal-access/${  l._id  }/revoke`, {})
                      .then(() => show(null))
                      .catch(report)
                  }
                >
                  Revoke
                </Button>
              )}
            </p>
          ))}
        </DialogContent>
      </Dialog>
    </>
  );
}
const blank = {
  title: '',
  message: '',
  category: 'New feature',
  priority: 1,
  audience: 'student',
  roles: [],
  programs: [],
  levels: [],
  frequency: 'dismiss',
  required: false,
};
const path = '/memo/popups';
export function PopupManager() {
  const [list, set] = useState(null);
    const [form, edit] = useState(null);
  const load = () => api(path).then(set).catch(report);
  const update = (k, v) => edit({ ...form, [k]: v });
  function save(p, status) {
    api(path, { ...p, status })
      .then(() => {
        edit(null);
        load();
      })
      .catch(report);
  }
  return (
    <>
      <Button onClick={load}>Popup announcements</Button>
      <Dialog
        fullWidth
        open={!!list}
        onClose={() => {
          set(null);
          edit(null);
        }}
      >
        <DialogTitle>Popup announcements</DialogTitle>
        <DialogContent>
          {form ? (
            <Stack spacing={2} sx={{ pt: 1 }}>
              {[
                'title',
                'message',
                'category',
                'image',
                'link',
                'label',
                'roles',
                'programs',
                'levels',
              ].map((k) => {
                const array = Array.isArray(form[k]);
                return (
                  <TextField
                    key={k}
                    label={k + (array ? ' (comma-separated roles or IDs)' : '')}
                    multiline={k === 'message'}
                    value={array ? form[k].join(',') : form[k] || ''}
                    onChange={(e) =>
                      update(
                        k,
                        array ? e.target.value.split(',').map((s) => s.trim()) : e.target.value
                      )
                    }
                  />
                );
              })}
              {Object.entries({
                priority: [1, 2, 3],
                audience: ['student', 'staff', 'both'],
                frequency: ['dismiss', 'once', 'login'],
              }).map(([k, options]) => (
                <label htmlFor={k} key={k}>
                  {k}{' '}
                  <select id={k}
                    value={form[k]}
                    onChange={(e) =>
                      update(k, k === 'priority' ? Number(e.target.value) : e.target.value)
                    }
                  >
                    {options.map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
              ))}
              {['start', 'end'].map((k) => (
                <label htmlFor={k} key={k}>
                  {k} (Lagos){' '}
                  <input id={k}
                    type="datetime-local"
                    value={
                      form[k]
                        ? new Date(Date.parse(form[k]) + 3600000).toISOString().slice(0, 16)
                        : ''
                    }
                    onChange={(e) =>
                      update(k, e.target.value ? `${e.target.value  }:00+01:00` : null)
                    }
                  />
                </label>
              ))}
              <label htmlFor="ack">
                <input type="checkbox" id="ack"
                  checked={!!form.required}
                  onChange={(e) => update('required', e.target.checked)}
                />
                Require acknowledgement
              </label>
              <article>
                <small>Preview / {form.category}</small>
                <h2>{form.title}</h2>
                <p>{form.message}</p>
              </article>
              <Button onClick={() => save(form, 'draft')}>Save draft</Button>
              <Button variant="contained" onClick={() => save(form, 'published')}>
                Publish
              </Button>
              <Button onClick={() => edit(null)}>Cancel</Button>
            </Stack>
          ) : (
            <>
              <Button onClick={() => edit(blank)}>Create announcement</Button>
              {list?.map((p) => (
                <article key={p._id}>
                  <h3>
                    {p.title} / {p.status}
                  </h3>
                  {p.stats && (
                    <p>
                      Views {p.stats.view} ? Clicks {p.stats.click} ? Acknowledged {p.stats.ack} ?
                      Dismissed {p.stats.dismiss}
                    </p>
                  )}
                  <Button onClick={() => edit(p)}>Edit</Button>
                  <Button onClick={() => edit({ ...p, _id: undefined })}>Duplicate</Button>
                  <Button onClick={() => save(p, 'archived')}>Archive</Button>
                  {p.status === 'draft' && (
                    <Button
                      onClick={() =>
                        api(`${path  }/${  p._id}`, undefined, 'DELETE')
                          .then(load)
                          .catch(report)
                      }
                    >
                      Delete
                    </Button>
                  )}
                </article>
              ))}
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

Access.propTypes={studentId: PropTypes.string.isRequired};
