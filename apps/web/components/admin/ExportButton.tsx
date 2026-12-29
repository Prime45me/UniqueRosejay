'use client';

import { useState } from 'react';
import { apiErrorMessage } from '@/components/admin/AdminDialog';

/** Downloads a CSV from an admin export endpoint. The server decides what this account may export. */
export function ExportButton({
  kind,
  params,
  label = 'Export CSV',
  onError
}: {
  kind: 'orders' | 'inventory' | 'products';
  params?: Record<string, string>;
  label?: string;
  onError: (message: string) => void;
}) {
  const [busy, setBusy] = useState(false);

  const download = async () => {
    setBusy(true);
    try {
      const search = new URLSearchParams(Object.entries(params ?? {}).filter(([, value]) => value));
      const res = await fetch(`/api/admin/store/exports/${kind}?${search.toString()}`, { credentials: 'same-origin', cache: 'no-store' });
      if (!res.ok) {
        onError(apiErrorMessage(await res.json().catch(() => null), 'The export failed. Please try again.'));
        return;
      }
      const name = /filename="([^"]+)"/.exec(res.headers.get('content-disposition') ?? '')?.[1] ?? `urj-${kind}.csv`;
      const url = URL.createObjectURL(await res.blob());
      const link = document.createElement('a');
      link.href = url;
      link.download = name;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch {
      onError('Could not reach the administration API.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      onClick={download}
      disabled={busy}
      className="whitespace-nowrap rounded-sm border border-admin-line bg-white px-3 py-2 text-xs font-medium text-admin-obsidian hover:bg-admin-linen disabled:opacity-50"
    >
      {busy ? 'Preparing…' : label}
    </button>
  );
}
