import nodemailer from 'nodemailer';
import {
  SMTP_HOST,
  SMTP_PORT,
  SMTP_SECURE,
  SMTP_USER,
  SMTP_PASS,
  RESEND_API_KEY,
  EMAIL_FROM,
  EMAIL_STORE_TO,
  NODE_ENV,
  FRONTEND_URL,
  EMAIL_ENABLED,
} from '../config/env.js';

const escapeHtml = value => String(value ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');
const normalizeHeader = value => String(value ?? '').replace(/[\r\n]/g, ' ').trim();

/**
 * Línea de IVA para los correos, en texto plano y en HTML.
 *
 * Devuelve arrays vacíos cuando el pedido no lleva impuestos (por ejemplo, una
 * tasa a 0%), para que quien lo llama pueda hacer `...iva.texto` sin conditionally
 * ensuciar las dos plantillas. La tasa se congela en el pedido (`tasaImpuestosBp`),
 * así que el correo de un pedido antiguo sigue mostrando lo que se cobró entonces
 * aunque la tarifa global haya cambiado.
 */
/**
 * Formatea un importe entero como COP para los correos. Reutiliza el mismo
 * criterio que el resto del sistema (pesos sin centavos, ver services/money.js)
 * en vez de depender de la configuración regional del servidor.
 */
const montoCorreo = valor => `$${Number(valor || 0).toLocaleString('es-CO')}`;

const lineaDescuento = (descuento, premio) => {
  if (!(descuento > 0)) return { texto: [], html: [] };
  const etiqueta = premio?.name ? `Descuento (${premio.name})` : 'Descuento';
  return {
    texto: [`${etiqueta}: −${montoCorreo(descuento)}`],
    html: [`<strong>${escapeHtml(etiqueta)}:</strong> −${montoCorreo(descuento)}<br>`],
  };
};

const lineaImpuestos = (impuestos, tasaBp) => {
  const monto = Number(impuestos) || 0;
  if (monto === 0) return { texto: [], html: [] };
  const tasa = Number.isFinite(Number(tasaBp)) ? Number(tasaBp) / 100 : null;
  const etiqueta = tasa === null ? 'IVA' : `IVA (${tasa.toFixed(tasa % 1 === 0 ? 0 : 2)}%)`;
  return {
    texto: [`${etiqueta}: ${montoCorreo(monto)}`],
    html: [`<strong>${escapeHtml(etiqueta)}:</strong> ${montoCorreo(monto)}<br>`],
  };
};

let transporter;

const getTransporter = () => {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: SMTP_HOST,
      port: SMTP_PORT,
      secure: SMTP_SECURE,
      requireTLS: NODE_ENV === 'production',
      connectionTimeout: 5000,
      greetingTimeout: 5000,
      socketTimeout: 10000,
      auth: SMTP_USER && SMTP_PASS ? { user: SMTP_USER, pass: SMTP_PASS } : undefined,
    });
  }
  return transporter;
};

export const sendEmail = async ({ to, subject, text, html }) => {
  if (!EMAIL_ENABLED) return { sent: false };
  const message = { from: EMAIL_FROM, to, subject, text, html };
  if (RESEND_API_KEY) {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(message),
      signal: AbortSignal.timeout(8000),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.id) {
      const error = new Error(data.message || 'Resend no aceptó el correo');
      error.code = `RESEND_HTTP_${response.status}`;
      error.statusCode = response.status;
      throw error;
    }
  } else {
    if (!SMTP_HOST) return { sent: false };
    const result = await getTransporter().sendMail(message);
    if (!result.accepted?.length || result.rejected?.length) {
      const error = new Error('El servidor de correo no aceptó al destinatario');
      error.code = 'SMTP_RECIPIENT_REJECTED';
      throw error;
    }
  }
  return { sent: true };
};

export const sendPasswordResetEmail = ({ to, resetUrl }) => sendEmail({
  to,
  subject: 'Restablece tu contraseña de By Jers',
  text: `Restablece tu contraseña usando este enlace: ${resetUrl}`,
  html: `<p>Restablece tu contraseña usando este enlace:</p><p><a href="${escapeHtml(resetUrl)}">Restablecer contraseña</a></p>`,
});

/**
 * Avisa a quien YA tiene cuenta de que alguien intentó registrarse con su correo.
 *
 * Es la otra mitad del arreglo de B-02: el endpoint de registro deja de responder
 * distinto según el email exista o no, y para que eso no sea un muro seco, quien
 * tiene la cuenta se entera. Así el titular además puede recuperar la contraseña
 * si de verdad fue un intento suyo del que se olvidó.
 *
 * NO se manda el enlace de restablecimiento: enviarlo convertiría este correo en
 * una vía para tomar cuentas ajenas, ya que cualquiera que sepa el email
 * podría pedirlo. Va el enlace del login, que no da acceso a nada.
 */
export const sendDuplicateRegistrationEmail = ({ to, nombre }) => sendEmail({
  to,
  subject: 'Alguien intentó registrarse con tu correo de By Jers',
  text: [
    `Hola ${nombre},`,
    '',
    'Alguien intentó crear una cuenta en By Jers con este correo, que ya está registrado.',
    'La cuenta no se ha modificado ni se ha creado ninguna nueva.',
    '',
    'Si eras tú y se te olvidó que tenías cuenta, entra con tu contraseña; si no la',
    'recuerdas, puedes restablecerla desde la página de iniciar sesión.',
    `Volver a By Jers: ${FRONTEND_URL}`,
  ].join('\n'),
  html: `
    <p>Hola ${escapeHtml(nombre)},</p>
    <p>Alguien intentó crear una cuenta en <strong>By Jers</strong> con este correo, que ya está registrado.
       La cuenta no se ha modificado ni se ha creado ninguna nueva.</p>
    <p>Si eras tú y se te olvidó que tenías cuenta, entra con tu contraseña; si no la recuerdas,
       puedes restablecerla desde la página de iniciar sesión.</p>
    <p><a href="${escapeHtml(FRONTEND_URL)}">Volver a By Jers</a></p>
  `,
});

export const sendContactEmail = ({ nombre, email, telefono, mensaje }) => sendEmail({
  to: EMAIL_STORE_TO,
  subject: `Nuevo mensaje de contacto de ${normalizeHeader(nombre)}`,
  text: `Nombre: ${nombre}\nEmail: ${email}\nTeléfono: ${telefono}\nMensaje: ${mensaje}`,
  html: `<p><strong>Nombre:</strong> ${escapeHtml(nombre)}</p><p><strong>Email:</strong> ${escapeHtml(email)}</p><p><strong>Teléfono:</strong> ${escapeHtml(telefono)}</p><p>${escapeHtml(mensaje)}</p>`,
});

/** Lineas de un item de pedido, en texto plano y en HTML. */
const detalleItems = items => (items || [])
  .map(item => ({ texto: `• ${item.nombre} x${item.cantidad} - ${montoCorreo(item.subtotal)}`, html: `<li>${escapeHtml(item.nombre)} x${item.cantidad} — ${montoCorreo(item.subtotal)}</li>` }));

/**
 * Confirmación de pedido para el cliente.
 *
 * POR QUÉ EXISTE
 * --------------
 * El cobro se cierra por WhatsApp: `createOrder` descuenta el stock, crea el
 * pedido y devuelve una URL de wa.me para que el cliente confirme. Si cierra esa
 * pestaña antes de enviar el mensaje, el pedido queda en estado `pendiente`,
 * con el stock ya descontado, y NADIE se enteraba: no habia ningun aviso a
 * ninguna de las dos partes. Este correo cierra ese hueco, y el aviso al
 * administrador (abajo) es la otra mitad.
 *
 * Los importes se reciben ya calculados y redondeados desde el pedido; no se
 * vuelve a multiplicar nada aqui, para que el correo coincida exactamente con
 * lo que se guardo en la base de datos.
 *
 * @returns {{subject: string, text: string, html: string}} Plantilla pura, sin
 *   dependencias de red: se puede verificar en tests sin SMTP configurado.
 */
export const construirCorreoConfirmacionPedido = ({ nombre, numeroOrden, items, subtotal, descuento, premio, costoEnvio, impuestos, tasaImpuestosBp, total, direccionEnvio, notas }) => {
  const lineas = detalleItems(items);
  const envio = Number(costoEnvio) === 0 ? 'Gratis' : montoCorreo(costoEnvio);
  const iva = lineaImpuestos(impuestos, tasaImpuestosBp);
  const rebaja = lineaDescuento(descuento, premio);
  const ciudad = [direccionEnvio?.ciudad, direccionEnvio?.departamento].filter(Boolean).join(', ');
  const envioLineas = [
    direccionEnvio?.nombreCompleto || '',
    direccionEnvio?.direccion || '',
    ciudad,
    direccionEnvio?.telefono ? `Tel: ${direccionEnvio.telefono}` : '',
  ].filter(Boolean);

  const text = [
    `Hola ${nombre},`,
    '',
    'Recibimos tu pedido. Te confirmamos los detalles:',
    '',
    ...lineas.map(l => l.texto),
    '',
    `Subtotal: ${montoCorreo(subtotal)}`,
    ...rebaja.texto,
    `Envío: ${envio}`,
    ...iva.texto,
    `Total: ${montoCorreo(total)}`,
    '',
    'Datos de envío:',
    ...envioLineas,
    ...(notas ? ['', `Notas: ${notas}`] : []),
    '',
    `Pedido: ${numeroOrden}`,
    '',
    'Te contactaremos para confirmar el pago y el envío.',
  ].join('\n');

  const html = [
    `<p>Hola ${escapeHtml(nombre)},</p>`,
    '<p>Recibimos tu pedido. Te confirmamos los detalles:</p>',
    `<ul>${lineas.map(l => l.html).join('')}</ul>`,
    `<p><strong>Subtotal:</strong> ${montoCorreo(subtotal)}<br>`,
    ...rebaja.html,
    `<strong>Envío:</strong> ${escapeHtml(envio)}<br>`,
    ...iva.html,
    `<strong>Total:</strong> ${montoCorreo(total)}</p>`,
    '<p><strong>Datos de envío:</strong><br>',
    envioLineas.map(l => escapeHtml(l)).join('<br>'),
    '</p>',
    ...(notas ? [`<p><strong>Notas:</strong> ${escapeHtml(notas)}</p>`] : []),
    `<p><strong>Pedido:</strong> ${escapeHtml(numeroOrden)}</p>`,
    '<p>Te contactaremos para confirmar el pago y el envío.</p>',
  ].join('');

  return { subject: `Pedido ${numeroOrden} recibido | By Jers`, text, html };
};

/**
 * Aviso interno de pedido nuevo, dirigido a la casilla del negocio (EMAIL_STORE_TO,
 * igual que el aviso de contacto).
 *
 * Complementa al correo al cliente: si el cliente abandona el chat de WhatsApp,
 * quien tiene que enterarse del pedido es la tienda, no él. Sin esto, la única
 * señal de una venta era que alguien mirara el panel de administración.
 */
export const construirAvisoPedidoNuevo = ({ numeroOrden, cliente, nombre, email, telefono, items, subtotal, descuento, premio, costoEnvio, impuestos, tasaImpuestosBp, total, direccionEnvio, notas }) => {
  const lineas = detalleItems(items);
  const envio = Number(costoEnvio) === 0 ? 'Gratis' : montoCorreo(costoEnvio);
  const iva = lineaImpuestos(impuestos, tasaImpuestosBp);
  const rebaja = lineaDescuento(descuento, premio);
  const nombreCliente = cliente || nombre || '';
  const ciudad = [direccionEnvio?.ciudad, direccionEnvio?.departamento].filter(Boolean).join(', ');

  const text = [
    `Nuevo pedido: ${numeroOrden}`,
    '',
    `Cliente: ${nombreCliente}`,
    `Email: ${email || ''}`,
    `Teléfono: ${telefono || ''}`,
    '',
    ...lineas.map(l => l.texto),
    '',
    `Subtotal: ${montoCorreo(subtotal)}`,
    ...rebaja.texto,
    `Envío: ${envio}`,
    ...iva.texto,
    `Total: ${montoCorreo(total)}`,
    '',
    'Enviar a:',
    [direccionEnvio?.nombreCompleto, direccionEnvio?.direccion, ciudad].filter(Boolean).join('\n'),
    ...(notas ? ['', `Notas: ${notas}`] : []),
  ].join('\n');

  const html = [
    `<p><strong>Nuevo pedido: ${escapeHtml(numeroOrden)}</strong></p>`,
    `<p><strong>Cliente:</strong> ${escapeHtml(nombreCliente)}<br>`,
    `<strong>Email:</strong> ${escapeHtml(email || '')}<br>`,
    `<strong>Teléfono:</strong> ${escapeHtml(telefono || '')}</p>`,
    `<ul>${lineas.map(l => l.html).join('')}</ul>`,
    `<p><strong>Subtotal:</strong> ${montoCorreo(subtotal)}<br>`,
    ...rebaja.html,
    `<strong>Envío:</strong> ${escapeHtml(envio)}<br>`,
    ...iva.html,
    `<strong>Total:</strong> ${montoCorreo(total)}</p>`,
    '<p><strong>Enviar a:</strong><br>',
    [direccionEnvio?.nombreCompleto, direccionEnvio?.direccion, ciudad].filter(Boolean).map(l => escapeHtml(l)).join('<br>'),
    '</p>',
    ...(notas ? [`<p><strong>Notas:</strong> ${escapeHtml(notas)}</p>`] : []),
  ].join('');

  return { subject: `Nuevo pedido ${numeroOrden} — ${montoCorreo(total)}`, text, html };
};

export const sendOrderConfirmationEmail = datos => {
  const plantilla = construirCorreoConfirmacionPedido(datos);
  return sendEmail({ ...plantilla, to: datos.to });
};

export const sendNewOrderNotificationEmail = datos => {
  const plantilla = construirAvisoPedidoNuevo(datos);
  return sendEmail({ ...plantilla, to: EMAIL_STORE_TO });
};


/**
 * Correo de verificación de cuenta: el destinatario confirma su correo con un
 * botón que abre la app. `verifyUrl` ya lleva el token aleatorio de un solo uso. Tras confirmar,
 * se envía `sendWelcomeEmail`. El texto NO revela nada del estado de la cuenta.
 */
export const construirCorreoVerificacion = ({ nombre, verifyUrl }) => {
  const base = FRONTEND_URL.replace(/\/$/, '');
  const enlace = escapeHtml(verifyUrl);
  return {
    subject: 'Confirma tu correo en By Jers',
    text: [
      `Hola ${nombre},`, '',
      'Tu próximo look empieza aquí. Confirma tu correo para activar tu cuenta de By Jers e iniciar sesión.',
      '', `Confirmar mi correo: ${verifyUrl}`, '',
      '1. Confirma tu correo. 2. Inicia sesión. 3. Descubre tu próximo look.',
      'Este enlace vence en 24 horas y solo puede usarse una vez.',
      'Si no creaste esta cuenta, ignora este mensaje. No compartas este enlace.',
      `¿Necesitas ayuda? ${base}/contacto`,
    ].join('\n'),
    html: `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Confirma tu correo | By Jers</title></head>
<body style="margin:0;padding:0;background-color:#faf4ef;color:#241a1a;font-family:Arial,Helvetica,sans-serif;">
  <div style="display:none;max-height:0;overflow:hidden;mso-hide:all;">Solo falta confirmar tu correo para activar tu cuenta. Tu próximo look te espera.</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#faf4ef;"><tr><td align="center" style="padding:24px 12px;">
    <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="width:100%;max-width:600px;background-color:#ffffff;border:1px solid #e4d6ce;border-radius:20px;overflow:hidden;">
      <tr><td align="center" style="padding:26px 24px;background-color:#fff9f5;border-bottom:1px solid #e4d6ce;">
        <p style="margin:0;color:#7a2e3a;font-family:Georgia,serif;font-size:36px;letter-spacing:3px;">BY JERS</p>
        <p style="margin:8px 0 0;color:#6b5a58;font-size:11px;letter-spacing:2px;">MAQUILLAJE · CUIDADO · TU ESTILO</p>
      </td></tr>
      <tr><td><img src="${escapeHtml(base)}/img/email/maquillaje-byjers.jpg" alt="Look de maquillaje de By Jers: sombras luminosas, delineado y labios rosados" width="600" style="display:block;width:100%;max-width:600px;height:auto;border:0;"></td></tr>
      <tr><td style="padding:32px 28px 16px;">
        <p style="margin:0 0 12px;color:#7a2e3a;font-size:12px;letter-spacing:2px;font-weight:bold;">TE DAMOS LA BIENVENIDA</p>
        <h1 style="margin:0 0 20px;font-family:Georgia,serif;font-size:32px;line-height:1.2;font-weight:normal;">Tu próximo look<br>empieza aquí.</h1>
        <p style="margin:0 0 12px;font-size:16px;line-height:1.6;">Hola, <strong>${escapeHtml(nombre)}</strong>.</p>
        <p style="margin:0 0 24px;color:#6b5a58;font-size:16px;line-height:1.6;">Solo falta un paso: confirma que este correo es tuyo para activar tu cuenta e iniciar sesión en By Jers.</p>
        <table role="presentation" cellspacing="0" cellpadding="0"><tr><td align="center" bgcolor="#7a2e3a" style="border-radius:10px;"><a href="${enlace}" style="display:inline-block;border:16px solid #7a2e3a;border-left-width:24px;border-right-width:24px;border-radius:10px;color:#ffffff;font-size:16px;font-weight:bold;text-decoration:none;">Confirmar mi correo</a></td></tr></table>
        <p style="margin:16px 0 0;color:#6b5a58;font-size:13px;line-height:1.5;">El enlace vence en <strong>24 horas</strong> y solo puede usarse una vez.</p>
      </td></tr>
      <tr><td style="padding:12px 28px 24px;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#faf4ef;border-radius:12px;"><tr><td style="padding:18px;font-size:14px;line-height:1.9;color:#6b5a58;">
          <strong style="color:#7a2e3a;">01</strong> &nbsp; Confirma tu correo<br>
          <strong style="color:#7a2e3a;">02</strong> &nbsp; Inicia sesión en tu cuenta<br>
          <strong style="color:#7a2e3a;">03</strong> &nbsp; Descubre tu próximo look
        </td></tr></table>
        <p style="margin:20px 0 8px;color:#6b5a58;font-size:12px;line-height:1.6;">Si el botón no abre, copia este enlace en tu navegador:</p>
        <p style="margin:0;font-size:12px;line-height:1.6;word-break:break-all;overflow-wrap:anywhere;"><a href="${enlace}" style="color:#7a2e3a;text-decoration:underline;">${enlace}</a></p>
      </td></tr>
      <tr><td style="padding:24px 28px;background-color:#fff9f5;border-top:1px solid #e4d6ce;">
        <p style="margin:0 0 12px;color:#6b5a58;font-size:12px;line-height:1.6;">Si no creaste esta cuenta, puedes ignorar este mensaje. No compartas el enlace de confirmación.</p>
        <a href="${escapeHtml(base)}/contacto" style="color:#7a2e3a;font-size:13px;font-weight:bold;text-decoration:underline;">¿Necesitas ayuda? Contacta con By Jers</a>
      </td></tr>
    </table>
    <p style="margin:20px 0 0;font-size:11px;color:#6b5a58;">BY JERS · Belleza a tu manera</p>
  </td></tr></table>
</body></html>`,
  };
};

export const sendVerificationEmail = datos => sendEmail({ ...construirCorreoVerificacion(datos), to: datos.to });

export const sendWelcomeEmail = ({ to, nombre }) => sendEmail({
  to,
  subject: 'Bienvenido a By Jers',
  text: [
    `Hola ${nombre},`,
    '',
    'Tu cuenta en By Jers ya está creada.',
    'Puedes iniciar sesión, guardar tus direcciones y seguir tus pedidos.',
    '',
    `Accede aquí: ${FRONTEND_URL}`,
  ].join('\n'),
  html: `
    <p>Hola ${escapeHtml(nombre)},</p>
    <p>Tu cuenta en <strong>By Jers</strong> ya está creada.</p>
    <p>Puedes iniciar sesión, guardar tus direcciones y seguir tus pedidos.</p>
    <p><a href="${escapeHtml(FRONTEND_URL)}">Ir a By Jers</a></p>
  `,
});
