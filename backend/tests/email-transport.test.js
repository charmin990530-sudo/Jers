import { expect, it, jest, beforeEach } from '@jest/globals';
const sendMail = jest.fn();
const config = await import('../src/config/env.js');
jest.unstable_mockModule('../src/config/env.js', () => ({ ...config, EMAIL_ENABLED: true, RESEND_API_KEY: '', SMTP_HOST: 'smtp.example.test', SMTP_USER: '', SMTP_PASS: '' }));
jest.unstable_mockModule('nodemailer', () => ({ default: { createTransport: () => ({ sendMail }) } }));
const { sendEmail } = await import('../src/services/emailService.js');
beforeEach(() => sendMail.mockReset());
const message = { to: 'qa@example.test', subject: 'Prueba', text: 'Texto ficticio' };
it('solo informa envío si SMTP acepta al destinatario', async () => {
  sendMail.mockResolvedValue({ accepted: [message.to], rejected: [] });
  await expect(sendEmail(message)).resolves.toEqual({ sent: true });
});
it.each([{ accepted: [], rejected: [] }, { accepted: [], rejected: [message.to] }])('informa error si SMTP no acepta el correo', async result => {
  sendMail.mockResolvedValue(result);
  await expect(sendEmail(message)).rejects.toMatchObject({ code: 'SMTP_RECIPIENT_REJECTED' });
});
it('propaga un fallo del proveedor en lugar de anunciar envío', async () => {
  sendMail.mockRejectedValue(new Error('Fallo ficticio'));
  await expect(sendEmail(message)).rejects.toThrow('Fallo ficticio');
});
