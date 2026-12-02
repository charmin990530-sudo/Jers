import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  _id: String, // Un documento por día de la presentación, en hora de Colombia.
  reto: { type: String, required: true },
  firma: { type: String, required: true },
  estado: { type: String, enum: ['reservado', 'enviado', 'usado'], default: 'reservado' },
  intentos: { type: Number, default: 5 },
  vence: { type: Date, required: true },
  eliminarEn: { type: Date, required: true, expires: 0 },
}, { versionKey: false });

export default mongoose.model('SmsChallenge', schema);
