import test from 'node:test';
import assert from 'node:assert/strict';
import ReporteService, { isFecha, validateEstadoCuenta, validateFiltros, validateLedes } from '../services/ReporteService.js';

test('isFecha: solo fechas reales AAAA-MM-DD', () => {
    assert.equal(isFecha('2026-11-14'), true);
    assert.equal(isFecha('2026-02-30'), false);
    assert.equal(isFecha('2026-1-5'), false);
    assert.equal(isFecha(undefined), false);
});

test('validateEstadoCuenta: cliente obligatorio, estado y fechas validados, siempre JSON', () => {
    assert.throws(() => validateEstadoCuenta({}), /cliente/);
    assert.throws(() => validateEstadoCuenta({ cliente_id: 'abc' }), /cliente/);
    assert.throws(() => validateEstadoCuenta({ cliente_id: '1', estado: 'vencidas' }), /Estado/);
    assert.throws(() => validateEstadoCuenta({ cliente_id: '1', desde: '2026-13-01' }), /desde/);
    assert.throws(() => validateEstadoCuenta({ cliente_id: '1', desde: '2026-11-02', hasta: '2026-11-01' }), /posterior/);
    assert.deepEqual(validateEstadoCuenta({ cliente_id: '446794000018976769', estado: 'todas', hasta: '2026-11-14', desde: '', salida: 'pdf' }),
        { cliente_id: '446794000018976769', estado: 'todas', hasta: '2026-11-14', salida: 'json' });
});

test('validateLedes: prebill numérica y ids opcionales acotados', () => {
    assert.throws(() => validateLedes('x'), /Prebill/);
    assert.throws(() => validateLedes('3', { client_id: 'a'.repeat(41) }), /client_id/);
    assert.deepEqual(validateLedes('3', { client_matter_id: 'P-5', otro: 'x', salida: 'txt' }), { salida: 'json', client_matter_id: 'P-5' });
});

test('ReporteService: solo GET a las rutas de formatos, con los parámetros limpios', async () => {
    const calls = [];
    const client = { request: async (...args) => { calls.push(args); return { ok: true } } };
    const s = new ReporteService('636939444', { client });
    await s.estadoCuenta({ cliente_id: '9', estado: 'pendientes' });
    await s.ledes('3', {});
    assert.deepEqual(calls.map(c => [c[0], c[1], c[2].params]), [
        ['get', '/formatos/estado-cuenta', { cliente_id: '9', estado: 'pendientes', salida: 'json' }],
        ['get', '/formatos/ledes/3', { salida: 'json' }],
    ]);
    assert.throws(() => new ReporteService('abc', { client }), /Organización/);
});

test('validateFiltros: solo los filtros conocidos, con su tipo', () => {
    assert.deepEqual(validateFiltros('wip', { estado: 'pendiente', tipo: 'tiempo,gasto', responsable: '  José Pérez ', cliente_id: '446794000018976769', otro: 'x', token: 'y' }),
        { estado: 'pendiente', tipo: 'tiempo,gasto', responsable: 'José Pérez', cliente_id: '446794000018976769' });
    assert.throws(() => validateFiltros('wip', { estado: 'pendiente,borrador' }), /estado/);
    assert.throws(() => validateFiltros('wip', { proyecto_id: '1.5' }), /proyecto_id/);
    assert.throws(() => validateFiltros('wip', { responsable: '<script>' }), /responsable/);
    assert.throws(() => validateFiltros('wip', { forzar: 'true' }), /forzar/);
    assert.throws(() => validateFiltros('ingresos', { sin_desglose: 'todos' }), /sin_desglose/);
    assert.throws(() => validateFiltros('ingresos', { desde: '2026-11-02', hasta: '2026-11-01' }), /posterior/);
    assert.deepEqual(validateFiltros('ingresos', { desde: '2020-01-01', hasta: '2022-12-31', concepto: 'todos', forzar: '1' }),
        { desde: '2020-01-01', hasta: '2022-12-31', concepto: 'todos', forzar: '1' });
    // Monedas: cualquier código ISO de 3 letras (DOP en Ríos Legal); el servidor decide cuáles tiene el despacho.
    assert.deepEqual(validateFiltros('wip', { moneda: 'DOP,USD' }), { moneda: 'DOP,USD' });
    assert.deepEqual(validateFiltros('ingresos', { moneda: 'MXN' }), { moneda: 'MXN' });
    for (const m of ['dop', 'DOPX', 'MX', 'USD,', 'US$']) assert.throws(() => validateFiltros('wip', { moneda: m }), /moneda/, m);
});

test('ReporteService: reportes con 25 s de espera', async () => {
    const calls = [];
    const s = new ReporteService('636939444', { client: { request: async (...a) => { calls.push(a); return { listo: false } } } });
    assert.deepEqual(await s.wip({ estado: 'pendiente' }), { listo: false });
    await s.ingresos({});
    await s.catalogo();
    assert.deepEqual(calls.map(c => [c[1], c[2].params ?? {}, c[2].timeout]), [['/wip', { estado: 'pendiente' }, 25000], ['/ingresos', {}, 25000], ['/reportes', {}, 25000]]);
});
