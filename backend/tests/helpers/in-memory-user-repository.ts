import { randomUUID } from 'node:crypto';
import type {
  CreateUserData,
  UserRecord,
  UserRepository,
} from '../../src/repositories/user.repository';

/** Test double: behaves like the real repository but keeps users in a Map. */
export class InMemoryUserRepository implements UserRepository {
  private readonly users = new Map<string, UserRecord>();

  async findByEmail(email: string): Promise<UserRecord | null> {
    return [...this.users.values()].find((user) => user.email === email) ?? null;
  }

  async create(data: CreateUserData): Promise<UserRecord> {
    const now = new Date();
    const user: UserRecord = {
      id: randomUUID(),
      name: data.name,
      email: data.email,
      password: data.passwordHash,
      role: 'USER',
      createdAt: now,
      updatedAt: now,
    };
    this.users.set(user.id, user);
    return user;
  }

  all(): UserRecord[] {
    return [...this.users.values()];
  }
}
