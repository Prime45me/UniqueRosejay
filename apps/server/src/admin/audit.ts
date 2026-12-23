import type { PoolClient } from 'pg';
import { pool } from '../db/client.js';

const FORBIDDEN_KEYS = /(password|secret|token|cookie|authorization|hash)/i;

/** Recursively strips sensitive keys before metadata ever reaches admin_audit_logs. */
function sanitizeMetadata(value: Record<string, unknown>): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const [key, raw] of Object.entries(value)) {
    if (FORBIDDEN_KEYS.test(key)) continue;
    if (raw === undefined) continue;
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      clean[key] = sanitizeMetadata(raw as Record<string, unknown>);
    } else {
      clean[key] = raw;
    }
  }
  return clean;
}

/*
 * Read-side redaction (defence in depth). Writes are already sanitized, but entries written by older
 * code or future callers are scrubbed again before leaving the API: secrets, plus customer contact and
 * payment fields, which never belong in the administrative audit trail.
 */
const REDACT_ON_READ = /(password|secret|token|cookie|authorization|hash|card|cvv|iban|account_?number|contact_?(email|phone)|customer_?(email|phone)|phone|address|postal)/i;

export function redactAuditMetadata(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redactAuditMetadata);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
      out[key] = REDACT_ON_READ.test(key) ? '[redacted]' : redactAuditMetadata(raw);
    }
    return out;
  }
  return value;
}

export interface AuditEntry {
  actorAdminId?: string | null;
  actorLabel: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
  ipAddress?: string | null;
}

export async function recordAuditLog(entry: AuditEntry, client?: PoolClient): Promise<void> {
  const db = client ?? pool;
  const safeMeta = entry.metadata ? sanitizeMetadata(entry.metadata) : {};
  await db.query(
    `INSERT INTO admin_audit_logs (actor_admin_id, actor_label, action, entity_type, entity_id, metadata, ip_address)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7)`,
    [
      entry.actorAdminId ?? null,
      entry.actorLabel.slice(0, 254),
      entry.action.slice(0, 80),
      entry.entityType.slice(0, 64),
      entry.entityId ? String(entry.entityId).slice(0, 128) : null,
      JSON.stringify(safeMeta),
      entry.ipAddress ? entry.ipAddress.slice(0, 64) : null
    ]
  );
}
