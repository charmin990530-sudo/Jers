import { createHmac, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import { JWT_SECRET } from '../config/env.js';
import { AppError, ErrorCodes } from '../middleware/apiError.js';
import SmsChallenge from '../models/SmsChallenge.js';

const diaColombia = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota', year: 'numeric', month: '2-digit', day: '2-digit' });
const firmar = (reto, telefono, codigo) => createHmac('sha256', JWT_SECRET)
  .update(`sms-byjers|${reto}|${telefono}|${codigo}`).digest();
const smsNoDisponible = () => new AppError('El servicio gratuito de SMS no pudo confirmar el envío. Puedes usar el correo para acceder.', 503, ErrorCodes.SMS_UNAVAILABLE);
const codigoInvalido = () => new AppError('El código es incorrecto, se usó o venció.', 400, ErrorCodes.INVALID_SMS_CODE);

export const solicitarSms = async telefono => {
  const ahora = new Date();
  const dia = diaColombia.format(ahora);
  const reto = randomUUID();
  const codigo = String(randomInt(1_000_000)).padStart(6, '0');
  try {
    await SmsChallenge.create({
      _id: dia, reto, firma: firmar(reto, telefono, codigo).toString('hex'),
      vence: new Date(ahora.getTime() + 5 * 60_000), eliminarEn: new Date(ahora.getTime() + 2 * 86_400_000),
    });
  } catch (error) {
    if (error.code !== 11000) throw error;
    throw new AppError('El SMS gratuito de hoy ya se solicitó. Puedes acceder con correo o volver mañana.', 429, ErrorCodes.SMS_DAILY_LIMIT);
  }

  const limpiarReto = () => SmsChallenge.deleteOne({ _id: dia, reto, estado: 'reservado' });
  let respuesta;
  try {
    const envio = await fetch('https://sms.to/api/v4/send', {
      method: 'POST', signal: AbortSignal.timeout(8000),
      headers: {
        'Authorization': `Bearer ${process.env.SMS_TO_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        api_key: process.env.SMS_TO_KEY,
        phone: telefono,
        message: `By Jers: tu código es ${codigo}. Vence en 5 minutos. No lo compartas.`,
        voice: false,
        donor_name: 'By Jers',
      }),
    });
    if (!envio.ok) throw smsNoDisponible();
    respuesta = await envio.json();
  } catch {
    // Un corte después del envío no permite asegurar cuota.
    await limpiarReto();
    throw smsNoDisponible();
  }
  if (respuesta?.success !== true || !respuesta.textId) {
    await limpiarReto();
    throw smsNoDisponible();
  }
  await SmsChallenge.updateOne({ _id: dia, reto }, { $set: { estado: 'enviado' } });
  return reto;
};

export const validarCodigoSms = async (reto, telefono, codigo) => {
  // Cada intento obtiene una posición atómica, incluso entre instancias de Vercel.
  const activo = { reto, estado: 'enviado', vence: { $gt: new Date() } };
  const registro = await SmsChallenge.findOneAndUpdate({ ...activo, intentos: { $gt: 0 } }, { $inc: { intentos: -1 } });
  if (!registro || !timingSafeEqual(Buffer.from(registro.firma, 'hex'), firmar(reto, telefono, codigo))) throw codigoInvalido();
};

export const consumirCodigoSms = async reto => {
  const uso = await SmsChallenge.updateOne({ reto, estado: 'enviado', vence: { $gt: new Date() } }, { $set: { estado: 'usado' }, $unset: { firma: 1 } });
  if (!uso.modifiedCount) throw codigoInvalido();
};
