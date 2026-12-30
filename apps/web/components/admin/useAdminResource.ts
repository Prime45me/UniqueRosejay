'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { apiErrorMessage } from '@/components/admin/AdminDialog';

/** Loads one administration API URL. A reply that a newer request has overtaken is ignored. */
export function useAdminResource<T, M = undefined>(url: string) {
  const [state, setState] = useState<{ data: T | null; meta: M | null; error: string | null; loading: boolean }>({
    data: null,
    meta: null,
    error: null,
    loading: true
  });
  const latest = useRef(0);

  const reload = useCallback(async () => {
    latest.current += 1;
    const request = latest.current;
    setState((current) => ({ ...current, loading: true }));
    let next: { data: T | null; meta: M | null; error: string | null };
    try {
      const res = await fetch(`/api/admin${url}`, { credentials: 'same-origin', cache: 'no-store' });
      const body = (await res.json().catch(() => null)) as { data?: T; meta?: M } | null;
      next =
        res.ok && body?.data !== undefined
          ? { data: body.data, meta: body.meta ?? null, error: null }
          : { data: null, meta: null, error: apiErrorMessage(body, 'Could not load this page.') };
    } catch {
      next = { data: null, meta: null, error: 'Could not reach the administration API.' };
    }
    if (request === latest.current) setState({ ...next, loading: false });
  }, [url]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { ...state, reload };
}

/** Sends a change to the administration API. Resolves with the saved data or a message to show; never throws. */
export async function adminSend<T>(method: 'POST' | 'PATCH' | 'DELETE', url: string, body?: unknown): Promise<{ data: T; error: null } | { data: null; error: string }> {
  try {
    const res = await fetch(`/api/admin${url}`, {
      method,
      credentials: 'same-origin',
      headers: body === undefined ? undefined : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    const json = (await res.json().catch(() => null)) as { data?: T } | null;
    if (res.ok && json?.data !== undefined) return { data: json.data, error: null };
    return { data: null, error: apiErrorMessage(json, 'The change could not be saved.') };
  } catch {
    return { data: null, error: 'Could not reach the server. Reload the page to see whether the change was saved.' };
  }
}
