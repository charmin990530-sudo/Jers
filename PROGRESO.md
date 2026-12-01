# Avances By Jers - sesión pausada

Fecha: 2026-11-30

## Completado en esta sesión
- Corregido `emailService.js`: eliminadas declaraciones duplicadas de `sendWelcomeEmail`; ahora hay una sola exportación.
- `authController.js`: registro crea usuario y envía correo de bienvenida fire-and-forget.
- Ruta pública `/privacidad` agregada en `frontend/src/app/routes/public.routes.ts`.
- Aviso de cookies y enlaces de privacidad/términos/cookies agregados en `frontend/src/app/app.html`.
- Señal `cookieNotice` y método `aceptarCookies()` agregados en `frontend/src/app/app.ts`.
- Formulario de cambio de contraseña agregado en `frontend/src/app/pages/private/cuenta/cuenta.ts` y `cuenta.html`.
- Mensaje de WhatsApp ampliado en `backend/src/services/orderResponse.js`: ahora incluye productos, cantidades, precios, dirección de envío, subtotal, descuento, envío, IVA y total.
- Privacidad/cookies: componente `frontend/src/app/pages/public/privacidad/privacidad.ts` con política, cookies, términos y seguridad.
- Efecto 3D al aplicar lápiz de labios en `frontend/src/app/pages/public/estudio/makeup-canvas.ts` (degradado de profundidad, gloss y borde).
- Tests backend actualizados (financial/security-privacy) para el nuevo mensaje de WhatsApp completo.
- Backend: suites completas pasaron (29/29, 390 tests).
- Frontend: typecheck, lint, tests (100/100) y build pasaron.
- Backend lint pasó.
- Frontend/backend redeployed en Vercel (producción) tras commit `48b4232` en `audit/cleanup`.

## Pendiente / siguiente paso
- Configurar SMTP real (app password) para que el correo de bienvenida llegue; sin él, `EMAIL_ENABLED` está en false y el mensaje no se envía.
- Tras agregar SMTP, redeployar backend y re-verificar registro.

## Verificado en producción (2026-11-30)
- Frontend `/privacidad`: 200.
- Backend `/api/products`: 200 (16 productos).
- Admin login + `/api/admin/dashboard`: OK (stats: 3 usuarios, 16 productos, 1 pedido, ingresos 0 por pedido cancelado).

## Accesos
- Frontend: https://byjers-juanda5.vercel.app
- Backend: https://byjers-api.vercel.app
- Admin: https://byjers-juanda5.vercel.app/admin
- Demo admin: admin@example.com / DemoAdmin2026!
- Demo cliente: cliente@example.com / DemoCliente2026!
- WhatsApp: 573114333561
- Correo: charmin990530@gmail.com

## Notas
- Estado backend en background: OK.
- No se han commiteado los cambios de esta sesión (commit `48b4232` ya incluye cambios previos; PROGRESO.md queda sin commitear).
