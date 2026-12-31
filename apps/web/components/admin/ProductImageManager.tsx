'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AdminDialog, apiErrorMessage } from '@/components/admin/AdminDialog';
import { ConfirmDialog, Panel } from '@/components/admin/AdminPrimitives';
import { Thumb } from '@/components/admin/Thumb';
import { Icon } from '@/components/ui/Icon';
import type { AdminProductImage } from '@/lib/admin/types';

const MAX_BYTES = 5 * 1024 * 1024;
const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp'];
const ACCEPT_ATTR = ACCEPTED.join(',');

type Feedback = { tone: 'positive' | 'negative'; text: string };

/** Client-side pre-check only; the API re-validates every byte (signature, size, dimensions). */
function checkFile(file: File): string | null {
  if (!ACCEPTED.includes(file.type)) return 'Choose a JPEG, PNG or WebP image.';
  if (file.size > MAX_BYTES) return `This file is ${(file.size / 1024 / 1024).toFixed(1)} MB. Images must be 5 MB or smaller.`;
  if (file.size === 0) return 'This file is empty.';
  return null;
}

function formatBytes(bytes: number) {
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function ProductImageManager({
  basePath,
  subject = 'product',
  images,
  canManage,
  onChanged,
  onFeedback
}: {
  /** API address of the record that owns the images, e.g. /api/admin/hotels/<id>. */
  basePath: string;
  /** Hotel and apartment images are also marked as illustrative or genuine, and are not replaced in place. */
  subject?: 'product' | 'hotel' | 'apartment';
  images: AdminProductImage[];
  canManage: boolean;
  onChanged: () => Promise<void>;
  onFeedback: (feedback: Feedback) => void;
}) {
  const isStay = subject !== 'product';
  const ordered = [...images].sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id));

  // Upload form
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [alt, setAlt] = useState('');
  const [genuine, setGenuine] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  // Site-path form (bundled assets under /images/)
  const [showPathForm, setShowPathForm] = useState(false);
  const [pathSrc, setPathSrc] = useState('');
  const [pathAlt, setPathAlt] = useState('');
  const [pathGenuine, setPathGenuine] = useState(false);
  const [pathError, setPathError] = useState<string | null>(null);

  // Per-image actions
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editing, setEditing] = useState<AdminProductImage | null>(null);
  const [editAlt, setEditAlt] = useState('');
  const [editGenuine, setEditGenuine] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<AdminProductImage | null>(null);
  const [replaceTarget, setReplaceTarget] = useState<AdminProductImage | null>(null);
  const replaceRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!file) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const resetUpload = () => {
    setFile(null);
    setAlt('');
    setGenuine(false);
    setUploadError(null);
    if (fileRef.current) fileRef.current.value = '';
  };

  const sendFile = async (url: string, method: 'POST' | 'PUT', body: File) => {
    const res = await fetch(url, { method, credentials: 'same-origin', headers: { 'content-type': body.type }, body });
    const json = (await res.json().catch(() => null)) as unknown;
    return { ok: res.ok, status: res.status, json };
  };

  const handleUpload = async (e: FormEvent) => {
    e.preventDefault();
    if (!file) {
      setUploadError('Choose an image to upload.');
      return;
    }
    const problem = checkFile(file);
    if (problem) {
      setUploadError(problem);
      return;
    }
    if (!alt.trim()) {
      setUploadError('Describe the photograph in the alt text field.');
      return;
    }
    setUploading(true);
    setUploadError(null);
    try {
      const params = new URLSearchParams({ alt: alt.trim(), ...(isStay ? { isIllustrative: String(!genuine) } : {}) });
      const result = await sendFile(`${basePath}/images/upload?${params.toString()}`, 'POST', file);
      if (!result.ok) {
        setUploadError(apiErrorMessage(result.json, 'The upload failed. Nothing was changed.'));
        return;
      }
      resetUpload();
      onFeedback({ tone: 'positive', text: 'Photograph uploaded and attached.' });
      await onChanged();
    } catch {
      setUploadError('Could not reach the server. Nothing was changed; please try again.');
    } finally {
      setUploading(false);
    }
  };

  const handleAddPath = async (e: FormEvent) => {
    e.preventDefault();
    setPathError(null);
    const res = await fetch(`${basePath}/images`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ src: pathSrc.trim(), alt: pathAlt.trim(), ...(isStay ? { isIllustrative: !pathGenuine } : { sortOrder: Math.min(ordered.length, 999) }) })
    }).catch(() => null);
    if (!res) {
      setPathError('Could not reach the server.');
      return;
    }
    const body = (await res.json().catch(() => null)) as unknown;
    if (!res.ok) {
      setPathError(apiErrorMessage(body, 'Could not attach the image.'));
      return;
    }
    setPathSrc('');
    setPathAlt('');
    setPathGenuine(false);
    setShowPathForm(false);
    onFeedback({ tone: 'positive', text: 'Image attached.' });
    await onChanged();
  };

  const move = async (index: number, direction: -1 | 1) => {
    const next = [...ordered];
    const swap = index + direction;
    if (swap < 0 || swap >= next.length) return;
    [next[index], next[swap]] = [next[swap], next[index]];
    setBusyId(ordered[index].id);
    try {
      const res = await fetch(`${basePath}/images/order`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ imageIds: next.map((img) => img.id) })
      });
      const body = (await res.json().catch(() => null)) as unknown;
      if (!res.ok) {
        onFeedback({ tone: 'negative', text: apiErrorMessage(body, 'Could not reorder images.') });
      } else {
        onFeedback({ tone: 'positive', text: swap === 0 ? 'Primary image updated.' : 'Image order updated.' });
      }
      await onChanged();
    } finally {
      setBusyId(null);
    }
  };

  const saveAlt = async (e: FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    if (!editAlt.trim()) {
      setEditError('Alt text is required.');
      return;
    }
    setBusyId(editing.id);
    try {
      const res = await fetch(`${basePath}/images/${editing.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ alt: editAlt.trim(), ...(isStay ? { isIllustrative: !editGenuine } : {}) })
      });
      const body = (await res.json().catch(() => null)) as unknown;
      if (!res.ok) {
        setEditError(apiErrorMessage(body, 'Could not save the alt text.'));
        return;
      }
      setEditing(null);
      onFeedback({ tone: 'positive', text: 'Image details saved.' });
      await onChanged();
    } finally {
      setBusyId(null);
    }
  };

  const handleReplaceFile = async (picked: File | undefined) => {
    const target = replaceTarget;
    if (replaceRef.current) replaceRef.current.value = '';
    if (!picked || !target) return;
    const problem = checkFile(picked);
    if (problem) {
      onFeedback({ tone: 'negative', text: problem });
      return;
    }
    setBusyId(target.id);
    try {
      const result = await sendFile(`${basePath}/images/${target.id}/file`, 'PUT', picked);
      if (!result.ok) {
        onFeedback({ tone: 'negative', text: `${apiErrorMessage(result.json, 'Replacement failed.')} The existing photograph was kept.` });
        return;
      }
      onFeedback({ tone: 'positive', text: 'Photograph replaced. Alt text and position were kept.' });
      await onChanged();
    } catch {
      onFeedback({ tone: 'negative', text: 'Could not reach the server. The existing photograph was kept.' });
    } finally {
      setBusyId(null);
      setReplaceTarget(null);
    }
  };

  const confirmRemove = async () => {
    if (!removing) return;
    setBusyId(removing.id);
    try {
      const res = await fetch(`${basePath}/images/${removing.id}`, { method: 'DELETE', credentials: 'same-origin' });
      const body = (await res.json().catch(() => null)) as unknown;
      if (!res.ok) {
        onFeedback({ tone: 'negative', text: apiErrorMessage(body, 'Could not remove the image.') });
        return;
      }
      onFeedback({ tone: 'positive', text: `Image removed from the ${subject}.` });
      setRemoving(null);
      await onChanged();
    } finally {
      setBusyId(null);
    }
  };

  const genuineBox = (id: string, checked: boolean, onChange: (checked: boolean) => void) =>
    isStay ? (
      <label htmlFor={id} className="flex items-start gap-2 text-xs leading-relaxed text-admin-charcoal">
        <input id={id} type="checkbox" className="mt-0.5" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        <span>
          This photograph shows this {subject}
          <span className="block text-[11px] text-admin-subtle">Leave unticked for representative images. Guests then see an &ldquo;Illustrative image&rdquo; label.</span>
        </span>
      </label>
    ) : null;

  const iconButton =
    'rounded-sm p-1.5 text-admin-charcoal hover:bg-admin-linen focus:outline-none focus-visible:ring-2 focus-visible:ring-admin-obsidian/30 disabled:opacity-30';

  return (
    <Panel kicker="Media" title={`Images (${ordered.length})`}>
      <div className="space-y-4 p-5">
        {ordered.length === 0 ? (
          <div className="rounded-sm border border-dashed border-admin-line px-4 py-6 text-center">
            <p className="text-xs font-medium text-admin-obsidian">No photographs attached yet</p>
            <p className="mt-1 text-[11px] text-admin-muted">
              {isStay ? `The ${subject} page` : 'The public Store'} shows a neutral placeholder until an image is added.
              {canManage ? ' Upload one below.' : ''}
            </p>
          </div>
        ) : (
          <ol className="space-y-2.5" aria-label="Images in display order">
            {ordered.map((img, index) => (
              <li key={img.id} className="flex items-center gap-3 rounded-sm border border-admin-line p-2.5" aria-busy={busyId === img.id}>
                <Thumb src={img.src} alt={img.alt} className="h-14 w-14 shrink-0 rounded-sm border border-admin-line" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    {index === 0 ? (
                      <span className="rounded-sm bg-admin-obsidian px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.1em] text-white">Primary</span>
                    ) : null}
                    {isStay && img.isIllustrative ? (
                      <span className="shrink-0 rounded-sm border border-admin-line bg-admin-linen px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.1em] text-admin-charcoal">Illustrative</span>
                    ) : null}
                    <p className="truncate text-xs font-medium text-admin-obsidian">{img.alt}</p>
                  </div>
                  <p className="truncate font-mono text-[10px] text-admin-subtle">
                    {img.width}×{img.height} · {img.src.startsWith('/api/media/') ? 'Uploaded' : img.src}
                  </p>
                </div>
                {canManage ? (
                  <div className="flex shrink-0 flex-wrap items-center justify-end gap-0.5">
                    <button type="button" className={iconButton} disabled={index === 0 || busyId !== null} onClick={() => void move(index, -1)} aria-label={`Move image ${index + 1} up`}>
                      <Icon name="chevron-up" className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      className={iconButton}
                      disabled={index === ordered.length - 1 || busyId !== null}
                      onClick={() => void move(index, 1)}
                      aria-label={`Move image ${index + 1} down`}
                    >
                      <Icon name="chevron-down" className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      className={iconButton}
                      disabled={busyId !== null}
                      onClick={() => {
                        setEditing(img);
                        setEditAlt(img.alt);
                        setEditGenuine(img.isIllustrative === false);
                        setEditError(null);
                      }}
                      aria-label={`Edit details of image ${index + 1}`}
                    >
                      <Icon name="edit" className="h-3.5 w-3.5" />
                    </button>
                    {isStay ? null : (
                      <button
                        type="button"
                        className={iconButton}
                        disabled={busyId !== null}
                        onClick={() => {
                          setReplaceTarget(img);
                          replaceRef.current?.click();
                        }}
                        aria-label={`Replace file for image ${index + 1}`}
                      >
                        <Icon name="refresh" className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      className={`${iconButton} text-admin-wine hover:bg-admin-wine/5`}
                      disabled={busyId !== null}
                      onClick={() => setRemoving(img)}
                      aria-label={`Remove image ${index + 1}`}
                    >
                      <Icon name="trash" className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : null}
              </li>
            ))}
          </ol>
        )}

        {canManage ? (
          <>
            <input
              ref={replaceRef}
              type="file"
              accept={ACCEPT_ATTR}
              className="hidden"
              tabIndex={-1}
              aria-hidden
              onChange={(e) => void handleReplaceFile(e.target.files?.[0])}
            />
            <form onSubmit={handleUpload} className="space-y-3 border-t border-admin-line pt-4" aria-label="Upload a photograph">
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-admin-muted">Upload photograph</p>
              {uploadError ? (
                <div role="alert" className="rounded-sm border border-admin-wine/30 bg-admin-wine/5 px-3 py-2 text-xs text-admin-wine">
                  {uploadError}
                </div>
              ) : null}
              <label
                htmlFor="img-upload-file"
                className="flex cursor-pointer items-center gap-3 rounded-sm border border-dashed border-admin-line bg-admin-linen/30 p-3 text-xs text-admin-charcoal hover:bg-admin-linen/60 focus-within:ring-2 focus-within:ring-admin-obsidian/30"
              >
                {preview ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={preview} alt="" className="h-12 w-12 shrink-0 rounded-sm border border-admin-line object-cover" />
                ) : (
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-sm border border-admin-line bg-white">
                    <Icon name="plus" className="h-4 w-4" />
                  </span>
                )}
                <span className="min-w-0">
                  <span className="block truncate font-medium text-admin-obsidian">{file ? file.name : 'Choose an image'}</span>
                  <span className="block text-[11px] text-admin-muted">{file ? formatBytes(file.size) : 'JPEG, PNG or WebP · up to 5 MB'}</span>
                </span>
                <input
                  id="img-upload-file"
                  ref={fileRef}
                  type="file"
                  accept={ACCEPT_ATTR}
                  className="sr-only"
                  onChange={(e) => {
                    const picked = e.target.files?.[0] ?? null;
                    setFile(picked);
                    setUploadError(picked ? checkFile(picked) : null);
                  }}
                />
              </label>
              <div>
                <label htmlFor="img-upload-alt" className="block text-xs font-medium text-admin-charcoal">
                  Alt text *
                </label>
                <input
                  id="img-upload-alt"
                  value={alt}
                  maxLength={300}
                  onChange={(e) => setAlt(e.target.value)}
                  placeholder="Describe what the photograph shows"
                  className="mt-1 w-full rounded-sm border border-admin-line px-3 py-2 text-xs text-admin-obsidian focus:border-admin-obsidian focus:outline-none"
                />
              </div>
              {genuineBox('img-upload-genuine', genuine, setGenuine)}
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={uploading || !file}
                  className="flex-1 rounded-sm bg-admin-obsidian px-3 py-2 text-xs font-medium text-white hover:bg-admin-charcoal disabled:opacity-50"
                >
                  {uploading ? 'Uploading…' : 'Upload & attach'}
                </button>
                {file && !uploading ? (
                  <button type="button" onClick={resetUpload} className="rounded-sm border border-admin-line px-3 py-2 text-xs font-medium text-admin-charcoal hover:bg-admin-linen">
                    Clear
                  </button>
                ) : null}
              </div>
            </form>

            <div className="border-t border-admin-line pt-3">
              <button
                type="button"
                aria-expanded={showPathForm}
                onClick={() => setShowPathForm((v) => !v)}
                className="font-mono text-[10px] uppercase tracking-[0.14em] text-admin-muted hover:text-admin-obsidian"
              >
                {showPathForm ? '− Hide site image path' : '+ Use an existing site image'}
              </button>
              {showPathForm ? (
                <form onSubmit={handleAddPath} className="mt-3 space-y-2">
                  {pathError ? (
                    <div role="alert" className="rounded-sm border border-admin-wine/30 bg-admin-wine/5 px-3 py-2 text-xs text-admin-wine">
                      {pathError}
                    </div>
                  ) : null}
                  <input
                    required
                    aria-label="Site image path"
                    value={pathSrc}
                    onChange={(e) => setPathSrc(e.target.value)}
                    placeholder="/images/urj/example.jpg"
                    className="w-full rounded-sm border border-admin-line px-3 py-2 font-mono text-xs text-admin-obsidian"
                  />
                  <input
                    required
                    aria-label="Alt text for site image"
                    value={pathAlt}
                    onChange={(e) => setPathAlt(e.target.value)}
                    placeholder="Descriptive alt text"
                    className="w-full rounded-sm border border-admin-line px-3 py-2 text-xs text-admin-obsidian"
                  />
                  {genuineBox('img-path-genuine', pathGenuine, setPathGenuine)}
                  <button type="submit" className="w-full rounded-sm border border-admin-line bg-admin-linen/70 px-3 py-2 text-xs font-medium text-admin-obsidian hover:bg-admin-linen">
                    Attach site image
                  </button>
                </form>
              ) : null}
            </div>
          </>
        ) : null}
      </div>

      <AdminDialog open={editing !== null} onClose={() => setEditing(null)} labelledBy="edit-alt-title" busy={busyId !== null}>
        <form onSubmit={saveAlt} className="space-y-4">
          <h3 id="edit-alt-title" className="font-display text-2xl font-semibold text-admin-obsidian">
            Image details
          </h3>
          {editing ? <Thumb src={editing.src} alt={editing.alt} className="h-32 w-full rounded-sm border border-admin-line" /> : null}
          {editError ? (
            <div role="alert" className="rounded-sm border border-admin-wine/30 bg-admin-wine/5 px-3 py-2 text-xs text-admin-wine">
              {editError}
            </div>
          ) : null}
          <div>
            <label htmlFor="edit-alt" className="block text-xs font-medium text-admin-charcoal">
              Alt text *
            </label>
            <textarea
              id="edit-alt"
              data-autofocus
              rows={3}
              maxLength={300}
              value={editAlt}
              onChange={(e) => setEditAlt(e.target.value)}
              className="mt-1 w-full rounded-sm border border-admin-line px-3 py-2 text-xs text-admin-obsidian focus:border-admin-obsidian focus:outline-none"
            />
            <p className="mt-1 text-[11px] text-admin-subtle">Read aloud by screen readers and shown if the image cannot load.</p>
          </div>
          {genuineBox('edit-genuine', editGenuine, setEditGenuine)}
          <div className="flex justify-end gap-3">
            <button type="button" onClick={() => setEditing(null)} className="rounded-sm border border-admin-line px-4 py-2 text-xs font-medium text-admin-charcoal hover:bg-admin-linen">
              Cancel
            </button>
            <button type="submit" disabled={busyId !== null} className="rounded-sm bg-admin-obsidian px-4 py-2 text-xs font-medium text-white hover:bg-admin-charcoal disabled:opacity-50">
              {busyId ? 'Saving…' : 'Save'}
            </button>
          </div>
        </form>
      </AdminDialog>

      <ConfirmDialog
        open={removing !== null}
        title="Remove this image?"
        description={
          removing?.src.startsWith('/api/media/')
            ? `The photograph will be detached from the ${subject} and the uploaded file deleted. This cannot be undone.`
            : `The image will be detached from the ${subject}. The site asset itself is not deleted.`
        }
        confirmLabel="Remove image"
        destructive
        busy={busyId !== null}
        onConfirm={() => void confirmRemove()}
        onCancel={() => setRemoving(null)}
      />
    </Panel>
  );
}
