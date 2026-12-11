/**
 * Escapes SQL LIKE metacharacters (% and _) so Prisma `contains` queries match
 * literal characters (PostgreSQL uses backslash as its default LIKE escape character).
 */
export function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, (character) => `\\${character}`);
}

export const containsInsensitive = (value: string | undefined) =>
  value ? { contains: escapeLikePattern(value), mode: 'insensitive' as const } : undefined;
