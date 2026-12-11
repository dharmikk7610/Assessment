import { Router } from 'express';
import type { EventController } from '../controllers/event.controller';
import { authenticate } from '../middleware/authenticate';
import { authorize } from '../middleware/authorize';
import { validateBody, validateParams, validateQuery } from '../middleware/validate';
import type { TokenService } from '../services/token.service';
import {
  addSeatsSchema,
  createEventSchema,
  eventIdParamSchema,
  listEventsQuerySchema,
  searchEventsQuerySchema,
  updateEventSchema,
} from '../validators/event.validators';

export function createEventRouter(controller: EventController, tokens: TokenService): Router {
  const router = Router();
  // Auth runs BEFORE validation so anonymous callers get 401/403, never validation details
  const adminOnly = [authenticate(tokens), authorize('ADMIN')];
  const validId = validateParams(eventIdParamSchema);

  // Public reads. "/search" must be registered before "/:id" — Express matches in order,
  // so otherwise "search" would be treated as an event id.
  router.get('/', validateQuery(listEventsQuerySchema), controller.list);
  router.get('/search', validateQuery(searchEventsQuerySchema), controller.list);
  router.get('/:id', validId, controller.getById);

  // Admin-only writes
  router.post('/', ...adminOnly, validateBody(createEventSchema), controller.create);
  router.put('/:id', ...adminOnly, validId, validateBody(updateEventSchema), controller.update);
  router.delete('/:id', ...adminOnly, validId, controller.remove);
  router.post(
    '/:id/add-seats',
    ...adminOnly,
    validId,
    validateBody(addSeatsSchema),
    controller.addSeats,
  );

  return router;
}
