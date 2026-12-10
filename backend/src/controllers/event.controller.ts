import type { RequestHandler } from 'express';
import type { EventService } from '../services/event.service';
import type {
  CreateEventInput,
  SearchEventsQuery,
  UpdateEventInput,
} from '../validators/event.validators';

/** Thin HTTP adapter for events. Inputs were already validated by route middleware. */
export class EventController {
  constructor(private readonly events: EventService) {}

  /** Serves both GET /api/events and GET /api/events/search (same pipeline, different schema). */
  list: RequestHandler = async (_req, res) => {
    res.json(await this.events.list(res.locals['query'] as SearchEventsQuery));
  };

  getById: RequestHandler = async (req, res) => {
    res.json({ event: await this.events.getById(req.params['id'] as string) });
  };

  create: RequestHandler = async (req, res) => {
    res.status(201).json({ event: await this.events.create(req.body as CreateEventInput) });
  };

  update: RequestHandler = async (req, res) => {
    const event = await this.events.update(
      req.params['id'] as string,
      req.body as UpdateEventInput,
    );
    res.json({ event });
  };

  remove: RequestHandler = async (req, res) => {
    await this.events.delete(req.params['id'] as string);
    res.status(204).end();
  };
}
