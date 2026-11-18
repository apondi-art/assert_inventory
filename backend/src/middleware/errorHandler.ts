import { Request, Response, NextFunction } from 'express';

export const errorHandler = (err: any, req: Request, res: Response, _next: NextFunction) => {
  console.error(`[Error] ${req.method} ${req.url}:`, err);

  const status = err.status || 500;
  
  // Don't leak internal error details to frontend
  // Only show generic messages for server errors
  let message = err.message || 'Internal Server Error';
  
  // For 500 errors, show generic message to avoid info leakage
  if (status >= 500) {
    message = 'An unexpected error occurred. Please try again later.';
  }

  res.status(status).json({
    error: message,
    // Never send stack traces to frontend, even in development
    stack: undefined,
  });
};
