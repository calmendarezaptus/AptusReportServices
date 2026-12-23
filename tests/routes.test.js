// Estas pruebas llaman las rutas sin sesión: el interruptor general apaga "Entrar con Zoho" (el estándar es exigir).
process.env.APTUS_AUTH_MODO = 'apagado';
import test from 'node:test';
import assert from 'node:assert/strict';
import app, { CATALOGS } from '../index.js';

// Sin red: sin contexto de Catalyst la conexión falla antes de salir, y debe responder 503 en JSON.
test('rutas: lecturas permitidas, validación sin red, ninguna escritura', async () => {
    const server = app.listen(0);
    const base = `http://127.0.0.1:${server.address().port}/636939444`;
    const send = (method, path) => fetch(base + path, { method });
    const original = console.error; console.error = () => {};
    try {
        for (const path of [...Object.keys(CATALOGS).map(c => '/' + c), '/estado-cuenta?cliente_id=9', '/ledes/3', '/reportes', '/wip?estado=pendiente&responsable=Prueba%20Email%20QA', '/ingresos?desde=2020-01-01&hasta=2022-12-31&concepto=todos']) {
            const r = await send('GET', path);
            assert.equal(r.status, 503, path);
            assert.equal((await r.json()).stage, 'connection');
        }
        assert.equal((await send('GET', '/estado-cuenta')).status, 400);
        assert.equal((await send('GET', '/estado-cuenta?cliente_id=9&desde=ayer')).status, 400);
        assert.equal((await send('GET', '/ledes/x')).status, 400);
        assert.equal((await send('GET', '/facturas-cfdi?forzar=<x>')).status, 400);
        assert.equal((await send('GET', '/tiempos')).status, 404);
        assert.equal((await send('GET', '/wip?estado=borrador')).status, 400);
        assert.equal((await send('GET', '/wip?forzar=si')).status, 400);
        assert.equal((await send('GET', '/ingresos?desde=2022-01-01&hasta=2020-01-01')).status, 400);
        assert.equal((await send('POST', '/wip')).status, 404);
        for (const method of ['POST', 'PATCH', 'DELETE']) {
            assert.equal((await send(method, '/clientes')).status, 404, method);
            assert.equal((await send(method, '/cfdi/1')).status, 404, method);
        }
        assert.equal((await fetch(base.replace('636939444', 'abc') + '/estado-cuenta?cliente_id=9')).status, 400);
        const r = await send('GET', '/a/b/c');
        assert.equal(r.status, 404); assert.equal((await r.json()).stage, undefined);
    } finally { server.close(); console.error = original; }
});
