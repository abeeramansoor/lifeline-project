import { RequestError } from '../utils/RequestError.js';

export function authorize(...roles) {
  return (request, _response, next) => {
    if (!request.user) throw new RequestError(401, 'Authentication required.');
    if (!roles.some((role) => request.user.roles.includes(role))) {
      throw new RequestError(403, 'You do not have permission to access this resource.');
    }

    next();
  };
}
