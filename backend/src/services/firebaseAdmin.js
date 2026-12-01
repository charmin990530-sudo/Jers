/**
 * firebaseAdmin.js - Verificación de tokens Firebase Authentication.
 *
 * Firebase verifica Google/teléfono y envía el OTP por SMS; nuestra API verifica
 * luego el ID token con firebase-admin y emite la sesión propia de By Jers.
 * El service account NUNCA se lee en frontend ni se incluye en respuestas.
 */
import { AppError } from '../middleware/errorHandler.js';
import { ErrorCodes } from '../middleware/apiError.js';

const APP_NAME = 'by-jers-firebase';
const FIREBASE_PROVIDERS = new Set(['google.com', 'phone']);

const parseServiceAccount = () => {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (!parsed.project_id || !parsed.client_email || !parsed.private_key) {
        throw new Error('missing fields');
      }
      return {
        projectId: parsed.project_id,
        clientEmail: parsed.client_email,
        privateKey: String(parsed.private_key).replace(/\\n/g, '\n'),
      };
    } catch {
      throw new AppError('Firebase no está configurado correctamente', 503, ErrorCodes.FIREBASE_NOT_CONFIGURED);
    }
  }

  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n');
  if (projectId && clientEmail && privateKey) return { projectId, clientEmail, privateKey };
  return null;
};

const getFirebaseApp = async () => {
  const serviceAccount = parseServiceAccount();
  if (!serviceAccount) {
    throw new AppError('Firebase no está configurado', 503, ErrorCodes.FIREBASE_NOT_CONFIGURED);
  }
  const { cert, getApp, getApps, initializeApp } = await import('firebase-admin/app');
  if (getApps().some(app => app.name === APP_NAME)) return getApp(APP_NAME);
  return initializeApp({ credential: cert(serviceAccount) }, APP_NAME);
};

export const verifyFirebaseIdToken = async idToken => {
  const app = await getFirebaseApp();
  const { getAuth } = await import('firebase-admin/auth');
  try {
    const decoded = await getAuth(app).verifyIdToken(idToken, true);
    const provider = decoded.firebase?.sign_in_provider;
    if (!FIREBASE_PROVIDERS.has(provider)) {
      throw new AppError('Proveedor Firebase no permitido', 403, ErrorCodes.FIREBASE_PROVIDER_NOT_ALLOWED);
    }
    return decoded;
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError('Token Firebase inválido o caducado', 401, ErrorCodes.FIREBASE_TOKEN_INVALID);
  }
};
