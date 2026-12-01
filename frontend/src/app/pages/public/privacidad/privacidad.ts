import { Component } from '@angular/core';

@Component({
    selector: 'app-privacidad',
    template: `
        <section class="editor-page">
            <p class="eyebrow">Privacidad y cookies</p>
            <h1>Política de privacidad y tratamiento de datos</h1>
            <p class="intro">En By Jers tratamos tus datos personales con la finalidad de gestionar tu cuenta, tus pedidos, tus consultas y el cumplimiento de nuestras obligaciones legales.</p>

            <div class="panel">
                <h2 id="privacidad">1. Responsable del tratamiento</h2>
                <p>By Jers es responsable del tratamiento de los datos personales recogidos a través de este sitio. Contacto: <a href="mailto:charmin990530@gmail.com">charmin990530@gmail.com</a> y WhatsApp +57 311 433 35 61.</p>
            </div>

            <div class="panel">
                <h2>2. Datos que recogemos</h2>
                <ul>
                    <li>Datos de cuenta: nombre, apellido, correo electrónico y teléfono opcional.</li>
                    <li>Datos de envío: nombre completo, teléfono, dirección, ciudad, departamento y código postal.</li>
                    <li>Datos de pedido: productos, cantidades, importes, estado y fecha.</li>
                    <li>Datos de contacto: nombre, correo, teléfono opcional y mensaje.</li>
                    <li>Datos técnicos mínimos: cookies de sesión y protección CSRF, e información necesaria para operar el servicio.</li>
                </ul>
            </div>

            <div class="panel">
                <h2>3. Finalidades</h2>
                <ul>
                    <li>Crear y administrar tu cuenta.</li>
                    <li>Procesar pedidos, envíos, cambios y cancelaciones.</li>
                    <li>Responder consultas y solicitudes de datos.</li>
                    <li>Prevenir fraude, abuso y accesos no autorizados.</li>
                    <li>Cumplir obligaciones legales, contables y fiscales.</li>
                </ul>
                <p>No usamos tus datos para publicidad personalizada ni los vendemos a terceros.</p>
            </div>

            <div class="panel">
                <h2>4. Conservación</h2>
                <p>Conservamos los datos mientras tu cuenta esté activa y durante el tiempo necesario para cumplir obligaciones legales o resolver reclamaciones. Puedes solicitar corrección, acceso o revisión desde «Mis datos y solicitudes».</p>
            </div>

            <div class="panel">
                <h2>5. Tus derechos</h2>
                <p>Puedes solicitar acceso, corrección, actualización o revisión del tratamiento de tus datos. También puedes pedir la desactivación de tu cuenta o la revisión de datos asociados. Algunos datos de pedidos deben conservarse por obligaciones legales.</p>
            </div>

            <div class="panel">
                <h2 id="cookies">6. Cookies</h2>
                <p>Usamos únicamente cookies necesarias para iniciar sesión, mantener la sesión y proteger formularios contra CSRF. No usamos cookies de publicidad ni seguimiento. Si bloqueas estas cookies, algunas funciones de la tienda no funcionarán.</p>
            </div>

            <div class="panel">
                <h2 id="terminos">7. Términos y condiciones</h2>
                <p>Al crear una cuenta aceptas usar el servicio de forma lícita, proporcionar información veraz y no intentar acceder a cuentas o datos ajenos. Los precios, disponibilidad y condiciones de envío pueden cambiar. El pedido se confirma por WhatsApp y queda sujeto a disponibilidad de stock.</p>
            </div>

            <div class="panel">
                <h2>8. Seguridad</h2>
                <p>Las contraseñas se almacenan con hash. Las sesiones usan cookies HttpOnly y, en producción, Secure. Las peticiones que modifican datos requieren CSRF y límites de intentos. No compartimos contraseñas ni tokens por correo.</p>
            </div>

            <div class="panel">
                <h2>9. Cambios a esta política</h2>
                <p>Podemos actualizar esta política. La versión vigente será la publicada en esta página.</p>
            </div>
        </section>
    `,
    styles: [`
        .editor-page { max-width: 900px; margin: 0 auto; padding: 2rem 1rem 4rem; }
        .intro { color: var(--muted, #5f5f5f); margin-bottom: 1.5rem; }
        .panel { margin-bottom: 1rem; padding: 1.25rem; border: 1px solid rgba(0,0,0,.08); border-radius: 1rem; }
        ul { padding-left: 1.25rem; }
        h2 { margin-top: 0; }
    `],
})
export class Privacidad {}