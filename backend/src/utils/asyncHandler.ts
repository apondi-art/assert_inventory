import { Request, Response, NextFunction } from 'express';

export const asyncHandler = (fn: (req: Request, res: Response, next: NextFunction) => Promise<any>) => {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};

/**
 * Ensures a parameter that could be string | string[] is just a string.
 */
export const getStringParam = (param: any): string => {
  if (Array.isArray(param)) return param[0];
  return param as string;
};
