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
