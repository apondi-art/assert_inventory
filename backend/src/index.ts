import express from 'express';
console.log('--- STARTING SERVER ---');
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import db from './config/db.config.js';
import { UserModel } from './models/User.js';
import { validatePasswordRequirements } from './utils/passwordStrength.js';

import authRoutes from './routes/auth.routes.js';
import departmentRoutes from './routes/department.routes.js';
import staffRoutes from './routes/staff.routes.js';
import requisitionRoutes from './routes/requisition.routes.js';
import projectRoutes from './routes/project.routes.js';
import userRoutes from './routes/user.routes.js';
import reportRoutes from './routes/report.routes.js';
import noteRoutes from './routes/note.routes.js';
import paymentRoutes from './routes/payment.routes.js';
import { PaymentController } from './controllers/payment.controller.js';
import { authenticate } from './middleware/auth.middleware.js';
import analyticsRoutes from './routes/analytics.routes.js';
import notificationRoutes from './routes/notification.routes.js';
import fileRoutes from './routes/file.routes.js';
import analyticsReportRoutes from './routes/analyticsReport.routes.js';
import complaintRoutes from './routes/complaint.routes.js';
import assetRoutes from './routes/asset.routes.js';
import assetReportRoutes from './routes/assetReport.routes.js';
import projectReportRoutes from './routes/projectReport.routes.js';
import complaintReportRoutes from './routes/complaintReport.routes.js';
import { JobService } from './services/job.service.js';
import { errorHandler } from './middleware/errorHandler.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config();

process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
  // Application specific logging, throwing an error, or other logic here
});

process.on('uncaughtException', (error) => {
  console.error('Uncaught Exception:', error);
  process.exit(1);
});

const app = express();
const PORT = parseInt(process.env.PORT || '5000', 10);

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get('/', (req, res) => {
  res.send('API is running...');
});

app.get('/db-test', async (req, res) => {
  try {
    const result = await db.raw('SELECT NOW()');
    res.json({ message: 'Database connected successfully', time: result.rows[0].now });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database connection failed' });
  }
});

app.use('/api/auth', authRoutes);
app.use('/api/departments', departmentRoutes);
app.use('/api/staff', staffRoutes);
app.use('/api/requisitions', requisitionRoutes);
app.use('/api/users', userRoutes);
app.use('/api/projects', projectRoutes);
app.use('/api/projects/:projectId/reports', reportRoutes);
app.use('/api/projects/:projectId/notes', noteRoutes);
app.get('/api/payments/pending-actions', authenticate, PaymentController.pendingActions);
app.use('/api/projects/:projectId/payments', paymentRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/files', fileRoutes);
app.use('/api/reports/analytics', analyticsReportRoutes);
app.use('/api/complaints', complaintRoutes);
app.use('/api/assets', assetRoutes);
app.use('/api/reports/assets', assetReportRoutes);
app.use('/api/reports/projects', projectReportRoutes);
app.use('/api/reports/complaints', complaintReportRoutes);

app.use(errorHandler);

async function ensureAdminExists(): Promise<void> {
  const adminEmail = process.env.ADMIN_EMAIL;
  const adminPassword = process.env.ADMIN_PASSWORD;
  const adminName = process.env.ADMIN_NAME || 'Administrator';

  if (!adminEmail || !adminPassword) {
    console.log('Admin credentials not configured in .env');
    return;
  }

  try {
    const existingAdmin = await UserModel.findByEmail(adminEmail);

    if (existingAdmin) {
      console.log('Admin user already exists');
      return;
    }

    const passwordValidation = validatePasswordRequirements(adminPassword);
    if (!passwordValidation.valid) {
      console.error('Admin password does not meet requirements:', passwordValidation.errors);
      return;
    }

    await UserModel.create({
      email: adminEmail,
      password: adminPassword,
      full_name: adminName,
      role: 'admin',
    });

    console.log(`Admin user created: ${adminEmail}`);
  } catch (err) {
    console.error('Error creating admin user:', err);
  }
}

async function startServer(): Promise<void> {
  try {
    await ensureAdminExists();
    JobService.start();

   app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running on port ${PORT}`);
});
  } catch (err) {
    console.error('Failed to start server:', err);
    process.exit(1);
  }
}

startServer();
