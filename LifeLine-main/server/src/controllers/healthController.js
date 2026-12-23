import { pingDatabase } from '../config/db.js';

export async function getHealth(_request, response) {
  response.set('Cache-Control', 'no-store');

  if (!(await pingDatabase())) {
    return response.status(503).json({
      success: false,
      message: 'The database is unavailable.',
    });
  }

  return response.json({
    success: true,
    data: { status: 'ok', database: 'connected' },
  });
}
