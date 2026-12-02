/**
 * userController.js - Controladores de Gestión de Usuarios (Solo Admin)
 * 
 * RUTAS ASOCIADAS (routes/users.js) - TODAS PROTEGIDAS (authenticate + authorize('admin')):
 * GET    /api/users              -> getUsers (listado con búsqueda, paginación)
 * GET    /api/users/:id          -> getUser (detalle)
 * PATCH  /api/users/:id/role     -> updateUserRole (cambiar user/admin)
 * PATCH  /api/users/:id/toggle-active -> toggleUserActive (activar/desactivar)
 * DELETE /api/users/:id          -> deleteUser (soft delete: activa = false)
 * 
 * NOTA: Estos endpoints son SOLO para admins.
 * Usuarios normales gestionan su perfil en /api/auth/profile
 */

import { User } from '../models/index.js';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';
import { ErrorCodes } from '../middleware/apiError.js';
import { withTransaction } from '../services/transaction.js';

/**
 * GET /api/users
 * Lista usuarios con filtros y paginación
 * Query: page, limit, search (nombre/apellido/email), role
 * Excluye password (.select('-password'))
 */
const escapeRegex = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
let adminMutationQueue = Promise.resolve();
const withAdminMutation = async fn => {
  const previous = adminMutationQueue;
  let release;
  adminMutationQueue = new Promise(resolve => { release = resolve; });
  await previous;
  try {
    const { result } = await withTransaction(async ({ session }) => {
      // Compartir una escritura evita el write skew al modificar administradores
      // desde varias instancias serverless sobre un replica set.
      if (session) await User.db.collection('admin_mutation_locks').updateOne(
        { _id: 'roles' }, { $inc: { version: 1 } }, { upsert: true, session },
      );
      return fn(session);
    });
    // La respuesta se envía solo después de confirmar la transacción.
    return typeof result === 'function' ? result() : result;
  } finally {
    release();
  }
};

const activeAdminCount = (excludeId = null, session = null) => User.countDocuments({
  role: 'admin',
  activo: true,
  ...(excludeId ? { _id: { $ne: excludeId } } : {}),
}).session(session);

export const getUsers = asyncHandler(async (req, res) => {
  const { page = 1, limit = 20, search, role, activo } = req.query;
  const skip = (page - 1) * limit;

  const filter = {};
  if (search) {
    // Búsqueda case-insensitive en múltiples campos
    const safeSearch = escapeRegex(search);
    filter.$or = [
      { nombre: { $regex: safeSearch, $options: 'i' } },
      { apellido: { $regex: safeSearch, $options: 'i' } },
      { email: { $regex: safeSearch, $options: 'i' } },
    ];
  }
  if (role) filter.role = role;
  // `validateQuery` reemplaza req.query por la salida de Zod, y
  // `optionalBooleanQuery` convierte el valor a booleano. Comparar contra las
  // cadenas 'true'/'false' no era cierto nunca, asi que `filter.activo` no se
  // asignaba jamas y el endpoint devolvia siempre la lista completa: el admin
  // pedia "ver solo desactivados" y recibia todos. `README.md` documenta `activo`
  // como soportado.
  if (activo !== undefined) filter.activo = activo;

  const [users, total] = await Promise.all([
    User.find(filter)
      .select('nombre apellido email telefono emailVerificado role activo createdAt ultimoAcceso')
      .sort({ createdAt: -1 })       // Más recientes primero
      .skip(skip)
      .limit(limit)
      .lean(),
    User.countDocuments(filter),
  ]);

  res.status(200).json({
    success: true,
    count: users.length,
    total,
    page: Number(page),
    pages: Math.ceil(total / limit),
    users,
  });
});

/**
 * GET /api/users/:id
 * Detalle de usuario (sin password)
 */
export const getUser = asyncHandler(async (req, res, next) => {
  const user = await User.findById(req.params.id).select('nombre apellido email telefono role activo createdAt ultimoAcceso');
  if (!user) {
    throw new AppError('Usuario no encontrado', 404, ErrorCodes.USER_NOT_FOUND);
  }
  res.status(200).json({ success: true, user });
});

/**
 * PATCH /api/users/:id/role
 * Cambia rol: 'user' | 'admin'
 * Valida rol permitido
 */
export const updateUserRole = asyncHandler(async (req, res, next) => withAdminMutation(async session => {
  const { role } = req.body;
  if (!['user', 'admin'].includes(role)) {
    throw new AppError('Rol inválido', 400, ErrorCodes.INVALID_ROLE);
  }

  const user = await User.findById(req.params.id).session(session);
  if (!user) {
    throw new AppError('Usuario no encontrado', 404, ErrorCodes.USER_NOT_FOUND);
  }
  if (user.role === 'admin' && role !== 'admin' && await activeAdminCount(user._id, session) === 0) {
    throw new AppError('Debe existir al menos un administrador activo', 400, ErrorCodes.LAST_ADMIN);
  }
  user.role = role;
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  await user.save({ session });
  const safeUser = {
    id: user._id,
    nombre: user.nombre,
    apellido: user.apellido,
    email: user.email,
    role: user.role,
    activo: user.activo,
  };
  return () => res.status(200).json({ success: true, message: 'Rol actualizado', user: safeUser });
}));

/**
 * PATCH /api/users/:id/toggle-active
 * Alterna estado activo/inactivo (soft delete)
 * Usuario inactivo no puede loguearse
 */
export const toggleUserActive = asyncHandler(async (req, res, next) => withAdminMutation(async session => {
  const user = await User.findById(req.params.id).session(session);
  if (!user) {
    throw new AppError('Usuario no encontrado', 404, ErrorCodes.USER_NOT_FOUND);
  }

  // Alternar es el comportamiento por defecto (cuerpo vacio), pero si el cliente
  // envia `activo` se respeta su valor. El esquema Zod (validation.js, schema
  // `toggleUserActive`) acepta el campo a proposito para eso; antes se validaba y
  // luego se ignoraba, de modo que un cliente que mandara {activo: false} sobre
  // un usuario ya inactivo lo ACTIVABA, al contrario de lo que habia pedido.
  const activar = typeof req.body.activo === 'boolean' ? req.body.activo : !user.activo;

  if (activar === user.activo) {
    // Peticion idempotente: ya estaba en ese estado. No cuenta como cambio.
    return () => res.status(200).json({
      success: true,
      message: `Usuario ya estaba ${activar ? 'activado' : 'desactivado'}`,
      user: { id: user._id, email: user.email, activo: user.activo },
    });
  }

  // Un usuario no puede desactivarse a si mismo, y no puede quedar el sistema
  // sin ningun administrador activo. Se comprueba el valor de destino, no el
  // estado actual, para que las dos guardas sirvan tambien cuando el cliente
  // fija `activo` en vez de alternar.
  if (!activar && user._id.toString() === req.userId.toString()) {
    throw new AppError('No puedes desactivar tu propia cuenta de administrador', 400, ErrorCodes.SELF_DEACTIVATE);
  }
  if (!activar && user.role === 'admin' && user.activo && await activeAdminCount(user._id, session) === 0) {
    throw new AppError('Debe existir al menos un administrador activo', 400, ErrorCodes.LAST_ADMIN);
  }

  user.activo = activar;
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  await user.save({ session });

  return () => res.status(200).json({
    success: true,
    message: `Usuario ${user.activo ? 'activado' : 'desactivado'}`,
    user: { id: user._id, email: user.email, activo: user.activo },
  });
}));

/**
 * DELETE /api/users/:id
 * Desactiva la cuenta (soft delete: `activo = false`), NO borra el documento.
 *
 * El comentario de aquí decía "hard delete", igual que la cabecera del archivo,
 * y el código lleva tiempo haciendo soft delete. La contradicción era peligrosa:
 * un pedido de cambio leido al pie de un "DELETE /hard delete" puede llevar a
 * borrar de verdad el documento de un usuario, y con el sus pedidos, su carrito
 * y sus datos personales, sin reversa posible. La respuesta ya decia
 * "Usuario desactivado", que es lo que de verdad ocurre.
 *
 * ¿Por qué soft delete y no borrado real? Los pedidos guardan `direccionEnvio`
 * como copia y `usuario` como referencia: borrar el usuario deja pedidos
 * huérfanos y rompe la trazabilidad de una venta. Si alguna vez hace falta un
 * borrado real, con derecho de supresion del titular (Ley 1581/2012), tiene que
 * ser un endpoint aparte, con su propia confirmacion y sin colarse por aqui.
 *
 * Protección: el admin no puede desactivarse a sí mismo ni dejar la tienda sin
 * ningún administrador activo.
 */
export const deleteUser = asyncHandler(async (req, res, next) => withAdminMutation(async session => {
  const user = await User.findById(req.params.id).session(session);
  if (!user) {
    throw new AppError('Usuario no encontrado', 404, ErrorCodes.USER_NOT_FOUND);
  }

  if (user._id.toString() === req.userId.toString()) {
    throw new AppError('No puedes eliminarte a ti mismo', 400, ErrorCodes.SELF_DELETE);
  }

  if (user.role === 'admin' && await activeAdminCount(user._id, session) === 0) {
    throw new AppError('Debe existir al menos un administrador activo', 400, ErrorCodes.LAST_ADMIN);
  }

  user.activo = false;
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  await user.save({ session });

  return () => res.status(200).json({ success: true, message: 'Usuario desactivado' });
}));
