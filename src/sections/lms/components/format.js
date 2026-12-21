import numeral from 'numeral';
import { format, formatDistanceToNowStrict } from 'date-fns';

export const fCount = (n) => numeral(n || 0).format('0,0');

/** A percentage, or a dash when PrismaLMS has nothing to divide by (null). */
export const fPct = (n) => (n == null ? '—' : `${numeral(n).format('0.[0]')}%`);

export const fNum = (n, digits = 1) => (n == null ? '—' : numeral(n).format(digits ? `0.[${'0'.repeat(digits)}]` : '0'));

export const fDate = (d) => (d ? format(new Date(d), 'd MMM yyyy') : '—');

export const fDateTime = (d) => (d ? format(new Date(d), 'd MMM yyyy, HH:mm') : '—');

export const fAgo = (d) => (d ? `${formatDistanceToNowStrict(new Date(d))} ago` : 'Never');

/** Video watch time: "3 h 20 min", "12 min", "45 s". */
export const fDuration = (seconds) => {
  const s = Number(seconds) || 0;
  if (s < 60) return `${s} s`;
  const h = Math.floor(s / 3600);
  const m = Math.round((s % 3600) / 60);
  return h ? `${h} h ${m} min` : `${m} min`;
};

/** Monday of a week (yyyy-MM-dd) as "2 Dec". */
export const fWeek = (ymd) => (ymd ? format(new Date(`${ymd}T00:00:00Z`), 'd MMM') : '');

export const learnerName = (row) =>
  row?.student?.name || [row?.firstName, row?.lastName].filter(Boolean).join(' ') || row?.email || 'Unknown learner';
