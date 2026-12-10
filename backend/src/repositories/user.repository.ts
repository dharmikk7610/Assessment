import type { PrismaClient } from '../generated/prisma/client';
import type { UserRole } from '../types/auth';

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  /** bcrypt hash */
  password: string;
  role: UserRole;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateUserData {
  name: string;
  email: string;
  passwordHash: string;
}

/**
 * Persistence contract used by the services (like a Spring Data repository interface).
 * Services depend on this interface, so unit tests can supply an in-memory fake.
 */
export interface UserRepository {
  findByEmail(email: string): Promise<UserRecord | null>;
  /** Always creates a USER; admins are only created by the seed script. */
  create(data: CreateUserData): Promise<UserRecord>;
}

export class PrismaUserRepository implements UserRepository {
  constructor(private readonly prisma: PrismaClient) {}

  findByEmail(email: string): Promise<UserRecord | null> {
    return this.prisma.user.findUnique({ where: { email } });
  }

  create(data: CreateUserData): Promise<UserRecord> {
    return this.prisma.user.create({
      data: { name: data.name, email: data.email, password: data.passwordHash, role: 'USER' },
    });
  }
}
