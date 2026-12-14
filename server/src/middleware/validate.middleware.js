import { AppError } from '../utils/AppError.js';

/**
 * Validates req.body, req.query, and req.params against a Zod schema object.
 * Strips unknown properties to prevent mass assignment.
 */
export function validate(schemas) {
  return (req, _res, next) => {
    try {
      if (schemas.body) {
        const result = schemas.body.safeParse(req.body);
        if (!result.success) {
          throw new AppError(400, 'VALIDATION_ERROR', 'Invalid request body', result.error.flatten().fieldErrors);
        }
        req.body = result.data;
      }

      if (schemas.query) {
        const result = schemas.query.safeParse(req.query);
        if (!result.success) {
          throw new AppError(400, 'VALIDATION_ERROR', 'Invalid query parameters', result.error.flatten().fieldErrors);
        }
        req.query = result.data;
      }

      if (schemas.params) {
        const result = schemas.params.safeParse(req.params);
        if (!result.success) {
          throw new AppError(400, 'VALIDATION_ERROR', 'Invalid route parameters', result.error.flatten().fieldErrors);
        }
        req.params = result.data;
      }

      return next();
    } catch (err) {
      return next(err);
    }
  };
}
