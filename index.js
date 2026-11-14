"use strict";
// Función del proyecto Reportes (Catalyst). Todo pasa por ReportesSandbox (core/PrebillApiClient).
// SOLO LECTURA: no hay rutas POST, PATCH ni DELETE, y no escribe en Books.
import express from 'express';
import dotenv from 'dotenv';
import ReporteService from './services/ReporteService.js';
import { registerCatalogRoutes } from './core/catalogs.js';
import { sendError } from './core/http.js';

dotenv.config();

const app = express();
app.use(express.json());

// Cada ruta crea su servicio dentro del try: una organización inválida responde 400 en JSON.
const route = (internalMessage, handler) => async (req, res) => {
    try { return res.json(await handler(req)); }
    catch (error) { return sendError(res, error, internalMessage); }
};
const reportes = req => new ReporteService(req.params.organizationId, { req });

// ── Cobranza ─────────────────────────────────────────────────────────────────
app.get('/:organizationId/estado-cuenta', route('Error interno consultando el estado de cuenta.', req => reportes(req).estadoCuenta(req.query)));
app.get('/:organizationId/ledes/:prebillId', route('Error interno armando el LEDES.', req => reportes(req).ledes(req.params.prebillId, req.query)));

// ── Lecturas permitidas (GET /:organizationId/<catalogo>) y filtros que se reenvían ──
// WIP e ingresos se agregan cuando ReportesSandbox publique sus rutas JSON
// (docs/PROMPT_REPORTES_SANDBOX_REPORTES.md).
export const CATALOGS = {
    clientes: [],
    'facturas-cfdi': ['forzar'],
};
registerCatalogRoutes(app, CATALOGS);

// Sin `stage` a propósito: un 404 con `stage` significa "el registro ya no existe".
app.use((req, res) => res.status(404).json({ error: 'Ruta no encontrada en aptus_report_services.' }));

export default app;
