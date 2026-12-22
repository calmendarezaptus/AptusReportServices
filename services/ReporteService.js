import PrebillApiClient from '../core/PrebillApiClient.js';

// Reportes de ReportesSandbox que no caben en una lectura de catálogo (rutas de dos segmentos o con
// parámetros que hay que validar). Solo lectura: todo es GET y siempre con salida=json.
const badRequest = message => Object.assign(new Error(message), { status: 400, stage: 'validation', outcome_unknown: false });

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
export function isFecha(value) {
    if (typeof value !== 'string' || !FECHA.test(value)) return false;
    const d = new Date(value + 'T00:00:00Z');
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}
const isId = value => typeof value === 'string' && /^\d{1,20}$/.test(value);
const LEDES_ID = /^[\w .,:/-]{1,40}$/;

// ?cliente_id= &estado= &desde= &hasta=
export function validateEstadoCuenta(query = {}) {
    const { cliente_id, estado, desde, hasta } = query;
    if (!isId(cliente_id)) throw badRequest('Elige el cliente.');
    const params = { cliente_id, salida: 'json' };
    if (estado !== undefined && estado !== '') {
        if (!['pendientes', 'todas'].includes(estado)) throw badRequest('Estado inválido: usa pendientes o todas.');
        params.estado = estado;
    }
    for (const [name, value] of [['desde', desde], ['hasta', hasta]]) {
        if (value === undefined || value === '') continue;
        if (!isFecha(value)) throw badRequest(`Fecha inválida (${name}): usa AAAA-MM-DD.`);
        params[name] = value;
    }
    if (params.desde && params.hasta && params.desde > params.hasta) throw badRequest('La fecha inicial es posterior a la final.');
    return params;
}

// /:prebillId ?client_id= &client_matter_id= &law_firm_id=
export function validateLedes(prebillId, query = {}) {
    if (!/^\d{1,10}$/.test(String(prebillId ?? ''))) throw badRequest('Prebill inválida.');
    const params = { salida: 'json' };
    for (const name of ['client_id', 'client_matter_id', 'law_firm_id']) {
        const value = query[name];
        if (value === undefined || value === '') continue;
        if (typeof value !== 'string' || !LEDES_ID.test(value)) throw badRequest(`Valor inválido: ${name}.`);
        params[name] = value;
    }
    return params;
}

// Filtros de /wip e /ingresos (GET /reportes de ReportesSandbox los describe). Lo que no está aquí no se
// reenvía. Las listas aceptan varios valores separados por coma; ReportesSandbox decide si los admite.
const TEXTO = /^[^\u0000-\u001f<>]{1,120}$/u;
const lista = valores => ({ tipo: 'lista', valores });
// Monedas: cualquier código ISO de 3 letras (DOP en Ríos Legal); el servidor decide cuáles tiene el despacho.
const monedas = { tipo: 'monedas' };
export const FILTROS = {
    wip: {
        desde: { tipo: 'fecha' }, hasta: { tipo: 'fecha' },
        cliente_id: { tipo: 'id' }, proyecto_id: { tipo: 'id' }, abogado_id: { tipo: 'id' },
        responsable: { tipo: 'texto' },
        moneda: monedas,
        estado: lista(['sin_liberar', 'liberado', 'en_prebill', 'sin_facturar', 'facturado', 'pendiente']),
        tipo: lista(['tiempo', 'gasto', 'fijo']),
        origen: lista(['aptus', 'books']),
        forzar: { tipo: 'bandera' },
    },
    ingresos: {
        desde: { tipo: 'fecha' }, hasta: { tipo: 'fecha' },
        cliente_id: { tipo: 'id' }, abogado_id: { tipo: 'id' },
        responsable: { tipo: 'texto' }, abogado: { tipo: 'texto' },
        moneda: monedas,
        sin_desglose: lista(['solo', 'excluir']),
        concepto: lista(['honorarios', 'todos']),
        forzar: { tipo: 'bandera' },
    },
};

export function validateFiltros(reporte, query = {}) {
    const params = {};
    for (const [name, def] of Object.entries(FILTROS[reporte])) {
        const value = query[name];
        if (value === undefined || value === '') continue;
        if (typeof value !== 'string') throw badRequest(`Filtro inválido: ${name}.`);
        const ok = def.tipo === 'fecha' ? isFecha(value)
            : def.tipo === 'id' ? isId(value)
            : def.tipo === 'texto' ? TEXTO.test(value.trim())
            : def.tipo === 'bandera' ? value === '1'
            : def.tipo === 'monedas' ? value.split(',').every(v => /^[A-Z]{3}$/.test(v))
            : value.split(',').every(v => def.valores.includes(v));
        if (!ok) throw badRequest(def.tipo === 'fecha' ? `Fecha inválida (${name}): usa AAAA-MM-DD.` : `Filtro inválido: ${name}.`);
        params[name] = def.tipo === 'texto' ? value.trim() : value;
    }
    if (params.desde && params.hasta && params.desde > params.hasta) throw badRequest('La fecha inicial es posterior a la final.');
    return params;
}

// ReportesSandbox espera como máximo 15 s; sin copia responde 202 { listo: false } y la pantalla vuelve a
// consultar. 25 s deja margen dentro de los 30 s de Catalyst.
const REPORTE_TIMEOUT = 25000;

export default class ReporteService {
    constructor(organizationId, { client = null, req = null } = {}) {
        if (!isId(organizationId)) throw badRequest('Organización inválida.');
        this.api = client ?? new PrebillApiClient(organizationId, { req });
    }

    estadoCuenta(query) {
        return this.api.request('get', '/formatos/estado-cuenta', { params: validateEstadoCuenta(query), stage: 'estado_cuenta' });
    }

    catalogo() {
        return this.api.request('get', '/reportes', { stage: 'reportes', timeout: REPORTE_TIMEOUT });
    }

    wip(query) {
        return this.api.request('get', '/wip', { params: validateFiltros('wip', query), stage: 'wip', timeout: REPORTE_TIMEOUT });
    }

    ingresos(query) {
        return this.api.request('get', '/ingresos', { params: validateFiltros('ingresos', query), stage: 'ingresos', timeout: REPORTE_TIMEOUT });
    }

    ledes(prebillId, query) {
        const params = validateLedes(prebillId, query);
        return this.api.request('get', `/formatos/ledes/${prebillId}`, { params, stage: 'ledes' });
    }
}
