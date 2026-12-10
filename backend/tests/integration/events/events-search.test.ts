import request from 'supertest';
import { createPrismaClient } from '../../../src/config/database';
import type { PrismaClient } from '../../../src/generated/prisma/client';
import { insertEvent } from '../../helpers/fixtures';
import { buildTestApp } from '../../helpers/test-app';
import { getTestDatabaseUrl, resetDatabase } from '../../helpers/test-database';

/**
 * Search filtering is verified against real PostgreSQL because correctness depends on the
 * generated SQL (case-insensitive matching, inclusive ranges, decimal comparison).
 */
describe('Event listing and search API', () => {
  let prisma: PrismaClient;
  let app: ReturnType<typeof buildTestApp>['app'];

  const codes = (body: { data: Array<{ eventCode: string }> }) =>
    body.data.map((event) => event.eventCode);

  beforeAll(async () => {
    prisma = createPrismaClient(getTestDatabaseUrl());
    app = buildTestApp(prisma).app;
    await resetDatabase(prisma);

    // Fixed data set shared by every test in this file (read-only tests)
    await insertEvent(prisma, {
      eventCode: 'PAST-ROCK',
      name: 'Old Rock Show',
      venue: 'City Arena',
      category: 'Music',
      eventDateTime: new Date('2020-05-01T18:00:00Z'),
      ticketPrice: '300.00',
    });
    await insertEvent(prisma, {
      eventCode: 'ROCK-NIGHT',
      name: 'Rock Night',
      venue: 'City Arena',
      category: 'Music',
      eventDateTime: new Date('2030-03-01T18:00:00Z'),
      ticketPrice: '499.99',
    });
    await insertEvent(prisma, {
      eventCode: 'JAZZ-EVE',
      name: 'Jazz Evening',
      venue: 'Blue Note Club',
      category: 'Music',
      eventDateTime: new Date('2030-04-15T20:00:00Z'),
      ticketPrice: '150.00',
    });
    await insertEvent(prisma, {
      eventCode: 'TECH-CONF',
      name: 'Tech Conference 100%',
      venue: 'Convention Centre',
      category: 'Conference',
      eventDateTime: new Date('2030-05-20T09:00:00Z'),
      ticketPrice: '1200.00',
    });
    await insertEvent(prisma, {
      eventCode: 'CHESS-OPEN',
      name: 'Chess Open',
      venue: 'City Library',
      category: 'Sports',
      eventDateTime: new Date('2030-07-10T10:00:00Z'),
      ticketPrice: '0.00',
    });
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  describe('GET /api/events', () => {
    it('is public and lists upcoming events sorted by date, hiding past ones', async () => {
      const response = await request(app).get('/api/events');

      expect(response.status).toBe(200);
      expect(codes(response.body)).toEqual(['ROCK-NIGHT', 'JAZZ-EVE', 'TECH-CONF', 'CHESS-OPEN']);
      expect(response.body.pagination).toEqual({ page: 1, limit: 10, total: 4, totalPages: 1 });
    });

    it('includes past events when includePast=true', async () => {
      const response = await request(app).get('/api/events?includePast=true');

      expect(codes(response.body)[0]).toBe('PAST-ROCK');
      expect(response.body.pagination.total).toBe(5);
    });

    it('paginates results', async () => {
      const response = await request(app).get('/api/events?page=2&limit=3');

      expect(codes(response.body)).toEqual(['CHESS-OPEN']);
      expect(response.body.pagination).toEqual({ page: 2, limit: 3, total: 4, totalPages: 2 });
    });

    it('returns an empty page beyond the last page', async () => {
      const response = await request(app).get('/api/events?page=9');

      expect(response.status).toBe(200);
      expect(response.body.data).toEqual([]);
    });

    it('returns prices as exact decimal strings', async () => {
      const response = await request(app).get('/api/events');

      expect(response.body.data[0].ticketPrice).toBe('499.99');
    });

    it('returns 400 for invalid pagination', async () => {
      const response = await request(app).get('/api/events?limit=500');

      expect(response.status).toBe(400);
      expect(response.body.error.details[0].field).toBe('limit');
    });
  });

  describe('GET /api/events/search', () => {
    const search = (query: string) => request(app).get(`/api/events/search?${query}`);

    it('finds events by partial, case-insensitive name', async () => {
      expect(codes((await search('name=ROCK')).body)).toEqual(['ROCK-NIGHT']);
    });

    it('finds events by partial venue', async () => {
      expect(codes((await search('venue=city')).body)).toEqual(['ROCK-NIGHT', 'CHESS-OPEN']);
    });

    it('filters by exact category, ignoring case', async () => {
      expect(codes((await search('category=music')).body)).toEqual(['ROCK-NIGHT', 'JAZZ-EVE']);
      expect(codes((await search('category=mus')).body)).toEqual([]);
    });

    it('filters by an inclusive date range', async () => {
      const response = await search('from=2030-04-15T20:00:00Z&to=2030-05-20T09:00:00Z');

      expect(codes(response.body)).toEqual(['JAZZ-EVE', 'TECH-CONF']);
    });

    it('filters by minimum price, maximum price, and both (inclusive)', async () => {
      expect(codes((await search('minPrice=499.99')).body)).toEqual(['ROCK-NIGHT', 'TECH-CONF']);
      expect(codes((await search('maxPrice=150')).body)).toEqual(['JAZZ-EVE', 'CHESS-OPEN']);
      expect(codes((await search('minPrice=100&maxPrice=500')).body)).toEqual([
        'ROCK-NIGHT',
        'JAZZ-EVE',
      ]);
    });

    it('combines filters with AND', async () => {
      const response = await search('category=Music&venue=arena&maxPrice=600');

      expect(codes(response.body)).toEqual(['ROCK-NIGHT']);
    });

    it('can include past events in a search', async () => {
      const response = await search('name=rock&includePast=true');

      expect(codes(response.body)).toEqual(['PAST-ROCK', 'ROCK-NIGHT']);
    });

    it('treats % and _ in search text literally, not as SQL wildcards', async () => {
      expect(codes((await search('name=%25')).body)).toEqual(['TECH-CONF']);
      expect(codes((await search('name=_')).body)).toEqual([]);
    });

    it('returns 400 for an inverted price range', async () => {
      const response = await search('minPrice=500&maxPrice=100');

      expect(response.status).toBe(400);
      expect(response.body.error.details[0].field).toBe('minPrice');
    });

    it('returns 400 for an inverted date range', async () => {
      const response = await search('from=2030-12-01T00:00:00Z&to=2030-01-01T00:00:00Z');

      expect(response.status).toBe(400);
    });
  });
});
