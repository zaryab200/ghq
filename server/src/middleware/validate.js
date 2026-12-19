import { badRequest } from '../utils/httpError.js';

/**
 * validate({ body, query, params }) — zod schemas. Parsed (coerced) values
 * replace the originals on req.valid.{body,query,params}.
 */
export const validate = (schemas) => (req, _res, next) => {
  req.valid = req.valid || {};
  for (const key of ['params', 'query', 'body']) {
    if (!schemas[key]) continue;
    const result = schemas[key].safeParse(req[key] ?? {});
    if (!result.success) {
      const details = result.error.issues.map((i) => ({
        field: i.path.join('.') || key,
        message: i.message,
      }));
      return next(badRequest(details[0]?.message ? `${details[0].field}: ${details[0].message}` : 'Invalid input', details));
    }
    req.valid[key] = result.data;
  }
  next();
};
