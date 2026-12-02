/** Recorrido real del panel sobre la base desechable de audit-fixture. */
export async function auditAdmin(page, fixture, check, artifactDir, engine) {
  const { origin, models } = fixture;
  await page.goto(origin + '/admin');
  await page.getByRole('button', { name: 'Usuarios', exact: true }).click();
  await page.getByRole('heading', { name: 'Personas registradas' }).waitFor();
  await page.getByLabel('Buscar por nombre o correo').fill('audit-client@example.com');
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
  await page.getByText('1 persona registrada', { exact: true }).waitFor();
  check('admin consulta y filtra personas registradas', await page.getByRole('cell', { name: /audit-client@example.com/ }).isVisible());
  await page.getByLabel('Buscar por nombre o correo').fill('no-existe-test');
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
  await page.getByText('No hay personas que coincidan con la búsqueda.').waitFor();
  check('usuarios: estado vacío de búsqueda', true);

  await page.getByRole('button', { name: 'Gestionar catálogo', exact: true }).click();
  await page.locator('[name="nombreProducto"]').fill('TEST_Labial panel');
  await page.locator('[name="categoria"]').selectOption({ label: 'labios' });
  await page.locator('[name="marca"]').selectOption({ label: 'Marca Ficticia Auditoria' });
  await page.locator('[name="precio"]').fill('25000');
  await page.locator('[name="stock"]').fill('3');
  await page.locator('[name="imagen"]').fill('/img/placeholder.svg');
  await page.locator('[name="descripcion"]').fill('TEST_Producto creado desde el formulario de administración.');
  await page.locator('[name="precio"]').fill('-1');
  check('panel impide crear un producto con precio negativo', await page.getByRole('button', { name: 'Crear producto', exact: true }).isDisabled());
  await page.locator('[name="precio"]').fill('25000');
  const createdResponse = page.waitForResponse(r => r.url().endsWith('/admin/productos') && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Crear producto', exact: true }).click();
  const response = await createdResponse;
  check('alta de producto desde el panel', response.status() === 201);
  const product = (await response.json()).product;
  await page.getByText('Producto creado. Ya puedes consultarlo en la sección Productos.').waitFor();
  await page.getByRole('button', { name: 'Resumen', exact: true }).click();
  const total = await models.Product.countDocuments();
  check('resumen muestra el alta inmediatamente', await page.locator('.stat').filter({ hasText: 'Productos' }).locator('strong').innerText() === String(total));

  await page.getByRole('button', { name: 'Productos', exact: true }).click();
  let row = page.getByRole('row').filter({ hasText: 'TEST_Labial panel' });
  await row.getByRole('button', { name: 'Editar ficha', exact: true }).click();
  await page.locator('[name="nombreProducto"]').fill('TEST_Labial actualizado');
  await page.locator('[name="descripcion"]').fill('TEST_Descripción actualizada desde la ficha del panel.');
  await page.locator('[name="precio"]').fill('27000');
  const editedResponse = page.waitForResponse(r => r.url().endsWith('/admin/productos/' + product._id) && r.request().method() === 'PATCH');
  await page.getByRole('button', { name: 'Guardar cambios', exact: true }).click();
  check('edición de ficha desde el panel', (await editedResponse).status() === 200);
  await page.getByText('Ficha actualizada. Los cambios ya están en la tienda.').waitFor();
  await page.goto(origin + '/producto/' + product._id);
  await page.getByRole('heading', { name: 'TEST_Labial actualizado', exact: true }).waitFor();
  check('producto creado y editado visible en la tienda', await page.getByRole('button', { name: 'Añadir al carrito', exact: true }).isEnabled());
  await page.getByRole('button', { name: 'Añadir al carrito', exact: true }).click();
  await page.getByText('Producto añadido al carrito.', { exact: false }).waitFor();
  await page.goto(origin + '/carrito');
  await page.getByText('TEST_Labial actualizado', { exact: true }).waitFor();
  check('producto del panel se puede añadir al carrito', true);

  await page.goto(origin + '/admin');
  await page.getByRole('button', { name: 'Productos', exact: true }).click();
  row = page.getByRole('row').filter({ hasText: 'TEST_Labial actualizado' });
  await row.getByRole('checkbox').uncheck();
  const hiddenResponse = page.waitForResponse(r => r.url().endsWith('/admin/productos/' + product._id) && r.request().method() === 'PATCH');
  await row.getByRole('button', { name: 'Guardar', exact: true }).click();
  check('desactivación desde el panel', (await hiddenResponse).status() === 200);
  check('producto oculto no se vende públicamente', (await page.request.get(origin + '/api/products/' + product._id)).status() === 404);
  await page.screenshot({ path: `${artifactDir}/${engine}-admin-catalog.png`, fullPage: true });
  await models.Cart.deleteMany({ usuario: (await models.User.findOne({ email: fixture.adminEmail }))._id });
  await models.Product.deleteOne({ _id: product._id, nombre: 'TEST_Labial actualizado' });
}
