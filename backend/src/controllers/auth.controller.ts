import type { RequestHandler } from 'express';
import type { AuthService } from '../services/auth.service';
import type { LoginInput, RegisterInput } from '../validators/auth.validators';

/**
 * Thin HTTP adapter (like a @RestController): reads the already-validated body, calls the
 * service, and shapes the response. Express 5 forwards rejected promises to the error
 * handler automatically, so no try/catch is needed here.
 */
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  register: RequestHandler = async (req, res) => {
    const user = await this.auth.register(req.body as RegisterInput, {
      ipAddress: req.ip ?? null,
    });
    res.status(201).json({ user });
  };

  login: RequestHandler = async (req, res) => {
    const result = await this.auth.login(req.body as LoginInput, {
      ipAddress: req.ip ?? null,
    });
    res.status(200).json(result);
  };
}
