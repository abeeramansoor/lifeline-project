import cookieParser from 'cookie-parser';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { config } from './config/env.js';
import { errorHandler } from './middleware/errorHandler.js';
import { requireSameOrigin } from './middleware/requireSameOrigin.js';
import { accountRoutes } from './routes/accountRoutes.js';
import { adminRoutes } from './routes/adminRoutes.js';
import { authRoutes } from './routes/authRoutes.js';
import { bloodRequestRoutes } from './routes/bloodRequestRoutes.js';
import { contactRequestRoutes } from './routes/contactRequestRoutes.js';
import { donationRoutes } from './routes/donationRoutes.js';
import { donorRoutes } from './routes/donorRoutes.js';
import { healthRoutes } from './routes/healthRoutes.js';
import { notificationRoutes } from './routes/notificationRoutes.js';
import { supportTicketRoutes } from './routes/supportTicketRoutes.js';

export const app = express();
app.disable('x-powered-by');
if (config.NODE_ENV === 'production') app.set('trust proxy', 'loopback');
app.use(helmet());
app.use('/api', requireSameOrigin);
app.use('/api', rateLimit({
  windowMs: 60_000,
  limit: 120,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { success: false, message: 'Too many requests. Try again shortly.' },
}));
app.use('/api', cookieParser(), express.json({ limit: '16kb' }), healthRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/account', accountRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/donors', donorRoutes);
app.use('/api/donations', donationRoutes);
app.use('/api/requests', bloodRequestRoutes);
app.use('/api/contact-requests', contactRequestRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/support/tickets', supportTicketRoutes);
app.use((_request, response) => {
  response.status(404).json({ success: false, message: 'Route not found.' });
});
app.use(errorHandler);
