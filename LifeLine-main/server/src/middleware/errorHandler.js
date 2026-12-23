import { RequestError } from '../utils/RequestError.js';

export function errorHandler(error, _request, response, next) {
  if (response.headersSent) return next(error);

  if (error instanceof RequestError) {
    return response.status(error.status).json({
      success: false,
      message: error.message,
      errors: error.errors,
    });
  }

  const status = error.type === 'entity.parse.failed' ? 400
    : error.type === 'entity.too.large' ? 413
      : 500;
  const messages = {
    400: 'The request contains invalid JSON.',
    413: 'The request body is too large.',
    500: 'The server could not complete the request.',
  };

  if (status === 500) console.error('Unhandled API error:', error.name);
  return response.status(status).json({ success: false, message: messages[status] });
}
