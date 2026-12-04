/**
 * env.js - Configuración centralizada de variables de entorno
 * Carga .env y exporta constantes tipadas con valores por defecto seguros
 * IMPORTANTE: En producción TODAS las variables deben estar en .env (sin defaults inseguros)
 */
import crypto from 'crypto';
import dotenv from 'dotenv';
import { statSync } from 'fs';
import { dirname, resolve } from 'path';
import { fileURLToPath } from 'url';

const envPath = resolve(dirname(fileURLToPath(import.meta.url)), '../../.env');
dotenv.config({ path: envPath });

// Puerto del servidor (3000 por defecto)
export const HOST = process.env.HOST || '127.0.0.1';
export const PORT = Number(process.env.PORT || '3000');
if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
  throw new Error('PORT debe ser un número entero entre 1 y 65535');
}

// Entorno: 'development' | 'production' | 'test'
if (!process.env.NODE_ENV) {
  throw new Error('NODE_ENV debe estar definido explícitamente');
}
export const NODE_ENV = process.env.NODE_ENV;
// bcryptjs es JavaScript puro: en una máquina cargada un hash de coste 12 tarda
// ~1,7 s. En tests se usa coste 4 para que el suite no dependa de la velocidad
// del equipo; producción y desarrollo mantienen 12.
export const BCRYPT_ROUNDS = NODE_ENV === 'test' ? 4 : 12;
export const SECRETS_FROM_ENV = process.env.SECRETS_FROM_ENV === 'true';
if (!['development', 'production', 'test'].includes(NODE_ENV)) {
  throw new Error('NODE_ENV debe ser development, production o test');
}

// URI de MongoDB (local por defecto)
export const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/by-jers';

// Pool de conexiones. Antes se leía con `Number(process.env.X) || 5`, que
// aceptaba cualquier cosa: 'abc' daba 5 en silencio y '0' daba 0, un pool vacío
// que degrada el throughput sin ningún aviso.
const parsePoolSetting = (value, fallback, nombre, minimo) => {
  const n = value === undefined ? fallback : Number(value);
  if (!Number.isInteger(n) || n < minimo) {
    throw new Error(`${nombre} debe ser un entero mayor o igual que ${minimo}`);
  }
  return n;
};
export const MONGO_MAX_POOL_SIZE = parsePoolSetting(process.env.MONGO_MAX_POOL_SIZE, 5, 'MONGO_MAX_POOL_SIZE', 1);
// Cuánto esperar por una conexión antes de darla por caída. 10 s es mucho rato
// para una tienda: con la base caída cada petición se quedaba colgada ese rato
// antes de responder 503. En local 2 s distingue "Mongo no arranca" de "Mongo
// tardó en arrancar".
export const MONGO_SERVER_SELECTION_TIMEOUT_MS = parsePoolSetting(
  process.env.MONGO_SERVER_SELECTION_TIMEOUT_MS, 2000, 'MONGO_SERVER_SELECTION_TIMEOUT_MS', 100,
);
if (NODE_ENV === 'production' && MONGODB_URI.includes('localhost')) {
  throw new Error('MONGODB_URI no puede apuntar a localhost en producción');
}

const jwtSecret = process.env.JWT_SECRET;
if (NODE_ENV === 'production' && (!jwtSecret || jwtSecret.length < 64 || /change|cambia|example|secret/i.test(jwtSecret))) {
  throw new Error('JWT_SECRET debe ser un valor aleatorio de al menos 64 caracteres en producción');
}
const ephemeralDevelopmentSecret = crypto.randomBytes(64).toString('hex');
export const JWT_ALGORITHM = 'HS256';
export const JWT_SECRET = jwtSecret || ephemeralDevelopmentSecret;

export const JWT_ISSUER = process.env.JWT_ISSUER || 'by-jers-api';
export const JWT_AUDIENCE = process.env.JWT_AUDIENCE || 'by-jers-store';
export const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '1h';
export const SESSION_EXPIRES_IN = process.env.SESSION_EXPIRES_IN || '1h';
export const REMEMBER_ME_EXPIRES_IN = process.env.REMEMBER_ME_EXPIRES_IN || '1h';
export const ADMIN_SESSION_EXPIRES_IN = process.env.ADMIN_SESSION_EXPIRES_IN || '1h';

const durationToMs = (value) => {
  const match = /^(\d+)\s*(s|m|h|d|w)$/i.exec(String(value).trim());
  if (!match) throw new Error(`Duración inválida: ${value}`);
  const multipliers = { s: 1000, m: 60000, h: 3600000, d: 86400000, w: 604800000 };
  return Number(match[1]) * multipliers[match[2].toLowerCase()];
};
export const getDurationMs = durationToMs;

export const JWT_COOKIE_NAME = process.env.JWT_COOKIE_NAME || 'token';

const parseOrigins = (value) => value.split(',').map(origin => origin.trim()).filter(Boolean);
const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
let frontendUrlObject;
try {
  frontendUrlObject = new URL(frontendUrl);
  if (!['http:', 'https:'].includes(frontendUrlObject.protocol) || frontendUrlObject.username || frontendUrlObject.password) {
    throw new Error('unsupported');
  }
} catch {
  throw new Error('FRONTEND_URL debe ser una URL HTTP(S) sin credenciales');
}
let frontendOrigins = parseOrigins(process.env.FRONTEND_ALLOWED_ORIGINS || frontendUrl);
if (NODE_ENV !== 'production') {
  frontendOrigins = [...frontendOrigins, 'http://localhost:5173', 'http://127.0.0.1:5173', 'http://localhost:5500', 'http://127.0.0.1:5500'];
}
export const FRONTEND_URL = frontendUrlObject.toString().replace(/\/$/, '');

// El propio origen de la API siempre se admite, aunque no esté en
// FRONTEND_ALLOWED_ORIGINS. Este servidor también sirve el sitio, así que una
// petición que viene de su propia página es same-origin y no hay riesgo de
// CSRS: excluirla devolvía 403 "Origen no permitido" a TODAS las peticiones que
// mutan (registro, login, carrito, pedidos y panel) y dejaba la tienda
// inutilizable al servirse desde el propio backend.
const FRONTEND_ORIGINS_NORMALIZADOS = frontendOrigins.map(origin => {
  try {
    return new URL(origin).origin;
  } catch {
    throw new Error(`Origen de frontend inválido: ${origin}`);
  }
});

const configuredApiOrigin = process.env.API_ORIGIN || `http://localhost:${PORT}`;
let apiOriginObject;
try {
  apiOriginObject = new URL(configuredApiOrigin);
  if (!['http:', 'https:'].includes(apiOriginObject.protocol) || apiOriginObject.username || apiOriginObject.password) {
    throw new Error('unsupported');
  }
} catch {
  throw new Error('API_ORIGIN debe ser una URL HTTP(S) sin credenciales');
}
export const API_ORIGIN = apiOriginObject.origin;

// Ya se puede incluir el origen propio de la API en la lista de admitidos.
export const FRONTEND_ALLOWED_ORIGINS = [...new Set([
  ...FRONTEND_ORIGINS_NORMALIZADOS,
  API_ORIGIN,
])];

// Validaciones de producción sobre la lista final.
if (NODE_ENV === 'production' && FRONTEND_ALLOWED_ORIGINS.some(origin => !origin.startsWith('https://'))) {
  throw new Error('FRONTEND_ALLOWED_ORIGINS debe usar HTTPS en producción');
}
if (NODE_ENV === 'production' && !FRONTEND_ALLOWED_ORIGINS.includes(frontendUrlObject.origin)) {
  throw new Error('FRONTEND_URL debe estar incluido en FRONTEND_ALLOWED_ORIGINS');
}
if (NODE_ENV === 'production' && !API_ORIGIN.startsWith('https://')) {
  throw new Error('API_ORIGIN debe usar HTTPS en producción');
}

const positiveLimit = (name, fallback) => {
  const value = Number(process.env[name] ?? fallback);
  if (!Number.isSafeInteger(value) || value <= 0) throw new Error(`${name} debe ser un entero positivo`);
  return value;
};

// Rate limiting: ventana de tiempo en ms (15 min = 900000ms)
export const RATE_LIMIT_WINDOW_MS = positiveLimit('RATE_LIMIT_WINDOW_MS', 900000);

// Rate limiting: máx peticiones por ventana
export const RATE_LIMIT_MAX_REQUESTS = positiveLimit('RATE_LIMIT_MAX_REQUESTS', 100);

// Auth rate limiting: más estricto (5 req/min para login/register)
export const AUTH_RATE_LIMIT_WINDOW_MS = positiveLimit('AUTH_RATE_LIMIT_WINDOW_MS', 60000); // 1 min
export const AUTH_RATE_LIMIT_MAX_REQUESTS = positiveLimit('AUTH_RATE_LIMIT_MAX_REQUESTS', 5);
export const CONTACT_RATE_LIMIT_WINDOW_MS = positiveLimit('CONTACT_RATE_LIMIT_WINDOW_MS', 900000);
export const CONTACT_RATE_LIMIT_MAX_REQUESTS = positiveLimit('CONTACT_RATE_LIMIT_MAX_REQUESTS', 5);

// Redis configuration for rate limiting (producción)
export const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';
export const REDIS_ENABLED = process.env.REDIS_ENABLED === 'true' && NODE_ENV === 'production';
export const RATE_LIMIT_STORE = process.env.RATE_LIMIT_STORE || (REDIS_ENABLED ? 'redis' : 'memory');
if (!['redis', 'mongodb', 'memory'].includes(RATE_LIMIT_STORE)) {
  throw new Error('RATE_LIMIT_STORE debe ser redis, mongodb o memory');
}
// Tope de espera al conectar a Redis. Sin esto el cliente reintenta y un
// REDIS_URL inalcanzable deja el cold start colgado hasta el timeout de Vercel.
export const REDIS_CONNECT_TIMEOUT_MS = positiveLimit('REDIS_CONNECT_TIMEOUT_MS', 5000);

// ==========================================
// REGLAS DE ENVÍO
// ==========================================
// Importes enteros, igual que en `services/money.js` (peso = unidad mínima).
// `freeFrom` es el subtotal a partir del cual el envío no se cobra; `cost` es lo
// que se cobra por debajo de ese umbral.
//
// Estaban hardcodeados en `orderController.js` como constante de módulo, lo que
// obligaba a un redeploy para cambiar el precio del envío y hacía imposible que
// el checkout mostrase el total real: el cliente veía solo el subtotal y
// descubría el envío al final, ya en el mensaje de WhatsApp.
const parseMinorAmountEnv = (value, fallback, nombre) => {
  const n = value === undefined ? fallback : Number(value);
  if (!Number.isSafeInteger(n) || n < 0) {
    throw new Error(`${nombre} debe ser un entero no negativo en unidades mínimas`);
  }
  return n;
};

export const SHIPPING_COST = parseMinorAmountEnv(process.env.SHIPPING_COST, 15000, 'SHIPPING_COST');
export const SHIPPING_FREE_FROM = parseMinorAmountEnv(process.env.SHIPPING_FREE_FROM, 200000, 'SHIPPING_FREE_FROM');
export const SHIPPING_RULES = Object.freeze({ freeFrom: SHIPPING_FREE_FROM, cost: SHIPPING_COST });

// ==========================================
// IVA
// ==========================================
// Los precios del catálogo son SIN impuestos: el IVA se suma en el servidor al
// calcular el pedido. Antes `total = subtotal + envio` y no había ninguna
// cantidad de IVA en el sistema, así que el negocio факuraba por debajo de lo
// que corresponde.
//
// La tasa va en PUNTOS BÁSICOS (la centésima parte de un porcentaje) porque en
// Colombia no todas las tarifas son el 19% general: hay productos de la cesta
// básica al 5% y exportaciones al 0%. Un porcentaje entero no podría
// representarlas. 1900 bp = 19%. El rango cubre de 0% a 100%.
const TAX_RATE_BP_RAW = process.env.TAX_RATE_BP === undefined ? 1900 : Number(process.env.TAX_RATE_BP);
if (!Number.isInteger(TAX_RATE_BP_RAW) || TAX_RATE_BP_RAW < 0 || TAX_RATE_BP_RAW > 10000) {
  throw new Error('TAX_RATE_BP debe ser un entero entre 0 y 10000 (puntos basicos: 1900 = 19%)');
}
export const TAX_RATE_BP = TAX_RATE_BP_RAW;
export const TRUST_PROXY_HOPS = Number.parseInt(process.env.TRUST_PROXY_HOPS || '0', 10);
if (!Number.isInteger(TRUST_PROXY_HOPS) || TRUST_PROXY_HOPS < 0 || TRUST_PROXY_HOPS > 5) {
  throw new Error('TRUST_PROXY_HOPS debe estar entre 0 y 5');
}
// Hay proxies delante cuando el despliegue es serverless (Vercel) o hay CDN. Sin
// `trust proxy`, `req.ip` es la IP del socket y, tras el proxy, esa IP la
// comparten todas las invocaciones de la región.
export const TRAS_PROXY = Boolean(process.env.VERCEL || process.env.VERCEL_ENV || process.env.CF_PAGES || process.env.HEROKU_REGION);
// Token para ver el detalle de /api/health en producción. Vacío = la sonda solo
// responde si el proceso vive, no qué variables de entorno faltan.
export const HEALTH_DETAIL_TOKEN = process.env.HEALTH_DETAIL_TOKEN || '';

// ==========================================
// MONITOREO (Sentry)
// ==========================================
// Leídos de aquí y no de `process.env` en `instrument.js`: ese módulo se evalúa
// ANTES que `env.js` en el orden de imports de ESM, así que al leerlos a mano
// eran `undefined` y `Sentry.init()` nunca se llamaba en despliegues que no sean
// Vercel. El fallo era silencioso.
export const SENTRY_DSN = process.env.SENTRY_DSN || '';
// Fracción de transacciones que se muestrean. El rango se valida porque un valor
// fuera de 0..1 hace que el propio SDK avise por consola en cada transacción.
const tracesRaw = process.env.SENTRY_TRACES_SAMPLE_RATE === undefined
  ? 0.1
  : Number(process.env.SENTRY_TRACES_SAMPLE_RATE);
if (!Number.isFinite(tracesRaw) || tracesRaw < 0 || tracesRaw > 1) {
  throw new Error('SENTRY_TRACES_SAMPLE_RATE debe ser un número entre 0 y 1');
}
export const SENTRY_TRACES_SAMPLE_RATE = tracesRaw;

// ==========================================
// SERVIDOR ESTÁTICO Y ARRANQUE
// ==========================================
// `SERVE_STATIC=false` sirve la API sin el sitio. Lo lee `app.js` directamente de
// `process.env` sin pasar por aquí, así que no tenía validación ni documentación.
export const SERVE_STATIC = process.env.SERVE_STATIC === 'true';
// `true` reinicia el proceso en bucle si Mongo no responde al arrancar. El modo
// por defecto es NO hacerlo: la API se levanta igual y cada ruta que necesite la
// base responde 503 y reintenta.
export const FAIL_FAST_ON_DB_ERROR = process.env.FAIL_FAST_ON_DB_ERROR === 'true';

// Cookie secure: true solo en producción (HTTPS)
export const COOKIE_SECURE = process.env.COOKIE_SECURE === 'true' || NODE_ENV === 'production';
if (NODE_ENV === 'production' && !COOKIE_SECURE) {
  throw new Error('COOKIE_SECURE debe ser true en producción');
}

export const COOKIE_SAME_SITE = process.env.COOKIE_SAME_SITE || 'lax';
if (!['lax', 'strict', 'none'].includes(COOKIE_SAME_SITE)) {
  throw new Error('COOKIE_SAME_SITE debe ser lax, strict o none');
}
if (COOKIE_SAME_SITE === 'none' && !COOKIE_SECURE) {
  throw new Error('COOKIE_SAME_SITE=none requiere COOKIE_SECURE=true');
}

// WhatsApp number for order notifications (formato: 573114333561)
const whatsappNumber = (process.env.WHATSAPP_NUMBER || '573114333561').replace(/\D/g, '');
if (!/^\d{10,15}$/.test(whatsappNumber)) {
  throw new Error('WHATSAPP_NUMBER debe contener entre 10 y 15 dígitos');
}
export const WHATSAPP_NUMBER = whatsappNumber;

// CSP Configuration
export const CSP_NONCE_ENABLED = process.env.CSP_NONCE_ENABLED === 'true';
export const CSP_REPORT_ONLY = process.env.CSP_REPORT_ONLY === 'true' && NODE_ENV === 'production';
export const CSP_REPORT_URI = process.env.CSP_REPORT_URI || '';

export const SMTP_HOST = process.env.SMTP_HOST || '';
export const SMTP_PORT = Number.parseInt(process.env.SMTP_PORT || '587', 10);
export const SMTP_SECURE = process.env.SMTP_SECURE === 'true' || SMTP_PORT === 465;
export const SMTP_USER = process.env.SMTP_USER || '';
export const SMTP_PASS = process.env.SMTP_PASS || '';
export const RESEND_API_KEY = process.env.RESEND_API_KEY || '';
export const EMAIL_FROM = process.env.EMAIL_FROM || 'By Jers <noreply@byjers.com>';
export const EMAIL_STORE_TO = process.env.EMAIL_STORE_TO || EMAIL_FROM;
export const EMAIL_ENABLED = process.env.EMAIL_ENABLED !== 'false';
if (NODE_ENV === 'production' && EMAIL_ENABLED && !RESEND_API_KEY && (!SMTP_HOST || !SMTP_USER || !SMTP_PASS)) {
  throw new Error('Configura RESEND_API_KEY o SMTP_HOST, SMTP_USER y SMTP_PASS en producción');
}

export const validateSecurityEnvironment = () => {
  const errors = [];
  const configuredSecret = process.env.JWT_SECRET || '';
  const minimumSecretLength = NODE_ENV === 'production' ? 64 : 32;
  if (NODE_ENV !== 'test' && (!configuredSecret || configuredSecret.length < minimumSecretLength || /change|cambia|example|secret/i.test(configuredSecret))) {
    errors.push('JWT_SECRET');
  }
  if (!/^[A-Za-z0-9._:-]{3,64}$/.test(HOST)) errors.push('HOST');
  if (!/^[A-Za-z0-9_-]{3,64}$/.test(JWT_COOKIE_NAME)) errors.push('JWT_COOKIE_NAME');
  if (NODE_ENV === 'production' && (!process.env.JWT_ISSUER || !process.env.JWT_AUDIENCE)) errors.push('JWT_ISSUER/JWT_AUDIENCE');
  try {
    if (getDurationMs(JWT_EXPIRES_IN) > 90 * 24 * 60 * 60 * 1000) errors.push('JWT_EXPIRES_IN');
    if (getDurationMs(SESSION_EXPIRES_IN) > 7 * 24 * 60 * 60 * 1000) errors.push('SESSION_EXPIRES_IN');
    if (getDurationMs(REMEMBER_ME_EXPIRES_IN) > 30 * 24 * 60 * 60 * 1000) errors.push('REMEMBER_ME_EXPIRES_IN');
    if (getDurationMs(ADMIN_SESSION_EXPIRES_IN) <= 0 || getDurationMs(ADMIN_SESSION_EXPIRES_IN) > 60 * 60 * 1000) errors.push('ADMIN_SESSION_EXPIRES_IN');
  } catch {
    errors.push('JWT_DURATION');
  }
  if (!Number.isInteger(SMTP_PORT) || SMTP_PORT < 1 || SMTP_PORT > 65535) errors.push('SMTP_PORT');
  if (/[\r\n]/.test(EMAIL_FROM)) errors.push('EMAIL_FROM');
  if (NODE_ENV === 'production') {
    if (process.env.JEST_WORKER_ID) errors.push('JEST_WORKER_ID');
    if (RATE_LIMIT_STORE === 'memory') errors.push('RATE_LIMIT_STORE');
    if (RATE_LIMIT_STORE === 'redis' && !REDIS_ENABLED) errors.push('REDIS_ENABLED');
    // Sin esto el rate limiting colapsa a una sola clave: `req.ip` sería la IP
    // del proxy, compartida por todas las invocaciones de la región, así que
    // 100 peticiones de CUALQUIER usuario en 15 minutos bloquearían la tienda
    // entera con 429 y el límite del login (5/min) sería inútil contra fuerza
    // bruta. `validateSecurityEnvironment()` comprobaba que el valor fuera un
    // entero 0-5, pero no que fuera >= 1 cuando SÍ hay un proxy delante.
    if (TRAS_PROXY && TRUST_PROXY_HOPS < 1) errors.push('TRUST_PROXY_HOPS>=1');
    try {
      const envStats = statSync(envPath);
      if (!envStats.isFile() || (envStats.mode & 0o077) !== 0) errors.push('.env permissions');
    } catch (error) {
      if (error.code !== 'ENOENT' || !SECRETS_FROM_ENV) errors.push('.env permissions');
    }
    if (RATE_LIMIT_STORE !== 'mongodb' && !REDIS_URL.startsWith('rediss://')) errors.push('REDIS_TLS');
    if (!MONGODB_URI.startsWith('mongodb+srv://') && !/[?&]tls=true(?:&|$)/.test(MONGODB_URI)) errors.push('MONGODB_URI_TLS');
    if (/[?&](?:(?:tls|ssl)=false|(?:tlsInsecure|tlsAllowInvalidCertificates|tlsAllowInvalidHostnames)=true)(?:&|$)/i.test(MONGODB_URI)) errors.push('MONGODB_URI_TLS');
    if (!COOKIE_SECURE) errors.push('COOKIE_SECURE');
    if (CSP_REPORT_ONLY) errors.push('CSP_REPORT_ONLY');
    if (FRONTEND_ALLOWED_ORIGINS.some(origin => !origin.startsWith('https://'))) errors.push('FRONTEND_ALLOWED_ORIGINS');
    if (CSP_REPORT_URI && !CSP_REPORT_URI.startsWith('/api/')) errors.push('CSP_REPORT_URI');
  }
  if (errors.length) throw new Error(`Configuración de seguridad inválida: ${errors.join(', ')}`);
  return true;
};
