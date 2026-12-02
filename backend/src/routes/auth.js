import { Router } from 'express';
import {
  register,
  login,
  logout,
  getMe,
  updateProfile,
  changePassword,
  addAddress,
  updateAddress,
  deleteAddress,
  forgotPassword,
  getCsrfToken,
  resetPassword,
  verifyEmail,
  reenviarVerificacion,
  firebaseLogin,
  iniciarSms,
  confirmarSms,
} from '../controllers/authController.js';
import { authenticate, optionalAuth } from '../middleware/auth.js';
import { validate, schemas, validateParams } from '../middleware/validation.js';
import { z } from 'zod';
import { exportData, getMyDataRequests, requestDataAction } from '../controllers/privacyController.js';

const router = Router();

// ==========================================
// RUTAS PÚBLICAS (sin autenticación)
// ==========================================
router.post('/register', validate(schemas.register), register);
router.post('/login', validate(schemas.login), login);
router.post('/firebase', validate(schemas.firebaseLogin), firebaseLogin);
router.post('/sms/request', validate(schemas.solicitarSms), iniciarSms);
router.post('/sms/verify', validate(schemas.confirmarSms), confirmarSms);
router.post('/logout', optionalAuth, logout);

router.get('/csrf', getCsrfToken);

// Password reset flow (públicas)
router.post('/forgot-password', validate(schemas.forgotPassword), forgotPassword);
router.post('/reset-password', validate(schemas.resetPassword), resetPassword);
router.get('/verify-email', verifyEmail);

// ==========================================
// RUTAS PROTEGIDAS (requieren autenticación)
// ==========================================
router.use(authenticate);
router.post('/resend-verification', reenviarVerificacion);

router.get('/me', getMe);
router.post('/data-export', validate(schemas.exportData), exportData);
router.get('/data-requests', getMyDataRequests);
router.post('/data-requests', validate(schemas.dataRequest), requestDataAction);
router.patch('/profile', validate(schemas.updateProfile), updateProfile);
router.patch('/password', validate(schemas.changePassword), changePassword);

router.post('/addresses', validate(schemas.addAddress), addAddress);
router.patch('/addresses/:addressId', validateParams(z.object({ addressId: z.string().regex(/^[0-9a-fA-F]{24}$/) })), validate(schemas.updateAddress), updateAddress);
router.delete('/addresses/:addressId', validateParams(z.object({ addressId: z.string().regex(/^[0-9a-fA-F]{24}$/) })), deleteAddress);

export default router;
