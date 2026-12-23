import { Router } from 'express';
import { z } from 'zod';
import { getUser, listUsers, reactivateUser, suspendUser } from '../controllers/adminUserController.js';
import { validate } from '../middleware/validate.js';
import { adminUserParams, adminUserQuery, suspensionInput } from '../validators/adminUserValidators.js';

const empty = z.strictObject({});
const target = { params: adminUserParams, query: empty };

export const adminUserRoutes = Router();
adminUserRoutes.get('/', validate({ params: empty, query: adminUserQuery, body: empty.optional() }), listUsers);
adminUserRoutes.get('/:userId', validate({ ...target, body: empty.optional() }), getUser);
adminUserRoutes.post('/:userId/suspend', validate({ ...target, body: suspensionInput }), suspendUser);
adminUserRoutes.post('/:userId/reactivate', validate({ ...target, body: empty.optional() }), reactivateUser);
