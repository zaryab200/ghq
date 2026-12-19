import { HttpError } from '../utils/httpError.js';
import { config } from '../config/env.js';

export function notFoundHandler(req, res) {
  res.status(404).json({ error: `Route ${req.method} ${req.originalUrl} not found` });
}

// Map PostgreSQL error codes to friendly HTTP errors
const PG_ERRORS = {
  '23505': [409, 'A record with these details already exists'],
  '23P01': [409, 'This time slot overlaps an existing reservation'],
  '23503': [400, 'A referenced record does not exist'],
  '23514': [400, 'A value failed a validation rule'],
  '22P02': [400, 'Invalid input value'],
  '22007': [400, 'Invalid date/time value'],
  '22008': [400, 'Date/time value out of range'],
};

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, _req, res, _next) {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message, details: err.details });
  }
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Malformed JSON body' });
  }
  if (err?.code && PG_ERRORS[err.code]) {
    const [status, message] = PG_ERRORS[err.code];
    return res.status(status).json({ error: message });
  }
  if (!config.isTest) console.error('[error]', err);
  res.status(500).json({ error: 'Internal server error' });
}
