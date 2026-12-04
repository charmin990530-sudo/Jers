import { TestBed } from '@angular/core/testing';
import { Admin } from './admin';
import { ApiService } from '../../core/services/api.service';

describe('Edición de productos en el panel', () => {
    let admin: Admin;
    let api: jasmine.SpyObj<ApiService>;

    beforeEach(() => {
        api = jasmine.createSpyObj('ApiService', ['getAdminDashboard', 'getAdminProducts', 'getAdminOrders', 'updateAdminProduct', 'deleteAdminProduct']);
        TestBed.configureTestingModule({ providers: [{ provide: ApiService, useValue: api }] });
        admin = TestBed.runInInjectionContext(() => new Admin());
    });

    const producto = { _id: 'p1', nombre: 'Labial Mate', precio: 29000, stock: 4, activo: true };

    it('elimina solo el producto confirmado y refresca el panel', async () => {
        api.deleteAdminProduct.and.resolveTo({ ok: true, msg: '', data: {} });
        api.getAdminProducts.and.resolveTo({ ok: true, msg: '', data: { products: [] } });
        api.getAdminDashboard.and.resolveTo({ ok: true, msg: '', data: { stats: {} } });
        await admin.eliminarProducto();
        expect(api.deleteAdminProduct).not.toHaveBeenCalled();
        admin.productoEliminar.set(producto);
        await admin.eliminarProducto();
        expect(api.deleteAdminProduct).toHaveBeenCalledOnceWith('p1');
        expect(admin.productoEliminar()).toBeNull();
        expect(admin.aviso()).toContain('retirado');
    });

    it('recarga los ingresos al volver al resumen después de una conciliación', async () => {
        admin.tab.set('pedidos');
        admin.estadisticas.set({ totalRevenue: 0 });
        api.getAdminDashboard.and.resolveTo({ ok: true, msg: '', data: { stats: { totalRevenue: 71400 } } });
        await admin.cambiarTab('resumen');
        expect(api.getAdminDashboard).toHaveBeenCalledTimes(1);
        expect(admin.estadisticas()?.totalRevenue).toBe(71400);
        expect(admin.cargando()).toBeFalse();
    });

    it('recarga pedidos al volver a la pestaña aunque ya tuviera datos', async () => {
        admin.pedidos.set([{ _id: 'anterior' }]);
        api.getAdminOrders.and.resolveTo({ ok: true, msg: '', data: { orders: [{ _id: 'nuevo' }] } });
        await admin.cambiarTab('pedidos');
        expect(admin.pedidos()[0]._id).toBe('nuevo');
    });

    it('envía el precio, el stock y la visibilidad al guardar', async () => {
        api.updateAdminProduct.and.resolveTo({ ok: true, msg: '', data: { product: { ...producto, precio: 25000, stock: 9 } } });

        admin.cambiar(producto as any, 'precio', 25000);
        admin.cambiar(producto as any, 'stock', 9);
        admin.cambiar(producto as any, 'activo', false);
        await admin.guardarProducto(producto as any);

        expect(api.updateAdminProduct).toHaveBeenCalledWith('p1', { precio: 25000, stock: 9, activo: false });
    });

    it('no envía un precio con decimales', async () => {
        admin.cambiar(producto as any, 'precio', 25000.5);
        await admin.guardarProducto(producto as any);

        expect(api.updateAdminProduct).not.toHaveBeenCalled();
        expect(admin.aviso()).toContain('entero');
    });

    it('no envía un stock negativo', async () => {
        admin.cambiar(producto as any, 'stock', -1);
        await admin.guardarProducto(producto as any);

        expect(api.updateAdminProduct).not.toHaveBeenCalled();
        expect(admin.aviso()).toContain('stock');
    });

    it('no convierte un precio vacío en cero al editar después el stock', async () => {
        admin.cambiar(producto, 'precio', null);
        admin.cambiar(producto, 'stock', 9);
        await admin.guardarProducto(producto);
        expect(admin.valor(producto, 'precio')).toBeNull();
        expect(api.updateAdminProduct).not.toHaveBeenCalled();
    });

    it('rechaza un stock vacío en vez de agotar el producto', async () => {
        admin.cambiar(producto, 'stock', null);
        await admin.guardarProducto(producto);
        expect(api.updateAdminProduct).not.toHaveBeenCalled();
    });

    it('muestra el error del servidor sin perder lo escrito', async () => {
        api.updateAdminProduct.and.resolveTo({
            ok: false,
            msg: 'El precio anterior debe ser mayor al precio actual',
            data: { code: 'VALIDATION_ERROR', status: 400 },
        });

        admin.cambiar(producto as any, 'precio', 99000);
        await admin.guardarProducto(producto as any);

        expect(admin.aviso()).toContain('precio anterior');
        expect(admin.valor(producto as any, 'precio')).toBe(99000);
    });
});
