import { config } from '../config/env.js';
import { RequestError } from '../utils/RequestError.js';

const safeMethods = new Set(['GET', 'HEAD', 'OPTIONS']);

export function requireSameOrigin(request, _response, next) {
  if (safeMethods.has(request.method) || request.get('Origin') === config.APP_ORIGIN) {
    return next();
  }

  return next(new RequestError(403, 'Request origin is not allowed.'));
}
