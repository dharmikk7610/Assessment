export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

/** Standard envelope for every paginated list endpoint. */
export interface Paginated<T> {
  data: T[];
  pagination: PaginationMeta;
}

export function paginate<T>(data: T[], page: number, limit: number, total: number): Paginated<T> {
  return {
    data,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}
