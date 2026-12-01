import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-reembolsos',
  imports: [RouterLink],
  template: `
    <section class="editor-page">
      <p class="eyebrow">Legal</p>
      <h1>Política de reembolsos, devoluciones y cambios</h1>
      <p class="intro">Queremos que estés conforme con tu pedido de maquillaje o cuidado capilar. Revisa esta política junto con los <a routerLink="/terminos">términos y condiciones</a>.</p>
      <p class="nota">Documento informativo; no es asesoría legal. Si no hay pago en línea, los reembolsos se acuerdan con la tienda y se aplican solo si se pagó. Las reglas finales se confirman con la tienda y la ley aplicable.</p>

      <div class="panel"><h2>1. Pagos</h2>
        <p>El pedido se confirma por WhatsApp y el pago se acuerda con la tienda; no se cobra con pasarela en línea por defecto. <strong>No se reembolsa lo que no se pagó.</strong></p></div>

      <div class="panel"><h2>2. Cómo pedir un reembolso</h2>
        <ol>
          <li>Escribe a <a href="mailto:charmin990530@gmail.com">charmin990530@gmail.com</a> o WhatsApp <a href="https://wa.me/573114333561">+57 311 433 35 61</a>.</li>
          <li>Indica número de pedido, producto, cantidad, motivo, fotos si aplican y tu medio de pago si hubo pago.</li>
          <li>La tienda revisa y confirma si procede; ninguna solicitud se aprueba automáticamente.</li>
        </ol>
        <p>Conserva el empaque, etiquetas y recibo. Los reembolsos se piden a la tienda; no hay un botón de reembolso automático en la web.</p></div>

      <div class="panel"><h2>3. Productos cosméticos: higiene y seguridad</h2>
        <ul>
          <li><strong>No se aceptan devoluciones de productos abiertos, usados, probados o sin empaque original</strong> por higiene y seguridad.</li>
          <li>Los productos personalizados, muestras, obsequios o precios de liquidación no son devolvibles salvo que se indique expresamente o haya error de la tienda.</li>
          <li>No se devuelven productos vencidos, alterados, dañados por mal uso, pérdida, o incumplimiento de las instrucciones de seguridad.</li>
        </ul></div>

      <div class="panel"><h2>4. Cuando no se pagó por la tienda correctamente</h2>
        <p>Si el pedido no está confirmado, no hay stock, hay un error de precio/total, o el producto llega dañado, equivocado o incompleto, contacta a la tienda. En esos casos se revisa la cancelación, corrección, reposición o reembolso según lo pagado y la política de la tienda.</p></div>

      <div class="panel"><h2>5. Envíos y dirección</h2>
        <ul>
          <li>Quien recibe debe revisar el paquete antes de aceptar y avisar de daños/incidencias.</li>
          <li>Errores en la dirección o teléfono proporcionados pueden impedir la entrega; los costos de reenvío se acuerdan con la tienda.</li>
          <li>Los tiempos de envío dependen del destino y la confirmación; no se garantiza una fecha si no se confirma.</li>
        </ul></div>

      <div class="panel"><h2>6. Cómo se reembolsa</h2>
        <p>Si se confirma un reembolso, se usará el <strong>mismo medio de pago</strong> cuando sea posible; si no, se acuerda con la tienda. Pueden aplicarse los costos de envío según el motivo. <strong>No se reembolsa lo no pagado.</strong></p></div>

      <div class="panel"><h2>7. Contacto</h2>
        <p><a href="mailto:charmin990530@gmail.com">charmin990530@gmail.com</a> · WhatsApp <a href="https://wa.me/573114333561">+57 311 433 35 61</a>.</p></div>
    </section>
  `,
  styles: [`
    .editor-page { max-width: 900px; margin: 0 auto; padding: 2rem 1rem 4rem; }
    .intro { color: var(--muted, #5f5f5f); margin-bottom: 1rem; }
    .nota { font-size: .9rem; color: var(--muted, #5f5f5f); border-left: 3px solid var(--accent, #7a2e3a); padding-left: .75rem; margin-bottom: 1.5rem; }
    .panel { margin-bottom: 1rem; padding: 1.25rem; border: 1px solid rgba(0,0,0,.08); border-radius: 1rem; }
    ul, ol { padding-left: 1.25rem; }
    h2 { margin-top: 0; }
  `],
})
export class Reembolsos {}
