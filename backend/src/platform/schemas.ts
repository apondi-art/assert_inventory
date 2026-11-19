import { z } from 'zod';

export const idParam = z.object({ id: z.string().uuid() });
export const pageQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(50),
});
export const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use yyyy-mm-dd');
export const moneyStr = z.union([z.string().regex(/^-?\d+(\.\d{1,2})?$/, 'Use a decimal like 1250.00'), z.number()]).transform(String);
export const emailStr = z.string().trim().toLowerCase().email();
export const optStr = z.string().trim().min(1).optional();

export const pageOf = <T>(rows: T[], total: number, page: number, pageSize: number) => ({
  data: rows,
  page,
  pageSize,
  total,
  pages: Math.max(1, Math.ceil(total / pageSize)),
});
