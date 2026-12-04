# Changelog

Cambios de **este repositorio** respecto del upstream
[`deepseek-ai/deepseek-harness`](https://github.com/deepseek-ai/deepseek-harness). El historial del proyecto
original no se repite aquí; para eso está su propio repositorio.

El formato sigue [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/). La versión del fork es la del
upstream más un sufijo `-linux.<n>`, y cada entrada nombra el Release del upstream sobre el que se rebasó.

## [Sin publicar]

Base: upstream `dsh` 0.2.3-alpha.3 (tag `dsh-v0.2.3-alpha.3`).

### Sincronizado

- Rebase sobre `origin/master` sin commits nuevos: el upstream sigue en `dsh-v0.2.3-alpha.3` y su última tag
  publicada es la misma, así que ningún parche del port quedó obsoleto.
- AppImage recompilada desde ese árbol (2026-12-04) y `linux-unpacked` regenerado con `resources/dsh` y
  `resources/runtime/primary-runtime/dependencies/node/bin/node`. No es byte a byte igual a la del Release: el
  AppImage no es reproducible (metadatos y marcas de tiempo de squashfs), y el asset publicado sigue siendo la
  descarga canónica.

### Corregido

- El empaquetado invocaba pnpm como `node <npm_execpath>`, así que con un pnpm nativo (`@pnpm/exe`) Node intentaba
  parsear el binario ELF y el build moría en su primera etapa. `package-target.ts` y `flock-entry.ts` usan ahora
  `scripts/pnpm-invocation.ts`, que ejecuta el binario directamente y solo pasa por Node un entrypoint JavaScript.
- `package-target.spec.ts` afirmaba que `linux-x64` era un target no soportado; ahora comprueba que se rechaza un
  nombre desconocido y que `linux-x64` exige un host Linux.

## [0.2.3-alpha.3-linux.1] — 2026-12-03

Base: upstream `dsh` 0.2.3-alpha.3 (tag `dsh-v0.2.3-alpha.3`).

### Añadido

- Objetivo de empaquetado `linux-x64` con AppImage: `electron-builder` genera la AppImage sin firmar con
  `executableName = deepseek-harness`, icono y categoría `Development`.
- Lanzador CLI `apps/desktop/cli/dsh-linux`: contraparte POSIX de `dsh` y `dsh.cmd`, copiada como
  `runtime/cli/bin/dsh` con permisos `0755`.
- `README-LINUX.md`, este `CHANGELOG.md` y el puntero en `README.md` y `README.zh.md`.
- Release [`dsh-linux-v0.2.3-alpha.3`](https://github.com/DR-Vexhive-SG/deepseek-harness-linux/releases/tag/dsh-linux-v0.2.3-alpha.3)
  con la AppImage y su `.sha256`.

### Cambiado

- `linux-x64` se acepta como target en auto-update, targets/paquetes y almacén de releases, pero la ruta de
  publicación y el tipo `DesktopPublishRoute` solo admiten targets con workflow de empaquetado y rechazan
  `linux-x64` con un mensaje explícito.
- `RequestSchema` de `publish-desktop-ci.ts` ya no enumera `linux-x64`.

### Corregido

- `sharp`/`libvips` provocaba un segfault al decodificar imágenes dentro del runtime C++ de Electron: en Linux
  empaquetado el Host corre bajo el Node standalone del runtime.
- `checkKoffi()` ya no hace `unload()` en Linux: cerrar ese handle libera `libc` y rompe la siguiente llamada a
  `libvips`.
- `require('internal/…')` fallaba con el Node standalone: el resolver usa `require()` directo cuando
  `process.versions.electron` es `undefined`.

### Limitaciones

- Solo x64; no hay build `arm64`.
- Sin firma ni auto-actualización: no existe workflow `linux-package.yml`, así que la AppImage se adjunta a mano a
  un Release.
- Validado en Fedora 44 KDE Wayland; sin probar en X11, GNOME ni otras distribuciones.

## Cómo se mantiene

- Cada sincronización con el upstream añade una entrada arriba con el Release del upstream y lo que cambió en el
  port, tal como describe [README-LINUX.md](README-LINUX.md#sincronizar-con-el-upstream).
- Las entradas publicadas no se editan; los errores se corrigen en una entrada nueva.
