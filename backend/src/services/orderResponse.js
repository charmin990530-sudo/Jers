import { WHATSAPP_NUMBER } from '../config/env.js';

const formatMoney = value => `$${Number(value || 0).toLocaleString('es-CO')}`;

const formatItems = items => (Array.isArray(items) ? items : [])
  .map(item => `- ${item.cantidad} x ${item.nombre} (${formatMoney(item.precioUnitario)} c/u) = ${formatMoney(item.subtotal)}`)
  .join('\n');

const formatAddress = address => {
  const addr = address || {};
  return [
    addr.nombreCompleto,
    addr.telefono,
    addr.direccion,
    [addr.ciudad, addr.departamento].filter(Boolean).join(', '),
    addr.codigoPostal ? `Código postal: ${addr.codigoPostal}` : null,
    addr.alias ? `Alias: ${addr.alias}` : null,
  ].filter(Boolean).join('\n');
};

/** La confirmación y sus reintentos conservan el desglose y el acceso al chat. */
export const createdOrderResponse = order => {
  const text = [
    `Hola, quiero confirmar mi pedido ${order.numeroOrden}.`,
    '',
    'Productos solicitados:',
    formatItems(order.items) || '- Sin productos',
    '',
    'Dirección de envío:',
    formatAddress(order.direccionEnvio) || 'Sin dirección',
    '',
    `Subtotal: ${formatMoney(order.subtotal)}`,
    Number(order.descuento) > 0 ? `Descuento: -${formatMoney(order.descuento)}` : null,
    `Envío: ${formatMoney(order.costoEnvio)}`,
    Number(order.impuestos) > 0 ? `IVA: ${formatMoney(order.impuestos)}` : null,
    `Total a pagar: ${formatMoney(order.total)}`,
    order.notas ? `Notas: ${order.notas}` : null,
  ].filter(Boolean).join('\n');

  return {
    id: order._id,
    numeroOrden: order.numeroOrden,
    subtotal: order.subtotal,
    descuento: order.descuento,
    premio: order.premio,
    costoEnvio: order.costoEnvio,
    impuestos: order.impuestos,
    tasaImpuestosBp: order.tasaImpuestosBp,
    total: order.total,
    estado: order.estado,
    whatsappUrl: `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`,
  };
};
