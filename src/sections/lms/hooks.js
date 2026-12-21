import { useMemo, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import { LmsApi } from 'src/api';
import { useAuthStore } from 'src/store';

const STALE = 60 * 1000;

// After Refresh, the next few requests ask the api to skip its two-minute LMS cache.
let freshUntil = 0;

/** { fresh: '1' } right after a Refresh, otherwise {}. */
export const freshParam = () => (Date.now() < freshUntil ? { fresh: '1' } : {});

/** Is the PrismaLMS module on for this school? Drives the nav and every LMS page. */
export function useLmsStatus() {
  const token = useAuthStore((s) => s.token);
  return useQuery({
    queryKey: ['lms', 'status'],
    queryFn: LmsApi.status,
    enabled: Boolean(token),
    staleTime: 5 * 60 * 1000,
    retry: false,
  });
}

/**
 * Period and cohort filters kept in the URL, so a drill-down link keeps its context:
 * from, to (yyyy-MM-dd) and group (a PrismaLMS group id).
 */
export function useLmsFilters() {
  const [params, setParams] = useSearchParams();
  const filters = useMemo(
    () => ({ from: params.get('from') || '', to: params.get('to') || '', group: params.get('group') || '' }),
    [params]
  );
  const setFilter = useCallback(
    (key, value) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (value) next.set(key, value);
          else next.delete(key);
          next.delete('cursor');
          return next;
        },
        { replace: true }
      );
    },
    [setParams]
  );
  /** Query params for the analytics endpoints. */
  const query = useMemo(
    () => ({ from: filters.from || undefined, to: filters.to || undefined, group_id: filters.group || undefined }),
    [filters]
  );
  /** The filters as a search string, to carry into drill-down links. */
  const carry = useMemo(() => {
    const out = new URLSearchParams();
    ['from', 'to', 'group'].forEach((k) => filters[k] && out.set(k, filters[k]));
    const s = out.toString();
    return s ? `?${s}` : '';
  }, [filters]);
  return { filters, setFilter, query, carry };
}

/**
 * Cursor paging: PrismaLMS lists return meta.nextCursor. Keeps a stack of the cursors
 * already visited so Previous works too.
 */
export function useCursorPager(resetKey) {
  const [params, setParams] = useSearchParams();
  const stack = useMemo(() => (params.get('cursors') ? params.get('cursors').split(',') : []), [params]);
  const cursor = stack.length ? stack[stack.length - 1] : undefined;
  const go = useCallback(
    (nextStack) =>
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (nextStack.length) next.set('cursors', nextStack.join(','));
          else next.delete('cursors');
          return next;
        },
        { replace: true }
      ),
    [setParams]
  );
  return {
    cursor,
    page: stack.length + 1,
    next: (nextCursor) => nextCursor && go([...stack, nextCursor]),
    prev: () => go(stack.slice(0, -1)),
    reset: () => go([]),
    resetKey,
  };
}

/** Refreshes every LMS query, skipping the api's two-minute cache. */
export function useLmsRefresh() {
  const queryClient = useQueryClient();
  return useCallback(() => {
    freshUntil = Date.now() + 5000;
    return queryClient.invalidateQueries({ queryKey: ['lms'], predicate: (q) => q.queryKey[1] !== 'status' });
  }, [queryClient]);
}

export const LMS_STALE = STALE;
