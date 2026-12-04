import { TestBed, fakeAsync, tick, flushMicrotasks } from '@angular/core/testing';
import { DOCUMENT } from '@angular/common';
import { ApiService, ApiResponse } from './api.service';
import { FeedbackService } from './feedback.service';

describe('Contrato HTTP de Angular', () => {
  let api: ApiService;
  let fetchMock: jasmine.Spy;
  let feedback: jasmine.SpyObj<FeedbackService>;
  let doc: { cookie: string; defaultView: any; querySelector: () => null };
  beforeEach(() => {
    doc = { cookie: 'jers_csrf=token-prueba', defaultView: { location: { origin: 'http://localhost:3000' }, dispatchEvent: jasmine.createSpy() }, querySelector: () => null };
    feedback = jasmine.createSpyObj('FeedbackService', ['success']);
    TestBed.configureTestingModule({ providers: [{ provide: DOCUMENT, useValue: doc },{provide:FeedbackService,useValue:feedback}] });
    api = TestBed.inject(ApiService);
    fetchMock = spyOn(globalThis, 'fetch');
  });

  it('solo confirma un guardado cuando el servidor lo acepta', async () => {
    fetchMock.and.resolveTo(Response.json({error:{code:'FORBIDDEN',message:'No permitido'}},{status:403}));
    await api.updateProfile({nombre:'Ficticio'});expect(feedback.success).not.toHaveBeenCalled();
    fetchMock.and.resolveTo(Response.json({success:true,user:{nombre:'Ficticio'}}));
    await api.updateProfile({nombre:'Ficticio'});expect(feedback.success).toHaveBeenCalledWith('Los cambios se guardaron');
  });

  it('comparte una consulta de sesión entre menú y guard sin duplicar peticiones', async () => {
    let resolve!: (value: Response) => void;
    fetchMock.and.returnValue(new Promise<Response>(done => { resolve = done; }));
    const first = api.getMe(); const second = api.getMe();
    expect(first).toBe(second); expect(fetchMock).toHaveBeenCalledTimes(1);
    resolve(new Response(JSON.stringify({ user: null }), { status: 200, headers: { 'content-type': 'application/json' } }));
    await first;
  });

  it('interrumpe una conexión que no responde y permite volver a intentarlo', fakeAsync(() => {
    fetchMock.and.callFake((_url: string, options: RequestInit) => new Promise((_resolve, reject) => {
      options.signal?.addEventListener('abort', () => reject(new DOMException('Abortado', 'AbortError')));
    }));
    let result: ApiResponse | undefined;
    void api.getProducts().then(value => result = value);
    tick(15000);
    flushMicrotasks();
    expect(result?.ok).toBeFalse();
    expect(result?.data.code).toBe('REQUEST_TIMEOUT');
  }));

  it('el plazo también cubre un cuerpo JSON que no termina de llegar', fakeAsync(() => {
    fetchMock.and.callFake(async (_url: string, options: RequestInit) => ({
      status: 200, ok: true, json: () => new Promise((_resolve, reject) => {
        options.signal?.addEventListener('abort', () => reject(new DOMException('Abortado', 'AbortError')));
      }),
    } as Response));
    let result: ApiResponse | undefined;
    void api.getProducts().then(value => result = value);
    flushMicrotasks();
    tick(15000);
    flushMicrotasks();
    expect(result?.data.code).toBe('REQUEST_TIMEOUT');
  }));

  it('rechaza HTML con estado 200 en vez de fingir un catálogo vacío exitoso', async () => {
    fetchMock.and.resolveTo(new Response('<html>Angular</html>', { status: 200 }));
    const result = await api.getProducts();
    expect(result.ok).toBeFalse();
    expect(result.data.code).toBe('INVALID_RESPONSE');
  });

  it('acepta una respuesta legítima sin contenido', async () => {
    fetchMock.and.resolveTo(new Response(null, { status: 204 }));
    expect((await api.clearCart()).ok).toBeTrue();
  });

  it('envía la cookie de sesión, el token CSRF y la clave de idempotencia al crear un pedido', async () => {
    fetchMock.and.resolveTo(Response.json({ success: true, order: { _id: 'orden' } }));
    await api.createOrder({ notas: 'Prueba' }, { idempotencyKey: 'checkout-prueba' });
    const [url, options] = fetchMock.calls.mostRecent().args;
    expect(url).toBe('http://localhost:3000/api/orders');
    expect(options.credentials).toBe('include');
    expect(options.headers['X-CSRF-Token']).toBe('token-prueba');
    expect(options.headers['Idempotency-Key']).toBe('checkout-prueba');
    expect(JSON.parse(options.body).notas).toBe('Prueba');
  });

  it('no descarta un formulario multipart ni fuerza su content-type', async () => {
    fetchMock.and.resolveTo(Response.json({ success: true }));
    const body = new FormData(); body.append('nombre', 'Prueba');
    await api.request('/contact', { method: 'POST', body });
    const options = fetchMock.calls.mostRecent().args[1];
    expect(options.body).toBe(body);
    expect(options.headers['Content-Type']).toBeUndefined();
  });

  it('conserva la sesión visible cuando el servidor no pudo cerrarla', async () => {
    const usuario = { id: 'prueba', nombre: 'Cliente' };
    api.usuario.set(usuario);
    fetchMock.and.rejectWith(new TypeError('Sin conexión'));
    expect((await api.logout()).ok).toBeFalse();
    expect(api.usuario()).toBe(usuario);
  });

  it('borra usuario y contador cuando el cierre sí se confirma', async () => {
    api.usuario.set({ id: 'prueba' }); api.carritoCantidad.set(3);
    fetchMock.and.resolveTo(Response.json({ success: true }));
    expect((await api.logout()).ok).toBeTrue();
    expect(api.usuario()).toBeNull();
    expect(api.carritoCantidad()).toBe(0);
  });

  it('recupera CSRF si la cookie no se puede decodificar', async () => {
    doc.cookie = 'jers_csrf=%XX';
    fetchMock.and.callFake(async (url: string) => {
      if (url.endsWith('/auth/csrf')) doc.cookie = 'jers_csrf=nuevo';
      return Response.json({ success: true });
    });
    const result = await api.request('/contact', { method: 'POST', body: {} });
    expect(result.ok).toBeTrue();
    expect(fetchMock.calls.mostRecent().args[1].headers['X-CSRF-Token']).toBe('nuevo');
  });

  it('una consulta de sesión antigua no borra un inicio de sesión más reciente', async () => {
    let terminar!: (response: Response) => void;
    fetchMock.and.callFake(async (url: string) => {
      if (url.endsWith('/auth/me')) return new Promise<Response>(resolve => terminar = resolve);
      if (url.endsWith('/auth/login')) return Response.json({ user: { id: 'nuevo', nombre: 'Cliente' } });
      return Response.json({ cart: { totalItems: 0 } });
    });
    const consultaAntigua = api.getMe();
    await api.login({ email: 'cliente@example.com', password: 'Prueba123!' });
    terminar(Response.json({ error: { code: 'UNAUTHENTICATED', message: 'Sin sesión' } }, { status: 401 }));
    await consultaAntigua;
    expect(api.usuario()?.id).toBe('nuevo');
  });

  it('una consulta antigua no restaura el usuario después de cerrar sesión', async () => {
    let terminar!: (response: Response) => void;
    api.usuario.set({ id: 'anterior' });
    fetchMock.and.callFake(async (url: string) => url.endsWith('/auth/me')
      ? new Promise<Response>(resolve => terminar = resolve)
      : Response.json({ success: true }));
    const consultaAntigua = api.getMe();
    await api.logout();
    terminar(Response.json({ user: { id: 'anterior' } }));
    await consultaAntigua;
    expect(api.usuario()).toBeNull();
  });

  it('una mutación tardía del carrito no repone el contador después de salir', async () => {
    let finish!: (response: Response) => void;
    api.usuario.set({ id: 'cliente' });
    fetchMock.and.callFake(async (url: string) => url.endsWith('/cart')
      ? new Promise<Response>(resolve => finish = resolve)
      : Response.json({ success: true }));
    const adding = api.addToCart({ productoId: 'producto', cantidad: 1 });
    await api.logout();
    finish(Response.json({ cart: { totalItems: 4 } }));
    await adding;
    expect(api.carritoCantidad()).toBe(0);
  });

  it('una respuesta antigua de carrito no repone su contador después de cerrar sesión', async () => {
    let terminar!: (response: Response) => void;
    api.usuario.set({ id: 'cliente' });
    fetchMock.and.callFake(async (url: string) => url.endsWith('/cart')
      ? new Promise<Response>(resolve => terminar = resolve)
      : Response.json({ success: true }));
    const consultaAntigua = api.getCart();
    await api.logout();
    terminar(Response.json({ cart: { totalItems: 4 } }));
    await consultaAntigua;
    expect(api.carritoCantidad()).toBe(0);
  });
});

// La cuenta debe reflejar el servidor sin revivir sesiones finalizadas.
describe('Sincronización de la cuenta',()=>{
  let api:ApiService; let network:jasmine.Spy;
  beforeEach(()=>{
    TestBed.configureTestingModule({providers:[{provide:DOCUMENT,useValue:{cookie:'jers_csrf=prueba',defaultView:{location:{origin:'http://localhost:3000'},dispatchEvent:()=>{}},querySelector:()=>null}}]});
    api=TestBed.inject(ApiService);api.usuario.set({id:'cliente',nombre:'Antes'});network=spyOn(globalThis,'fetch');
  });
  it('actualiza el nombre visible tras guardar el perfil',async()=>{
    network.and.resolveTo(Response.json({user:{id:'cliente',nombre:'Después'}}));
    await api.updateProfile({nombre:'Después'});expect(api.usuario()?.nombre).toBe('Después');
  });
  it('una respuesta de perfil tardía no restaura una sesión cerrada',async()=>{
    let finish!:(value:Response)=>void;
    network.and.callFake(async(url:string)=>url.endsWith('/profile')?new Promise<Response>(resolve=>finish=resolve):Response.json({success:true}));
    const saving=api.updateProfile({nombre:'Después'});await api.logout();finish(Response.json({user:{id:'cliente',nombre:'Después'}}));await saving;expect(api.usuario()).toBeNull();
  });
  it('actualiza las direcciones usadas en checkout al guardarlas',async()=>{
    network.and.resolveTo(Response.json({direcciones:[{_id:'casa',esPrincipal:true}]}));
    await api.addAddress({alias:'Casa'});expect(api.usuario()?.direcciones[0]._id).toBe('casa');
  });
  it('una respuesta de dirección tardía no repone datos tras cerrar sesión',async()=>{
    let finish!:(value:Response)=>void;
    network.and.callFake(async(url:string)=>url.endsWith('/addresses')?new Promise<Response>(resolve=>finish=resolve):Response.json({success:true}));
    const saving=api.addAddress({alias:'Casa'});await api.logout();finish(Response.json({direcciones:[{_id:'casa'}]}));await saving;expect(api.usuario()).toBeNull();
  });
});

describe('Confirmación de acceso',()=>{
  it('descarta una sesión anterior si el servidor exige verificar el correo', async () => {
    TestBed.configureTestingModule({ providers: [
      { provide: DOCUMENT, useValue: { cookie: '', defaultView: { location: { origin: 'http://localhost:3000' }, dispatchEvent: () => {} }, querySelector: () => null } },
      { provide: FeedbackService, useValue: { success: () => Promise.resolve() } },
    ] });
    const api = TestBed.inject(ApiService);
    api.usuario.set({ id: 'cliente', emailVerificado: false });
    spyOn(globalThis, 'fetch').and.resolveTo(Response.json({ error: { code: 'EMAIL_NOT_VERIFIED', message: 'Confirma tu correo' } }, { status: 403 }));
    await api.getMe();
    expect(api.usuario()).toBeNull();
    expect(api.estaLogueado()).toBeFalse();
  });

  it('anuncia login correcto solo después de autenticar y conserva errores como errores',async()=>{
    const feedback=jasmine.createSpyObj('FeedbackService',['success']);
    const doc={cookie:'jers_csrf=ficticio',defaultView:{location:{origin:'http://localhost:3000'},dispatchEvent:()=>{}},querySelector:()=>null};
    TestBed.configureTestingModule({providers:[{provide:DOCUMENT,useValue:doc},{provide:FeedbackService,useValue:feedback}]});
    const api=TestBed.inject(ApiService),fetchMock=spyOn(globalThis,'fetch');
    fetchMock.and.resolveTo(Response.json({error:{code:'INVALID_CREDENTIALS',message:'Credenciales inválidas'}},{status:401}));
    expect((await api.login({email:'ficticio@example.com',password:'ficticia'})).ok).toBeFalse();expect(feedback.success).not.toHaveBeenCalled();
    fetchMock.and.resolveTo(Response.json({user:{id:'ficticio'}}));
    expect((await api.login({email:'ficticio@example.com',password:'ficticia'})).ok).toBeTrue();expect(feedback.success).toHaveBeenCalledWith('Inicio de sesión correcto');
  });
});

describe('API desplegada en otro origen', () => {
  it('envía credenciales y obtiene CSRF del JSON cuando la cookie no es visible', async () => {
    TestBed.configureTestingModule({ providers: [
      { provide: DOCUMENT, useValue: { cookie: '', defaultView: { location: { origin: 'https://tienda.example' } }, querySelector: () => ({ content: 'https://api.example/api' }) } },
      { provide: FeedbackService, useValue: { success: () => Promise.resolve() } },
    ] });
    const fetchMock = spyOn(globalThis, 'fetch').and.callFake(async (input) =>
      Response.json(String(input).endsWith('/auth/csrf') ? { csrfToken: 'token-remoto' } : { success: true }));
    const api = TestBed.inject(ApiService);
    expect((await api.request('/contact', { method: 'POST', body: {} })).ok).toBeTrue();
    expect(fetchMock.calls.first().args[0]).toBe('https://api.example/api/auth/csrf');
    const [url, options] = fetchMock.calls.mostRecent().args;
    expect(url).toBe('https://api.example/api/contact');
    expect(options?.credentials).toBe('include');
    expect((options?.headers as Record<string, string>)['X-CSRF-Token']).toBe('token-remoto');
  });
});
