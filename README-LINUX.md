# DeepSeek Harness para Linux (fork)

Este repositorio es un **fork de [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (`dsh`)** que
añade un objetivo de empaquetado **`linux-x64`** con **AppImage**, para ejecutar el harness completo —incluido su
agente y sus herramientas— directamente en Linux, sin depender de la Web UI ni de un servidor remoto.

- Base: `dsh` **0.2.3-alpha.3** (tag [`dsh-v0.2.3-alpha.3`](https://github.com/deepseek-ai/deepseek-harness/releases/tag/dsh-v0.2.3-alpha.3)), licencia **MIT** (ver [LICENSE](LICENSE)).
- Plataforma soportada por este fork: **Linux x86_64** (probado en Fedora 44 KDE Wayland).
- No se modifica nada de macOS ni Windows: el port es aditivo y su comportamiento previo queda intacto.

## Por qué existe este fork

El proyecto original publica instaladores solo para **macOS y Windows**; no hay un artefacto de escritorio para
Linux. Por dentro el harness sí funciona en Linux —la CI, el modo headless y las herramientas de shell lo usan—,
pero eso no le da a nadie una aplicación instalable: hoy hay que compilar el repo entero a mano.

Este repositorio llena ese hueco: **un artefacto ejecutable y reproducible para Linux x86_64**, sin tocar el
núcleo del agente. No es una bifurcación de funcionalidades; es un port de empaquetado lo más fino posible, con
todos los cambios concentrados en la capa de escritorio, para que el día que el upstream publique su propio target
de Linux este fork se pueda retirar sin dejar deuda.

Cada diferencia con el upstream se documenta abajo con su motivo, no solo con su efecto.

## Estado verificado

En la máquina de referencia (Fedora 44, Node 24, pnpm) el port pasa:

- Las **8/8 compuertas** de build y el `typecheck` del repo.
- `pnpm install --frozen-lockfile`.
- El empaquetado completo y el smoke del runtime empaquetado.
- La AppImage generada (**~417 MB**) arranca la GUI y abre una sesión de agente funcional.
  El único `ERROR` del log es `mime_util_xdg`, inocuo en un escritorio sin `xdg-mime` configurado.

## Diferencias con el upstream

Resumen; el detalle de cada fila está en las subsecciones siguientes.

| | Upstream [`deepseek-ai/deepseek-harness`](https://github.com/deepseek-ai/deepseek-harness) | Este repositorio |
|---|---|---|
| Instaladores de escritorio | macOS (arm64/x64) y Windows x64, con auto-actualización | + AppImage `linux-x64`, **sin firmar y sin auto-actualización** |
| Distribución del artefacto | workflows de release de GitHub | Release manual: AppImage y su `.sha256` como assets |
| Ruta de publicación automática | targets con workflow de empaquetado | rechaza `linux-x64` con un mensaje explícito |
| `dsh` dentro del paquete | dentro de `app.asar` | fuera del ASAR (`resources/dsh`) en Linux |
| Proceso Host | runtime C++ de Electron | Node standalone incluido en el runtime (en Linux empaquetado) |
| Núcleo del agente, plugins y proveedores | — | sin cambios |
| Documentación | README y `docs/` del proyecto | + `README-LINUX.md` (este documento) y [CHANGELOG.md](CHANGELOG.md) |

Todo el soporte de Linux está concentrado en la capa de empaquetado de escritorio; no se toca el núcleo del agente.

### 1. Objetivo `linux-x64` en el pipeline de release

- `apps/desktop-publisher/src/*`: `linux-x64` se acepta como target en auto-update, targets/paquetes y
  almacén de releases; la ruta de publicación y el tipo `DesktopPublishRoute` solo admiten targets con
  workflow de empaquetado y rechazan `linux-x64` con un mensaje explícito.
- `apps/desktop/scripts/desktop-upload-plan.ts`, `upload-target.ts`, `package-target.ts`: el target
  `linux-x64` entra en el plan de subida, en la lista de targets soportados y en el empaquetado local;
  `publish-desktop-ci.ts` no lo admite en su esquema de ruta.
- `apps/desktop/package.json`: scripts nuevos
  `package:linux:x64`, `package:linux:x64:unsigned` y `package:linux:x64:dir`.

### 2. Lanzador CLI `apps/desktop/cli/dsh-linux`

Script POSIX que resuelve enlaces simbólicos y ejecuta el CLI instalado con `ELECTRON_RUN_AS_NODE=1`, apuntando al
`bin` del runtime y al `cli.js` de `@deepseek-ai/dsh-desktop-host`. Es la contraparte Linux de `dsh` (macOS) y
`dsh.cmd` (Windows), y `prepare-cli.ts` lo copia como `runtime/cli/bin/dsh` con permisos `0755`.

### 3. electron-builder en Linux

- `linux.target = ['AppImage']`, `executableName = 'deepseek-harness'`, icono `resources/icon.png` y
  `category = 'Development'` (aparece en el menú del escritorio como aplicación de desarrollo).
- No hay canal firmado para Linux: `package:linux:x64:unsigned` reutiliza los valores locales de macOS
  (`localMacOSPackageEnvironment()`) en vez de leer un `.env` de release de otra plataforma, y no valida el
  entorno de política de despliegue.

### 4. `dsh` fuera del ASAR en Linux

El Host de Linux corre bajo el **Node standalone del runtime**, y ese Node no puede leer archivos dentro de un
archivo ASAR. Por eso, en Linux:

- `electron-builder-config.mjs` **no** empaqueta `dsh` dentro de `app.asar`; lo publica como
  `extraResources` en `resources/dsh`, junto con `resources/dsh/node_modules` (con los enlaces de pnpm que
  resuelven dentro de la copia).
- `main.ts` resuelve `runtimeDsh()` a `resources/dsh` cuando existe, y cae al valor de desarrollo/ASAR solo como
  respaldo.
- `smoke-packaged-runtime.ts` comprueba el layout `linux-unpacked`, `resources/` (no `Resources/`), el
  ejecutable `deepseek-harness` y la ruta `resources/dsh`; `smoke-prepared-runtime.ts` y el fixture
  `runtime-payload-smoke.mjs` leen `sharp` desde ese directorio preparado, no desde el ASAR.

### 5. Host bajo el Node standalone (sharp/libvips)

Dentro del runtime C++ propio de Electron, la `libvips` precompilada de `sharp` **revienta (segfault)** al
decodificar imágenes en Linux. Por eso:

- `main.ts` (`runtimeNode()`) usa, en Linux empaquetado, el Node del runtime
  (`resources/runtime/primary-runtime/dependencies/node/bin/node`) como ejecutable del Host y de sus procesos
  hijo, con respaldo a `process.execPath`.
- El smoke de `sharp` repite la prueba con ese mismo Node standalone.
- `checkKoffi()` ya no hace `unload()` en Linux: `koffi.load(null)` mapea la propia imagen del proceso y cerrar
  ese handle libera `libc`, lo que provoca un segfault en la siguiente llamada a `libvips`.

### 6. Resolución de módulos internos

`packages/boot/app-boot/src/profile-resolution/resolver.ts`: Electron rechaza `require('internal/…')` incluso con
`--expose-internals`, así que el shell lo resuelve mediante el addon `node-addon-require-builtin`. Un Node
standalone (el que usa Linux) sí expone esos módulos: cuando `process.versions.electron` es `undefined`, el
resolver usa `require()` directo, sin el addon.

### 7. Herramientas de build

- `prepare-runtime.ts` / `prepare-dsh.ts`: en Linux el ejecutable de Electron está en la raíz del archivo
  (`electron`), no dentro de `Electron.app`; el helper `NODE`/`executable` elige la ruta según la plataforma del
  host.
- `desktop-toolchain-preflight.ts`, `package-target.ts`, `desktop-build-paths.mjs`,
  `desktop-package-environment.*`: aceptan `linux` como plataforma, exigen un host Linux para `linux-x64` y
  resuelven las rutas de build/artefactos del target.
- `package-target.ts` y `flock-entry.ts` invocan pnpm con `scripts/pnpm-invocation.ts`: un pnpm nativo
  (`@pnpm/exe`, lo que instala el instalador de pnpm) se ejecuta directamente, y solo un entrypoint JavaScript
  pasa por Node. Sin eso, `node <binario ELF>` falla con `SyntaxError: Invalid or unexpected token` en la primera
  etapa del empaquetado.

## Descarga

Release: [dsh-linux-v0.2.3-alpha.3](https://github.com/DR-Vexhive-SG/deepseek-harness-linux/releases/tag/dsh-linux-v0.2.3-alpha.3),
con la AppImage sin firmar (417 MB) y su `.sha256`:

```
9143969dd64a876e677ab6a296a0189def765dbff63caa10118910f43bacede5  deepseek-harness-0.2.3-alpha.3-linux-x86_64-unsigned.AppImage
```

```sh
sha256sum -c deepseek-harness-0.2.3-alpha.3-linux-x86_64-unsigned.AppImage.sha256
```

## Instalación en Linux

### Requisitos del sistema

- **x86_64** con escritorio y sesión gráfica (probado en KDE Wayland; X11, GNOME y otras distribuciones no se
  han probado).
- Una **glibc moderna**: el runtime usa Electron 44, que necesita una glibc de 2022 o posterior.
- Bibliotecas de escritorio que Electron carga en tiempo de ejecución: GTK 3, NSS, ALSA, GBM, DRM, X11/XCB y
  AT-SPI. El comando de cada distribución está abajo.
- **FUSE 2** (`libfuse.so.2`) para ejecutar la AppImage sin extraerla; sin FUSE también funciona (ver abajo).
- Espacio en disco: ~500 MB para la AppImage y ~1 GB para el runtime extraído; 8 GB de RAM recomendados si vas
  a usar modelos locales.
- No se necesita clave de API de DeepSeek para arrancar la app; sí para usar modelos remotos.

### Dependencias del sistema

Fedora / RHEL:

```sh
sudo dnf install fuse fuse-libs gtk3 nss alsa-lib mesa-libgbm libdrm libxkbcommon \
  libXcomposite libXdamage libXrandr libXfixes libXext libxcb at-spi2-core cups-libs pango
```

Debian / Ubuntu (en 24.04 y posteriores `libasound2` se llama `libasound2t64`):

```sh
sudo apt install libfuse2 libgtk-3-0 libnss3 libasound2 libgbm1 libdrm2 libxkbcommon0 \
  libxcomposite1 libxdamage1 libxrandr2 libxfixes3 libxext6 libxcb1 libatk-bridge2.0-0 \
  libcups2 libpango-1.0-0
```

Arch / Manjaro:

```sh
sudo pacman -S fuse2 gtk3 nss alsa-lib mesa libdrm libxkbcommon libxcomposite \
  libxdamage libxrandr libxfixes libxext libxcb at-spi2-core cups pango
```

### Instalar la AppImage

1. Descarga la AppImage y su `.sha256` desde el [Release](#descarga).
2. Verifica el checksum y dale permiso de ejecución:

```sh
sha256sum -c deepseek-harness-0.2.3-alpha.3-linux-x86_64-unsigned.AppImage.sha256
chmod +x deepseek-harness-0.2.3-alpha.3-linux-x86_64-unsigned.AppImage
```

3. Mueve el archivo a un directorio estable (por ejemplo `~/.local/bin`) y ejecútalo desde ahí.

La AppImage **no está firmada**: no lleva firma GPG ni minisign. El único control de integridad es el SHA-256 del
Release; si el checksum no coincide, no la ejecutes.

### Primera ejecución

```sh
~/.local/bin/deepseek-harness-*.AppImage --no-sandbox
```

`--no-sandbox` evita el sandbox de Chromium en kernels con `unprivileged_userns_clone` restringido, lo habitual en
Fedora y Ubuntu recientes. La app abre la ventana del harness y guarda su perfil en `~/.dsh` (configuración,
proveedores y sesiones), igual que en macOS y Windows.

Sin FUSE:

```sh
./deepseek-harness-*.AppImage --appimage-extract
./squashfs-root/AppRun --no-sandbox
```

### Integración con el escritorio

La AppImage incluye su archivo `.desktop` y su icono. Para que aparezca en el menú de aplicaciones:

- Con [`AppImageLauncher`](https://github.com/TheAssassin/AppImageLauncher) (o `appimaged`), la primera ejecución
  ofrece integrarla.
- A mano, extrae el `.desktop` y el icono y cópialos en tu directorio de usuario:

```sh
./deepseek-harness-*.AppImage --appimage-extract '*.desktop'
./deepseek-harness-*.AppImage --appimage-extract '*.png'
mkdir -p ~/.local/share/applications ~/.local/share/icons/hicolor/512x512/apps
cp squashfs-root/*.desktop ~/.local/share/applications/
cp squashfs-root/*.png ~/.local/share/icons/hicolor/512x512/apps/deepseek-harness.png
```

Si el `.desktop` generado apunta a una ruta temporal, ajusta `Exec=` a la ruta definitiva de la AppImage y añade
`--no-sandbox %U`.

### Actualizar

No hay auto-actualización en Linux: descarga la AppImage del Release más reciente, verifica su SHA-256 y reemplaza
el archivo. El perfil `~/.dsh` se conserva entre versiones.

## Compilar

```sh
# en la raíz del repo
corepack enable            # o instala pnpm 10
pnpm install --frozen-lockfile

cd apps/desktop
pnpm run package:linux:x64:unsigned
```

La AppImage queda en:

```
apps/desktop/.desktop-build/targets/linux-x64/unsigned-artifacts/deepseek-harness-0.2.3-alpha.3-linux-x86_64-unsigned.AppImage
```

`pnpm run package:linux:x64:dir` genera solo el directorio `linux-unpacked` (útil para depurar el empaquetado sin
crear la AppImage). Si quieres reutilizar los artefactos ya preparados, `DSH_DESKTOP_PACKAGING_REUSE=1` evita
recomprimir.

## CLI

El CLI instalado por el paquete queda en `resources/runtime/cli/bin/dsh` y se ejecuta con:

```sh
./squashfs-root/resources/runtime/cli/bin/dsh --help
```

En un checkout de desarrollo se puede usar `apps/desktop/cli/dsh-linux` de la misma forma.

## Sincronizar con el upstream

Este fork se mantiene como una capa de commits encima del upstream: se rebasa (`rebase`), no se fusiona (`merge`),
para que el historial propio quede agrupado y el árbol se pueda descartar entero cuando el upstream publique su
propio target de Linux.

```sh
git remote add upstream https://github.com/deepseek-ai/deepseek-harness.git   # si no existe
git fetch upstream
git log --oneline HEAD..upstream/master
git rebase upstream/master                   # reaplica los commits del port
pnpm install --frozen-lockfile               # si cambió el lockfile
cd apps/desktop && pnpm run package:linux:x64:unsigned
```

Después de rebasar:

- Comprueba que el port sigue completo: `grep -rn "linux-x64" apps/desktop apps/desktop-publisher`.
- Repite las compuertas del repo (las mismas de la sección [Estado verificado](#estado-verificado)).
- Anota la sincronización en [CHANGELOG.md](CHANGELOG.md): commit del upstream, fecha y cualquier parche del port
  que haya quedado obsoleto.

Reglas:

- Un commit por tema; los cambios de publicación, empaquetado y runtime se pueden rebasar por separado.
- Nada de fusionar el upstream en `master`: el port deja de ser legible si el historial se mezcla.
- Si un cambio del upstream hace innecesario un parche del port, se elimina en su propio commit y se anota.

## Devolver el cambio al upstream

Este fork **no** puede abrir un pull request en el proyecto original: su
[CONTRIBUTING.md](https://github.com/deepseek-ai/deepseek-harness/blob/master/CONTRIBUTING.md) dice que todavía no
aceptan PRs externos, y el repositorio tiene los Issues deshabilitados. El canal oficial para contribuir sin código
son las GitHub Discussions:

- **Ideas**: proponer un target de escritorio para Linux (AppImage) como funcionalidad del proyecto.
- **Show Your Plugins!**: mostrar este AppImage como build ejecutable del harness.
- **Q&A**: dudas de instalación en Linux.

Por eso el trabajo se devuelve como **propuesta en Discussions** —con la AppImage, este documento y el SHA-256 como
prueba— y no como PR: un PR en un repositorio que no los acepta se cierra sin revisión y no ayuda a nadie. Si el
upstream abre PRs externos o publica su propio target de Linux, este fork se retira o se reduce a lo mínimo.

Propuesta publicada: [Discussions #14852 — Desktop target for Linux: AppImage build of `dsh`](https://github.com/deepseek-ai/deepseek-harness/discussions/14852)
(categoría *Ideas*). Las respuestas del equipo se siguen desde ese hilo, no desde este fork.

## Limitaciones de este fork

- Solo **x64**: no hay build `linux-arm64`.
- **Sin firma ni auto-actualización**: no hay canal de release firmado para Linux ni workflow
  `linux-package.yml` en `.github/workflows/`. Por eso `linux-x64` no forma parte del mapa
  `desktopPackageWorkflows` y la publicación automática lo rechaza con un mensaje explícito: la AppImage se
  produce en local y se adjunta a mano como asset de un GitHub Release, junto con su SHA-256.
- El Host depende del **Node standalone** incluido en el runtime; si se elimina de `resources/runtime`, el Host cae
  a `process.execPath` y `sharp` puede provocar un segfault al decodificar imágenes.
- El port se validó en Fedora 44 KDE Wayland; no se probó en X11, GNOME ni otras distribuciones.

## Soporte comercial

Si tu equipo necesita el harness con un target de Linux dentro de su propia infraestructura, ofrezco
consultoría de portabilidad y empaquetado a medida: el target `linux-x64` con build reproducible, la AppImage
firmada con tu clave, el runtime y los CLIs vendorizados por plataforma, y el workflow de release en tu CI.

- Alcance típico: port, build reproducible, smoke test y documentación en una rama que puedas mergear o retirar.
- Contacto: `vexhive@tuta.io` con el repo, la distribución de destino y el formato que necesitas
  (AppImage, `.deb`, `.rpm`).
- El código es **MIT**: un build o un fork privado tuyo no necesita licencia comercial; lo que se paga es el
  trabajo de port y soporte, no una licencia de uso.

## Créditos y licencia

Todo el trabajo original es de **DeepSeek AI** y los contribuidores de
[deepseek-ai/deepseek-harness](https://github.com/deepseek-ai/deepseek-harness), publicado bajo licencia **MIT**.
Este fork solo añade el port a Linux descrito arriba; conserva el aviso de copyright y la licencia originales
(ver [LICENSE](LICENSE) y [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)).

La documentación de uso general del harness (arquitectura de plugins, configuración, proveedores) está en el
[README original](README.md) y en [docs/](docs/).
