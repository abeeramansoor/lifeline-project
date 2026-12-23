import { RequestError } from '../utils/RequestError.js';

export function validate(schemas) {
  return (request, response, next) => {
    const validated = {};

    for (const [source, schema] of Object.entries(schemas)) {
      const result = schema.safeParse(request[source]);
      if (!result.success) {
        const errors = result.error.issues.map((issue) => ({
          field: [source, ...issue.path].join('.'),
          message: issue.code === 'unrecognized_keys' ? 'Unexpected fields.' : issue.message,
        }));
        return next(new RequestError(400, 'Please check the request details.', errors));
      }
      validated[source] = result.data;
    }

    response.locals.validated = validated;
    return next();
  };
}
