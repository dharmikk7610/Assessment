import type { Prisma, PrismaClient } from '../generated/prisma/client';

export type AuditAction =
  | 'LOGIN_SUCCESS'
  | 'LOGIN_FAILED'
  | 'USER_REGISTERED'
  | 'EVENT_CREATED'
  | 'EVENT_UPDATED'
  | 'EVENT_DELETED'
  | 'SEATS_ADDED'
  | 'BOOKING_CREATED'
  | 'BOOKING_CANCELLED';

export type AuditEntityType = 'AUTH' | 'USER' | 'EVENT' | 'BOOKING';

export interface AuditLogCreateInput {
  actorId?: string | null;
  actorEmail?: string | null;
  action: AuditAction;
  entityType: AuditEntityType;
  entityId?: string | null;
  metadata?: Record<string, string | number | boolean | null> | null;
  ipAddress?: string | null;
}

export interface AuditLogRecord {
  id: string;
  actorId: string | null;
  actorEmail: string | null;
  action: AuditAction;
  entityType: AuditEntityType;
  entityId: string | null;
  metadata: Record<string, unknown> | null;
  ipAddress: string | null;
  createdAt: Date;
  actor: { id: string; name: string; email: string } | null;
}

export interface AuditLogSearchCriteria {
  action?: AuditAction | undefined;
  entityType?: AuditEntityType | undefined;
  actorId?: string | undefined;
  from?: Date | undefined;
  to?: Date | undefined;
  skip: number;
  take: number;
}

export interface AuditLogRepository {
  create(entry: AuditLogCreateInput): Promise<void>;
  search(criteria: AuditLogSearchCriteria): Promise<{ items: AuditLogRecord[]; total: number }>;
}

const actorSelect = { id: true, name: true, email: true } as const;

export class PrismaAuditLogRepository implements AuditLogRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(entry: AuditLogCreateInput): Promise<void> {
    await this.prisma.auditLog.create({
      data: {
        actorId: entry.actorId ?? null,
        actorEmail: entry.actorEmail ?? null,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId ?? null,
        ...(entry.metadata !== undefined && entry.metadata !== null
          ? { metadata: entry.metadata as Prisma.InputJsonValue }
          : {}),
        ipAddress: entry.ipAddress ?? null,
      },
    });
  }

  async search(
    criteria: AuditLogSearchCriteria,
  ): Promise<{ items: AuditLogRecord[]; total: number }> {
    const where: Prisma.AuditLogWhereInput = {
      action: criteria.action,
      entityType: criteria.entityType,
      actorId: criteria.actorId,
      createdAt:
        criteria.from || criteria.to ? { gte: criteria.from, lte: criteria.to } : undefined,
    };

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.auditLog.findMany({
        where,
        include: { actor: { select: actorSelect } },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: criteria.skip,
        take: criteria.take,
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return {
      items: rows.map((row) => ({
        ...row,
        metadata:
          row.metadata && typeof row.metadata === 'object' && !Array.isArray(row.metadata)
            ? (row.metadata as Record<string, unknown>)
            : null,
      })),
      total,
    };
  }
}
