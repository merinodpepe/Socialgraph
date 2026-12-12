# Social Graph (v2)

App de escritorio (Electron) para editar y entender visualmente tu red de relaciones. Todo es local:
los datos viven en una base de datos SQLite en tu carpeta de usuario.

## Arrancar

Requiere **Node 24** (hay `.nvmrc`: `nvm use`).

```bash
npm install
npm run dev        # app en modo desarrollo (recarga al guardar)
npm run check      # tipos + lint + tests unitarios + E2E (debe estar en verde antes de entregar)
npm run dist       # genera el AppImage en dist/
npm run install-desktop  # (opcional) lo instala en ~/Applications con acceso en el menú
```

> Si lanzas desde el terminal integrado de VS Code y la ventana no se abre, ejecuta
> `unset ELECTRON_RUN_AS_NODE` (VS Code la exporta y hace que Electron arranque como Node).

Primera vez: **Archivo → Importar JSON…** y elige `datos/mis_amistades_ultima_version_app_antigua.json`
(la última versión guardada por la app antigua; `datos/mis_amistades.json` es la anterior).
Un asistente limpia los grupos, clasifica las etiquetas y te deja revisar los padres/madres.

## Dónde están los datos

- Base de datos: `~/.config/social-graph/social-graph.db`
- Copias de seguridad: `~/.config/social-graph/backups/` (una diaria, se guardan 14; y otra antes de cada importación)
- Fotos: `~/.config/social-graph/photos/`

## Estructura

```
src/
  main/        proceso principal: ventana, menú, IPC, base de datos (node:sqlite), copias, fotos
  preload/     puente seguro window.api
  shared/      contrato IPC y esquemas zod (tipos y validación)
  domain/      lógica pura y probada: comandos (deshacer/rehacer), modelo del grafo, layouts,
               codificación visual, importador del JSON antiguo, fechas, SVG…
  renderer/    interfaz React: espacio de trabajo, vista Red (Sigma.js), ficha, círculos, buscador…
tests/         Vitest (dominio, base de datos, estado)
e2e/           Playwright contra la app Electron real
```

Principios: toda modificación de datos es un **comando** (lista de operaciones) que se aplica en
una transacción; la inversa se calcula leyendo el estado anterior, así deshacer/rehacer funciona
para todo y sobrevive a cerrar la app. La codificación visual (colores, grosores, tamaños) está en
un único sitio (`domain/encoding.ts`) y la leyenda la explica.

## Estado del plan

| Fase | Estado |
|---|---|
| F0 Base del proyecto | ✅ |
| F1 Datos, comandos e importación | ✅ |
| F2 Espacio de trabajo y vista Red | ✅ |
| F3 Fichas de persona | ✅ |
| F4 Árbol genealógico y parentescos | ✅ |
| F5 Análisis | ✅ |
| F6 Vista 3D | ✅ |
| F7 Pulido y entrega (AppImage) | ✅ |

## Rendimiento

Medido con una red sintética de 5.000 personas y 20.000 vínculos (`tests/domain/performance.test.ts`
y prueba manual en la app): construir el grafo ~0,1 s · layouts < 0,03 s · personas clave ~0,5 s
(intermediación estimada por muestreo por encima de 600 personas) · comunidades ~0,15 s ·
zoom y arrastre a ~60 fps.

## Atajos

| Atajo | Acción |
|---|---|
| Ctrl+K | Buscar personas o círculos |
| Ctrl+P | Modo presentación |
| Ctrl+Z / Ctrl+Shift+Z | Deshacer / rehacer |
| Ctrl+1…4 | Red · 3D · Árbol familiar · Análisis |
| Ctrl+O | Importar JSON |
| Ctrl+Shift+E | Exportar JSON |
| Ctrl+E / Ctrl+Alt+E | Exportar imagen PNG / SVG |
| Supr | Borrar lo seleccionado (con deshacer) |
| Doble clic en el fondo | Nueva persona |
| Mayús + arrastrar | Conectar dos personas |
| Ficha → «Nuevo vínculo» | Conectar buscando a la persona por nombre |
| Ficha → lápiz en un vínculo | Editar ese vínculo (tipo, cercanía, etiqueta) |
| Esc | Salir del modo presentación |
