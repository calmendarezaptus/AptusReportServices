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

export default class ReporteService {
    constructor(organizationId, { client = null, req = null } = {}) {
        if (!isId(organizationId)) throw badRequest('Organización inválida.');
        this.api = client ?? new PrebillApiClient(organizationId, { req });
    }

    estadoCuenta(query) {
        return this.api.request('get', '/formatos/estado-cuenta', { params: validateEstadoCuenta(query), stage: 'estado_cuenta' });
    }

    ledes(prebillId, query) {
        const params = validateLedes(prebillId, query);
        return this.api.request('get', `/formatos/ledes/${prebillId}`, { params, stage: 'ledes' });
    }
}
