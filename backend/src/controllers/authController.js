/**
 * authController.js - Controladores de Autenticación y Perfil
 * 
 * RUTAS ASOCIADAS (routes/auth.js):
 * POST   /api/auth/register           -> register
 * POST   /api/auth/login              -> login
 * POST   /api/auth/logout             -> logout
 * GET    /api/auth/me                 -> getMe
 * PATCH  /api/auth/profile            -> updateProfile
 * PATCH  /api/auth/password           -> changePassword
 * POST   /api/auth/addresses          -> addAddress
 * PATCH  /api/auth/addresses/:id      -> updateAddress
 * DELETE /api/auth/addresses/:id      -> deleteAddress
 * 
 * FLUJO JWT:
 * 1. register/login -> crea JWT -> set cookie HttpOnly -> devuelve user (sin password)
 * 2. requests autenticados -> middleware authenticate() lee cookie -> req.user
 * 3. logout -> limpia cookie -> 200 OK
 * 
 * SEGURIDAD:
 * - Password NUNCA se devuelve en responses (select: false en modelo)
 * - Cookie: HttpOnly + Secure (prod) + SameSite=lax
 * - Token expira como máximo en una hora, sin refresh token.
 */

import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { User } from '../models/index.js';
import { JWT_SECRET, JWT_ALGORITHM, JWT_ISSUER, JWT_AUDIENCE, JWT_EXPIRES_IN, SESSION_EXPIRES_IN, REMEMBER_ME_EXPIRES_IN, ADMIN_SESSION_EXPIRES_IN, getDurationMs, JWT_COOKIE_NAME, COOKIE_SECURE, COOKIE_SAME_SITE, FRONTEND_URL, EMAIL_ENABLED, BCRYPT_ROUNDS } from '../config/env.js';
import { sendPasswordResetEmail, sendDuplicateRegistrationEmail, sendWelcomeEmail, sendVerificationEmail } from '../services/emailService.js';
import { verifyFirebaseIdToken } from '../services/firebaseAdmin.js';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';
import { ErrorCodes } from '../middleware/apiError.js';

// Una cuenta ausente/inactiva debe realizar también una comparación bcrypt.
const dummyPasswordHash = bcrypt.hash(crypto.randomBytes(32).toString('hex'), BCRYPT_ROUNDS);

/**
 * Crea JWT firmado con userId
 * @param {String|ObjectId} userId
 * @returns {String} JWT token
 */
const createToken = (userId, tokenVersion = 0, expiresIn = JWT_EXPIRES_IN) => jwt.sign(
  { id: userId, ver: tokenVersion },
  JWT_SECRET,
  { expiresIn, algorithm: JWT_ALGORITHM, issuer: JWT_ISSUER, audience: JWT_AUDIENCE },
);

const estadoCorreo = user => ({
  emailVerificado: user.emailVerificado,
  enlaceVerificacionEnviado: Boolean(user.verificacionEnviadaEn),
});

const enviarVerificacion = async user => {
  const verifyUrl = new URL('verificar-correo', `${FRONTEND_URL}/`);
  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const issued = await User.updateOne({ _id: user._id, email: user.email, activo: true, emailVerificado: { $ne: true } }, {
    $set: { emailVerificationToken: tokenHash, emailVerificationExpires: new Date(Date.now() + 24 * 60 * 60 * 1000) },
  });
  if (!issued.matchedCount) return false;
  verifyUrl.searchParams.set('token', token);
  try {
    const resultado = await sendVerificationEmail({ to: user.email, nombre: user.nombre, verifyUrl: verifyUrl.href });
    if (!resultado.sent) return false;
  } catch (error) {
    console.error('No se pudo enviar el correo de verificación', {
      code: error.code || error.name,
      status: error.statusCode,
    });
    return false;
  }
  const ahora = new Date();
  await User.updateOne({ _id: user._id, email: user.email }, {
    $set: { verificacionEnviadaEn: ahora, verificacionSolicitadaEn: ahora },
  });
  return true;
};

/**
 * Helper: Genera token, setea cookie, actualiza ultimoAcceso, envía response
 * @param {User} user - Documento Mongoose User
 * @param {Number} statusCode - HTTP status (200, 201)
 * @param {Response} res - Express response
 * @param {String} message - Mensaje para frontend
 */
const sendTokenResponse = async (user, statusCode, res, message = 'Operación exitosa', rememberMe = false) => {
  // Los administradores se aprovisionan por CLI con una identidad de confianza;
  // exigirles la confirmación por correo los dejaría fuera del panel si la
  // cuenta se creó antes de esta regla.
  if (user.role !== 'admin' && user.emailVerificado !== true) {
    throw new AppError('Confirma tu correo antes de iniciar sesión. Revisa tu bandeja de entrada y spam o solicita otro enlace.', 403, ErrorCodes.EMAIL_NOT_VERIFIED);
  }
  const expiresIn = user.role === 'admin' ? ADMIN_SESSION_EXPIRES_IN : (rememberMe ? REMEMBER_ME_EXPIRES_IN : SESSION_EXPIRES_IN);
  // Una cookie persistente no alarga la vida de la credencial sin refresh token.
  const sessionMs = Math.min(getDurationMs(expiresIn), 60 * 60 * 1000);
  const token = createToken(user._id, user.tokenVersion, Math.floor(sessionMs / 1000));
  const cookieOptions = {
    httpOnly: true,
    secure: COOKIE_SECURE,
    sameSite: COOKIE_SAME_SITE,
    maxAge: sessionMs,
    path: '/',
  };

  res.cookie(JWT_COOKIE_NAME, token, cookieOptions);
  await User.findByIdAndUpdate(user._id, { ultimoAcceso: new Date() });

  res.status(statusCode).json({
    success: true,
    message,
    user: {
      id: user._id,
      nombre: user.nombre,
      apellido: user.apellido,
      nombreCompleto: user.nombreCompleto,
      email: user.email,
      ...estadoCorreo(user),
      telefono: user.telefono,
      role: user.role,
      direcciones: user.direcciones,
      createdAt: user.createdAt,
    },
  });
};

/**
 * POST /api/auth/register
 * Registra nuevo usuario. Body validado por schemas.register (Zod)
 *
 * POR QUÉ NO HAY "ESTE EMAIL YA ESTÁ REGISTRADO" (B-02)
 * ---------------------------------------------------
 * Este endpoint es público y sin sesión. Responder con un error distinto cuando el
 * correo existe convierte `/api/auth/register` en un oracle: cualquiera que pueda
 * mandar peticiones.POST puede escribir un script que recorra una lista de correos
 * y quedarse con los que son clientes de la tienda. Es enumeración de clientes, y
 * el propio proyecto lo llama en otro sitio: `forgotPassword`, unas líneas más
 * abajo, sí responde siempre igual exista o no la cuenta. Aquí se aplica lo mismo.
 *
 * Las dos reglas que hay que respetar para que de verdad no se pueda distinguir:
 *
 *  1. **La respuesta es la misma**, con el mismo status, el mismo mensaje y sin
 *     datos del usuario. Si una trae `user` y la otra no, se sigue viendo.
 *  2. **Ninguna de las dos autentica.** Antes este endpoint ponía cookie de sesión
 *     al registrarse, y si el caso duplicado no la pone, basta una llamada a
 *     `/api/auth/me` para volver a distinguir los dos casos. Por eso el registro ya
 *     no deja conectado: hay que iniciar sesión, y el login sí está limitado a 5
 *     intentos por ventana (`AUTH_RATE_LIMIT_MAX_REQUESTS`), que es lo que hace
 *     que el método de descubrimiento sea adivinar la contraseña, no leer un
 *     endpoint.
 *
 * Cuando el correo ya existe se avisa a quien tiene la cuenta por correo, para que
 * el cambio no sea un muro seco y para que pueda recuperar la clave si se le olvidó
 * que ya estaba registrado.
 */
export const register = asyncHandler(async (req, res, next) => {
  const { nombre, apellido, email, password, telefono, aceptoTerminos, aceptoPrivacidad } = req.body;

  // Idéntico en los dos casos, a propósito. Ver la nota de arriba.
  const MENSAJE = 'Revisa tu correo para confirmar la cuenta antes de iniciar sesión. Si ya tenías cuenta, usa tu contraseña habitual o recupera el acceso.';

  const existingUser = await User.findOne({ email });
  if (existingUser) {
    await bcrypt.compare(password, await dummyPasswordHash);
    try {
      await sendDuplicateRegistrationEmail({
        to: existingUser.email,
        nombre: existingUser.nombre,
      });
    } catch {
      // Que falle el aviso NO puede cambiar la respuesta: si el aviso falla solo
      // unas veces, ese fallo es la señal que permite enumerar. Se registra y ya.
      console.error('No se pudo avisar del intento de registro duplicado');
    }
    return res.status(201).json({ success: true, message: MENSAJE });
  }

  // Crea usuario (password se hashea en pre-save middleware del modelo)
  let usuarioCreado = null;
  try {
    usuarioCreado = await User.create({
      nombre,
      apellido,
      email,
      password,
      telefono,
      aceptoTerminos,
      aceptoPrivacidad,
      fechaAceptacionTerminos: new Date(),
      fechaAceptacionPrivacidad: new Date(),
    });
  } catch (error) {
    // Dos registros concurrentes del mismo correo conservan la respuesta neutra.
    if (error.code !== 11000) throw error;
  }

  // En Vercel la función puede suspenderse al terminar la respuesta.
  if (usuarioCreado) await enviarVerificacion(usuarioCreado);

  // Sin cookie a propósito: es la condición 2 de la nota de arriba. La contraseña
  // con la que se acaba de registrarse es la única forma de distinguir el caso
  // real, y eso ya lo protege el límite de intentos del login.
  res.status(201).json({ success: true, message: MENSAJE });
});

/**
 * GET /api/auth/verify-email?token=...
 * Confirma el correo con un token aleatorio de un solo uso, válido 24h.
 * Público; no revela cuentas. La respuesta es clara para la página de retorno.
 */
export const verifyEmail = asyncHandler(async (req, res) => {
  const enlaceInvalido = () => new AppError('El enlace no es válido o ha vencido. Solicita otro desde la pantalla de inicio de sesión.', 400, ErrorCodes.INVALID_VERIFICATION_LINK);
  const token = req.query.token;
  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/i.test(token)) throw enlaceInvalido();
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  // El filtro y el consumo son atómicos: ni reenvíos ni aperturas concurrentes reutilizan el enlace.
  const user = await User.findOneAndUpdate({
    emailVerificationToken: tokenHash,
    emailVerificationExpires: { $gt: new Date() },
    activo: true,
    emailVerificado: { $ne: true },
  }, {
    $set: { emailVerificado: true },
    $unset: { emailVerificationToken: 1, emailVerificationExpires: 1 },
  });
  if (!user) throw enlaceInvalido();
  try {
    await sendWelcomeEmail({ to: user.email, nombre: user.nombre });
  } catch {
    console.error('No se pudo enviar el correo de bienvenida');
  }

  return res.status(200).json({ success: true, message: 'Tu correo quedó confirmado.' });
});

export const reenviarVerificacion = asyncHandler(async (req, res) => {
  // Permite recuperar el enlace sin abrir una sesión ni revelar cuentas a terceros.
  let user = req.user;
  if (req.body.email || req.body.password || !user) {
    const { email, password } = req.body;
    if (!email || !password) throw new AppError('Escribe tu correo y contraseña para solicitar otro enlace.', 401, ErrorCodes.UNAUTHENTICATED);
    user = await User.findOne({ email }).select('+password');
    const coincide = await bcrypt.compare(password, user?.password || await dummyPasswordHash);
    if (!user || !user.activo || !coincide) throw new AppError('Credenciales inválidas', 401, ErrorCodes.INVALID_CREDENTIALS);
  }
  if (!user.email) throw new AppError('La cuenta no tiene un correo asociado.', 400, ErrorCodes.VALIDATION_ERROR);
  if (user.emailVerificado) return res.json({ success: true, emailVerificado: true, message: 'Tu correo ya está confirmado.' });

  const ahora = new Date();
  const turno = await User.updateOne({
    _id: user._id, email: user.email, activo: true, emailVerificado: { $ne: true },
    $or: [{ verificacionSolicitadaEn: null }, { verificacionSolicitadaEn: { $lte: new Date(ahora.getTime() - 60_000) } }],
  }, { $set: { verificacionSolicitadaEn: ahora } });
  if (!turno.modifiedCount) {
    throw new AppError('Espera un minuto antes de solicitar otro enlace.', 429, ErrorCodes.RATE_LIMIT_EXCEEDED);
  }
  if (!await enviarVerificacion(user)) {
    throw new AppError('No pudimos enviar el correo. Tu cuenta está guardada. Intenta de nuevo en un minuto.', 503, ErrorCodes.EMAIL_UNAVAILABLE);
  }
  return res.json({ success: true, message: 'Enlace enviado. Revisa tu bandeja de entrada y la carpeta de spam.' });
});

/**
 * POST /api/auth/login
 * Verifica credenciales, setea cookie JWT
 * Body validado por schemas.login
 */
export const login = asyncHandler(async (req, res, next) => {
  const { email, password, rememberMe } = req.body;

  // Usar findOne con select('+password') para incluir el campo password
  // que tiene select: false en el schema
  const user = await User.findOne({ email: email.toLowerCase() }).select('+password');

  const isMatch = await bcrypt.compare(password, user?.password || await dummyPasswordHash);
  if (!user || !user.activo || !isMatch) {
    return next(new AppError('Credenciales inválidas', 401, ErrorCodes.INVALID_CREDENTIALS));
  }

  await sendTokenResponse(user, 200, res, 'Inicio de sesión exitoso', rememberMe === true);
});

/**
 * POST /api/auth/firebase
 * Firebase verifica Google; nuestra API verifica el ID token,
 * enlaza/crea usuario en MongoDB y emite la misma cookie de sesión propia.
 */
export const firebaseLogin = asyncHandler(async (req, res) => {
  const { idToken, aceptoTerminos, aceptoPrivacidad } = req.body;
  const decoded = await verifyFirebaseIdToken(idToken);
  const provider = decoded.firebase?.sign_in_provider;
  const email = provider === 'google.com' && decoded.email_verified === true && typeof decoded.email === 'string' ? decoded.email.toLowerCase().trim() : undefined;
  if (provider !== 'google.com') throw new AppError('Proveedor Firebase no permitido', 403, ErrorCodes.FIREBASE_PROVIDER_NOT_ALLOWED);
  if (!email) throw new AppError('Google debe confirmar tu correo.', 403, ErrorCodes.FIREBASE_TOKEN_INVALID);

  // Google ya confirmó el correo: se puede vincular a una cuenta local del
  // mismo email aunque esa cuenta aún no hubiera verificado su dirección.
  const identidad = { email };
  const cuentaVinculable = { ...identidad, firebaseUid: null, role: 'user', activo: true };
  let user = await User.findOne({ firebaseUid: decoded.uid }) || await User.findOne(cuentaVinculable);
  // Si la cuenta local aún no había confirmado el correo, su contraseña pudo
  // crearse sin demostrar propiedad. Al vincularla con Google se invalida esa
  // contraseña y las sesiones previas; el acceso queda por el proveedor.
  const vincularSinVerificar = Boolean(email && user && !user.firebaseUid && user.emailVerificado !== true);

  if (!user) {
    if (!aceptoTerminos || !aceptoPrivacidad) {
      throw new AppError('Acepta los términos y la privacidad para crear la cuenta', 403, ErrorCodes.FIREBASE_ACCOUNT_REQUIRED);
    }

    const displayName = typeof decoded.name === 'string' ? decoded.name.trim() : '';
    const [nombre = 'Cliente', ...resto] = displayName.split(/\s+/).filter(Boolean);
    const crear = {
      nombre: (nombre || 'Cliente').slice(0, 50),
      apellido: resto.join(' ').slice(0, 50),
      firebaseUid: decoded.uid,
      authProviders: [provider],
      aceptoTerminos: true,
      aceptoPrivacidad: true,
      fechaAceptacionTerminos: new Date(),
      fechaAceptacionPrivacidad: new Date(),
      emailVerificado: provider === 'google.com' && decoded.email_verified === true,
    };
    if (email) crear.email = email;

    try {
      user = await User.create(crear);
    } catch (error) {
      if (error.code !== 11000) throw error;
      user = await User.findOne({ firebaseUid: decoded.uid });
      if (!user) throw new AppError('Accede con tu método habitual y confirma tu correo desde Mi perfil.', 409, ErrorCodes.FIREBASE_ACCOUNT_REQUIRED);
    }
  }

  const actualizar = {
    firebaseUid: decoded.uid,
  };

  if (email && provider === 'google.com' && decoded.email_verified === true) {
    actualizar.email = email;
    actualizar.emailVerificado = true;
  }


  const operacion = { $set: actualizar, $addToSet: { authProviders: provider } };
  if (vincularSinVerificar) {
    operacion.$unset = { password: 1, resetPasswordToken: 1, resetPasswordExpires: 1 };
    operacion.$inc = { tokenVersion: 1 };
  }
  const actualizado = await User.findOneAndUpdate({
    _id: user._id, activo: true, $or: [{ firebaseUid: decoded.uid }, cuentaVinculable],
  }, operacion, { new: true });
  if (!actualizado) {
    throw new AppError('Usuario no encontrado o inactivo', 401, ErrorCodes.USER_NOT_FOUND);
  }

  await sendTokenResponse(actualizado, 200, res, 'Inicio de sesión correcto', false);
});

/**
 * POST /api/auth/logout
 * Limpia cookie JWT (maxAge: 0 = expira inmediatamente)
 * No requiere body
 */
export const logout = asyncHandler(async (req, res) => {
  if (req.user) {
    await User.findByIdAndUpdate(req.userId, { $inc: { tokenVersion: 1 } });
  }

  const cookieOptions = {
    httpOnly: true,
    secure: COOKIE_SECURE,
    sameSite: COOKIE_SAME_SITE,
    maxAge: 0,           // Expira ya
    path: '/',
  };

  res.cookie(JWT_COOKIE_NAME, 'loggedout', cookieOptions);

  res.status(200).json({
    success: true,
    message: 'Sesión cerrada correctamente',
  });
});

/**
 * GET /api/auth/me
 * Obtiene usuario actual desde token (middleware authenticate ya puso req.userId)
 * Protegido: requiere autenticación
 */
export const getCsrfToken = (req, res) => {
  res.status(200).json({ success: true, csrfToken: req.csrfToken });
};

export const getMe = asyncHandler(async (req, res) => {
  const user = await User.findById(req.userId);
  res.status(200).json({
    success: true,
    user: {
      id: user._id,
      nombre: user.nombre,
      apellido: user.apellido,
      nombreCompleto: user.nombreCompleto,
      email: user.email,
      ...estadoCorreo(user),
      telefono: user.telefono,
      role: user.role,
      direcciones: user.direcciones,
      createdAt: user.createdAt,
    },
  });
});

/**
 * PATCH /api/auth/profile
 * Actualiza nombre, apellido, telefono del usuario logueado
 * Body validado por schemas.updateProfile
 */
export const updateProfile = asyncHandler(async (req, res, next) => {
  const { nombre, apellido, telefono } = req.body;

  // new: true = devuelve doc actualizado
  // runValidators: true = valida con schema Mongoose
  const user = await User.findByIdAndUpdate(
    req.userId,
    { nombre, apellido, telefono },
    { new: true, runValidators: true }
  );

  res.status(200).json({
    success: true,
    message: 'Perfil actualizado correctamente',
    user: {
      id: user._id,
      nombre: user.nombre,
      apellido: user.apellido,
      nombreCompleto: user.nombreCompleto,
      email: user.email,
      ...estadoCorreo(user),
      telefono: user.telefono,
      role: user.role,
      direcciones: user.direcciones,
    },
  });
});

/**
 * PATCH /api/auth/password
 * Cambia contraseña verificando la actual
 * Body validado por schemas.changePassword (incluye refine: new !== current)
 */
export const changePassword = asyncHandler(async (req, res, next) => {
  const { currentPassword, newPassword } = req.body;

  // Busca user CON password para comparar
  const user = await User.findById(req.userId).select('+password');
  const isMatch = await user.compararPassword(currentPassword);
  if (!isMatch) {
    return next(new AppError('Contraseña actual incorrecta', 400, ErrorCodes.WRONG_PASSWORD));
  }

  // Asigna nueva password (se hashea en pre-save)
  user.password = newPassword;
  user.resetPasswordToken = undefined;
  user.resetPasswordExpires = undefined;
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  await user.save();

  await sendTokenResponse(user, 200, res, 'Contraseña actualizada correctamente');
});

/**
 * POST /api/auth/addresses
 * Agrega dirección al array del usuario
 * Lógica: solo una principal a la vez
 * Body validado por schemas.addAddress
 */
export const addAddress = asyncHandler(async (req, res, next) => {
  const user = await User.findById(req.userId);

  // Si nueva es principal, desmarca las demás
  if (req.body.esPrincipal) {
    user.direcciones.forEach(d => d.esPrincipal = false);
  } else if (user.direcciones.length === 0) {
    // Si es la primera, automáticamente principal
    req.body.esPrincipal = true;
  }

  user.direcciones.push(req.body);
  await user.save();

  res.status(201).json({
    success: true,
    message: 'Dirección agregada correctamente',
    direcciones: user.direcciones,
  });
});

/**
 * PATCH /api/auth/addresses/:addressId
 * Actualiza dirección existente por _id
 * Body validado por schemas.updateAddress
 */
export const updateAddress = asyncHandler(async (req, res, next) => {
  const user = await User.findById(req.userId);
  
  // Busca índice por _id del subdocumento
  const addressIndex = user.direcciones.findIndex(d => d._id.toString() === req.params.addressId);

  if (addressIndex === -1) {
    return next(new AppError('Dirección no encontrada', 404, ErrorCodes.ADDRESS_NOT_FOUND));
  }

  // Si se marca principal, desmarca las demás
  if (req.body.esPrincipal) {
    user.direcciones.forEach(d => d.esPrincipal = false);
  }

  // Merge: mantiene campos no enviados, actualiza los enviados
  user.direcciones[addressIndex] = { ...user.direcciones[addressIndex].toObject(), ...req.body };
  await user.save();

  res.status(200).json({
    success: true,
    message: 'Dirección actualizada correctamente',
    direcciones: user.direcciones,
  });
});

/**
 * DELETE /api/auth/addresses/:addressId
 * Elimina dirección por _id
 * Si era principal y quedan otras, la primera pasa a ser principal
 */
export const deleteAddress = asyncHandler(async (req, res, next) => {
  const user = await User.findById(req.userId);
  const addressIndex = user.direcciones.findIndex(d => d._id.toString() === req.params.addressId);

  if (addressIndex === -1) {
    return next(new AppError('Dirección no encontrada', 404, ErrorCodes.ADDRESS_NOT_FOUND));
  }

  const wasPrincipal = user.direcciones[addressIndex].esPrincipal;
  user.direcciones.splice(addressIndex, 1);

  // Reasignar principal si se borró la principal
  if (wasPrincipal && user.direcciones.length > 0) {
    user.direcciones[0].esPrincipal = true;
  }

  await user.save();

  res.status(200).json({
    success: true,
    message: 'Dirección eliminada correctamente',
    direcciones: user.direcciones,
  });
});

/**
 * POST /api/auth/forgot-password
 * Solicita restablecimiento de contraseña
 * Body validado por schemas.forgotPassword: { email }
 * Por seguridad, SIEMPRE responde éxito aunque el email no exista (evita user enumeration)
 */
export const forgotPassword = asyncHandler(async (req, res) => {
  if (!EMAIL_ENABLED) throw new AppError('La recuperación por correo no está habilitada en esta presentación. Contacta con By Jers para recibir ayuda.', 503, ErrorCodes.EMAIL_UNAVAILABLE);
  const { email } = req.body;
  const user = await User.findOne({ email: email.toLowerCase(), activo: true });

  if (user) {
    const resetToken = crypto.randomBytes(32).toString('hex');
    const hashedToken = crypto.createHash('sha256').update(resetToken).digest('hex');

    user.resetPasswordToken = hashedToken;
    user.resetPasswordExpires = Date.now() + 60 * 60 * 1000;
    await user.save({ validateBeforeSave: false });

    // La URL que viaja en el correo tiene que existir en la tienda que se
    // publica. La SPA de Angular sirve las rutas desde el router, asi que el
    // enlace apunta a `/reset-password` (ruta del router) y NO a la pagina
    // estatica `/reset-password.html`, que ya no se sirve: ese enlace llevaba a
    // la pagina 404 y dejaba al cliente sin poder recuperar su clave.
    const resetUrl = `${FRONTEND_URL.replace(/\/$/, '')}/reset-password?token=${encodeURIComponent(resetToken)}`;
    try {
      await sendPasswordResetEmail({ to: user.email, resetUrl });
    } catch {
      console.error('No se pudo enviar el correo de recuperación');
    }
  }

  res.status(200).json({
    success: true,
    message: 'Si el email existe en nuestra base de datos, recibirás instrucciones para restablecer tu contraseña.',
  });
});

/**
 * POST /api/auth/reset-password
 * Restablece contraseña con token
 * Body validado por schemas.resetPassword: { token, password, confirmPassword }
 */
export const resetPassword = asyncHandler(async (req, res, next) => {
  const { token, password, confirmPassword } = req.body;

  if (password !== confirmPassword) {
    return next(new AppError('Las contraseñas no coinciden', 400, ErrorCodes.PASSWORDS_MISMATCH));
  }

  // Hashear token recibido para comparar con el guardado
  const hashedToken = crypto.createHash('sha256').update(token).digest('hex');

  // Buscar usuario con token válido y no expirado
  const user = await User.findOneAndUpdate(
    {
      resetPasswordToken: hashedToken,
      resetPasswordExpires: { $gt: Date.now() },
      activo: true,
    },
    { $unset: { resetPasswordToken: 1, resetPasswordExpires: 1 } },
    { new: true, runValidators: true },
  );

  if (!user) {
    return next(new AppError('Token inválido o expirado', 400, ErrorCodes.INVALID_RESET_TOKEN));
  }

  // Actualizar password y limpiar token
  user.password = password;
  user.resetPasswordToken = undefined;
  user.resetPasswordExpires = undefined;
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  await user.save();

  if (user.emailVerificado !== true) {
    return res.json({ success: true, verificationRequired: true, message: 'Contraseña actualizada. Confirma tu correo antes de iniciar sesión.' });
  }
  await sendTokenResponse(user, 200, res, 'Contraseña restablecida correctamente. ¡Bienvenida de vuelta!');
});
