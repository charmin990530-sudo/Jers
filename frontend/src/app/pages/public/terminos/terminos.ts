import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-terminos',
  imports: [RouterLink],
  template: `
    <section class="editor-page">
      <p class="eyebrow">Legal</p>
      <h1>Términos y condiciones</h1>
      <p class="intro">Estos términos regulan el uso de By Jers, tienda de maquillaje y cuidado capilar. Al crear una cuenta o hacer un pedido aceptas estos términos y la <a routerLink="/privacidad">política de privacidad</a>. La <a routerLink="/reembolsos">política de reembolsos</a> es parte de estos términos.</p>
      <p class="nota">Documento informativo; no es asesoría legal. By Jers recomienda revisión por un profesional según el país y la operación real.</p>

      <div class="panel"><h2>1. Quiénes somos</h2>
        <p>By Jers es una tienda de productos cosméticos de maquillaje y cuidado capilar. Contacto: <a href="mailto:charmin990530@gmail.com">charmin990530@gmail.com</a> y WhatsApp <a href="https://wa.me/573114333561">+57 311 433 35 61</a>.</p></div>

      <div class="panel"><h2>2. Cuenta y verificación</h2>
        <ul>
          <li>Debes tener al menos 18 años o contar con autorización de un adulto responsable.</li>
          <li>Los datos de cuenta deben ser veraces y estar actualizados.</li>
          <li>La cuenta se confirma con un <strong>correo de verificación</strong> enviado a la dirección registrada. La verificación aumenta la seguridad de tu cuenta.</li>
          <li>Eres responsable de mantener tu contraseña en secreto. Puedes restablecerla desde «Recuperar acceso». No pedimos contraseñas ni tokens por correo.</li>
        </ul></div>

      <div class="panel"><h2>3. Productos y disponibilidad</h2>
        <ul>
          <li>Los precios se muestran en COP, con envío e IVA según apliquen, y pueden cambiar sin previo aviso.</li>
          <li>La disponibilidad depende del stock. Un pedido queda sujeto a confirmación y disponibilidad.</li>
          <li>Por seguridad y buen uso, no se venden productos cosméticos para pruebas ni se altera la información de seguridad del producto. Revisa ingredientes, advertencias y uso recomendado.</li>
        </ul></div>

      <div class="panel"><h2>4. Pedidos, pago y entrega</h2>
        <ul>
          <li>El pedido se genera en la web y <strong>se confirma por WhatsApp</strong> con la tienda; no se cobra con pasarela en línea por defecto.</li>
          <li>El pago y su medio se acuerdan con la tienda. No se garantiza un pago en línea si no se informa expresamente.</li>
          <li>El envío, la dirección, los costos y los tiempos se confirman con la tienda. Errores en la dirección pueden afectar la entrega.</li>
          <li>Puedes recibir un <strong>correo de confirmación de pedido</strong> con los productos, dirección y totales; también se te contactará para confirmar pago y envío.</li>
        </ul></div>

      <div class="panel"><h2>5. Reembolsos, devoluciones y cambios</h2>
        <p>Consulta la <a routerLink="/reembolsos">política de reembolsos</a>. La solicitud no se aprueba automáticamente; debe confirmarse con la tienda.</p></div>

      <div class="panel"><h2>6. Uso correcto</h2>
        <ul>
          <li>No uses el sitio para fines ilícitos, fraude, spam, abuso, enumeración de cuentas ni intentar acceder a datos o cuentas ajenas.</li>
          <li>No revender, redistribuir ni usar los productos cosméticos contra su uso indicado.</li>
          <li>Podemos suspender cuentas o pedidos ante abuso, fraude o incumplimiento.</li>
        </ul></div>

      <div class="panel"><h2>7. Contenido, imágenes y propiedad</h2>
        <p>El contenido, marcas, logotipos e imágenes del sitio pertenecen a By Jers o a sus respectivos titulares. No se permite su reproducción sin autorización, salvo uso personal no comercial.</p></div>

      <div class="panel"><h2>8. Garantías y responsabilidad</h2>
        <p>Los productos cosméticos no son medicamentos; revisa ingredientes y contraindicaciones. No se ofrecen garantías que contradigan la ley aplicable. Si hay un reclamo por un producto, contacta a la tienda con el pedido y una descripción. En la medida permitida por ley, By Jers no responde por daños indirectos; nada excluye derechos legales que no puedan renunciarse.</p></div>

      <div class="panel"><h2>9. Privacidad</h2>
        <p>El tratamiento de datos se rige por la <a routerLink="/privacidad">política de privacidad</a>. Solo usamos cookies necesarias y CSRF.</p></div>

      <div class="panel"><h2>10. Cambios</h2>
        <p>Podemos actualizar estos términos; la versión vigente será la publicada en esta página.</p></div>

      <div class="panel"><h2>11. Contacto</h2>
        <p><a href="mailto:charmin990530@gmail.com">charmin990530@gmail.com</a> · WhatsApp <a href="https://wa.me/573114333561">+57 311 433 35 61</a>.</p></div>
    </section>
  `,
  styles: [`
    .editor-page { max-width: 900px; margin: 0 auto; padding: 2rem 1rem 4rem; }
    .intro { color: var(--muted, #5f5f5f); margin-bottom: 1rem; }
    .nota { font-size: .9rem; color: var(--muted, #5f5f5f); border-left: 3px solid var(--accent, #7a2e3a); padding-left: .75rem; margin-bottom: 1.5rem; }
    .panel { margin-bottom: 1rem; padding: 1.25rem; border: 1px solid rgba(0,0,0,.08); border-radius: 1rem; }
    ul { padding-left: 1.25rem; }
    h2 { margin-top: 0; }
  `],
})
export class Terminos {}
