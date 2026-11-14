# aptus_report_services

Función de Catalyst (Advanced I/O, Node 24) del proyecto Reportes. Lee reportes de ReportesSandbox
para las Slates del proyecto. **Solo lectura**: no tiene rutas de escritura y no escribe en Books.

- Rutas y reglas: `07-reportes/PROYECTO.md` del repositorio de trabajo (AptusWidgets).
- `core/` es una copia de `shared/catalyst-core`; no se edita aquí.
- Variable de entorno: `AUTH_TOKEN` (ver `.env.example`).

```bash
npm install
npm test
catalyst deploy --only functions:aptus_report_services   # desde 07-reportes
```
