import { z } from 'zod';

export const positiveIntegerParameter = z.string().regex(/^[1-9]\d*$/).transform(Number);
export const pageParameter = positiveIntegerParameter.pipe(z.number().int().max(2 ** 31 - 1)).prefault('1');
export const pageLimitParameter = positiveIntegerParameter.pipe(z.number().int().max(50)).prefault('20');
