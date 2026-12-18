// server/src/middleware/errorHandler.js

export function errorHandler(err, req, res, next) {
  // Raw provider/Prisma errors can contain request tokens, connection strings or user data.
  if (!err.statusCode || err.statusCode >= 500) {
    console.error('Server operation failed', { name: err.name, code: err.code || 'INTERNAL_ERROR' });
  }

  const databaseErrors = {
    P2002: [409, 'Requested value is already in use'],
    P2025: [404, 'Requested record was not found'],
    P2034: [409, 'Concurrent update could not be completed. Please retry.'],
  };
  const databaseError = databaseErrors[err.code];
  const statusCode = err.statusCode || databaseError?.[0] || 500;
  const message = process.env.NODE_ENV === 'production' 
    ? (statusCode === 500 ? 'Internal Server Error' : err.message)
    : err.message || 'Internal Server Error';

  res.status(statusCode).json({
    error: databaseError?.[1] || message,
    ...(err.code && { code: err.code }),
    ...(process.env.NODE_ENV !== 'production' && { stack: err.stack }),
  });
}
