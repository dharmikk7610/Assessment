import type {
  AuditAction,
  AuditEntityType,
  AuditLogCreateInput,
  AuditLogRepository,
} from '../repositories/audit-log.repository';

export type { AuditAction, AuditEntityType, AuditLogCreateInput, AuditLogRepository };

export interface AuditContext {
  actorId?: string | null;
  actorEmail?: string | null;
  ipAddress?: string | null;
}

export interface AuditLogger {
  record(entry: AuditLogCreateInput): Promise<void>;
}

const SENSITIVE_KEY_PATTERN = /password|token|secret|authorization|cookie/i;

function sanitizeMetadata(
  metadata?: Record<string, string | number | boolean | null> | null,
): Record<string, string | number | boolean | null> | undefined {
  if (!metadata) return undefined;
  const cleaned: Record<string, string | number | boolean | null> = {};
  for (const [key, value] of Object.entries(metadata)) {
    if (!SENSITIVE_KEY_PATTERN.test(key)) {
      cleaned[key] = value;
    }
  }
  return Object.keys(cleaned).length > 0 ? cleaned : undefined;
}

export const noopAuditLogger: AuditLogger = {
  async record() {},
};

/**
 * Append-only audit logger. Strips any accidentally supplied sensitive keys and swallows
 * persistence errors so auditing never breaks primary domain transactions.
 */
export class AuditLogService implements AuditLogger {
  constructor(private readonly repository: AuditLogRepository) {}

  async record(entry: AuditLogCreateInput): Promise<void> {
    try {
      const sanitizedMetadata = sanitizeMetadata(entry.metadata);
      await this.repository.create({
        actorId: entry.actorId ?? null,
        actorEmail: entry.actorEmail ?? null,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId ?? null,
        ipAddress: entry.ipAddress ?? null,
        ...(sanitizedMetadata !== undefined ? { metadata: sanitizedMetadata } : {}),
      });
    } catch {
      // Audit failures must not crash or fail the user-facing request
    }
  }
}
