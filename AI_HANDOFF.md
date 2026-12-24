# AI_HANDOFF.md — 2J Fitness Center

## Archivar y eliminar rutinas del socio — 2026-12-24 (rama `feat/archive-other-routines`, sin desplegar)

- `lib/routine-archive.js` (reglas) y `components/RoutineActions.jsx` (menú ⋯, confirmación, «Rutinas archivadas»), en Empezar entrenamiento y en Biblioteca → Rutinas. El editor de rutina borra por la misma vía: no volver a escribir el borrado a mano.
- La marca es `S.archivedRoutines {id: fecha}`, no un campo de la rutina: `member-routine` escribe un objeto nuevo y la perdería. Lo que usa el plan actual se muestra siempre y no se puede archivar.
- Borrar limpia también las copias de deshacer del Coach: recuperarlas subiría un id borrado y el servidor lo rechaza (`ENTITY_DELETED`).

## Producción — 2026-12-24: `3f4dbe1`, rollback `ad51dcd`

- Dos intentos se deshicieron solos: `7816ce4` (301 de nginx en `/api/calendar`) y el primero de `3f4dbe1` (el manifiesto esperaba 403 y sin sesión es 401). `-PrepareOnly` no prueba esas rutas: pasarlas antes contra la imagen del API detrás de nginx.
- Apagados en producción: `CALENDAR_FEED_ENABLED`, `ASSISTANTS_ENABLED`. Encenderlos exige editar el `.env` del servidor.

## Calendario y asistentes — 2026-12-22 (desplegado en `3f4dbe1`, apagados)

- `docs/CALENDAR.md` (`CALENDAR_FEED_ENABLED`) y `docs/ASSISTANTS.md` (`ASSISTANTS_ENABLED`): apagados por defecto y con alta de cada socio. Archivos propios (`calendar.json`, `assistants.json`), fuera de Sync V2.
- El alcance de los asistentes es una decisión del propietario: solo entrenos, solo lectura. No añadir campos a `api/assistant/tools.js` sin otra.
- Una carpeta nueva en `api/` necesita su `COPY` en `api/Dockerfile`: sin él las pruebas pasan y la imagen no arranca.
- En `web/nginx.conf`, no añadir `location /api/algo/ {` con `proxy_pass`: nginx contesta entonces `/api/algo` con un 301 propio. Por eso se deshizo sola la publicación de `7816ce4` (2026-12-23); ahora es un patrón, con prueba en `hardening.test.jsx`.

## Inicio de sesión desde otra web — 2026-12-22 (desplegado en `3f4dbe1`)

- `verifyGate` (`api/server.js`) exige JSON y, si hay `Origin`, que sea el de `ORIGIN` (403 `origin_rejected`). Antes, otra web podía dejar al socio dentro de la cuenta del atacante (passkey y QR). Toda ruta nueva que abra una sesión con un `POST` de la app debe ir envuelta en `verifyGate`. Pruebas en `api/test/login-csrf.test.js`.

## Margen si 2J Hub no responde (F35 de 2J Hub, H-153) — 2026-12-17 (desplegado en `3f4dbe1`, apagado)

- `PLATFORM_OUTAGE_GRACE_HOURS` (0–24, apagado por defecto): durante una caída del Hub, se mantiene el último nivel verificado hasta 24 h. Una suspensión, un rechazo o una incoherencia siguen bloqueando al momento. Detalle en `docs/PLATFORM_HUB_F9B_RECONCILIATION.md` §13.
- Toda vía de degradación pasa por `degraded(..., { outage: true })` en `capabilities.js`: una ruta nueva que degrade sin esa marca no tendrá margen (bien), y no debe usar `user.platformGrant` directamente.

## Actualizaciones de seguridad — 2026-12-17 (producción `ad51dcd`, rollback `302535b`; en `main`)

- `SDK_VERSION` en `api/coach/adapters/claude.js` se cambia a mano al subir el Claude Agent SDK.
- `exceljs` no tiene versión corregida: no usarlo para leer archivos de usuarios.
- Pendientes aparte: passkeys y `web-push` mayores (PR 118), Vitest 5 (PR 8).

## Correcciones de Centros V2 — 2026-12-17 (producción `302535b`, rollback `45dee63`)

- `entry.cap {from,to}`: el lugar no daba el peso del plan. Toda lectura que elija carga usa `sessionsFor` o `lastLoadEntryFor`, que ya lo tienen en cuenta; `lastEntryFor` es solo para mostrar.
- Cambiar un ejercicio en una sesión: siempre `swapInSession` (`routine-adapt.js`), no `swapLive` ni `swapEntryExercise` a mano.
- Cerrar una hoja desde fuera: `dismissSheet`, no `closeSheet` (respeta `locked` y `guard`).
- El despliegue de `ff88705` falló y se deshizo: la comprobación fijaba un máximo de 19 tipos de material y 2J tiene 20. El tope es ahora la lista de tipos de la app y el ensayo prueba un centro con todos.

## Centros de entrenamiento V2 — 2026-12-17 (producción `45dee63`, rollback `32aaedf`; en `main`)

- Diseño, datos y reglas en `docs/TRAINING_LOCATIONS_V2.md`. Pruebas en `lib/training-places.test.js`, `views/place-gate.test.jsx` y `api/test/place-gate.test.js`.
- Todo inicio de rutina pasa por `placeGate` (`PlaceAdapt.jsx`): un camino nuevo para empezar debe usar `startFlow`, no crear `S.active` a mano.
- El lugar de una sesión es `S.active.gym`, fijado al empezar; `activeGymProfile(S)` ya lo tiene en cuenta. Para planificar (IA, rutinas) se usa `planningGymProfile(S)`.
- El inventario de 2J lo mantiene el administrador en la app (ya tiene datos). Lo que no esté detallado funciona por categorías.

## Aspecto nuevo y carga ligera — 2026-12-16 (versión `32aaedf`, rollback `3ff54c8`; en `main`)

- `src/appearance.css` es la última hoja (`main.jsx`) y contiene el rediseño; fuentes y foto en `src/look/` (DM Sans y Barlow Condensed, OFL; foto derivada de una de dominio público). Sin Google Fonts. Reglas fijadas en `lib/appearance.test.js`.
- Solo Inicio, Entrenar y acceso van en el arranque; el resto con `screen()` (`lib/screen.jsx`) y precarga a los 4 s. El CSS de componentes se importa en `screen-styles.js`, en orden fijo: no importar CSS desde una pantalla, cambia el orden de la cascada.
- Las instrucciones de ejercicios ya no van en el catálogo compilado (`vite.config.js` `exerciseSteps`): llegan con `loadSteps()` (`i18n.js`).
- `sheet-history.js`: un `<a href="#/x">` también dispara `popstate`; solo cuenta como Atrás si la dirección es la de la guarda.

## Versión `3ff54c8` — 2026-12-16 (rollback `043cb41`; en `main`)

- Incluye las dos notas siguientes y el código de 2J Hub, apagado. `sync-client.js` no puede cambiar (el ensayo de entrega lo rechaza): lo que haga falta alrededor va en `CompactSyncClient` (`sync-storage.js`).
- Desplegado en `3ff54c8`: inicio sin conexión (`sw.js` solo guarda como inicio la raíz o `index.html`, y solo borra cachés propias) y `weekProgress()` en `history.js` como única cuenta de la semana (días, no sesiones).

## IA del entrenador y ajustes — 2026-12-16 (sobre producción `5630ef2`)

- Modelo de la IA del personal: `trainerAI.modelOf()/fallbackOf()` (`sonnet`/`haiku` si el propietario no eligió) y `EFFORT='low'`; nunca `model: null`, que arranca el modelo mayor del runtime. El Coach del socio no cambia.
- Tiempos en `ai-run.js` `POLICIES`: `trainer_routine` (150 s por llamada, 6 min en total, 1 timeout y pasa al respaldo) y `staff_question` (60 s / 110 s; la pantalla espera 120 s).
- `protocol-gate.js`: `snapEffort` y `settle` llevan series, repeticiones, descanso y esfuerzo al límite permitido y se vuelve a validar; `bundle.protocol.adjusted` dice cuántos ejercicios. Restricciones, ejercicios y volumen semanal siguen volviendo al modelo.
- El front espera con `waitForJob` (`trainer-ai-api.js`): un fallo de red o 5xx no termina la espera, un 4xx sí.
- Ajustes → Durante el entreno: las pantallas hijas vuelven a `/settings/training#more`. `/settings#data` sigue conteniendo exportar y eliminar (lo usa 2J Hub).

## Organizar el plan del socio — 2026-12-16 (sobre `1f4bede`; va en la misma entrega que la nota de abajo)

- `api/lib/plan-organize.js` (puro) + `POST /api/trainer/member-program-merge`, `member-program-delete` y `routineIds` en `member-routine-delete`: `requireTrainer` + `memberFor` + recibos Sync V2, sin copias de rutinas y con el contenido retirado en `programVersions`/`routineVersions`. Interfaz en `frontend/src/views/trainer/PlanOrganizer.jsx` desde `TrainerClientPlan.jsx`.
- La misma rama incluye las fotos de programas guiados y la cancelación real de trabajos del Coach al retirar el consentimiento (`api/coach/jobs.js`). Ese fallo sigue en producción hasta el próximo despliegue.
- PR #82, #61, #31 y #73 cerrados sin borrar sus ramas. La de #61 (`9377e51`) debe conservarse: la usa `api/scripts/compare-capabilities-consumers.mjs`. 2J Hub prohíbe vincular por email (lo que hacía #82).

## Ejercicios del centro + modo de la app — 2026-12-03 (rama `feat/center-library-simple-mode`, base `3531c74`; DESPLEGADO el 2026-12-03 en `2d5001323655e2089cc360dbf88c532159130cea`, rollback `3531c74`; sin push)

- **Filtro del centro:** con el perfil oficial 2J activo, Biblioteca, selector «Añadir ejercicio», biblioteca completa y hoja de familia arrancan mostrando solo lo compatible con el inventario oficial (`gymFilterDefault` en `lib/gym-profiles.js`; `useGymFilter`/`GymFilterChip`/`GymFilterHidden` en `components/GymProfile.jsx`). Un toque en «Compatible con este lugar» o en «N más necesitan material…» enseña el resto. Casa/Hotel/perfiles propios siguen como antes (todo, compatibles primero). Favoritos, recientes y «elegidos» nunca se filtran. No cambia datos, historial, rutinas, swap, Coach ni Sync V2.
- **Inventario:** NO se tocó `DEFAULT_2J_EQUIPMENT` (sigue incluyendo kettlebell: programas Premium/starter oficiales usan ejercicios de kettlebell). Quitar material es decisión del propietario desde el editor admin del perfil 2J. Con el inventario por defecto quedan 4.825 de 5.538.
- **Modo de la app:** `S.ux.mode === 'simple'` (`isSimpleMode`/`setAppMode` en `lib/features.js`), interruptor Simple/Completa en Ajustes. Simple = preset «Solo entrenar» + barra inferior sin Social ni Perfil (Perfil desde la cabecera de Ajustes, Social desde una fila) + vista de entreno simple; `S.ux.before` guarda los interruptores previos y se restauran al volver a Completa. Un alta nueva que termina en «Solo entrenar» empieza en modo simple. Mismo `S.ux`, sin segundo sistema de preferencias.
- **Material por lugar (segundo commit):** el filtro arranca activo en TODOS los lugares (`gymFilterDefault`), no solo en 2J. Casa, Hotel y los lugares propios se crean y su material se marca desde cualquier selector de lugar (Biblioteca, «Añadir ejercicio», Entrena con 2J), ya no solo desde Ajustes; el inventario oficial 2J sigue siendo solo de admin en Ajustes. Entrena con 2J deja fuera los entrenamientos cuyo material falta en su mayor parte (`gymRoutineFits`: nivel `requires`; los `partial` se quedan) con chip y aviso para mostrarlos; entreno en curso, recientes y enlaces directos usan el catálogo entero. Entrena con 2J no se pudo abrir en navegador (el modo demo no tiene API): cubierto solo por tests.
- **Validación local:** frontend 2060/2063 en la pasada completa; los 3 restantes (`adaptive`, `my-metrics`, `v2`) son timeouts de 5 s bajo carga y pasan aislados. Build OK, `git diff --check` OK, comprobado en navegador (demo, 375 px). API sin cambios, no ejecutada.

## Webhooks salientes — 2026-11-05 (en PR, NO desplegado, desactivados)

- Implementados según `docs/WEBHOOKS_SECURITY_REVIEW.md`: `api/webhooks/` (alta/baja/rotación por socio, envío HTTPS con IP fijada, sin redirecciones, firma HMAC-SHA256 con ventana de 300 s, reintentos acotados, registro sin cuerpo, borrado con la cuenta). Apagados salvo `WEBHOOKS_ENABLED=1`; interfaz en Ajustes → Webhooks (`frontend/src/views/WebhookSettings.jsx`), visible solo si el servidor los tiene activos. Campos fijos aprobados: solo tipo, id, marca temporal y fecha (`workout.finished`, `weighin.recorded`).

## Series piramidales — 2026-11-05 (en PR, NO desplegado)

- Opción por ejercicio de rutina `pyramid: true` (desactivada por defecto; ausente = comportamiento anterior). Las cargas suben hasta el pico en el centro y bajan; sustituye a la descarga si ambas están activas. Sin cambios en volumen ni progresión cuando está apagada (`frontend/src/lib/history.js`: `pyramidWeights`; pruebas en `frontend/src/lib/pyramid.test.js`). Sin clave de estado nueva.

## Ola openGym (waves) — 2026-11-05 (en main, NO desplegado)

- Mergeados en `main`: repetir rutina de un entreno finalizado hoy (#96), aviso opt-in al llegar al gimnasio con ubicación solo en el dispositivo (#97), aviso hablado al terminar el descanso, desactivado por defecto (#99), y revisión de seguridad de webhooks con primitivas desactivadas, sin rutas (#98; `docs/WEBHOOKS_SECURITY_REVIEW.md`). Los webhooks siguen apagados; el envío y la configuración requieren decisión del propietario.

## Preparación de integración Búnker — 2026-10-24 (sin runtime)

- Se preparó en la rama `codex/bunker-evolution-export-staging` un contrato **propuesto, de solo lectura y no implementado** para la vista Home «Mi evolución», basado en D10 y D43 del registro: `docs/BUNKER_HOME_MIEVOLUCION_EXPORT_CONTRACT.md`. Búnker conserva `data/state-<uid>.json` y los originales; no hay ruta nueva, migración ni borrado. El contrato excluye PII/notas/fotos y deja transporte/auth y consentimiento sujetos a alineación con Platform.
- Se documentó el perfil de Búnker para Platform staging PR #89 en `docs/BUNKER_STAGING_PROFILE.md` y `ops/staging/bunker.env.example`. Conforme a A52, usa `app.2jfit.com` y requiere `DOMAIN=2jfit.com` en el script de Platform. El perfil solo contiene ajustes no secretos y exige usuarios sintéticos; el script Platform revisado estaba en Draft y su `BUNKER_REF` estaba marcado ASSUMED. No se ejecutó ni se preparó ningún servidor.
- H13 PR #63 se volvió a revisar el 2026-10-24: su contenido actual incluye implementación en `agent/claude/2J-H13-ASSISTED-LINK` (HEAD `2a426789188679b86205ccfa12b1865f8df4e3c8`), no solo diseño documental. Los 17 tests focalizados pasan localmente y los checks CI `api`, `test`, `api-image` están verdes. La revisión encontró bloqueos de diseño: solicitudes/recibos se persisten en `db.json` sin cifrar aunque §5 exige el store cifrado de `platform-proof`; el listado de solicitudes devuelve `note` libre aunque §4 dice que el emisor solo ve los identificadores P/U; y el step-up para ascender a admin es opcional (`ADMIN_PROMOTION_STEP_UP` desactivado por defecto) aunque §5 lo exige. No se modificó la rama de Claude. El registro local disponible declara D01–D274 y A01–A25; no contiene A29. La restricción «solo propietario y Pedro Guerra pueden emitir» sí consta en la solicitud del propietario y en §3/§10 del documento H13, pero la fuente formal/fecha/firmantes de A29 no se ha podido verificar en ese registro; tampoco se verificó la configuración real de emisores en producción.
- Estos documentos no validan comportamiento desplegado ni cambian autenticación, datos, Sync V2 o producción.

## Checkpoint autoritativo — Training seguro para integración futura con Platform (2026-10-15)

Este bloque es la referencia vigente y supersede los checkpoints de producción anteriores que permanecen abajo como historial.

### PRODUCCIÓN ACTUAL

- Producción confirmada por el propietario: `aff0a694d37d2c8fbef298ffd6abcf4ab358f186` (`2fe3e39` privacy closure). No se consultó el VPS durante esta tarea.
- `origin/main` observado en `35b003b0adc2db546899ee10517df0882c025ede`; este checkout de desarrollo está sobre esa rama, no sobre el commit desplegado. El commit de producción no es ancestro de `origin/main`. No inferir que `main` equivale a producción ni usarlo como payload wholesale.
- Producción sigue releases controlados: cada release nuevo parte del commit exacto desplegado, se incorpora selectivamente y se valida contra su baseline real. Este cambio de preparación para integración no es un deploy.

### OBJETIVO DE INTEGRACIÓN — PRIMERO EN LOCAL

- La futura integración de Training con Platform empieza en un worktree local explícitamente creado desde el release Training elegido como canónico en ese momento. No reutilizar worktrees antiguos como evidencia de producción ni reconciliar `main` con producción a la fuerza.
- Platform es propietaria de la identidad humana/global (`personId`), perfil global, membresías y derechos. Training conserva su `uid` estable, cuentas/passkeys y los datos de rutinas, entrenamientos, programas, progresión e historial. La relación futura es `personId → Training uid`; añadir el campo opcional no lo convierte en identidad de login, autorización, Sync ni sustituto de `uid`.
- El cambio de origen/RP ID no está autorizado. La configuración de producción documentada en `.env.production.example` es `ORIGIN=https://app.2jfitnesscenter.com`, `RP_ID=app.2jfitnesscenter.com`; esto identifica el valor previsto por el template, no una lectura independiente del `.env` live. La decisión es mantener la experiencia integrada bajo ese origen y conservar un RP ID compatible con las passkeys actuales. Cambiar RP ID puede hacer inutilizables las passkeys registradas. Desarrollo local puede seguir usando `http://localhost:8080` / `localhost` y sus credenciales separadas.
- No se tocaron `RP_ID`, `ORIGIN`, cookies, passkeys ni la arquitectura de proofs Platform existentes. No migrar `uid`, renombrar `state-<uid>.json` ni mover Social/Bunker/Health a Platform.
- El WIP de Android/Web Push y los runners locales del checkout principal no son parte de esta preparación ni estado de producción.

### ALCANCE DEL SPRINT PRE-INTEGRACIÓN

- Rechazar al arranque stores JSON existentes ilegibles, corruptos o con estructura inválida; solo un archivo realmente ausente puede usar el valor inicial de primer arranque. Se añadieron únicamente guards de lectura inicial para `db.json`, `social.json`, `friends.json`, `bunker.json`, `notifications.json`, `social-sharing.json`, `features.json`, `gym-profile.json`, `hidden-exercises.json`, `unavailable-equipment.json` y `vapid.json`; no se cambiaron sus rutas, operaciones de dominio ni contratos de escritura. `state-<uid>.json` y el store cifrado de Chat ya tenían manejo seguro y no se modificaron.
- Añadir `personId?: string` de forma aditiva a `db.users[]`, sin generar ni inferir valores y sin cambiar `uid` ni permisos.
- Documentar ownership de identidad y la decisión de origen/RP ID. No abrir áreas de producto vecinas.
- Rama de trabajo actual para este sprint: `codex/pre-platform-training-safety`; no desplegar.
- Validación focalizada del candidato: 104 pruebas API relevantes aprobadas, sin fallos ni skips; incluye arranque rechazado ante store corrupto y preservación byte a byte del archivo. El candidato no está desplegado.

### LÍMITES DE CAMBIO

- No tocar Sync V2, borrado de cuenta, consentimiento de escaneos, Shared Staff, Exercise Media, lógica de Bunker/Social, Guided, Constructor, Seguimiento, Coach, Health, Android/iOS, Platform ni deploy-kit, salvo el guard de carga inicial de los stores indicado en este sprint.
- `state-<uid>.json` ya devuelve `STATE_CORRUPT` y no lo sobrescribe; el store de Chat ya queda bloqueado en solo lectura si no puede descifrarse. No duplicar esas protecciones ni cambiar esos contratos.

## IA — capa de fiabilidad (candidato en PR, NO desplegado)

- Rama `codex/ai-reliability-on-main` (candidato en PR contra `main`; NO desplegado, falta prueba con fotos reales). Parte de `main` + el cierre de privacidad #33 (aún abierto, ya presente en producción), porque los escaneos exigen `external-ai-scan-v1`. No define la línea de producción vigente: ese dato está en el checkpoint de arriba. Detalle, políticas y presupuestos en `docs/AI_RELIABILITY.md`.
- `api/coach/ai-run.js` es la única puerta a los proveedores para Coach, IA del entrenador y escaneos; `api/coach/ai-generate.js` unifica generar → validar → puerta de protocolo → reparar; `api/lib/ai-vision.js` es el motor de los escaneos; `api/lib/measurements-consensus.js` y `routine-validate.js` son las comprobaciones deterministas.
- Escaneos: `POST /api/scan/start|status|cancel` (trabajos en memoria, la foto no toca disco); los endpoints síncronos antiguos siguen para versiones instaladas. El consentimiento `external-ai-scan-v1` se valida en el servidor antes de leer nada.
- Trabajos del entrenador en `data/trainer-ai-jobs.json`; los del Coach guardan la petición y se reanudan una vez tras un reinicio.
- Límites: el respaldo es otro modelo del MISMO proveedor (`fallbackModel`, vacío por defecto, sin interfaz de administración todavía); no hay conmutación entre proveedores porque cada flujo guarda una sola credencial.

## Exercise Library — medios reactivados (cambio local, NO desplegado)

- Se reactivan las referencias históricas de imágenes/GIF del catálogo y las 157 ilustraciones de estiramientos por decisión del propietario del proyecto. Se usa el origen histórico existente, fijado a `7455efae41b330c265e7cd4b78dfa848e7ce5ebd`, y los assets de estiramientos ya versionados.
- La decisión de mostrarlos no acredita una licencia ni titularidad de 2J. La procedencia y clasificación `UNKNOWN_OR_UNVERIFIED` se conservan en `docs/legal/exercise-media-inventory.csv`, `THIRD_PARTY_NOTICES.md`, pantalla Legal y documentación de Exercise Library.
- Se restauran rutas estáticas `/img/`, `/gif/`, `/stretch/`, montajes Compose y `scripts/fetch-media.sh`; la descarga se omite si los directorios ya contienen media y no sobrescribe archivos existentes. Placeholders/fallback siguen disponibles para recursos ausentes. IDs, datos, búsqueda, swaps y lógica de entrenamiento no cambian.

## Seguimiento V2 final — candidato local (2026-10-14, NO desplegado)

- Extiende Coach/Seguimiento PRO V3 y el consentimiento existente: cuestionarios Básico/Intermedio/Pro configurables por admin, asignación staff→socio, snapshot versionado y una respuesta inmutable por asignación. No requiere migración; socios antiguos siguen usando su ficha actual.
- Añade fotos privadas en `DATA/followup-photos` con validación del contenido JPEG/PNG/WebP, máximo 4 imágenes y 5 MB por entrada, acceso autenticado por socio/trainer/admin, sin ruta Social y borrado al eliminar la cuenta. Las copias de seguridad existentes incluyen el nuevo directorio bajo `DATA`.
- La comparación y cronología son proyecciones de medidas/peso, cuestionarios, fotos, check-ins compartidos y el historial existente de revisiones/decisiones/versiones; no se crea otro historial. Los cambios nuevos de objetivos conservan snapshots dentro del registro profesional cifrado; objetivos previos a esta captura no se pueden reconstruir.
- Coach solo recibe respuestas de opción cerrada/números expresamente seleccionadas por admin, después del consentimiento Coach v1 ya existente. Texto libre, etiquetas sensibles, fotos, Social y datos identificativos quedan fuera.
- UI en Seguimiento de socio y ficha profesional, y editor admin en `/admin/followup/templates`. Validación local: frontend 1.808/1.808; API 680 aprobados, 0 fallos y 47 pruebas operativas omitidas por necesitar Bash/OpenSSL no disponible en Windows; build OK, español completo y `git diff --check` OK. Producción confirmada: `51bb15e99b0f838ec8aaa439777fbf45169caaf8`. Candidato aún sin merge/deploy.

## Histórico — Platform ↔ Búnker (2J-089, 2026-10-13; supersedido por el checkpoint autoritativo inicial)

Hay una integración de resumen V1 en revisión conjunta, todavía **sin merge ni despliegue**. Platform conserva la identidad humana `personId`, la relación canónica y su revocación; Training conserva `trainingUserId`, cuentas y todos los datos de entrenamiento. El endpoint backend de Training está apagado por defecto y usa el `2J-SERVICE-AUTH-V1` existente. Platform consulta solo enlaces verificados activos, devuelve un resumen agregado y mantiene Profile disponible si Training falla. No hay SSO, transferencia de sesión, matching por PII, sincronización de historial ni matriz de derechos Búnker.

Las dos ramas de 2J-089 comparten el fixture V1 `contracts/2J-089-training-summary-v1.json` y deben revisarse/fusionarse juntas, nunca de forma independiente. PRs Draft con CI verde: Training [#28](https://github.com/2jfitnesscenter/2jfitnessapp/pull/28), Platform [#36](https://github.com/2jfitnesscenter/2j-platform/pull/36). Bases observadas: Platform `b919624f381a5a7c29ca072e40cd942d0ff169f8`; Training `d941f3afd8c2bf660f179640465506eb50d8cee4`. Validación local: Platform 285/285; Training API 675 pasados, 47 omitidos, 0 fallos y frontend 1.808/1.808. Mantener ambas PRs en Draft y ambos switches desactivados salvo pruebas locales expresas. Detalle y validación: [docs/HANDOFF_2J-089.md](docs/HANDOFF_2J-089.md).

Los avisos de `npm audit` de API y frontend Training son deuda preexistente; esta TASK no cambia dependencias ni lockfiles.

## Histórico — checkpoint de producción y prioridades (2026-10-12; supersedido el 2026-10-15)

El texto de esta sección registra lo que se comunicó como vigente el 2026-10-12. **No representa la producción actual ni el roadmap actual**; consultar el checkpoint autoritativo al inicio de este archivo.

### Producción indicada en el checkpoint de 2026-10-12 (histórica)

- En aquella fecha se indicó el release `51bb15e99b0f838ec8aaa439777fbf45169caaf8`, con health 200 y datos/servicios preservados. La producción actual confirmada después es `aff0a694d37d2c8fbef298ffd6abcf4ab358f186`.

### CERRADO Y DESPLEGADO

- **Personalización V2 / Ajustes:** ordenar, mostrar, ocultar y restaurar bloques de Home y Progreso; guía de primer uso y accesos desde ambas superficies. Ajustes usa una fila compacta que abre `/settings/personalisation`.
- **Premium Training:** catálogo operativo con 12 programas originales publicados, gestión admin, motor reutilizable y programas adicionales ocultos por defecto.
- **Oposiciones V1.1:** preparación física real mediante el motor Premium; sesiones y fases Base/Desarrollo/Específica/Competitiva con fuerza, fuerza relativa, potencia, velocidad, agilidad, resistencia, trabajo específico, natación cuando corresponde, core/preventivo, progresión y descargas. Las marcas son checkpoints de evaluación. Perfiles: Policía Local Canarias, Policía Nacional, Guardia Civil y Bomberos CEGC; horizontes 6/12/18/24 meses.
- **Bunker V2.1 y core:** vista Normal/Compacta para aproximadamente 6–10 socios, tarjetas con estado de sesión y acceso al panel completo. Rutina completa, navegación, imágenes, superseries, swap, rutina libre/perfil, persistencia, aislamiento por uid y finish/historial están cerrados. V2.1 no cambió API, modelo de datos ni Sync V2.
- También cerrados: Exercise Library V2 y taxonomía; búsqueda, swap, import y capa IA de ejercicios; Gym Profiles; Constructor V2 y bloques; Guided/Entrena con 2J; Social/Amigos; Shared Staff; Health V2; export/share; Coach/seguimiento base; progresión cardio; modo Express y reordenación semanal; Training Quality y revisión de programa. No reabrirlos como features nuevas sin una incidencia concreta reproducida.

### Prioridades comunicadas en aquel checkpoint (históricas; supersedidas)

- No hay otro sprint de Training pendiente confirmado. Validar Oposiciones V1.1 y el flujo de entrenamiento con uso real; agrupar incidencias reproducibles antes de cambiar producto.
- Web Push para descanso sigue sin validación física confirmada ni conexión del aviso real al temporizador. El trabajo preparatorio está en una línea separada y no forma parte de esta base `main`; no asumir que está desplegado.
- El APK Android firmado y distribuible queda expresamente para el final.

### Orden de trabajo de aquel checkpoint (histórico; supersedido)

- Terminar Training antes de empezar Platform. No iniciar Platform ahora.
- Siguiente bloque recomendado: validación de uso real de Oposiciones V1.1 y del flujo completo de entrenamiento; corregir solo fallos observados y agruparlos en un bloque pequeño.
- Después de cerrar Training con evidencia, reconsiderar Platform. Android firmado/distribución se deja para el final.

### Política de trainer registrada en aquel checkpoint (histórico)

- Política operativa de Training: cualquier cuenta `trainer` puede listar, buscar, consultar y editar datos operativos de cualquier socio del centro, sin ACL por `assignedTrainers`. La asignación queda como dato organizativo editable solo por admin. Socios continúan aislados a su propia cuenta; roles, permisos globales, staff, seguridad, secretos, configuración sensible y otras rutas explícitamente admin-only siguen reservadas a admin. Los check-ins conservan el consentimiento ya existente.
- En aquel checkpoint el cambio estaba en revisión; esa frase no describe el estado actual de GitHub ni producción.

## Home + Salud V2 + Entrenamientos Premium V1 (candidato; NO desplegado; base `172a89c` = origin/main tras el PR #17)

- Rama `codex/premium-programs-v1`. Detalle en `docs/PREMIUM_PROGRAMS_V1.md` y `docs/HEALTH_COMPOSITION_V2.md`. **Premium** = catálogo de métodos estructurados (no paywall): motor genérico dirigido por datos (`lib/premium-model.js`, copia sincronizada en `api/lib`), 12 programas semilla versionados (`scripts/premium/official-programs.mjs` → `api/lib/premium-official.json`, CI `--check`), store con overlay `DATA/premium.json`, rutas `/api/premium/*`, flag `premium` (OFF = sin activaciones nuevas, los programas en marcha siguen). 5/3/1 es un programa del motor (Training Max, S1–S4, AMRAP, propuesta de ciclo que confirma el socio).
- Estado del socio `S.premium = { active, history }` con la definición fijada (snapshot): ocultar/archivar un programa o apagar el flag no lo afecta; cambiar conserva el historial. Coach/seguimiento y las dos IAs reciben el mismo resumen (`api/lib/premium-context.js`). ACL: entrenador solo programas propios y no publica; admin publica/oculta/destaca/archiva/ordena y promueve.
- Portadas por programa (Wikimedia Commons, solo PD/CC0/CC BY, servidas desde `frontend/public/premium/covers`, metadatos en `scripts/premium/covers.json`); editor de portada en el gestor. **Home personalizable** (`lib/home-blocks.js`, `S.ux.home`, editor en «Personalizar mi experiencia», restaurar por defecto) con tarjeta Premium. **Salud V2**: objetivos de peso/grasa/músculo con rangos solo documentados (OMS IMC, ACE grasa; músculo sin rango), privados.
- Pendiente de decisión del propietario: revisión legal/licencia de los nombres de los métodos tipo A (5/3/1, Texas Method, PHUL, PHAT, GZCL; «Juggernaut Method» ya renombrado a «ONDAS 10/8/5/3») y sustitución de portadas por fotos propias.

## Gestión del centro V1 (candidato; NO desplegado; producción `8239e350`)

- Detalle en `docs/CENTER_MANAGEMENT_V1.md`. Consola `/center` (Hoy · Miembros · Entrenadores), accesible a admin y trainer desde la tarjeta de Admin y la barra del panel de entrenador. Solo lectura sobre datos existentes: `assignedTrainers` como dato organizativo, resumen derivado (`lastWorkoutAt` = actividad de entrenamiento; `lastSync` nunca se llama activo), motor de seguimiento del Coach (`overviewRow`/`bucketRows`) y presencia. Admin ve el roster completo; trainer ve a todos los socios y solo sus propias métricas de entrenador. Sin stores, roles ni notificaciones nuevos; reservas/clases intactas.

## Center Management Foundation V1 (candidato; NO desplegado; producción `30007337`)

- Detalle y benchmark en `docs/CENTER_MANAGEMENT_FOUNDATION_V1.md`. **Auditoría de acciones de admin**: evento `admin_action` (kind, miembro afectado, a lo sumo un id/contador; nunca valores) por cada escritura admin correcta, clasificada en `lib/admin-audit.js` (un test falla si aparece una ruta admin sin decisión); el Búnker audita sus rutas admin; `POST /api/admin/user/trainer` queda deprecada y delega en `changeRole` (ADMIN_UIDS, último admin, revocaciones, audit). **`GET /api/admin/users`** lee un resumen derivado (`lib/user-summary.js`: `lastSync`, `workoutCount`, `lastWorkoutAt`; validado por mtime+size, regenerable, cifrado, sin datos sensibles) en vez de descifrar todos los estados: 101 lecturas → 0 por poll, 194 ms → 8,7 ms con 100 miembros. `lastSync` ≠ `lastWorkoutAt`.

## Social & Compartir V2 (candidato; NO desplegado; producción `a0f3a94`)

- Rama `codex/social-v2`; detalle en `docs/SOCIAL_V2.md`. **ACL**: el bloqueo corta todo el social en ambos sentidos (valorar, comentarios, temas, tablón, retos, metas, marcas); valorar exige poder ver el post; las metas de peso corporal solo llegan a amigos aceptados; los hilos de soporte los ven el miembro, el admin y cualquier trainer del centro; los interruptores admin social/chat/friends/challenges se aplican en el API (403 `feature_off`).
- **Compartir privado**: «Enviar a un amigo» desde la rutina/programa envía un *snapshot* limpio (`api/lib/share-snapshot.js`, guardado con el share en `social-sharing.json`), sin publicar; no depende del original. Pantalla única de recepción `/social/share/:id` (preview, compatibilidad con el Gym Profile, Guardar copia con `fromShare`, Empezar, Ahora no). Notifica con el tipo `share` existente.
- **Chat**: el estado de lectura solo se escribe si cambia y el polling usa cursor (`?after=&rev=`); medido 6 898 B → 297 B por poll en reposo, 0 escrituras. **Límites** por persona (`lib/social-limits.js`): solicitudes, mensajes, comentarios, shares, reportes; enfriamiento de 24 h tras un rechazo.
- **Moderación**: retirar contenido ajeno deja evento `content_removed` (sin texto) y aviso al autor (tipo `moderation`, no desactivable); se pueden reportar mensajes de chat y comentarios. **Tarjetas**: programa propia, comunidad 9:16 y 1:1, números opcionales del entreno (duración, volumen, récords, cardio) solo si se marcan. Tests: `social-acl`, `private-shares`, `chat-efficiency`, `social-limits`, `moderation`, `share-privacy`, `social-notifications` (API) y `shared-plans`, `received-plan`, `share-cards-v2`, `moderation-ui` (frontend).

## Mi 2J V2 — catálogo + cuenta/dispositivos/acceso (candidato; NO desplegado; producción `ca1b1cb`)

- Rama `codex/mi-2j-v2`; detalle y decisiones en `docs/MI_2J_V2.md`. **Catálogo**: guardar rutina/programa oficial como copia desacoplada (`from2j`; programa con estado `assigned`), favoritos de rutinas en `S.favRoutines` (Sync V2, migración única desde localStorage), filtro por objetivo, colecciones «Pérdida de grasa» y «Salud y movimiento» (sin OCR: no hay contenido), «Para ti» con favoritos y Gym Profile, historial de contenido oficial (10 versiones, restaurar por el guardado validado, `lib/guided-history.js`), hero de Train2J tras búsqueda y «Para ti» en móvil.
- **Seguridad**: recuperación termina todas las sesiones y retira las passkeys antiguas (salvo `keepExisting`); log de eventos `db.securityEvents` (`lib/security-audit.js`, sin secretos/IP/UA); passkeys con nombre/fecha/último uso, añadir/renombrar/revocar con step-up (token firmado 5 min por propósito); sesiones con registro (`db.deviceSessions`, cookie con `sid`), revocar una sesión; vincular dispositivo por QR (`lib/device-link.js`, en memoria, 3 min, un uso, código + passkey). `requireUserVerification` en login NO se endurece: se registra `uv` en cada login para decidir con datos. Shared Staff intacto. Pantalla: Ajustes → Seguridad (`/settings/security`), `/link/:id`.

## Training Quality V2 + datos de Library + IA compacta (candidato; NO desplegado; producción `44fcecc`)

- Rama `codex/training-quality-v2`. `lib/routine-structure.js` cuenta **ejercicios, series y días** por patrón y por músculo; los avisos de balance usan series. Cada hallazgo es `{ id, code, params, evidence, evidenceType: fact|heuristic|inference }` **sin prosa**; los textos están en `lib/routine-structure-text.js` (ES completo en `locales/es.js`). El rango de referencia reutiliza `WEEKLY_SETS` del protocolo y solo aparece con objetivo hipertrofia + nivel conocido + semana de 2+ rutinas; una especialización/foco declarado silencia los avisos suaves. Panel: `TrainingQualityPanel` (series · días, músculos, rango, hallazgos con etiqueta «regla orientativa»).
- IA: `api/coach/library-slice.js` envía una tabla compacta `library: { columns, rows, of }` (cobertura por movimiento, equipo y grupo muscular, restricciones, gym profile) en vez del catálogo completo; `validate.js` sigue validando contra la librería completa. Cifras de tokens = estimación (sin tokenizer).
- Library: 5 muscle-ups → `vertical_pull`; 11 patadas de tríceps → `elbow_extension` (estaban como hip_extension); 14 sin movimiento quedan ambiguos a propósito; aliases de máquinas (pec deck, contractora, lat pulldown…); equipo sin cambios; belt squat/pendulum squat **no** añadidos (sin media curada). `alternatives.js` compara equipo canónico. Licencia del dataset de media: **pendiente de confirmar** (el repo solo dice «CC»). Detalle en `docs/EXERCISE_LIBRARY_V2.md`.

## Mis métricas V1 (candidato; NO desplegado; producción `33dbad7`)

- Rama `codex/my-metrics-v1`. **Reutiliza `S.ux`** (sin sistema paralelo): `S.ux.progress = { order?: string[], hidden?: string[] }`, opcional; ausente = comportamiento anterior. Catálogo y lectura en `lib/progress-cards.js` (`visibleProgressCards`, `progressOrder`, `recommendedFor`); `Stats.jsx` dibuja los bloques por catálogo conservando las puertas de cada uno; configurador en `ExperienceSetup.jsx` (sección "Página de Progreso" + "Restaurar configuración recomendada"). El objetivo (`S.coach.profile.goal`) solo se consulta al aplicar preset/restaurar; nunca al leer.
- Peso: `lib/bodyweight.js` es el único lector (`lastBW` ahora lo envuelve). Integraciones: `/health/integrations` canónica; `ConnectedApps.jsx` solo redirige. Tests: `bodyweight.test.js`, `progress-cards.test.js`, `my-metrics.test.jsx`.
- Salud: el gráfico de peso ya no se repite (resumen + enlace) y la nota "estimaciones del aparato" sale una vez. No se tocó Inicio.

## Hotfix iOS barra inferior (candidato; NO desplegado; producción `75abb50`)

- Causa por descarte (medida en Chromium; WebKit no disponible): scroller = window, la barra ya era `fixed` y hermana de `#app`, sin transform/filter/contain/will-change en ancestros; lo único sospechoso era `overflow-x:clip` en `html` Y `body` (se propaga al viewport). Fix: sin overflow en raíz, clip en `#root`, `100dvh`, capa propia de la barra. Prueba estructural `ios-tabbar.test.jsx`; checklist de dispositivo real en `docs/IOS_TABBAR_QA.md`. Si en iPhone sigue moviéndose, el siguiente paso sería un app-shell con scroll interno.

## Coach & Seguimiento PRO V3 (candidato de release; NO desplegado)

- Producción de partida confirmada por el propietario: `bd48dc12c23bc99234defa34fd9481c13a6398e1`. Rama `codex/coach-followup-v3` (worktree `C:\Users\juanj\Dev\2J\worktrees\codex\2jfitnessapp\coach-followup-v3`). Solo cambios aditivos; Sync V2, auth, WebAuthn, Bunker, Health, Constructor y Guided no se tocan.
- **Qué hay**: tablero de Seguimiento (admin en `/admin/attention`, entrenador en `/trainer/seguimiento`) y ficha por socio (`/admin/attention/:id`, `/trainer/seguimiento/:id`). Todo se calcula en el servidor (`api/lib/coach-followup.js`, puro y determinista) a partir de datos existentes; no se almacenan cálculos. Detalle, mapa de datos y permisos en `docs/COACH_FOLLOWUP_V3.md`; política de evidencia y registro de umbrales (heurísticas internas) en `docs/COACH_FOLLOWUP_EVIDENCE.md`.
- **Permisos históricos (sustituidos por la política preparada arriba)**: la implementación original limitaba trainers a `user.assignedTrainers`; la política actual de esta rama permite a cada trainer operar sobre todos los socios. La asignación sigue disponible como metadato organizativo y su endpoint continúa admin-only. `memberFor` centraliza la regla en las rutas operativas; las rutas admin-only no se amplían.
- **Datos nuevos (solo roster, aditivos)**: `user.assignedTrainers`, `user.followUp.goalPlan`, `user.followUp.flag` y, dentro del bloque cifrado ya existente (`privateNotesEncrypted`, versión 1), `entries` (notas con fecha) y `events` (decisiones). Nada en el estado del socio ni en Sync. `sanitizeFollowUp` conserva `goalPlan`/`flag` al editar plantilla/frecuencia. Nunca viajan a socio, IA personal, Social, exportación ni a la IA profesional.
- **API** (`api/lib/coach-followup-routes.js`): `GET /api/trainer/followup/overview` (una petición, sin N+1), `GET …/member?id=`, `POST …/start|goal|note|note/delete|decision|flag|analyze`, `GET …/analysis?id=`, `POST /api/admin/user/trainers`. Mover una fecha de revisión (`routine-cycle`) deja un evento privado `review_rescheduled`.
- **IA profesional** (`api/coach/followup-ai.js`, `prompts/followup.md`): mismo credencial/tope diario/log que la IA de entrenador; solo recibe `aiFacts()` (≤6000 caracteres, sin nombre/ids/notas/estado crudo); respuesta validada (`validateAiAnswer`): hecho/inferencia/sugerencia, sin lenguaje médico ni cambios aplicables; caché 30 min por mismos hechos. Sin IA conectada se muestra siempre el análisis determinista.
- **UI**: `components/coach/CoachBoard.jsx`, `CoachMember.jsx`, `coach-followup.css`; la ficha reutiliza el editor de ciclos (`RoutineCycles`). Se elimina `lib/attention.js` (ranking antiguo) y la lista por socio de `AdminAttention`. Español en `es.js` (catálogo estricto).
- **Tests**: `api/test/coach-followup.test.js` (motor), `coach-followup-http.test.js` (permisos, privacidad, 100 socios), `coach-followup-ai.test.js`; `frontend/src/views/coach-followup-ui.test.jsx`.
- **Release**: manifiesto `ops/deploy-kit/releases/coach-followup-v3.json`; runner generado con `generate-release-runner.mjs` (no versionado). Hasta el despliegue real y la validación del propietario esto sigue siendo candidato.

## Training Quality V1 + revisión de programa (candidato de release; NO desplegado)

- Producción previamente verificada en `8458b54f51cd074c63c0623c9192f63f5f6f6f2a`; el propietario informa que posteriormente desplegó `c4b30c5b71db20dc11939f0ae48ee7797e518f34` (sin reconfirmación remota en esta tarea). Rama `codex/training-quality-review-v1`; el tooling canónico se incorporará en un commit separado de `ops/deploy-kit`.
- Routine Review ahora agrupa bajo un único ciclo el conjunto de rutinas del `activeProgramId`. La unidad usa el `startedAt` del programa (o el primer workout relacionado como fallback), `S.programReviews[programId]` es un mapa aditivo y una revisión registra `lastReviewAt` + `nextReviewAt` (+28 días). `due/overdue/early/upcoming` son estados derivados; solo `due/overdue/early` generan avisos. La adherencia compara sesiones completadas con las sesiones programadas en semanas completas ya transcurridas, limitada a la duración del programa. Las rutinas de ese programa dejan de producir ciclos individuales; rutinas independientes conservan `S.routineReviews` y el comportamiento anterior. Los registros antiguos no se borran ni se migran.
- Cambiar ejercicios o editar una rutina no reinicia el ciclo del programa. El personal puede ajustar fechas; al marcar revisado se elimina el override de próxima fecha y se programa el siguiente intervalo. Trainer/admin usan los guards/endpoints existentes; miembro no puede escribir. Ninguna rutina, prescripción ni workout cambia.
- El ciclo presenta adherencia derivada del progreso de Guided Programs, tendencia de progresión con las reglas deterministas ya usadas en Routine Review, señales de plateau/omisiones y hallazgos de `analyzeRoutineStructure` sobre las rutinas/snapshots disponibles. Análisis estructural es local/solo lectura; la IA profesional recibe contexto acotado (adherencia, tendencia, códigos de plateau y estructura) en el flujo existente y produce un borrador que sigue requiriendo revisión/aplicación explícita del entrenador. No se integra Health ni IA personal.
- Compatibilidad: los programas viejos sin metadata nueva conservan sus datos; la pertenencia también se obtiene de las claves de `routineSnapshots`/`routines` si no existe `routineIds` ni `weeks`. Así se agrupan rutinas legacy sin `programId` directo. No se reescriben `routineReviews`, workouts ni Sync V2.
- Al marcar un programa o rutina independiente como revisado, su tarjeta de seguimiento desaparece completamente; no se muestra ciclo futuro ni texto de “revisado”, tampoco en los editores de ciclo de Seguimiento de admin/trainer. Home/Seguimiento solo renderizan `pendingReviews`. La fecha de retorno es inclusiva (`today >= nextReviewAt`). La señal de plateau no reabre ninguno de los dos ciclos antes de los 28 días; en la fecha prevista la revisión vuelve a ser elegible. La fecha individual se deriva de `reviewedAt` y no requiere una nueva migración/estado paralelo.
- QA local sintética usa `DATA_DIR` temporal, autenticación y cuentas de prueba. Home y Seguimiento se verificaron tras recarga con estado persistido. QA visual en navegador a 390/768/1440, claro/oscuro: tarjeta visible antes de revisar, ausente después; vuelve en la fecha prevista; sin overflow horizontal ni errores de página.
- Hotfix legacy Program Review: `routineSnapshots`/`routines` también resuelven la pertenencia al programa activo cuando no hay `programId` directo ni `weeks`; el handler seleccionado por `kind` registra ahora `programReviews` y las tarjetas de ciclo revisado se ocultan en admin/trainer hasta `nextReviewAt`. Los marcadores `routineReviews` históricos permanecen intactos. Home y Seguimiento cubren el caso legacy de tres rutinas.
- Validación de este hotfix: frontend `1474/1474` secuencial; API `452` pass, `5` skipped operativos; test API de revisión `10/10`; build web y `git diff --check` OK. La suite frontend paralela tuvo 12 timeouts sin errores de aserción; repetición secuencial completa verde. PrepareOnly/simulaciones del target resultante pendientes.
- Estado NOT DEPLOYED. Producción permanece en `8458b54...`; completar PrepareOnly y simulaciones con el deploy-kit corregido, sin desplegar hasta autorización explícita.

> Punto de traspaso entre sesiones (Claude Code / Codex). Resumen operativo del estado REAL;
> Git y el código son la fuente de verdad. El detalle histórico de cada sprint (V1–V3, Sync V2,
> Bunker, Health, Constructor, etc.) está en el historial de este archivo:
> `git show 75317b0:AI_HANDOFF.md` y en `CHANGELOG.md`.

## Megasprint 2J — checkpoint autoritativo (2026-10-07)

Este bloque es la referencia vigente para el trabajo posterior a producción 4230b17. Los estados fechados más abajo son historial, no sustituyen este checkpoint.

### Producción y release

- Producción confirmada al inicio: `4230b17f3b4f9703f4706df9df65f36315e21eff`.
- Último commit funcional: `7f9a89e4d0815af34113442d21a9dd03c3931139`. La punta candidata `8458b54` integra además el remoto documental/legal 2J sin cambiar producto. **NOT DEPLOYED**.
- No se ha conectado a producción, creado backup predeploy ni ejecutado un deploy en este trabajo.
- Web Push diagnóstico sigue sin prueba física confirmada y el temporizador real no usa esa cola. Android Rest Alert física y PWA no deben declararse validadas por los tests locales.

### Implementado en el megasprint

- **IA profesional vs personal:** la generación profesional usa su propia ruta y un payload allowlist del plan y briefing del entrenador; no requiere consentimiento de IA personal del socio. El payload profesional excluye identidad, historial, Health, medidas, notas privadas y datos sociales. Las rutas conservan los guards de rol existentes. Limitación real: el modelo actual autoriza por rol y no implementa una relación trainer↔socio; no afirmar aislamiento por asignación individual.
- **Progresión e historial:** campo aditivo `excludeFromProgression` y política común para no usar sesiones excluidas en cargas, tendencias, PR/e1RM, fatiga, cobertura ni evidencia de Coach/IA. Siguen contando como asistencia/duración. Edición de entrenamiento finalizado valida los campos permitidos, conserva el registro existente y no cambia la rutina base. Legacy sin el campo sigue incluido.
- **Seguimiento:** amplía la superficie existente con objetivo actual y nota privada administrativa cifrada en reposo, con historial acotado y guardado explícito. Solo admin puede leer/escribir esa nota; no entra en estado del socio/Sync, proveedor IA o Community. La plantilla/cadencia existente preserva el blob cifrado. No hay scope trainer↔socio; acceso de entrenador a notas queda pendiente de una ACL explícita.
- **Repositorio/tooling:** política Git EOL acotada (fuentes y generados LF, PowerShell CRLF, binarios no normalizados) sin renormalización masiva; `docs/GENERATED_FILES.md` documenta fuentes y checks reproducibles. El deploy-kit está versionado como tooling propuesto, pero no instalado ni verificado en VPS; los scripts que cambian claves, usuarios, sudoers o SSH no se ejecutaron.

### Evidencia local

- Frontend: **1445/1445**, corrido secuencialmente para evitar timeouts ambientales; hubo un primer intento paralelo con fallos solo de timeout.
- API: **450/450**, sin skips al incluir Git Bash/OpenSSL para los tests operativos de backup.
- Web build: OK; español completo en check de locales (4540/4540; otros idiomas conservan la cobertura parcial conocida).
- Generated checks: Coach Library 1324 ejercicios; 198 bloques; 155 rutinas / 15 colecciones; Sync Gym Profiles, Guided Program model, Library overlay, Protocol (9 copias) y Workout Activity coinciden con generadores.
- Deploy-kit: Node 18/18; Docker Ubuntu 24.04 48/48; PowerShell/Bash syntax y diff-check OK. `PrepareOnly` final para `8458b54` pasó: exact delta, API image/imports/health, release protocol, install y rollback simulado, preservación de fixtures de datos y rechazo de artefacto manipulado. No prueba una instalación en VPS.
- Falsos negativos del runner corregidos sin tocar producto: el smoke Community verifica la inicialización real `db.subs = db.subs || []`; Push verifica el acceso protegido `notificationApi().permission`; la simulación Windows convierte las rutas de probes Node con `cygpath -m` y proporciona una clave pública sintética a `/api/push/public-key`. PrepareOnly confirmó `PREPARE_ONLY_OK` y `DEPLOY_SCRIPT_OK` para el target exacto. Tooling-only commits: `9c48b50`, `bdc4bb9`, `2238428`, `eb52fd3`.

### Commits de código

- `937741e` — separación IA entrenador/socio.
- `26529e9` — exclusión de progresión y edición segura del histórico.
- `7f9a89e` — Seguimiento con contexto y notas privadas admin.
- `8458b54` — merge de los cambios legales/documentales presentes en el remoto 2J, sin cambios funcionales upstream.

### Decisiones y límites

- No se cambió Sync V2, autenticación, Bunker, Health, roles, planificador, formato histórico base ni los motores de entrenamiento existentes.
- Las acciones del usuario/entrenador siguen siendo explícitas. Health y datos sociales no se envían a IA.
- Backups off-site de producción: pendientes de destino/passphrase del operador y ensayo real; los tests usan fixtures temporales.
- No reabrir bloques ya cerrados ni implementar roadmap como parte de este checkpoint.

### Próximos pasos

1. Resolver explícitamente el alcance trainer↔socio antes de exponer seguimientos/notas privadas a trainers; por ahora las notas son admin-only.
2. Completar QA física pendiente de Web Push/PWA de descanso, sin conectar el temporizador real hasta que la prueba independiente pase con PWA minimizada y pantalla apagada.
3. Revisar el deploy-kit antes de activar su instalación en servidor; mantener el deploy manual existente y no usarlo sin aprobación del operador.
4. Después, agrupar incidencias de uso normal. Roadmap no comprometido: Bunker evolución, entrenamiento temporizado, UI/UX, Health/progreso visual, Library/análisis, seguridad/passkeys, Sync V3, Social, catálogo y reservas.

---
## Histórico — producción y alerta Android de descanso (2026-10-07; supersedido por el checkpoint autoritativo inicial)

- **Producción actual reportada por el propietario:** `cca6dc4137afb28e4df823f229e939933efeae78` (release Android Rest Alert). Shared Staff Device permanece desplegado y validado; no reabrirlo.
- **Alerta Capacitor Android:** se conserva en la APK para la release `cca6dc4`. Reutiliza el temporizador JS y una notificación local genérica, sin datos de ejercicio, Health ni cambios de Sync V2. El hallazgo actual se refiere a la mayoría de usuarios que usan la web/PWA, no a borrar ni reemplazar el mecanismo nativo.
- El permiso de notificaciones Android se pide solo tras activar el ajuste; si se deniega, el temporizador sigue funcionando y se muestra cómo habilitarlo en Ajustes Android. `allowWhileIdle` usa la alarma exacta si el sistema la permite y conserva el fallback inexacto del plugin. Bunker no llama al `startRest` del workout.
- Validación local: focalizados **25/25**, frontend **1417/1417**, API **431/431 sin skips**, build web OK, español **4511/4511**, `git diff --check` OK; Capacitor Android sync, `testDebugUnitTest` (UP-TO-DATE) y `assembleDebug` OK. Shared Staff Device no se tocó. No hubo conexión ni deploy.
- Runner `deploy-cca6dc4.ps1` generado desde `ops/deploy-kit/releases/android-rest-alert.json`; PrepareOnly OK para target `cca6dc4137afb28e4df823f229e939933efeae78`, rollback `831f691ca1b30a9c252bb60e8336d93edf448114`. Incluye simulación install/rollback, rechazo de rollback alterado, SHA-40, Sync V2, preservación de datos y probes Shared Staff exactas. El resumen `SHARED_STAFF_SMOKE` ya imprime los códigos HTTP reales. No se conectó ni desplegó.
- **Web Push + temporizador de descanso PWA — candidato local, no desplegado; prueba física pendiente:** el temporizador web existente programa y cancela avisos en la cola persistente `/api/rest-alert`, reusa un ID por descanso, no incluye datos personales y solo usa permisos/suscripciones ya concedidos. Si la app está visible conserva el aviso local; el service worker solo muestra el push cuando está oculta y deduplica entregas. Sin Push, el temporizador sigue funcionando silenciosamente. No se modificó Android. Validación física en móvil pendiente; no declarar cerrado hasta probar minimizada y con pantalla apagada. Arquitectura y pasos: `docs/WEB_PUSH_REST_ALERTS.md`.
- El resto de entregas físicas Android para Capacitor sigue pendiente según `docs/ANDROID_REST_ALERT_QA.md`; la tarea Web Push actual no la toma como prioridad.

## Estado actual — búsqueda tolerante de ejercicios (2026-10-06; NO desplegada)

- Baseline/tag estable y producción de partida: `2j-baseline-2026-10-06` / `16a1bb779140cd28020551bf16c0628f88b46f4f`.
- Se adaptó de openGym v1.3.9 (`e6c920eb0a657e57139798f60da40c934aec9301`) solo el fallback de erratas: búsqueda actual exacta/prefijo/campos conserva prioridad y ranking; fuzzy se ejecuta solo si no hay resultados, sobre nombres ES/EN y alias, nunca sobre equipo/músculos/movimientos. Exige todos los tokens, permite como máximo un token con una edición o inversión adyacente y bloquea tokens fuzzy menores de 5 caracteres. Mantiene Recommended 2J y penalización deprecated-last; no cambia IDs, catálogo, API ni datos.
- Helper y tests: `frontend/src/lib/library/fuzzy.js`, `fuzzy.test.js`; integración en `library/index.js`. También se verifica la búsqueda del Library, ranking exacto existente, alias español/inglés, recomendado/preferido, deprecated-last y determinismo. Constructor, Workout, Exercise Swap y Bunker conservan los consumidores existentes; Bunker no implementa otro buscador.
- Validación local: frontend **1402/1402** (107 archivos), build OK, español **4469/4469**, catálogo OK (1324 ejercicios; 19 sin movimiento son advertencias conocidas de biblioteca master), `git diff --check` OK. Hay warnings de build/Vite ya presentes sobre imports dinámicos y tamaño de chunks; no bloquearon build/tests.
- Commit funcional: `5b659c2dfd9e29f763c8c3a9fb04b16c6b077923`. El cambio y la documentación están en esta rama local; **NOT DEPLOYED / NOT PUSHED**. No integrar Android ni modificar los subsistemas funcionales de 2J.

## 00b. Sprint 3 — Modo Express + reordenación semanal (código; NO desplegado)

- Producción de partida confirmada: `bcb3eae`; Sprint 2 cardio sigue intacto. Commit funcional: `361d3d4`.
- Express (15/25/40 min) genera una copia solo para la sesión: preserva primer ejercicio, anclas/básicos/prioridades, restricciones y dolor declarado; elimina dropsets accesorios, reduce series accesorias, retira accesorios desde el final y solo al final reduce series ancla (nunca elimina el ancla). Superseries solo entre accesorios de repeticiones con material igual, grupos musculares disjuntos, descanso y series compatibles. Calentamiento accesorio puede reducirse al último ramp; no modifica objetivo ni progresión cardio. Si el trabajo protegido supera el tiempo, lo avisa en vez de prometer duración imposible.
- “Recolocar semana” deriva la sesión pendiente más antigua de los últimos 7 días desde `dayPlan`/semana efectiva del programa e historial, y propone el primer hueco vacío en los próximos 7 días sin sesión completada/planificada y con recuperación de grupos grandes. Semana sin hueco: ofrece Express. Un marcador `moved:<fecha>:<routineId>` en el día fuente evita repetir la rutina; el destino conserva el ID normal. Solo se escribe el `dayPlan` existente, no hay planificador/estado paralelo; editar o borrar rutinas limpia vínculos. Sync V2 no se modifica.
- El entrenamiento activo usa la rutina adaptada; el histórico conserva entradas realmente completadas y metadatos aditivos `sessionPlan`/`rescheduledFrom`; la rutina base queda intacta. `api/coach/payload.js` no cuenta el marcador de origen como otra asignación.
- Tests Sprint 3: 22 frontend focalizados y 1 API. Suites al cerrar código: frontend 1394/1394; API 423 pass, 5 skipped en ejecución directa Windows (runner prepara Bash/OpenSSL para eliminar skips); build y locales OK. No hay QA manual de dispositivo/navegador reportada.
- Limitaciones: duración estimada por heurística local, no cronometraje garantizado; reordenación es sugerencia y trabaja con la primera sesión perdida detectada; el miembro confirma cada acción. Estado: pendiente PrepareOnly, no desplegado ni push. No reabrir cardio.

## 000. Readiness + fatiga + autorregulación + descarga propuesta (código; NO desplegado hasta nuevo aviso; producción confirmada = `bcb3eae`)

- **Autorregulación RPE/RIR** (`lib/autoreg.js`, capa pequeña en `progression.js` → `regulate`, no segundo motor): una sola escala (RPE = 10 − RIR; RPE mayor / RIR menor = más duro). `easy`: últimas 3 sesiones completas, cada una con ≥2 series valoradas a RPE ≤ 7 → un paso real más sobre el planeado (≤ +15 % sobre la última carga; solo linear/double que ya subían). `grind`: últimas 2 completas a RPE ≥ 9 (RIR ≤ 1) → mantener carga. Nunca por una serie o sesión; con `why`/`auto` ('faster'|'slower'); `S.autoreg=false` lo apaga. Las sesiones de descarga se excluyen del progreso (`target.deload`).
- **Fatiga / readiness** (`lib/fatigue.js`, copia byte a byte en `api/lib/fatigue.js`, test `api/test/fatigue.test.js`): fatiga = puntos de señales independientes en 28 días (effort_up, hard, misses, incomplete vía `routine-review.plateau`; check-ins, sueño `S.sleep`, recuperación y volumen si se aportan). high = ≥ 6 puntos de ≥ 2 familias; elevated = ≥ 3. Readiness (score 0–100 = 75 ± sueño/recuperación/check-in/headroom − fatiga de entrenamiento) → push / maintain / adjust / recover; null si no hay dato real; funciona sin wearable.
- **Descarga:** solo se PROPONE con fatiga alta (`deloadProposal`); el miembro la acepta (`applyDeload` → `S.deload` {from, until=+7d, volumeCut .35, loadCut .075, rir 3}) o mantiene el plan (`S.deloadDismissed`, 14 días sin propuesta). Se aplica al construir la sesión (`progression.js withDeload`, sobre el plan base intacto) y caduca sola; reversible con `cancelDeload`. UI: `ReadinessCard/ReadinessSection` en Home y Seguimiento (gate `recovery`). Staff: alerta `fatigue_high` en «Requiere atención» (próximos) vía `followUpSummary`; el staff no aplica descargas.

## 00. Estado 2026-10-06 (rama `feat/v2.0.1-visual-v2`) — PRODUCCIÓN = `bcb3eae` (confirmada por el propietario; antes: `9ff9088` → `5ff0ef5`)

- **Desplegado desde Sprint 3 hasta hoy:** Sprint 3 (`83292cf`: chat AES-GCM, `SECRET_FILE` SIN activar, exportar/borrar cuenta, CSP), Health Native Onboarding V1 (`b62a6e6`+`3ac9caa`; vive en el APK, **APK release pendiente**), sprint premium (Biblioteca/Rutinas/Programas, Seguimiento V3, «Requiere atención» solo admin, privacidad en Amigos, chat), portadas propias con encuadre 2:1 (`image` + `/api/media/upload`; `coverFromBody` en `member-routine/member-program`), vista Cuadrícula/Filas (`lib/view-pref.js`, solo localStorage), Ajustes V3 (9 grupos), acceso del entrenador al panel (`/trainer`), fix iOS (campos ≥ 16 px: Safari ya no hace zoom al enfocar).
- **Seguimiento V4 — revisión de rutina (código; NO desplegado hasta nuevo aviso):** `lib/routine-review.js` (motor determinista; copia byte a byte en `api/lib/routine-review.js`, test `routine-review.test.js`). Ciclo derivado, sin migración: inicio = primer entreno de la rutina, o el último «Rutina revisada» (`S.routineReviews[id].reviewedAt`), o la última edición de staff (`routineVersions`). Revisión en semana 5; semana 4 si hay estancamiento claro; mínimo 3 sesiones; nunca edita la rutina. Reglas (ver cabecera del módulo): ejercicio estancado (≥4 exposiciones, las últimas 3 no superan ≥2 % e1RM/reps), fallos repetidos, esfuerzo RPE/RIR +1 a carga similar (±5 %), ≥2 de las últimas 3 sesiones «duras» (`set.feel`), ≥2 recortadas (<70 % de series previstas); claro = ≥2 estancados (≥ mitad) o 1 + otra señal. Miembro: `RoutineReviewCard` en Seguimiento y Home, solo aviso + «Ver rutina» (NO puede cerrar la revisión). Fechas manuales de staff (aditivas en `S.routineReviews[id]`: `startOverride`, `dueOverride`, `manualBy`; `setCycleDates`; null/'' = volver a automático; «Rutina revisada» las borra): en el Seguimiento de staff (`AdminFollowUp` → `RoutineCycles`) vía `POST /api/admin/user/routine-cycle`; `GET /api/admin/user/followup` devuelve `routineCycles`. RPE/RIR se normalizan (RPE = 10 − RIR; RIR menor = más duro). Staff: alerta `routine_review` en `followUpSummary` → «Requiere atención» (próximos; urgente si lleva ≥14 días vencida) + botón «Rutina revisada» → `POST /api/admin/user/routine-reviewed` (solo admin; escribe solo `S.routineReviews`, borra las fechas manuales). No hay asignación entrenador↔socio (sigue siendo solo admin). Sin notificación push: el aviso es dentro de la app.
- **Permisos de la revisión:** el ENTRENADOR (`requireTrainer`, admin incluido) puede leer/editar el ciclo (`GET /api/trainer/routine-cycles`, `POST /api/admin/user/routine-cycle`) y marcar «Rutina revisada» (`routine-reviewed`) desde el panel de entrenador (`TrainerClientPlan` → `RoutineCycles`); «Requiere atención» y `GET /api/admin/user/followup` siguen solo admin; el miembro no puede. **Roles:** `POST /api/admin/user/role` (solo admin; member/trainer/admin sobre los flags `u.admin`/`u.trainer` del roster; 409 `last_admin` si no quedaría ningún admin habilitado, 409 `admin_by_config` para admins de `ADMIN_UIDS`); selector con confirmación en Admin → usuario.
- **Runner de deploy:** derivar del último validado (`deploy-<short>.ps1` → `convert-runner.mjs` → `.2j`); `PrepareOnly` necesita `bash`+`openssl` de Git en el PATH (el runner ya los antepone) y API N/N con `skipped 0`. Deploy real solo con la frase exacta y ejecutado por el propietario.

## Sprint 2 — Cardio inteligente + tests útiles (código local; NO desplegado; producción confirmada = `bcb3eae`)

- `progression.js` amplía el motor actual con una política cardio determinista, activa por defecto y apagable por ejercicio. No hereda por error la regla `linear` de fuerza de la rutina. Las sesiones guardan su objetivo efectivo en el `target` ya existente de cada entrada; no cambian la rutina y los históricos antiguos siguen usando el objetivo de fallback.
- Regla: sesión completa según el número de series y todos sus objetivos → +1 min hasta 30 min (o el objetivo existente si ya supera 30); luego +0,5 km/h manteniendo el tiempo. Un incumplimiento aislado mantiene; dos seguidos reducen solo la dimensión incumplida (ritmo −0,5 km/h o tiempo −1 min, mínimo 5). Los motivos aparecen en el entrenamiento. El campo cardio existente solo guarda `min` + `speed`: no existe resistencia/nivel independiente.
- Progreso: resumen VAM y ergómetro por modalidad (último, mejor, fecha, cambio vs test anterior y objetivo de repetición +0,1 km/h o +1 %); recordatorio no bloqueante tras 8 semanas. VAM muestra cuatro bandas orientativas solo si `durationSec` está a ±15 s de 6 min; durante cardio en cinta se muestra la banda que corresponde al ritmo de la sesión. Bici/SkiErg muestran el test coincidente como referencia, nunca como prescripción. Las bandas son guía de carrera, no umbrales medidos ni una prescripción; no se reescribe un plan automáticamente. La semántica y límites están en `docs/EVIDENCE.md`.
- 1RM y formatos históricos intactos. Sin cambios en API, Sync V2, auth, Bunker ni Health.
- Validación local: frontend 1372/1372; API 422 passed, 5 skipped, 0 failed; build y `check-locales` correctos, español 4441/4441; `git diff --check` correcto. Sin deploy ni push.

## 0. 2J Fitness 2.0.1 — EXPERIENCE V2 (visual). Fases 1–4 implementadas Y DESPLEGADAS (checkpoint 2026-10-03)

| Fase | Estado | Producción |
|---|---|---|
| 1 Visual V2 | DONE | desplegada (`4c78ecb`, 2026-10-03) |
| 2 Health V2 | DONE | desplegada (`4c78ecb`) |
| 3 Social V2 | DONE | desplegada (`eee3bc2`, 2026-10-03) |
| 4 Seguimiento V2 | DONE | desplegada (`eee3bc2`) |

- **Rama `feat/v2.0.1-visual-v2`.** **Producción = `ffbfc09848d9a1410812e3b0bf2856dd459b3438`** (Experience V2 + Sprint 1 WOW: Training V3, Post-entreno V3, Home Alive; desplegado el 2026-10-04 con el canal `2j-prod`; rollback
  `8afe645`; backup previo `/root/backups/2jfitness-predeploy-e41f4f9-2026-10-04_165332.tar.gz`). `eee3bc2` también deja de versionar el runner generado.
  **Todo deploy nuevo requiere la frase exacta «Autorizo deploy».** Para el deploy usar el kit ya validado (`ops/deploy-kit` en
  `ops/deploy-automation`, canal `2j-prod`); no rediseñarlo. Al preparar el release: el delta de producción→HEAD es solo `frontend/src`
  + docs; el runner se deriva del de `4c78ecb` (ver su guard «producción es ancestro del target»).
### Sprint 3 — Health Native + privacidad + cifrado + hardening (2026-10-04; rama `feat/v2.0.1-visual-v2`; NO desplegado, producción `ffbfc09`)
- **Cierre Sprint 3 (decisiones aprobadas):** (1) **Chat cifrado** `chat.json` AES-GCM: lectura dual, migración atómica verificada al arrancar, modo solo-lectura si la clave falla (nunca pisa el fichero), rollback `api/scripts/decrypt-chat.mjs`. (2) **Clave separable:** `SECRET_FILE` (`lib/secret.js`, único lector), copia no destructiva desde `data/secret`, `scripts/separate-secret.sh`/`secret-export.sh`, mount `./secrets`; `docs/KEY_SEPARATION.md`. **Activación = paso de ops tras el deploy** (aún no activada). (3) **Trainer AI exige el consentimiento IA del socio** (`S.coach.consent`; 403 `consent`, no se envía nada). (4) **Exportar / borrar cuenta:** `GET /api/me/export`, `POST /api/me/delete(/options)` con passkey fresca + usuario escrito, solo socios (staff debe perder el rol), borrado en todos los almacenes, test que escanea todo `./data`; `docs/ACCOUNT_ERASURE.md`. (5) WebAuthn `preferred` y PIN Bunker 4 dígitos se mantienen (riesgo distribuido documentado en `docs/DATA_MAP.md`). (6) Backups externos: mecanismo listo, **esperando destino + passphrase** (nunca en git). (7) Android: keystore pendiente del propietario; checklist S25 en `docs/ANDROID_RELEASE.md`. (8) Smoke tests CSP: `docs/SMOKE_TESTS.md`. iOS sigue `READY_FOR_DEVICE_VALIDATION`.
- **Backups (revisión 2026-10-06):** scripts existentes; sin destino off-site ni passphrase aportados/configurados, no hay copia externa de producción confirmada ni cron verificado. La suite aislada `api/test/backup-offsite.test.js` pasó 4/4 con fixtures sintéticos: cifrado, checksum, restore a destino temporal, rechazo de passphrase incorrecta/corrupción y precondiciones. No se accedió ni modificó `data/` live. Falta ensayo de restore de una copia real y validación de JSON recuperado; la prueba actual usa un estado sintético opaco y `restore-backup.sh` solo valida checksum (si existe), gzip y presencia de `data/`.
- **Security/Ops V1 (sin cambios visibles):** `backup-offsite.sh` escribe `data/ops/backup-status.json` (ok/fallo + motivo + etapa), logs con hora, errores de configuración claros (exit 2) y retención remota también en rclone; `restore-rehearsal.sh [--boot]` restaura a un directorio desechable, valida db/secreto/cada state con el lector de la app y arranca una API aislada (estado en `restore-status.json`, sin tocar producción); `GET /api/admin/ops` (solo admin: backup, ensayo, marca de deploy, disco, últimos 5xx, alertas), `scripts/mark-deploy.sh`, `scripts/ops-check.sh` para cron. `main` sigue SIN protección en GitHub (instrucciones exactas y la trampa de los `paths:` del CI en `docs/SECURITY_OPS_V1.md`). Sigue pendiente: destino off-site + passphrase del propietario y un ensayo con una copia real.
- **Security/Ops V1 — cierre operativo (2026-10-10):** off-site real validado por el propietario (rclone `2jbackup` Google Drive, passphrase `/root/.2j-backup-pass`, checksum remoto OK, rehearsal real 28 users/28 states, producción intacta). **`main` protegida en GitHub** (aplicado vía API): PR obligatorio con 0 aprobaciones, checks obligatorios `test`,`api`,`api-image` (rama al día), sin force push, sin borrado, admins NO forzados (bypass de emergencia). El CI en `pull_request` tenía filtro `paths`, que dejaría sin checks a los PR de docs/scripts: el arreglo está en la rama local `codex/ci-tests-always` (commit sobre `origin/main`), **sin push**: pendiente que el propietario la suba y abra el PR. `origin/main` y la línea de release (77 commits) están divergidas. Pendiente humano: destino real de alertas (`/etc/2j-alert.conf`), cron definitivo tras el deploy (`/etc/2j-ops.env`) y ejecutar el deploy.
- **Búnker V2 (delta pequeño, 2026-10-10):** el kiosco ya mostraba toda la rutina, alternaba superseries, ofrecía entrenamiento libre / rutina del perfil sin rutina asignada y tenía un panel aislado por miembro; se añadió lo que faltaba: botones anterior/siguiente con «Siguiente: X» y marca de siguiente en la tira, chips A/B para cambiar de compañero de superserie, marcador limpio si falta la imagen o falla (`BunkerExerciseMedia`), y las piezas de rutina extraídas a `views/BunkerRoutine.jsx` + `lib/bunker-nav.js` para poder probarlas. Navegar solo mueve `cur` (mismas `entries`); sin cambios en formato de sesión, sync, finish, handoff ni timeout. QA en navegador real (1/2/3 paneles, 1920×1080 y 1366×768, sin overflow ni solape con la barra) detectó y corrigió un fallo propio: el CSS ocultaba «Siguiente: X» dentro de la rejilla. Tests: `api/test/bunker-v2.test.js`, `lib/bunker-nav.test.js`, `views/bunker-v2.test.jsx`.
- **BASELINE DE PRODUCCIÓN — INCONSISTENCIA ABIERTA (no resuelta aquí):** esta documentación dice producción = `ffbfc09`; el último deploy confirmado externamente es `d39ba0319387cc7c98722a4d9c24d26585f2bdf0`. Antes de cualquier deploy el runner debe leer PREDEPLOY_PRODUCTION del servidor y usarlo como única fuente de verdad (no los documentos).
- **Android release:** firma por `frontend/android/keystore.properties` (git-ignored) o `2J_KEYSTORE_*`; sin keystore compila sin firmar (`assembleRelease` + tests JVM OK). `allowBackup=false`. `scripts/android-release-hashes.mjs <SHA256> --apply` añade la huella a `assetlinks.json` y el hash a `webauthn-origins.js`. Guía exacta: `docs/ANDROID_RELEASE.md`. **BLOQUEADO por el propietario:** crear el keystore (comandos en la guía); validar login/Health en el APK release (10 min).
- **iOS/HealthKit:** `READY_FOR_DEVICE_VALIDATION` (`docs/IOS_HEALTHKIT.md`): el commit `1b29741` aplica limpio sobre HEAD (solo 8 ficheros nativos; JS ya idéntico), faltan Mac/Xcode/iPhone, Associated Domains + AASA para passkeys y revisión del pbxproj. No integrado.
- **Datos y privacidad:** `docs/DATA_MAP.md` (matriz por categoría). **Fix:** las notas privadas de sesión ya no viajan al proveedor de IA (`coach/payload.js`); test de privacidad (salud, WHOOP, composición, ids, notas, chat, social). Trainer AI no exige consentimiento del socio (diseño previo; decisión abierta).
- **Cifrado:** verificado: estado de usuario y credenciales en AES-GCM; `chat.json`, `db.json`, social y bunker en claro; la clave vive junto a los datos y dentro de los backups. Propuesta (no ejecutada): `docs/ENCRYPTION_PROPOSAL.md` (cifrar chat con lectura dual).
- **Auth/Bunker:** sesión HMAC HttpOnly+Secure+SameSite=Lax, 90 d, revocable (`sv`); rate-limit de auth y de PIN del Bunker (IP + credencial, bloqueo exponencial, tests existentes) CONFIRMADOS, sin cambios. Pendiente de decisión: `userVerification: 'preferred'` (WebAuthn) y PIN de 4 dígitos.
- **Headers:** `web/nginx.conf` añade CSP aplicada (script/default solo 'self'; Google Fonts como único externo; sin eval/inline script), Permissions-Policy y se mantiene HSTS/nosniff/Referrer/X-Frame. Probada con un servidor local con las mismas cabeceras en 13 rutas autenticadas: 0 violaciones. **Requiere reconstruir la imagen `web`** (el deploy normal ya lo hace).
- **Accesibilidad:** `user-scalable=no` eliminado; Toast con `role=status aria-live` (anuncia «descanso terminado»; el temporizador ya vibra/suena). **PWA:** caches del SW acotadas (assets 160, media 400); SW existente cubre shell/offline, sin Workbox. **Media:** 1324 GIF = 126 MB (media 95 KB, máx 233 KB), stills 12 MB; GIF solo bajo demanda, miniaturas lazy → sin cambio; conversión masiva = sprint aparte.
- **Backups:** `backup-data.sh` empaqueta todo `./data` (estados de usuario con Sync V2/Health/Gym Profiles, `guided.json`, stores Social/chat/notificaciones/Bunker, VAPID y uploads); los estados guardados desde el cifrado se protegen con AES-GCM, con compatibilidad para estados legacy en JSON. El tarball local queda sin cifrar, retención 14 días. `backup-offsite.sh` cifra con AES-256-CBC/PBKDF2 600k + salt, verifica descifrado/gzip, SHA-256 y transferencia; retiene 30 copias en destinos path/SSH (la ruta rclone no aplica esa poda); conserva 14 días locales cifrados. La cadencia prevista es cron diario 03:17 y guardia de disco 03:00, pero no está configurada/verificada. La passphrase debe estar en fichero 0600 fuera de `data/` y guardada aparte; nunca en Git/chat/logs. `.env` y `secrets/secret` quedan fuera: con `SECRET_FILE` separado, custodiar también el secreto de descifrado fuera del backup; por defecto `data/secret` sí queda dentro del tar y protegido por el cifrado off-site. Restore solo a directorio vacío/aislado; ver guía `docs/BACKUPS.md`. Pendiente operador: destino remoto y passphrase por canal seguro; luego activar cron, verificar `last-offsite.json`, restaurar copia real en temporal y validar JSON/estado con la API antes de declarar backups operativos.
- **Sync V2:** receipts acotados a 1000 (sin cambiar qué se aplica; un reintento antiguo da SYNC_CONFLICT, no doble aplicación). Tombstones/journal siguen sin poda (documentado).
- **Runner de deploy:** la excepción de código de salida ya estaba corregida en `ops/deploy-automation` (820b752); los dos últimos deploys terminaron limpios. Sin cambios.
- **Tests:** frontend, API, build, check-locales, diff-check al cierre (ver informe).

### Sprint 2 WOW — Progreso V3 · Mi 2J V2 · 2J Story (2026-10-04; DESPLEGADO en `d39ba03`; historial de versiones en `ffbfc09` (producción actual), rollback `d39ba03`)
- **Rama `feat/v2.0.1-visual-v2`.** Solo frontend, sin tocar Sync V2, Auth, Health, Social backend, Bunker, Workout, API, programas ni persistencia. Sin preferencias, insignias ni niveles nuevos.
- **Progreso V3:** portada `ProgressCover` al inicio de Progreso (Semana/Mes, entrenamientos en grande, minutos, volumen con % solo si hay periodo anterior real, PRs y racha en oro, músculos top, avance, peso solo con `uxOn('bodyweight')` y dos pesajes dentro del periodo). Periodo sin entrenos → portada calmada sin botón de Story. Orden acordado intacto (Composición → Peso; Zonas → Timeline). Zonas con barra hacia MRV (`v3-zone`, cálculo intacto); timeline con cabeceras de mes y racha como hito. Lógica pura en `lib/progress-v3.js` (`periodRange`, `periodSummary`).
- **Mi 2J V2:** `AthleteHero` (pasaporte: avatar, nombre, miembro desde, rango global o fila de bloqueo, entrenos / ejercicios con récord / logros), acciones «Crear mi 2J Story» y «Compartir racha», récords con evolución («antes X»), logros en grupos Recientes / Especiales (último de cada categoría) / Casi lo tienes, Explorar al final. Cada bloque sin datos desaparece; el miembro nuevo ve identidad + invitación. `Carnet` se conserva en Perfil.
- **2J Story:** `lib/story.js` (`buildStory`), `StoryCard` (9:16, paleta fija, sin blur) y `StorySheet` (semana/mes, vista previa, compartir/guardar con el motor de imagen existente `capturePng/sharePng/downloadPng`; no hay segundo motor). Elige lo que existe (≤4 stats). **Privacidad:** por defecto nunca peso, composición, Health, recuperación, WHOOP, restricciones, notas ni IDs; el peso solo con el interruptor «Incluir mi cambio de peso» (OFF por defecto, visible solo si admin+usuario lo permiten y hay dos pesajes). Ninguno de los tres módulos importa Health.
- **Tests:** `views/s2.test.jsx` (16: periodos/comparaciones, peso, periodo vacío, orden y OFF de Progreso, Story nuevo/avanzado, privacidad por código, pasaporte, CSS) + `adaptive.test.jsx` y `Mi2J.test.jsx` actualizados al nuevo diseño. Frontend 1230/1230, API 378/378, build OK, `check-locales` es 4221/4221.
- **QA:** revisado 375 px en preview (sin desbordes; corregido el selector Semana/Mes ilegible en tema claro). **Límites:** la Story se renderiza como imagen en el cliente (no hay enlace público); iconos de rango/logro dependen de las imágenes ya existentes; los 10 packs retrasados solo llevan las cadenas principales.
- **Sprint 2.1 (Ajustes premium + QA visual):** cristal líquido SIEMPRE activo (`LIQUID_GLASS` en `lib/format.js`; se ignoran `S.glass/glassOpacity/glassBlur` guardados, sin borrarlos; sin interruptor ni sliders). Color de acento = una fila con el color actual + `AccentSheet` (misma persistencia `S.accent`, cierra al elegir). Avanzado (datos, copias, reset) tras UNA entrada colapsable; títulos duplicados eliminados. QA: comparación «como a como» mientras el periodo está en curso (no 4 días vs un mes entero), marca de agua del pasaporte, botones primarios en glass legibles, vista previa de la Story escalada para verse entera, mes con mayúscula inicial. Tests `views/settings21.test.jsx`.
- **Deploy:** hecho con «Autorizo deploy» (DEPLOY_OK, health 200, sin rollback). Todo deploy nuevo requiere la frase exacta.

### Sprint 1 WOW — Entrenamiento V3 · Post-entreno V3 · Home Alive (2026-10-04; DESPLEGADO en `e41f4f9`)
- **Rama `feat/v2.0.1-visual-v2`** sobre producción `8afe645`. Solo frontend; motores (series, RPE, Series Feedback, Progressive Overload, supersets, descanso, guardado) intactos.
- **Adaptativo, nunca con huecos:** admin OFF → `uxOn` (sin cambios); preferencias de usuario (`S.workoutView`, `showExerciseImages`, RPE/feedback/overload existentes) → cada pieza nueva solo se renderiza si hay dato y está activa
  (sin imágenes no hay caja ni miniatura de «Después»; sin esfuerzo/feedback no hay bloque). Simple y Detallado siguen siendo dos presentaciones distintas de la misma sesión.
- **Entrenamiento V3:** `WorkoutProgress` (anillo de series + «Ejercicio x / y» + un punto por ejercicio, el superset es UN punto; los puntos saltan de ejercicio con el mismo `cur`), `NextUp` («Después: …» + miniatura solo con imágenes),
  Simple con imagen editorial más contenida (32 vh) y panel de serie actual grande (KG/REPS 38 px, CTA 56 px), Detallado con tarjeta de series suave, **superset agrupado** (raíl del color del grupo + conector en cadena),
  Series Feedback como 4 fichas táctiles con subrayado semántico, recomendación de progresión como tarjeta calmada, **RPE/RIR con valores rápidos** (6–10 / 4–0) sobre el slider (misma escala), descanso con **anillo + «Siguiente: serie 3 de 4 · ejercicio»** (glass, ±15 / pausa / saltar iguales).
  La fila del lugar y la sugerencia 2J contextual pasan debajo del progreso (la sesión va primero). Lógica nueva solo de lectura en `lib/training-v3.js`.
- **Post-entreno V3:** héroe a pantalla completa (oro SOLO con récord/logro mayor), duración / series / volumen grandes, chips de PR · racha · kcal con fuente · FC; tarjeta de PR, logros, mapa corporal y semana debajo; tarjeta de compartir con PR en oro.
- **Home Alive** (`lib/home-alive.js` + `HomeHero`): sesión en curso → progreso real de series; recién terminada → recap (series, volumen); **récord de las últimas 36 h** → banda dorada breve; día de descanso → «Próxima sesión · martes · Push» (de tu plan); programa activo ya como pastilla; seguimiento y 2J Intelligence siguen con sus condiciones.
- **Componentes nuevos:** WorkoutProgress, NextUp (+ `v3-training.css`, `lib/training-v3.js`, `lib/home-alive.js`); reutilizados: Ring/ProgressBar/Pill/Stat/CountUp (v2.jsx), AchievementCard, BodyMapPanel, EnergyBadge, tokens `--v2-*`.
- **Tests:** frontend 1214/1214 (+20 en `views/v3.test.jsx`), API 378/378, build y check-locales OK; 8 cadenas nuevas traducidas a los 10 packs retrasados. **QA:** 360 / 375 / tablet (DOM) en oscuro y claro.
- **Limitaciones:** capturas con imágenes de ejercicio rotas (sin red) → el recorte real de GIF/imagen no se pudo ver; el Detallado con RPE real y el flujo completo con backend solo con datos simulados; la miniatura de «Después» omite superset.
- **Siguiente:** Sprint 2 (Progreso V3, Mi 2J V2, 2J Story). **Todo deploy nuevo requiere «Autorizo deploy».**

- **Identidad V2 (no cambiar):** grafito oscuro; acento = `--acc` del socio (verde por defecto); oro SOLO para récords, logros e hitos
  (`--v2-gold`; en tarjetas social: record/achievement/streak); glass solo en sheets, `.center`, tabbar y composer del chat; movimiento
  150–250 ms, una vez, apagado con `prefers-reduced-motion`; targets ≥ 40 px; sin porcentajes ni scores inventados; `≈` solo en estimaciones.
- **Capa de diseño:** `src/v2.css` (tokens `--v2-*`), `src/v2-screens.css` (Home, post-entreno, Health, timeline, nav, glass), `src/v2-social.css`
  (Social + Seguimiento), `components/v2.jsx` (Surface, Pill, ProgressBar, Ring con modo estado, Sparkline, Skeleton, ListSkeleton, EmptyState,
  Stat, CountUp), `lib/motion.js`. Orden de import en `main.jsx`: index → v2 → v2-screens → v2-social.

### Fase 1 — Visual V2
- `HomeHero` (sesión de hoy + CTA + semana + anillos), `BodyMapPanel`, `PostWorkoutSummary` (presentación pura tras guardar), `AchievementCard`
  (PR/logro/insignia, paleta fija exportable), `ExerciseMeta`, `ProgressTimeline`, nav con cápsula, glass selectivo, microanimaciones.
- Preferencias: `activity` y `timeline` (admin `features.json` → `S.ux` → datos; admin OFF prevalece). `FEATURE_KEYS` = **15**, idénticas en
  `frontend/src/lib/features.js` y `api/lib/features-store.js` (test). Un runner/imagen que compruebe el nº de claves debe esperar 15.

### Fase 2 — Health V2 (solo presentación; privado)
- `lib/health-v2.js` (energía measured/aggregate/estimated, `healthState`, bloques, `muscleDetail`, `healthMoments`), `HealthOverview` (4 tiles + línea
  de estado), `EnergyBadge`, `IndicatorDetail`, `MuscleDetailCard`. Composición tiene UNA entrada (tile V2; los tiles Peso/Grasa/Músculo antiguos
  solo salen si el V2 está oculto por gates). Anillos sin % cuando no hay denominador real (Actividad siempre estado; Entreno sin plan).
- Política de kcal intacta: measured wearable > agregado oficial > estimación 2J; nunca se suman fuentes; proveedor solo si está guardado.
- Privacidad: ningún módulo Health importa social/share ni hace red; los componentes aceptan props planas para que Social comparta SOLO lo elegido.

### Fase 3 — Social V2 (las pantallas existentes, sin funciones nuevas ni backend)
- `Social.jsx` (`.v2-social`: cabecera en cápsula, tiles de acceso, pestañas en una fila desplazable, Marcas en oro, Desafíos en acento), `Friends.jsx`
  (solicitudes destacadas con Aceptar/Rechazar, buscador, vacíos con `EmptyState`), `Chat.jsx` (avatares, no leído = punto de acento + fecha),
  `ChatThread.jsx` (burbujas `.chat-msg`, separadores de día, composer glass anclado), `SocialMoments.jsx` (chip de tipo por momento: oro para
  record/achievement/streak, acento para el resto), `CommunityShareCard` repintada con la paleta V2 (solo CSS). Skeletons (`ListSkeleton`) en lugar de «Loading…».
- Reutilizado: onboarding Community existente (sin cambios), `StaffBadge`, `InternalShareActions`, tarjetas de share existentes. Permisos y protocolo intactos.

### Fase 4 — Seguimiento V2 (el sistema existente: `api/lib/followup.js`, `GET /api/followup`, `AdminFollowUp`)
- Socio: `FollowUpCard` (`lib/followup-view.js`: `useFollowUp`, `followUpView`) en Health y Progreso (completa) y en Home (compacta, solo si la revisión
  está a ≤ 7 días o vencida): próxima revisión, última, plantilla, peso desde la última revisión (solo con lectura base y posterior) y CTA «Añadir una medición».
- Staff: `AdminFollowUp` con `Surface`/`Pill`/`Stat`, alertas factuales, mediciones con delta neutro; `alertText` sigue exportado (test Health).
- Sin scores, riesgo ni readiness. Sin API nueva. Estados offline: la tarjeta no aparece.

- **Tests (cierre):** frontend 1194/1194 (v2 26, health-v2 24, social-v2 11), API 378/378, build y `check-locales` OK (es completo), `git diff --check` limpio.
- **QA:** 360 / 375 / tablet 768 / desktop, oscuro y claro (DOM + capturas). 360: la cabecera de Comunidad cabía mal → botones 36 px bajo 380 px.
- **i18n:** español completo; 39 cadenas clave de Experience V2 traducidas a de/fr/hi/it/ko/pl/pt/ru/tr/zh; el resto cae al inglés (`t()` nunca devuelve undefined).
- **Limitaciones:** las pantallas Social con datos reales solo se vieron con respuestas simuladas (sin backend en el preview); Workout no recibe tarjeta de
  seguimiento (no hay dato útil ahí); las cadenas largas nuevas de Health/Social siguen solo en español + inglés; tooling de deploy no tocado.
- **NO tocar:** Sync V2, Auth, bridge Health Android/iOS, política de kcal, `doFinishWorkout`, backends Social/Chat/Followup, permisos, contratos de datos.
- **Hecho para Codex:** traducir el resto de claves nuevas a los 10 packs; test de contraste de `--v2-*` en claro/oscuro; revisión Android del glass.

## Histórico — estado del checkpoint 2026-10-01 (supersedido por el checkpoint autoritativo inicial)

- **Ajuste UX + Admin IA (rama `feat/ux-ai-admin`, sobre `feat/adaptive-ux`; SIN desplegar):** Perfil: «Prioridades de entrenamiento» es una fila compacta que abre `/profile/priorities` (`views/TrainingPriorities.jsx`, mismos selectores y mismo guardado). Ajustes: Cuenta primero. Admin → «Inteligencia artificial» (`/admin/ai`, `views/AdminAI.jsx`): las 3 IA existentes (Coach, IA del panel de entrenador, IA auxiliar) con estado y «Configurar» que abre sus paneles actuales. Diagnóstico IA: el Coach funciona de extremo a extremo (proveedor fixture) y el runtime de Claude da razones exactas; no hay bug de código — un fallo con proveedor real es de credencial (reconectar desde la nueva pantalla). Tests: API `ai-admin.test.js` (7), frontend `ux-ai.test.jsx` (8).
- **Adaptive UX + Funciones de la app + personalización (rama `feat/adaptive-ux`, sobre `feat/news-avisos`; SIN desplegar):** admin ∩ socio ∩ datos. Servidor: `api/lib/features-store.js` + `features-routes.js`, `DATA/features.json` (13 módulos; ausente = todo ON; `GET /api/features` autenticado, `POST /api/admin/features` solo admin). Cliente: `lib/features.js` (`uxOn(S,key)` = admin permite ∧ socio no lo ocultó; `S.ux` null = sin personalizar = todo ON; `helps` solo del socio), estado `features` en el store (caché offline `gym_features_v1`). `views/ExperienceSetup.jsx` (onboarding de perfiles nuevos tras el wizard físico vía `S.uxSetup`, y `/settings/experience`), `views/AdminFeatures.jsx` (`/admin/features`), invitación discreta en Home para perfiles existentes. Home simplificado; recuperación/mapa/peso/pasos-meta/Whoop/aviso bioimpedancia pasan a Progreso (`components/ProgressModules.jsx`) con profundidad por datos; Perfil y Ajustes reagrupados. Gates: `effortOf`, `coachAvailable`, `workoutPrefs.progression`, IntelligenceToday, rutas con `<Feat>`, TabBar, watchers. Tests: API `features.test.js` (6), frontend `features.test.js` + `adaptive.test.jsx` (28). Ver CHANGELOG.
- **Noticias / Avisos 2J en Inicio (rama `feat/news-avisos`, sobre el release `1a403fe`; SIN desplegar):** contenido oficial server-side en `DATA/news.json` (`api/lib/news-store.js` + `news-routes.js`), separado de Sync V2. `GET /api/news` (socios autenticados, solo vigentes: activas y dentro de publishAt/expiresAt, por `order`); `GET /api/admin/news` y `POST /api/admin/news/{save,active,reorder,delete}` solo admin (trainer rechazado con 403). Texto plano con **negrita**, saltos de línea y enlaces https (parser en `lib/news.js`, se pinta como nodos React, nunca HTML); imagen opcional con el almacén privado existente (`/api/social/media`). Home: `components/NewsBlock.jsx` (nada si no hay vigentes, tarjeta compacta o carrusel con snap + indicador, copia offline por usuario). Admin → «Noticias / Avisos» (`views/AdminNews.jsx`, `/admin/news`). Tests: API `news.test.js` (10), frontend `news.test.js` + `NewsBlock.test.jsx` (13). El runner de despliegue habrá que regenerarlo (nuevo `news.json` en `data/` solo se crea al guardar la primera noticia). CHANGELOG actualizado (v1.4.0 candidata).
- **Sprint 5 Android + web (release preparado, validado; el despliegue final lo ejecuta el usuario):** producción de partida `4622505dd70d6e1c6ade43e54d03f6c5b622ab50` (b4e7baa + assetlinks.json con `get_login_creds`/`handle_all_urls` + Caddyfile con `Host app.2jfitnesscenter.com.` + `expectedOrigin` Android en el API). El release añade Health Native Bridge V2 (web + Android), reconciliación de energía, shell remoto Android con passkeys y el fix de idioma. **iOS/HealthKit queda FUERA** (rama `wip/ios-healthkit-v2`, pendiente de Mac/Xcode, iPhone y firma HealthKit). Detalle en §13c.

- **Producción actual (confirmada por el usuario):** `b4e7baad74131a90cc002d662cad1e4a21f973ce`.
  **Sprint 4.5 DESPLEGADO y cerrado** (Entrena con 2J Admin + expansión de contenido + calidad/admin de la
  biblioteca + inventario oficial del Gym Profile con kettlebells + switch de visibilidad del Studio).
  Resumen y cifras en §13b. Todo lo anterior (Bunker Live V2, auto-finish, carga inicial segura, Gym Profiles,
  Series Feedback…) está incluido en ese release. Checkpoints de producción previos: `78b22bb` (Bunker Live V2 +
  auto-finish) y `760008e` (Sprint 4.5 sin el switch); solo históricos. Las referencias a `abe3265` y
  anteriores en las notas de abajo describen checkpoints pasados, no el estado actual.
- **Rollback del último deploy:** `760008e564c0c17438313b8b8d3852bc47d8e429` (árbol exacto; el runner lo verifica).
- Trabajo tras `013c3b7`: `db69559` actualizó solo handoff; `2920370` añadió progreso visual por
  panel Bunker y media GIF existente. `013c3b7` conserva la UX de edición de equipo Gym Profiles.
- `7ebb722708a6b27c33aafe60f799b1dada8fbc59` es un checkpoint anterior de Gym Profiles V1;
  no representa la producción actual. El polish visual `70080f1` es un checkpoint anterior.
- **Rollback conocido seguro:** `4aab27eaed769505c70d7d742be8de99e4052e5f` (Legal/credits).
- **Nunca** usar como rollback código anterior a `SYNC_V2_ROLLBACK_BASE` (`51a221d`); `90d98fe`
  o anteriores no son válidos sobre datos Sync V2.
- Tests en a9b6453: frontend **864/864** (`cd frontend && npx vitest run`), API **261/261**
  (`cd api && node --test`). `package.json` sigue en 1.3.0: identificar releases por commit.
- Gym Profiles V1: **894/894 frontend, 264/264 API**. Tras el polish visual: **895/895 frontend**,
  build OK, español completo y `git diff --check` OK; API sin cambios por el polish.
- Servidor: `/opt/2jfitness` (release extraída de tarballs, no es repo git), datos en
  `/opt/2jfitness/data`, backups en `/root/backups`, URL `https://app.2jfitnesscenter.com`.

### Pre-deploy — auto-finish + carga inicial segura (2026-10-01; histórico, desplegado en `78b22bb`)

- Commits separados: `f127e06` auto-finish; `4801d61` Progressive Overload; `2d6d13b` protege
  edits offline posteriores al cierre servidor (409 conserva draft; retry idéntico 200). En aquel
  momento producción estaba en `abe32659d5bc20179f3270cd2f7d2612ea132623` (histórico; hoy §1).
- Auto-finish reutiliza el finish idempotente existente, PR/exWeights/history/program completion.
  `lastActivityAt` vive en el active local/persistido; cambia por sets, carga/reps, cardio,
  navegación de ejercicio, swaps o cambios reales de Guided. Polling/render/revalidación no lo renuevan.
  `WORKOUT_INACTIVITY_MS` = 60 min, modelo único frontend/API comprobado por
  `scripts/sync-workout-activity.mjs --check`. Revisión cada 30 s; deadline independiente por socio.
- Bunker: sweep servidor sobre active persistido, independiente de panel/board; móvil: el shell
  detecta al abrir/reconectar y usa finish autenticado con validación de actividad/conflictos.
  El pulso móvil envía solo id + timestamp original; no adquiere autoridad de snapshot ni cambia Sync V2.
  Actividad reconocida de otro dispositivo impide un cierre stale. Cola finish Bunker existente conservada;
  no nueva queue/store. Guardas de revisión/id/tombstone y dedupe; un draft móvil que cambia durante
  la petición no se elimina. `finishReason=inactivity_timeout`, `finishedAt` real, `end` último
  cambio fiable para no sumar la hora inactiva; legacy sin timestamp usa el end normal. Nota discreta en detalle.
- Límite: un active solo local necesita abrir/reconectar el cliente para finalizar; offline conserva draft
  y difiere finish hasta respuesta válida. El servidor no puede conocer edits offline no reconocidos;
  una divergencia conserva el draft y requiere el flujo de conflicto existente, nunca overwrite ciego.
- Progressive Overload: `exWeights/topW` conservan máxima/PR pero no pisan los sets completados
  posicionales. `workingLoadEvidence` deriva la primera serie done excluyendo warmup/drop; no añade
  metadata histórica. readSession/suggestOverload/recommendProgression/Intelligence usan esa base.
  RPE/RIR y feel hard/fail vetan aumentos; sin evidencia de esfuerzo repite carga. Doble progresión
  exige dos exposiciones completas con base igual y esfuerzo seguro; políticas lineales explícitas
  mantienen su regla tras una exposición segura. Sugerencias siguen siendo opcionales/confirmadas.
- Rampa/backoff conserva posiciones y aplica el incremento realizable existente; straight sets siguen
  iguales; %1RM explícito conserva su prescripción. Sin historial no se inventa progreso; exWeights
  queda solo como fallback legacy sin series comparables. Series Feedback NEXT SET no se modificó.
  Limitación: historial sin type no permite inferir que un set era warmup; respeta semántica existente.
- Validación: frontend **983/983**, API **323/323** (incluye Bunker/Sync/Guided/Intelligence/Community),
  12 tests actividad frontend + 11 API + 14 carga inicial A–L/Intelligence; build OK, ES **3623/3623**,
  protocolo/modelos/seeds/catálogo OK, diff check OK. Deuda histórica: chunks grandes, otros idiomas
  incompletos y 28 ejercicios sin movimiento canónico; no causada por estos fixes.
- `deploy-4f8e80c.ps1` y su release quedan OBSOLETOS. Preparar runner NUEVO para el HEAD documental
  final, baseline/rollback `abe3265` (nota histórica, ya cumplida por los runners posteriores), artefactos exactos, backup, protección datos/Sync V2, retry,
  runtime/image probes, PrepareOnly e install/rollback local antes de cualquier aprobación de deploy.

### Community V2 + Notifications + Sharing — desplegado (2026-09-27)

- Anteriores commits preservados: `0fb027c` (API/permisos), `119cb5a` (frontend/UX), `e1d92d1`
  (handoff/changelog parcial). Cierre funcional: `fa4d080`; el commit documental posterior no forma
  parte del release de producción.
  **Desplegado**; producción confirmada en aquel checkpoint: `3c0129ad39970e8a87e8663c2402405df6199139`.
- Reutiliza `friends.json`, `chat.json`, `social.json`, Web Push/VAPID existente, HashRouter,
  service worker y exportador PNG. `notifications.json` guarda un máximo de 100 avisos por usuario
  y 5.000 en total; no contiene imágenes/blobs. `social-sharing.json` contiene referencias de
  shares y reportes; las tarjetas se reconstruyen desde el contenido fuente actual con allowlist.
- Relaciones: amistad aceptada permite chat directo; bloquear corta amistad y acceso. Desbloquear
  no recrea la amistad. Perfil social solo expone id/nombre/avatar. Comunidad/chat/detalle vuelven a
  comprobar privacidad, relación, bloqueos y existencia del target al leer; cambios a privado o
  eliminación producen fallback inaccesible. No se incluyen Health, medidas, notas, restricciones
  ni datos de administración en perfiles o snapshots de shares.
- API añadida/completada: `GET /api/notifications`, `POST /api/notifications/read|read-all`,
  `GET|POST /api/social/preferences`, `GET /api/social/profile?id=...`,
  `POST /api/chat/direct`, `POST /api/friends/block|unblock`,
  `POST /api/social/shares`, `GET /api/social/shares|shares/item`,
  `POST /api/social/shares/delete`, `POST /api/social/reports`,
  `GET /api/admin/social-reports`, `POST /api/admin/social-reports/resolve`.
- Mensaje compartido usa `type: "share"` + `shareId`; no copia PNG ni el estado de entrenamiento.
  La tarjeta se hidrata al leer y desaparece de forma segura si deja de ser visible. El feed social
  solo recibe contenido al tocar “Compartir”; ningún entrenamiento se publica automáticamente.
  workout, PR, badge/logro, racha, reto, rutina y programa tienen entry point o destino compatible;
  la exportación visual conserva los detalles de entrenamiento elegidos, nunca el perfil corporal.
- Notificaciones: solicitud/aceptación, mensaje, share directo y participación en reto; estas últimas
  usan dedupe key. Push social reutiliza la infraestructura VAPID, está OFF por defecto y requiere
  activación expresa; no hay push por evento del feed ni por Health. El centro in-app permanece activo
  con permiso del navegador denegado. Destinos permitidos incluyen friends, chat, social/share,
  reto, notifications y admin/social-reports; HashRouter resuelve los targets y los borrados tienen
  fallback. Community intro: `community-intro:v1:<userId>`; ayuda de share:
  `community-share-help:v1:<userId>`.
- La superficie nueva incluye tab “Momentos”, tarjetas visuales, compartir workout tras completar,
  PR, badges desbloqueados, rachas, rutinas/programas y retos; cards de chat, reportar/borrar,
  revisión de reportes solo para admin. Entrenador no-admin y socio reciben 403 en moderación. Se
  corrige el API wiring para llamar al helper existente `sendSocialPush` (no `socialPush`).
- Protección de privacidad añadida: permisos de shares directos se vuelven a validar también en el
  endpoint de detalle, además de al resolver la tarjeta de chat. La integración HTTP comprueba
  revocación y restauración del permiso, blocks/unblocks y que unblock por sí solo no recrea amistad.
- Tests verificados localmente: frontend **910/910**; API **274/274**. Build Vite OK; español
  **3342/3342**. Otros idiomas están en la deuda histórica **805/3342**, no causada por este sprint.
  Build conserva avisos de chunks grandes; vistas Community/Social/Chat/Notifications y reports
  salen como chunks lazy separados. `git diff --check` OK.
- QA funcional: API HTTP efímera con datos aislados (socio A/B, admin y trainer no-admin) pasó
  amistades, privacidad/perfil, share community/chat, unread, dedupe, avisos, reto, bloqueo, reportes,
  permisos, retirada del target y prueba negativa de fuga de datos. El API que antes dio 502 fallaba
  porque el handler nuevo usaba un nombre incorrecto de helper de push; se corrigió y el child API
  real pasa. QA visual parcial (2026-09-27) con fixture sintético local: Home vacío y navegación
  en anchos CSS 390/768/1200, tema oscuro; Momentos y notificaciones en claro; Amigos, chat con
  texto/tarjeta, privacidad y reportar en oscuro. Se revisaron onboarding (primera apertura, omitir,
  reabrir guía y completar), solicitudes/amigos/bloqueados, perfil accesible e inaccesible,
  notificaciones unread/todas leídas y primera ayuda/destinos del Share Sheet. Se corrigió el
  apilado de mensaje/fecha en avisos, el import ausente de `Icon` que dejaba en blanco el primer
  Share Sheet, y el ancho de tarjeta que mostraba scroll horizontal en el diálogo de compartir.
  Los fixes están en `d4933e9` y no se han desplegado.
  **La matriz visual sigue incompleta**: no se recorrieron export y destinos de los siete tipos de
  tarjeta, la moderación admin, chats/avisos vacíos, estados offline/servidor/contenido eliminado,
  revocación visual de privacidad ni movimiento reducido. Push-denied se vio en el navegador local;
  **PUSH_DEVICE_QA=PENDING_REAL_DEVICE**. Frontend **910/910**, API **274/274**, build OK, ES
  **3342/3342**, `git diff --check` OK. Estos checks no convierten la inspección parcial en
  release ya desplegado y validado en producción según confirmación del usuario; queda como nota
  histórica que la matriz visual local de Community no se recorrió por completo. No hay deploy de
  Community pendiente.
- Sin cola offline nueva: cada share/chat se confirma con respuesta del servidor. No tocar Sync V2,
  Training Protocol, Health, Gym Profiles, Library, Bunker ni infra.

### Sprint 2 — Guided Programs V2 (completo; desplegado después, ver §1; 2026-09-28)

- Foundation `1bbf316` conservada: rutas `/train2j/programs` y `/train2j/program/:id`, onboarding reabrible, Gym Profile por sesión, progreso desde workouts reales, pausa/reanudación/abandono, asignación trainer con receipt e idempotencia y snapshot de rutinas. `src2j.program`, `S.programs` y `activeProgramId` reutilizan Workout/Sync V2 sin cambiar su núcleo ni duplicar entrenamientos. Catálogo cacheado por uid permite consulta offline; no hay cola offline nueva.
- Contenido local ampliado de **39 a 69 rutinas** (fuerza/hipertrofia, movilidad, HIIT/Tabata y otras), de **155 a 158 bloques** y de **4 a 13 programas** de varias semanas; 8 colecciones, 3 destacadas. Los nuevos programas cubren retorno, fuerza, full body, tren superior/inferior, PPL, glúteo, casa, core y hotel. Semillas/protocolo espejados con generadores `--check`; referencias de días y bloques comprobadas. No hay contenido externo.
- Admin puede curar únicamente nombre, descripción, activo y destacado de programas oficiales; semanas y rutinas de la semilla son inmutables. Se filtran programas inactivos para socios, Coach y asignación trainer. Coach sigue recibiendo resúmenes filtrados por objetivo/nivel y compatibilidad del Gym Profile bajo consentimiento; la IA queda subordinada a `validateAgainst2JProtocol` v1.0.
- Library Quality Pass: 1324 IDs/medios/historial preservados; 3 duplicados con instrucciones/metadata coincidentes reciben `preferredId`, 4 pares de variantes quedan explícitamente separados, 43 asignaciones de movimiento, 3 aliases y selección curada de movilidad. Quedan **18 grupos posibles** sin evidencia para fusionar y **28 ejercicios sin movimiento canónico**. Sin fuzzy matching ni cambios de equipo inventados. Detalle generado en `docs/EXERCISE_LIBRARY_AUDIT.md`.
- QA visual local con API y usuarios sintéticos: catálogo/detalle en 390/768/1280 px, claro/oscuro sin overflow; onboarding, start, pausa, reanudación, abandono, asignación trainer→socio, compatibilidad 2J/Casa, completed 100 % con estado sintético, curación admin y error HTTP 503; catálogo cacheado con API caída. El estado completed se verificó con fixture, no con nueve entrenamientos manuales ni en dispositivo real. Se corrigieron textos españoles y posición de CTA en tablet.
- Validación local: frontend **930/930**, API **281/281**, build OK (warning histórico de chunks grandes), español **3520/3520**; generadores de rutinas/bloques, auditoría/catálogo, espejo de protocolo (9 archivos) y `git diff --check` OK. Otros idiomas: cobertura parcial con fallback inglés (805/3520). Sin llamadas reales a IA.
- Commits de cierre local: `245e460` (Library), `798d226` (contenido/programas), `2a8c2fe` (curación admin). En aquel checkpoint producción estaba en `3c0129ad39970e8a87e8663c2402405df6199139`; esta nota de 2026-09-28 no determina el estado de despliegue actual (§1).

### Bugfix estabilidad IA 2J (desplegado después; 2026-09-28)

- **Causa raíz:** el Agent SDK informa los errores de API (529 overloaded, 5xx, 429, auth) como
  `result` con `subtype:'success'` + `is_error:true` y el texto del error en `result`. El adaptador
  Claude lo tomaba como respuesta del modelo → `extractJSON` sacaba el objeto del error → contrato
  inválido → gastaba la reparación → `unusable`, sin retry. Además: si el runtime salía con código ≠0
  tras un resultado completo se perdía como `missing`; `/token/` clasificaba como auth cualquier
  mensaje con "max_tokens"; el poll del panel trainer no se re-armaba tras "Generar" (pantalla fija
  en "Generando…" → reintentos → `busy`) y el socio nunca veía la causa del fallo.
- **Fix:** `coach/ai-run.js` (clasificación + retry + logs) usado por `jobs.js` y `trainer-jobs.js`;
  `adapters/claude.js` (`readStream`) respeta `is_error`/`api_error_status`/errores assistant y
  conserva un resultado ya recibido; `extractJSON` prueba todos los bloques ```` ``` ```` y objetos
  balanceados, prefiere el que trae `coach_contract`. Frontend: poll re-armado (socio y trainer),
  botón bloqueado hasta ver el job, tarjeta "última revisión no terminó" con la causa (`status.last`).
- **Retry:** máx. 3 llamadas (timeout máx. 2), backoff 1,5 s / 4 s, solo timeout, 429, 5xx/529,
  red, runtime caído, respuesta vacía. Nunca auth/config/runtime ausente/4xx. FAIL del protocolo o
  JSON inválido: 1 reparación y descartar. Timeout por intento sin cambios: 5 min.
- **Logs:** `[coach] AI_REQUEST_START|AI_ATTEMPT|AI_TIMEOUT|AI_PROVIDER_ERROR|AI_PARSE_ERROR|AI_REPAIR|AI_SUCCESS|AI_FINAL_FAILURE`
  con flow/job/provider/attempt/class/status/ms; sin prompts, respuestas, tokens ni datos.
- **Tests:** `api/test/ai-stability.test.js` (19); fixture con modos `overloaded-then-valid`,
  `503-twice-then-valid`, `503-always`, `auth`, `fenced`. API 300/300, frontend 930/930.
- **Limitaciones:** sin reproducción contra Claude real (sin acceso a logs de producción); la causa
  se confirmó leyendo el SDK 0.3.220 instalado. Escáneres aux-AI (medidas/máquina/rutina/import)
  no usan aún `ai-run.js` (solo se benefician del nuevo `extractJSON`).

### Inteligencia 2J V2 — completa en el alcance autorizado (2026-09-28; NO desplegada)

- Base obligatoria conservada: `c4e005a` (fix de estabilidad IA de Claude). No se ha cambiado
  `ai-run.js`, Sync V2, Workout engine, programas, Gym Profiles ni Bunker. Producción
  confirmada entonces estaba en `3c0129ad39970e8a87e8663c2402405df6199139`; esta nota
  histórica no determina el estado de despliegue actual (§1).
- Commits locales: `946abdd` (motor/señales), `7563be5` (superficies/onboarding),
  `d87ec18` (explicación opcional y tests API) y `25b3dda` (UI/Admin/tests); sin push.
- `frontend/src/lib/intelligence.js` deriva un contexto acotado del estado existente: últimas 36
  sesiones, programa activo/progreso por receipts, contexto declarado de `memberContext`, Gym Profile
  y categorías disponibles. No crea historial/cola/sync paralelos. No incluye Health, Community,
  conversaciones ni notas privadas; no llama a un proveedor.
- Señales deterministas: siguiente sesión del plan/programa, adherencia, sesión pendiente, retorno
  tras 14 días, progresión tras dos exposiciones positivas con RPE/Series Feedback e incremento real,
  dos exposiciones difíciles, plateau tras tres, PR reciente, conflicto de material y contenido oficial
  compatible. Restricciones explícitas y material incompatible frenan consejos de carga; un swap se
  ofrece solo desde el motor existente y no se afirma válido si hay restricciones no verificadas.
  Máximo tres recomendaciones, prioridad/dedupe y caducidad de evidencia; ninguna modifica estado.
- UI local: “Para ti hoy” en Home, tarjetas contextuales en Workout/Program Detail/Mi 2J y siguiente
  sesión tras Workout. Cada tarjeta distingue sugerencia automática, acción explícita, razón/fuente,
  aplazamiento y ocultación por usuario en localStorage; introducción de tres pasos reabrible.
  Las acciones navegan a los flujos existentes para revisión, sin aplicar cambios en silencio.
- Explicación generativa **opcional y a petición**: tras abrir la razón, un usuario con consentimiento
  Coach vigente puede pedir mejor redacción. API reutiliza proveedor, `invokeWithRetry`, logs,
  single-flight y límites diarios existentes; envía solo tipo cerrado de señal + números acotados,
  nunca historial bruto, Health, Community, notas ni identidad. Acepta únicamente una frase cauta,
  sin decisión/acción nueva; inválido, proveedor caído o sin consentimiento dejan intacta y visible
  la tarjeta determinista. `ai-run.js` de Claude no se modificó.
- Superficie staff compacta en detalle de socio **solo admin**: hasta 3 señales de historial,
  razón/fuente/confianza y enlace al historial existente; distingue sugerencia automática de decisión
  del entrenador. El endpoint trainer actual no concede historial; no se amplían permisos ni se
  expone esta vista a trainer no-admin. Health/recovery se deja fuera: WHOOP solo aporta último valor,
  sin patrón reciente ni consentimiento específico para ese uso; no inferir fatiga ni enviar Health
  al proveedor. Ambos límites requieren decisión de permisos/datos antes de ampliarse.
- Validación local final: frontend **948/948**, API **304/304**, build OK con aviso histórico de
  chunks; español **3607/3607** y `git diff --check` OK. QA visual con datos sintéticos: 390/768/1280
  px, claro/oscuro; 0/1/3 tarjetas, progresión, esfuerzo alto, plateau, equipo, programa, sesión
  pendiente, retorno, PR, contenido oficial, onboarding y vista admin. Se inspeccionaron apertura de
  razón y CTA, sin overflow horizontal; corregido contraste de texto/CTA. Offline/IA no disponible
  mantienen tarjetas deterministas (pruebas). No hay QA en dispositivo real ni llamada real a IA.
- Los umbrales son heurísticas conservadoras de producto, no ciencia clínica ni nueva versión del
  protocolo; véase `docs/EVIDENCE.md`.

### Constructor UX mini-sprint (desplegado después; 2026-09-27)

- Días del programa arriba en barra horizontal (`DayBar` en `views/trainer/Constructor.jsx`):
  orden, activo, weekdays, resumen, "sin guardar", scroll horizontal, + Añadir día.
- Grid `cx-grid tri`: **Biblioteca de ejercicios** (izq., `ExercisePicker` de `sheets.jsx` en modo
  `inline`, sin segunda biblioteca) | rutina del día | **Biblioteca de bloques** (der., sin cambios).
- Responsive: ≥1100 px tres columnas; <1100 px rutina sola y ambas bibliotecas como drawers
  (ejercicios izq., bloques der.) con botones Ejercicios/Bloques. "+ Añadir ejercicio" inferior se
  mantiene: enfoca la búsqueda (desktop) o abre el drawer.
- Drag & drop nativo: ejercicio → antes de la fila donde cae (se une a su bloque) o al final;
  bloque → al final como su botón Añadir. Tipos en `components/constructor/drag.js`. Guardado,
  validador, Sync V2 y endpoints trainer sin cambios.
- Tests: `views/trainer/constructor-ux.test.jsx` (12). QA visual local con API efímera sintética:
  1440/1280 (oscuro/claro), 820, 390; guardar + recargar OK.
- Limitaciones: drag & drop solo con ratón (táctil usa botones); `BlockLibrary`/`GuidedAdmin` no
  cambian; `TrainerRoutineBuilder` mantiene su picker propio.

## 2. Ramas y PRs

- Trabajo: `feat/pwa-tanita-bunker-roadmap`. Base/default en GitHub: `2jfitness-dev`
  (**no hay `main`** de trabajo).
- PR #10 (feat → 2jfitness-dev) sigue abierta: **no fusionar automáticamente**.
- PR #11 (legal) fusionada en `2jfitness-dev`; GitHub detecta `agpl-3.0`.
- Dependabot PRs: no fusionar en masa; revisarlas en un sprint específico.
- No atribuir a Claude cambios realizados por otro agente; conservar la autoría real.

## 3. Features desplegadas (resumen)

| Área | Qué hay | Dónde mirar |
|---|---|---|
| Sync V2 | revisión/generación, tombstones, receipts, conflictos multidispositivo; DELETE explícito autoritativo | `api/lib/sync.js`, `frontend/src/lib/sync-client.js` |
| Offline Training V1 | entreno local, sincroniza una sola vez al volver | `lib/sync-client.js`, `store/useStore.js` |
| Training V2 | vista simple/detallada, teclado 2J, discos, guía | `views/Workout.jsx`, `components/SetPad.jsx` |
| Progressive Overload V1 | recomendación por ejercicio con motivo y confianza | `lib/overload.js`, `lib/progression.js` |
| Mi 2J | rangos, logros, récords, celebraciones | `lib/mi2j.js`, `views/Mi2J.jsx` |
| Health V2 / Fitness V1 | evolución física, segmental, check-in, WHOOP/Strava/BLE, zonas | `views/Health.jsx`, `lib/fitness.js` |
| Constructor V2 / V2.1 | programa → día → bloques → ejercicios; bloques guiados con timing; sugerencias 2J | `views/trainer/Constructor.jsx`, `components/constructor/*` |
| Protocolo 2J v1.0 | reglas, validador determinista, save policy, puerta IA | `lib/protocol/*` (copia en `api/lib/protocol`) |
| Official Blocks (desplegado) | 158 maestros | `api/lib/blocks-official.json`, `scripts/protocol/official-blocks.matrix.mjs` |
| Guided Blocks | ejecutor circuito/intervalos/HIIT/Tabata/movilidad en el entreno | `lib/guided.js`, `components/GuidedRunner.jsx` |
| Entrena con 2J / Guided Programs V2 (desplegado) | 69 rutinas, 13 programas, 8 colecciones, 3 destacadas | ver §1 y §7 |
| Legal / credits | AGPL, atribución, pantalla Legal | ver §8 |
| Exercise Library V2 | taxonomía, recomendados, familias, búsqueda, swap | ver §4–5 |
| Bunker | pantalla de sala multiusuario | ver §10 |
| Trainer tools | panel, asignar, duplicar, IA de rutinas, escaneo | `views/trainer/*`, `lib/trainer-api.js` |
| AI protocol gate | la IA recibe reglas + contenido oficial; FAIL → reparar una vez → descartar | `api/coach/protocol-gate.js`, `api/coach/prompts/*` |

## 4. Exercise Library V2 — desplegado

Doc: `docs/EXERCISE_LIBRARY_V2.md`. Métricas generadas: `docs/EXERCISE_LIBRARY_AUDIT.md`.

| Métrica | Valor |
|---|---|
| Ejercicios | 1324 (ids históricos preservados, mismo orden) |
| Recomendados 2J / curados | 210 / 189 |
| Con movimiento canónico / sin él | 1305 / 19 (solo biblioteca completa) |
| Movimientos canónicos | 35 (sin categorías nuevas; se asignaron más ejercicios a las existentes) |
| Equipamiento | 28 tipos en 6 familias |
| Deprecated con preferredId | 26 |
| Grupos de posibles duplicados (pendientes) | 0 (revisados; ver 13b) |
| Aliases | 102 (en 57 ejercicios) |
| Nombres compartidos entre ejercicios vivos | 0 |
| Con material / imagen / GIF | 1324 / 1324 / 1324 |

**Arquitectura:** dataset original (`lib/exercises-data.js`, `names/es.js`) + capa 2J
(`lib/protocol/movements.js` taxonomía compartida con la API; `lib/library/overrides.js`
decisiones: `DEPRECATED`, `EXTRA_RECOMMENDED`, `MOVEMENT_OVERRIDE`, `ALIASES`,
`REVIEWED_VARIANTS`) + `lib/library/core.js` (puro: `facetsOf`, `RECOMMENDED`, `preferredOf`,
`similarVariants`, `checkLibrary`) + `lib/library/index.js` (app: búsqueda, familias, favoritos,
recientes, `scopeList`, `prioritize`). Clasificador: `lib/protocol/classify.js`.

- **El id original es la identidad histórica.** NO se migró historial, PR, workouts ni snapshots.
  Solo cambiaron 14 nombres EN y 12 ES (mojibake, pares que compartían nombre, "treadmill run").
- **Deprecated:** nunca se borran; siguen resolviendo historial; no aparecen en selección normal
  ni en la IA; imports y selecciones nuevas usan el preferredId.
- `eq` del dataset no se toca (rutinas oficiales y disponibilidad lo leen); la precisión va en
  la capa canónica (`EQUIPMENT_OVERRIDE`: 0576 plate-loaded, 0577 selectorized, 0798 bike,
  2331 elliptical).
- Estiramientos = mobility (sin volumen directo); curl de muñeca ≠ bíceps; side bridge ≠ hip thrust.
- Validador: nota `high_overlap` (no cambia PASS / PASS_WITH_REASON).
- Favoritos: `S.favEx` con `update()` como `excludedEx` (sin sync nueva).

**UX — Plan → Ejercicios:** Ejercicios 2J (familias por región) · Biblioteca completa ·
búsqueda V2 · favoritos · recientes · filtros músculo / movimiento / material · ficha con
movimiento, material, variantes y aviso de duplicado · revisión de metadata en Admin.
Búsquedas verificadas: "remo máquina", "glúteo barra", "bisagra", "hip thrust", "treadmill".
Imports: alias 2J + nombre traducido exacto; deprecated → preferido; empates = candidatos.

## 5. Swap V2 (determinista, sin IA)

Compartido por Workout, Constructor (DayCanvas), TrainerRoutineBuilder, RoutineEdit y Bunker
(misma hoja `alternativesSheet`, flujo del Bunker sin cambios). `lib/alternatives.js`
`getReplacementGroups`: primero "Variantes similares" (mismo movimiento canónico → patrón →
material → lateralidad → ángulo; recomendados en empate) con razones visibles ("Mismo patrón",
"Mismo tipo de máquina"), después alternativas por músculo. Máximo 8. Nunca deprecated.

## 6. IA + Library V2

- `api/coach/library.json` (generado por `scripts/build-coach-library.mjs`) conserva los 1324 ids
  con metadata `mv`, `rec`, `pref`. La validación sigue impidiendo ids inventados.
- Política: bloques/rutinas oficiales > ejercicios recomendados > máster compatible > generación.
- `librarySlice` (`api/coach/payload.js`): excluye deprecated y ocultos, recomendados primero.
- **IMPORTANTE:** `data/hidden-exercises.json` (lista negra del gimnasio) puede ocultar muchos
  recomendados. La política es **recomendados primero ENTRE LOS VISIBLES**; nunca asumir un
  mínimo fijo. Producción reporta `hidden_ex=773`, `ai_rec_first=125`: **válido**. El probe de
  75317b0 falló por asumir ≥150; corregido y con test (`api/test/library-v2.test.js`).

## 7. Contenido oficial y Entrena con 2J

- 198 bloques oficiales: 198 PASS, 0 FAIL, 0 PASS_WITH_REASON (desplegado).
- 155 rutinas guiadas oficiales, 15 colecciones, 22 programas, 3 destacadas (`api/lib/guided-official.json`,
  `scripts/build-official-routines.mjs`). Ninguna semilla usa un deprecated.
- **Entrena con 2J** (`views/Train2J.jsx`, `components/train2j/parts.jsx`, `lib/train2j.js`,
  `lib/guided-api.js`, API `api/lib/guided-*.js`): storefront, rutas `/train2j`, `/train2j/c/:id`,
  `/train2j/r/:id`; colecciones, destacados, Para ti (determinista), favoritos, recientes/repetir,
  portadas SVG (`components/WorkoutCover.jsx`). Empezar = free-session snapshot (`routineId: null`,
  `src2j` en historial); nunca toca week/dayPlan/program/rutina maestra. Trainer asigna (copia) y
  duplica; admin gestiona oficiales y colecciones (`/trainer/guided`). Favoritos y caché locales
  por uid (`g2j_favs:`, `g2j_catalog:`). `DATA/guided.json` solo guarda overlays/propias.

## 8. Legal / autoría

AGPL-3.0-or-later. Original: **openGym — Duarte Santos**. Fork intermedio (AI Coach):
**Alex Costa**. Contribuidor original: **Octavio Di Marco**. Fork 2J: **Copyright (C) 2026
Juan Jose Perez Sanchez — 2J Fitness Center**. Archivos: `LICENSE` (texto AGPL intacto, no
tocar), `NOTICE.md`, `AUTHORS.md`, `TRADEMARKS.md`, `THIRD_PARTY_NOTICES.md`; pantalla Ajustes →
Legal y créditos (`views/Legal.jsx`); cabeceras SPDX en archivos propios (204). **No eliminar
la atribución original.**

## 9. Protocolo 2J

`docs/TRAINING_PROTOCOL_2J.md`, `docs/EVIDENCE.md`. Versión **v1.0** (no subirla por taxonomía).
Copia runtime: `api/lib/protocol` = **9 archivos** (`node scripts/sync-protocol.mjs --check`).
Jerarquía permanente: restricciones explícitas > seguridad/permisos > Protocolo 2J > programa
existente > contenido oficial > IA generativa. IA FAIL → reparar una vez → descartar.
Restricción explícita: nunca overridable. Override metodológico manual: solo entrenador con motivo.

## 10. Bunker

Multiusuario con aislamiento por PIN; handoff móvil → Bunker; descanso prescrito (fallback 90 s);
superseries; sustitución V2; herramientas; Health nunca visible en la sala; bloques guiados no se
ejecutan como player completo en el Bunker (aviso). `views/Bunker.jsx`, `lib/bunker-workout.js`,
`api/bunker/*`.

### Bunker Live V2 — Sprint 4 cerrado (2026-10-01; desplegado después, ver §1)

- Al inspeccionar el HEAD `db69559` (desde `013c3b7`, solo el handoff había cambiado), se encontró
  ya disponible: navegación horizontal por todos los ejercicios, selección de rutina o freestyle
  cuando no hay sesión asignada, sets/cardio, supersets A1/A2, swaps existentes, minimización por
  socio, sesiones simultáneas por panel, herramientas globales, cola local/retry de cambios y finish
  idempotente ya existente. Bunker conserva el contexto oficial 2J. Los bloques guiados muestran una
  nota: su temporización completa sigue en el teléfono.
- Commit `2920370`: añadió barra derivada de progreso (ejercicios/sets hechos) dentro de cada panel y
  preferencia por el GIF catalogado del ejercicio, con imagen catalogada como fallback. El progreso
  se calcula desde `active.entries` local del mismo panel; no crea estado, persistencia ni sincronía.
- `13087d5`: minimizar y abrir administración ya no desmontan los paneles; conservan índice,
  borrador y descanso local. `/session` devuelve el descanso del store existente. Swaps reutilizan
  el selector compartido (Modals montado en la ruta Bunker), con contexto del socio del panel y
  perfil oficial 2J; no usan los ejercicios personalizados de otra cuenta.
- Red: un fallo de carga no revoca credenciales. La cola existente conserva operationId/revisión
  y el borrador ante fallos y 409; muestra pendiente/Reintentar o conflicto. No hay overwrite ciego:
  solo la elección explícita de descartar y cargar una lectura exitosa elimina el borrador.
  Finish pendiente conserva payload; no puede limpiar otra sesión instalada concurrentemente.
- Handoff normal/repetido, 409/force y dos usuarios revalidados. Correcciones mínimas: una copia
  divergente del mismo ID mientras está en el kiosco requiere confirmación; una sesión finalizada
  o tombstoned no puede reabrirse, tampoco con force. El teléfono no ofrece reemplazarla.
- Finish conserva `src2j.program` y topW, sets/targets/RPE/feedback/cardio. History cuenta cada
  sesión una vez, calcula la siguiente y completa el programa. API usa copia generada del MISMO
  helper puro del teléfono (`scripts/sync-guided-program-model.mjs --check` + test de paridad);
  no existe segundo motor de programas ni cambio de Sync V2.
- QA real en navegador local con socios ficticios: 1/2/3 paneles a 1440×900, 1024×768, 768×1024
  y 390×844; GIFs catalogados, navegación/superseries, progreso, descanso, swap, herramientas,
  minimizar/restaurar y finish de uno manteniendo los otros. Desconexión real conserva set y
  descanso; Reintentar confirma el set tras recuperar conexión. Conflicto concurrente conserva
  borrador y bloquea mutaciones. Se corrigieron botoneras recortadas en móvil/tablet. 4 paneles
  degradan con scroll sin overflow global. No se añadió onboarding: PIN y controles actuales bastan.
- Tests finales: frontend **957/957**, API **312/312**, Bunker frontend **24/24**; 8 regresiones API
  en `bunker-live.test.js`. Build OK; español **3620/3620**, paridad y `git diff --check` OK.
  `ec0d77a`: los dos fallos de volumen mensual eran fixtures dependientes de la fecha (el 1/oct
  la semana comienza en septiembre y no cuenta); no hubo cambios de Bunker en esa lógica.
  Pruebas fijadas a mediados de mes + caso explícito del límite mensual; cálculo sin modificar.
- Límites conservados: temporización guiada completa en teléfono; PIN requerido tras recarga
  (credenciales solo en memoria), colas existentes ligadas al token y almacenamiento best-effort.
  No se garantiza recuperar un borrador sin confirmar tras recarga con NUEVO token; no se ha
  rediseñado esa persistencia. Descanso de sala efímero tras reinicio API; aviso conocido de chunks
  grandes. Antes de deploy: aprobación y prueba en el dispositivo físico; no runner/push/deploy
  en este cierre. Producción es la indicada en §1.

## 10b. Series Feedback V1 (desplegado en 133a52c)

`lib/set-feedback.js` + componente `SetFeedback` en `views/Workout.jsx` (ambas vistas). Tras
una serie de trabajo hecha, las opciones son easy/good/hard/fail y se guardan en `set.feel`
(opcional). La sugerencia es solo para la siguiente serie, usa `stepWeight`/`realizableToward` y
nunca es automática. Aceptar cambia solo `sets[next].w`; `fbDone` cierra la fila. No toca la
rutina ni el target. RPE ≥ 9 / RIR ≤ 1 frena "muy fácil". El ~10 % de "No pude" es una
heurística práctica 2J V1, no una regla científica universal. No se muestra en logs pasados ni en el
Bunker (pospuesto: `views/Bunker.jsx` tiene su propio flujo de series).

## 11. Deploy

- El runner local `deploy-7ebb722.ps1` se usó para el release Gym Profiles V1; los runners por
  release son herramientas locales/no versionadas. No existe runner para el polish `70080f1`.
- Práctica: PowerShell en Windows + Git Bash; OpenSSH interactivo, **la contraseña la teclea el
  usuario, nunca se guarda ni automatiza**; validación local completa (tests con recuentos exactos,
  build, locales, todos los `--check`); tarball `git archive` con SHA-256; release exact match;
  backup de todo `data/` con hashes/propietarios; probe de solo lectura en el contenedor; smoke HTTP
  completo; rollback exacto automático sin tocar `data/`. `-PrepareOnly` para validar sin tocar el
  servidor. Crear un runner nuevo por HEAD a partir del último, actualizando invariantes.
- Corrección clave: `remove_obsolete_release_files` elimina también directorios target-only vacíos
  (install y rollback); `verify-current-production` aborta ante contaminación real (archivo del
  target, directorio no vacío, archivo de código fuera del manifiesto) y solo retira el residuo
  vacío. **Nunca `git clean` indiscriminado en producción.**
- Checks de dominio: `sync-protocol`, `build-official-blocks`, `build-official-routines`,
  `build-coach-library` (todos `--check`), `check-exercise-library`, `audit-exercise-library --check`,
  `sync-gym-profiles --check`, `frontend/scripts/check-locales.mjs`, `git diff --check`.
- No desplegar ni crear runner sin prompt explícito; no hacer push/merge remoto sin autorización.
- Existe local y sin versionar `deploy-b890a26.ps1`, preparado para el HEAD anterior `b890a26`.
  Su `-PrepareOnly` se validó en el checkpoint anterior; tras Gym Profiles V1.1 ya no coincide con
  HEAD y no debe ejecutarse para este sprint. No hay runner de V1.1.

## 12. Gym Profiles — historial y mejora local de material personal

Commits V1: funcional `d50fa9e`, relevo/documentación `7ebb722`. Release checkpoint anterior
`7ebb722708a6b27c33aafe60f799b1dada8fbc59`; ver producción actual en §1. Contexto
sobre Library V2, no nuevo catálogo ni metodología.

- Modelo canónico: `frontend/src/lib/gym-profile-model.js`; copia API generada mediante
  `node scripts/sync-gym-profiles.mjs` (test de igualdad + `--check`). Ambos contenedores siguen
  siendo independientes; frontend no importa archivos de API. No modificar la copia a mano.
- Persistencia: `S.gymProfiles = { activeId, overrides: { home, hotel }, custom: [...] }` mediante
  `useStore.update()`, almacenamiento offline y Sync V2 existentes. Ausencia/null → 2J sin migrar.
  Cada perfil expone `id`, `name`, `type`, `availableEquipment` (ids de la taxonomía existente).
  Máximo 12 perfiles propios; no se copian perfiles a workouts ni rutinas.
- Oficiales: `2j`, `home`, `hotel`. 2J de solo lectura: bodyweight/dumbbell/barbell/machine/selectorized,
  según categorías documentadas en `lib/equipment.js`, NO inventario de máquinas concretas.
  Casa/Hotel empiezan con peso corporal; permiten configurar incluso una lista vacía. Otro gimnasio
  y Personalizado son perfiles del usuario con id estable `gym-*`, nombre y material configurable.
- `components/GymProfile.jsx`: selector visual contextual y gestor en Ajustes. Sin cambios en Home.
  Library/pickers priorizan compatibles y permiten filtrar; biblioteca completa sigue accesible.
  Swap determinista: compatibles antes de variantes/músculo, máximo 8 recomendados y fallback.
  Constructor avisa en las filas sin bloquear; Workout muestra sustitución voluntaria en ambas vistas,
  nunca cambia ejercicios/targets/master al abrir. Train2J calcula compatibilidad de las tarjetas,
  sin generar rutinas duplicadas. No se migran historial/PR ni se modifican seeds/protocolo.
- IA socio/entrenador: `api/coach/payload.js` envía solo tipo/material y alcance, sin nombres privados.
  Tras seleccionar perfil prioriza compatibles dentro del catálogo; usuarios legacy mantienen orden
  previo. Disponibilidad está subordinada a restricciones explícitas, seguridad y Protocolo 2J.
- Bunker: perfiles personales pospuestos; su swap fija contexto 2J, no hereda Casa del operador.
  Bloqueos temporales de material 2J se respetan en compatibilidad/swap, sin aplicarlos a Casa/Hotel.
- Validación V1: 15 pruebas frontend nuevas y 3 API (contexto IA, orden y copia); sin llamadas reales
  a IA. V1 desplegado según confirmación del usuario.
- Polish visual, commit `70080f1` (desplegado después): fila compacta en Ajustes con ayuda; hoja
  mobile-first con cinco tarjetas, indicador textual de perfil activo, material en chips y español.
  El modelo, persistencia, API y Sync V2 no cambian. Frontend **895/895**, build OK, español
  completo, `git diff --check` OK. El checkpoint local `b890a26` incluye la documentación de ese
  polish. No se hizo validación manual del polish en dispositivo real.
- **Gym Profiles V1.1 — editor global 2J (desplegado después):** `data/gym-profile.json` es una
  única configuración global del gimnasio, con fallback al inventario incluido en el release.
  `GET /api/config` la expone (son solo categorías públicas); `POST /api/admin/gym-profile/official`
  exige admin y persiste cambios mediante escritura temporal + rename. Los perfiles personales no
  contienen el inventario oficial. El cliente guarda el último valor conocido en
  `gym_official_equipment_v1`, fuera de `gym_state_v1` y Sync V2, para seguir mostrando compatibilidad
  offline; al reconectar/volver al foco consulta de nuevo la fuente del servidor.
- El editor visual agrupa los toggles por las seis familias de la taxonomía existente, con guardar,
  cancelar y restaurar el inventario recomendado. Solo admin ve/usa la acción de edición; miembro y
  trainer no-admin ven el perfil 2J en lectura. Backend rechaza ambos roles al escribir.
- Inventario recomendado mapeado a ids existentes: bodyweight, barbell, ez_bar, dumbbell, cable,
  weighted, selectorized (máquina genérica de placas guiadas), machine (palancas), plate_loaded,
  smith, sled, stability_ball, roller, treadmill, bike, elliptical, stepmill y skierg. No se amplió
  la taxonomía.
- Library, Swap, Constructor, Workout y Train2J leen el contexto canónico ya existente y reaccionan
  al refresco del inventario. Coach toma el mismo contexto actualizado y conserva la jerarquía de
  restricciones/seguridad/protocolo. Bunker usa su contexto fijo `2j` en el selector de swaps, por
  lo que también consume el inventario compartido; no tiene perfil del operador ni copia propia.
  Las rutinas/historial no se reescriben ni se crean snapshots por cambios de material.
- Verificación local V1.1: frontend **898/898**, API **266/266**, modelo frontend/API sincronizado,
  locales ES completas, build y `git diff --check` OK. Test HTTP verifica 401 anónimo, 403 miembro y
  trainer, guardado admin, persistencia tras reinicio y lectura común. El checkpoint de producción
  de esa verificación fue `7ebb722708a6b27c33aafe60f799b1dada8fbc59`. Esta nota histórica
  no determina el despliegue actual ni tiene runner
  válido (el runner local previo apunta a `b890a26` y ya no coincide con HEAD).
- Limitación: otros dispositivos actualizan al iniciar, volver al foco o reconectar; no hay
  notificación realtime global. Las categorías expresan disponibilidad general, no una máquina o
  accesorio concreto. Falta QA visual manual de este editor en móvil/tema claro/oscuro.
- Límites V1: compatibilidad por equipo principal, no comprueba accesorios secundarios (banco/barra
  de dominadas) ni todas las máquinas de una categoría; no inventar banco/TRX/esterilla en taxonomía.
  Train2J solo etiqueta; no filtra ni adapta rutinas. No hay editor de bloques por lugar ni perfiles
  compartidos. Cambios simultáneos de preferencias siguen la resolución existente de Sync V2.

**GYM PROFILES — USER EQUIPMENT UX (commit `013c3b7`; histórico; desplegado después, ver §1):**
Casa, Hotel y perfiles personalizados ya admitían edición del material por el usuario. Este commit
añade búsqueda en el catálogo existente, contador de seleccionados, selección temporal y botón
explícito «Guardar equipamiento». El perfil oficial muestra que 2J Fitness Center gestiona su
material: socio en solo lectura, admin con el editor oficial existente. Se reutilizan los mismos
equipment IDs; guardar actualiza la compatibilidad existente para Exercise Library, swaps,
Constructor, Workout, Train2J e Intelligence 2J, sin rehacer esas integraciones. Tests locales:
frontend **949/949**, API **304/304**, build OK, español completo y `git diff --check` OK.
La selección no guardada se descarta al salir. (En aquel momento producción estaba en
`abe32659d5bc20179f3270cd2f7d2612ea132623`; hoy §1.)

**Nota para Sprint 4:** partir de `013c3b7378a72facc35420cd2197ea9887a3c950`;
no rehacer la edición de equipamiento de Gym Profiles.

**Siguiente paso para la mejora de material personal:** revisión del commit `013c3b7` antes de
preparar cualquier despliegue; `deploy-b890a26.ps1` es un artefacto local obsoleto para este HEAD.
No desplegar sin autorización explícita.

**Pendientes Library V2 no bloqueantes:** revisar visualmente los 18 grupos de posibles
duplicados; clasificar los 28 sin movimiento; precisar plate-loaded/selectorized con evidencia;
posible editor admin de metadata; etiquetas heredadas "(male)" visibles en la biblioteca completa.

**Siguiente trabajo:** revisión/aprobación del cierre local de Sprint 4; no rehacer Gym Profiles
ni Bunker Live. Otras ideas de roadmap (Health V2, Library V2) requieren priorización explícita.

**Deuda conocida (no autorizada como trabajo):** retención/poda de receipts, tombstones y journal
de Sync V2; Sync V2 es monoproceso; unidades de pesos históricos; traducciones parciales en
idiomas distintos del español (política: fallback a inglés).

## 13b. Sprint 4.5 — Entrena con 2J Admin + contenido + calidad de biblioteca (DESPLEGADO)

**DEPLOY STATUS: DEPLOYED.** Producción: `b4e7baad74131a90cc002d662cad1e4a21f973ce` (rollback exacto `760008e`).
Rama `feat/pwa-tanita-bunker-roadmap`; commits del sprint: `05268ea` (calidad de biblioteca), `870b533` (backend admin),
`fb88893` (contenido), `791312e` (Studio + frontend), `ebef26c`/`76a6518` (QA predeploy y test de compatibilidad),
`760008e` (Gym Profile oficial con kettlebells, 19 ids) y `b4e7baa` (switch de visibilidad en las filas del Studio y
las cards de bloques: ON = visible, OFF = oculto, guardado inmediato con los endpoints existentes; filtros
Todos/Visibles/Ocultos; el menú «…» queda para editar/duplicar/borrar).

**ENTRENA CON 2J ADMIN — arquitectura.** Persistencia propia en `DATA/guided.json` (nunca en el estado/Sync V2 del
socio): overlays sobre las semillas (`overrides`, `officialCustom`, `programsCustom`, `collections`), las semillas de
`api/lib/*.json` no se sobrescriben. Estados `draft → active → hidden` (draft implica active:false); los socios solo ven
`active`; el admin ve todo. `contentRev` + `GET /api/config`→`guidedRev` invalidan la caché del cliente.
Endpoints (`api/lib/guided-routes.js`): `GET /api/guided`, `POST /api/guided/{save,duplicate(official),active,status,delete,curate,reorder,collection,collection/delete,program/{save,curate,duplicate,delete}}`
y `GET /api/admin/library`, `POST /api/admin/library/save`. **Permisos en backend:** admin escribe contenido oficial,
programas, colecciones y biblioteca; trainer solo duplica/edita/borra sus propias rutinas y asigna (snapshot vía
`/api/trainer/member-routine`); socio solo lee. Todo contenido oficial pasa por `validateAgainst2JProtocol` + refs,
ids, no-deprecated, equipo, nivel/duración, tiempos/rondas; programas validan semanas/días/refs/publicación con
`saveProgram(..., {dryRun})`. Snapshots de rutinas/programas ya empezados o asignados nunca se mutan.
**Frontend (lazy, solo admin):** `views/trainer/studio/` — `StudioAdmin.jsx` (Rutinas/Programas/Colecciones: filtros por
estado/tipo/búsqueda, publicar/ocultar/borrador, destacar, reordenar, duplicar como borrador, vista previa como socio,
editor de colección con rutinas y programas), `ProgramEditor.jsx` (semanas, días, selector de rutinas, copiar semana,
validación en vivo del servidor, publicar), `LibraryQuality.jsx`, `parts.jsx`, `studio.css`; helpers puros en
`lib/studio.js` y `lib/library-quality.js`. El editor de rutina (`GuidedEditor`) añade estado, finalidad, portada y notas.
Rutas: `/trainer/guided` (admin→Studio, trainer→su página), `/trainer/guided/program/:id`, `/trainer/library-quality`.
Ayuda de primer uso: 3 pasos, reabrible con el botón ⓘ (`studio_help_v1` en localStorage).
**Caché/offline:** catálogo `g2j_catalog:<uid>` + `useGuided.notifyRev` recarga si cambia `guidedRev`; overlay de biblioteca
`lib_overlay_v1` (sin notas del curador) aplicado desde `/api/config` y restaurado al arrancar sin red.

**CONTENT EXPANSION (antes → después).** Bloques 158 → **198** (todos PASS); rutinas 69 → **155** (todas PASS); colecciones 8 → **15**
(+Calentamientos, Vuelta a la calma y estiramientos, Recuperación, Finales de sesión, Sin material, Bajo impacto, 30 min o más);
programas 13 → **22**. Campo `purpose` (warmup/cooldown/recovery/stretch/finisher) separado de la categoría (sin portadas
nuevas). Distribución: movilidad 37 (calentamientos 7, vueltas a la calma 4, estiramientos 10, recuperación 2; además 3 finales de sesión de 5 min), HIIT 16,
Tabata 14, intervalos 12, circuitos 9, core 5, mixtas 6, fuerza 56; niveles 54/80/21 (iniciado/intermedio/avanzado);
duraciones 5·19, 10·20, 15·15, 20·36, 25·12, 30·17, 35·11, 40·9, 45·10, 50·4, 55·1, 60·1 (min·nº). Máquinas: cinta, bici,
elíptica, escaladora, SkiErg (añadido a `GYM_EQ`). Compatibilidad con Gym Profile en 3 niveles (Compatible / Parcialmente
compatible / Requiere otro material) con los ejercicios que faltan; nunca se oculta una rutina por un ejercicio.
Generación: `scripts/protocol/official-{blocks,routines}.matrix.mjs` → `build-official-{blocks,routines}.mjs`; el build
exige español (`es.js`) para todo texto de rutina y colección.

**LIBRARY QUALITY.** Deprecated 14 → **26** (con evidencia en `overrides.js`; deprecated→preferido sin cadenas ni ciclos, ids
nunca borrados); movimiento canónico 1296 → **1305/1324** (19 sin movimiento, solo biblioteca completa); Recommended 2J 186 → **210**;
grupos de posibles duplicados pendientes **0** (audit) — 7 pares revisados mantenidos como variantes; alias 102 en 57
ejercicios; nombres/mojibake corregidos vía `NAME_OVERRIDE`. Pendiente sin evidencia suficiente: los 19 sin movimiento y
1 par "push up on bosu ball" / "push-up (bosu ball)" que la herramienta marca como posible duplicado.
**LIBRARY ADMIN.** Editable por admin: nombre visible (EN/ES), alias, movimiento canónico, material, Recommended 2J,
preferido/deprecated, nota del curador. Persistencia `DATA/library-admin.json` (overlay con `rev`), reglas compartidas
`frontend/src/lib/library/overlay.js` → copia generada `api/lib/library-overlay.js` (`scripts/sync-library-overlay.mjs --check`).
Rechaza cadenas, ciclos, otro movimiento, nombre ambiguo y duplicar algo que el contenido oficial activo usa. La IA y los
validadores leen la biblioteca efectiva (overlay aplicado).

**QA predeploy (2026-10-01):** revisión visual 1440/1920/móvil y muestreo de contenido; correcciones objetivas: títulos con minutos reales (`cool-down-fullbody-15`, `stretch-global-20`), circuitos "sin material" sin mancuerna/máquina (walking lunge, abducción de cadera), colección `c2j-home` renombrada «Casa y hotel» (evitaba rail duplicado), etiquetas de material del programa `g2j-bodyweight-hiit-3w`, contraste de inputs y botones alineados en Studio. Contenido de producción (158 bloques/69 rutinas/13 programas) idéntico byte a byte.

**IA.** `compatibleRoutines/Programs` solo ofrecen contenido oficial `active`, con preferencia por destacados/compatible con
el equipo; nunca deprecated (test en `studio-admin.test.js`).
**TESTS.** API 346/346; frontend 1005/1005 (nuevos: `lib/studio.test.js` 15, `views/trainer/studio/studio-runtime.test.jsx` 5);
build OK; español 3968/3968; checks de sincronía (protocol, coach library, bloques, rutinas, overlay, gym profiles, audit,
check-exercise-library) OK. **Limitaciones:** no hay test e2e de navegador del Studio (QA visual manual con API efímera
sintética: escritorio/tablet/móvil, claro/oscuro); el editor de rutina reutiliza el Constructor (sin arrastrar y soltar para
reordenar rutinas: botones subir/bajar); subir portadas propias no está implementado (se elige entre las portadas por tipo).

**EXTERNAL_CONTENT_REQUIRED=YES** (no se importó nada). Huecos: movilidad torácica específica (open book / thread the needle),
cat-cow, postura del niño, 90/90 y paloma de cadera, couch stretch, movilidad de muñeca (solo hay `0721` y curls) y de tobillo
(solo `1368` círculos; falta rodilla-a-pared), movilidad de hombro con banda (pass-through/dislocates), cardio de remo
(rowing ergometer), air bike/assault bike, sled push/pull y carries, foam rolling. Opinión: **free-exercise-db** (Unlicense,
~870 ejercicios en JSON con campos compatibles) para completar estiramientos/movilidad; **wger** (CC-BY-SA, API, nombres y
descripciones en varios idiomas) si se quiere traducción; evitar datasets de Kaggle sin licencia clara; cualquiera exige
revisar duplicados contra los 1324 ids y aportar medios propios (imagen/GIF).

## 13c. Sprint 5 — Health Native Bridge, fase 1 (web; sin shell nativo)

`lib/health-bridge.js` + sección en `views/HealthIntegrations.jsx` (solo si existe `window.TwoJNative.health` o plugin Capacitor
`TwoJHealth`; si no, la pantalla no cambia). Contrato: `isAvailable / requestPermissions / readWorkouts({start,end})` de solo
lectura, agregados por entreno (nunca muestras de pulso). Privado por defecto: consentimiento local por dispositivo
(`health_bridge_v1:<uid>`), se pide permiso solo con un toque y la lectura exige consentimiento; ventana 30 d (máx 90),
máx 500 sesiones, sesiones saneadas/whitelisted (id obligatorio, duración ≤24 h, rango solicitado y rangos de kcal/FC).
Solo se adjuntan kcal/FC si el permiso opcional correspondiente fue concedido; una concesión sin `workouts` no habilita
la lectura. Consentimiento revocado mientras una lectura nativa está pendiente descarta su respuesta; cambio de cuenta
durante lectura/selección ambigua no adjunta datos a otra cuenta. `mapHealthConnectSession/mapHealthKitWorkout`,
`matchAll` conservador (ambiguos al selector manual) y `attachFitness` existente → `w.fitness` viaja por Sync V2 sin
cambios. Sin endpoints ni cambios de API/auth. Tests: `health-bridge.test.js` (19) + 1 en `Health.test.jsx`; frontend
1029/1029. **Fase Android (compilada localmente; sin prueba en teléfono):** plugin Capacitor local `TwoJHealth` (Kotlin, `frontend/android/.../health`), Health Connect solo lectura (READ_EXERCISE obligatorio; kcal y FC opcionales), `HealthContract.kt` (7 tests JVM verdes), adaptador JS en `health-bridge.js`; `minSdk` 26, compile SDK 36/AGP 8.10.1. `testDebugUnitTest` y `assembleDebug` pasan. **Decisión abierta:** el Capacitor actual es la app standalone sin backend/passkeys; para la app del gimnasio hace falta modo shell por URL y verificar passkeys en WebView. **Pendiente:** prueba en teléfono, resolver justificación/política de privacidad Health Connect y el alcance real de historial 30/90 días, iOS (HealthKit) y los plugins nativos Kotlin (Health
Connect) y Swift (HealthKit) en `frontend/android|ios`, permisos/privacy policy, declaración de Play Console y prueba en
dispositivo; ver `docs/HEALTH_NATIVE_BRIDGE.md`.

**Health Native Bridge V2 (Android + web listos para producción; iOS NO incluido):** lectura + escritura + actividad diaria con contrato común Android/iOS (`readActivity`, `requestWritePermissions`, `writeWorkout`); energía por prioridad medido > agregado > estimación 2J etiquetada (`lib/energy.js`, nunca se suma ni se escribe como medida); export idempotente por id `2j:<id>` y descarte de lo propio al releer; el fallo de export nunca afecta al entreno. Android compilado, con tests JVM y validado en hardware real (Galaxy S25 Ultra). iOS (`ios/App/App/Health`, `MainViewController`, entitlements, Info.plist, pbxproj editado a mano, `AppTests`) queda SIN commit y sin compilar: pendiente de Mac/Xcode, iPhone físico y firma HealthKit.
**Reconciliación de energía (Android validado en hardware real, desplegable):** prioridad = NO duplicar kcal. Se usa el AGREGADO oficial de energía activa del intervalo (nunca suma de registros, sin umbral de cobertura): cualquier energía externa > 0 → 2J no escribe y la muestra localmente como agregada. Android: con permiso de lectura y escritura y agregado realmente 0 tras ~15 min, escribe UNA estimación etiquetada `2j:<id>:kcal-est` (doble guardia justo antes) y la borra solo si luego aparece fuente externa. iOS: una lectura vacía es ambigua (HealthKit), así que NUNCA escribe kcal; el entreno se exporta sin kcal y la estimación se ve en 2J como ESTIMATED. Código: `lib/energy-reconcile.js` (cola local transitoria `health_energy_v1:<uid>`), plugins `readEnergy`/`writeEstimatedEnergy`/`deleteEstimatedEnergy` (esta pareja solo Android). Validación real en S25 Ultra: agregado 0 → escribe una sola muestra `2j:<id>:kcal-est`; agregado > 0 (WHOOP) → `external_available`; idempotente; `deleteEstimatedEnergy` borra solo lo propio; datos externos intactos. Nota: el agregado de Health Connect no cuenta la muestra de 2J mientras 2J no esté en la prioridad de fuentes del usuario (la guardia la excluye igualmente, sin riesgo de duplicado). Quedan fuera de alcance el borrado de sesiones 2J desde la app y todo iOS (la parte iOS de esta política —no escribir kcal— está escrita pero sin compilar ni commitear). Detalle en docs/HEALTH_NATIVE_BRIDGE.md.
**Shell remoto Android + passkeys (validado en S25 Ultra):** `frontend/capacitor.remote.config.json` (server.url = https://app.2jfitnesscenter.com, allowNavigation solo ese host) se copia a `android/app/src/main/assets/capacitor.config.json` antes de compilar el APK; la config standalone no cambia. `MainActivity` activa WebAuthn en el WebView (`WEB_AUTHENTICATION_SUPPORT_FOR_APP`, androidx.webkit 1.12.1). Requisitos de producción ya desplegados: `/.well-known/assetlinks.json` (get_login_creds + handle_all_urls, huella del certificado DEBUG), `Caddyfile` que atiende `Host: app.2jfitnesscenter.com.` (Google DAL lo usa con punto final) y `api/lib/webauthn-origins.js` (origin `android:apk-key-hash:<hash>` exacto, además del web; sin comodines; `ANDROID_APK_KEY_HASHES` para añadir el hash de release). Probado: login con passkey existente, sesión real, datos Sync V2 y TwoJHealth disponible. PENDIENTE antes de distribuir: keystore de release, su huella en assetlinks.json y su hash en `webauthn-origins.js`; el APK sideload actual es de depuración. Sync V2 y auth del servidor no cambian salvo la lista de orígenes.

## 13d. Sprint Personalización V2 + Premium expansion + Oposiciones V1 (rama `codex/personalization-v2-premium-oposiciones`, NO desplegado)

Base `origin/main` 6bc9552; producción `6c53aef` (no es ancestro de main a propósito). Sin merge, sin deploy, sin Platform/Android/reservas/auth nuevos.

- **A — Personalización:** Home por defecto limpio (cabecera, CALENDARIO, PREMIUM, resto lógico; «Train with 2J» y «Hoy para ti» ocultos si nunca se personalizó),
  modo «Personalizar» discreto en Home y Progreso (ordenar/ocultar/mostrar/añadir/restaurar), guía visual de primer uso (una vez, con flag, re-armable),
  sección «Personalización» en Ajustes, «Recuperación muscular» como bloque propio de Progreso. Estado en `S.ux.home|progress|guide` (opaco para Sync V2); catálogos
  cerrados `HOME_BLOCKS`/`PROGRESS_CARDS`; un diseño guardado solo si difiere del por defecto; bloques desconocidos nunca rompen. `lib/ux-layout.js`,
  `components/LayoutEditor.jsx`, `PersonalizeGuide.jsx`, `PersonalizationSection.jsx`.
- **B — Pantalla de acciones** (hoja del tab Train): rediseño oscuro/glass moderado, acciones «Entrenamiento Premium» y «Entrena con 2J», y aviso (texto exacto
  del encargo) al empezar un Premium sobre una planificación activa: se aparta, nunca se borra historial/entrenos/snapshots. `ActionsSheet` en `sheets.jsx`.
- **C — Premium segunda ola:** 17 programas **hidden** + entrada especial de Oposiciones (`scripts/premium/official-programs-extra.mjs`; ver
  `docs/PREMIUM_PROGRAMS_V1.md`). Portadas propias y licenciadas, evidencia honesta, `legal` explícito, nombres descriptivos sin afiliación CrossFit/HYROX, BFR con
  avisos de seguridad. Notas de bloque visibles (y traducidas) en el programa activo. 30 programas en total (12 publicados + 18 ocultos).
- **D — Oposiciones V1** (`docs/OPOSICIONES_V1.md`): perfiles oficiales **versionados y con fuente** (Policía Local Canarias, Policía Nacional, Guardia Civil, Bomberos
  CEGC; todos `hidden`), modelo compartido `opposition-model.js` (+ `sync-opposition-model.mjs`, `build-opposition-profiles.mjs --check` en CI), store/rutas
  admin, plan por fases 6/12/18/24 m en bloques de 5 semanas sobre el **motor Premium** (`S.opposition` + `S.premium.active`), niveles por capacidad, semana de
  control, propuesta de adaptación **siempre confirmada**, nueva convocatoria = nueva versión que el socio acepta, Coach (roster/ficha) e IA (`oppositionPlan`,
  sin datos personales ni texto libre), Administración → Oposiciones.
- **Límites declarados:** tablas con rarezas impresas (Cooper PL Canarias «2.499», suspensión femenina «83 a 94», solape en salto) conservadas tal cual con nota; circuito de
  agilidad de PN/GC es una imagen no recogida; press de banca CEGC solo imprime mínimo/máximo; la biblioteca no tiene natación/vallas (ejercicio sustituto con nota);
  contenido de oposiciones en español (documentos oficiales españoles); imágenes genéricas pendientes de fotografía propia.
- **Revisión final PR #19 (cierre):** sin bugs funcionales salvo uno: los ejercicios sustitutos de natación y circuito de vallas no se distinguían de uno real. Microfix en
  `opposition-model.js`: esos bloques llevan `substitute: true` y la nota empieza por `SUBSTITUTE_TAG` («[SUSTITUTO TEMPORAL…]»); en la semana de control dicen «hazla de verdad y
  anota tu marca oficial a mano»; la escala oficial y el objetivo no se tocan (test específico). Para sustituirlos cuando exista el ejercicio real: buscar `substitute` en el modelo,
  cambiar `EX.swim`/`EX.sprint` en `asSubstitute(...)` y quitar la etiqueta. Un test fija que nada de esto altera los umbrales.
- **Cómo continuar (Codex):** leer `docs/OPOSICIONES_V1.md` y `docs/PREMIUM_PROGRAMS_V1.md`; regenerar con `node scripts/build-premium-programs.mjs` / `build-opposition-profiles.mjs` y
  `sync-*-model.mjs` tras tocar fuentes; probar con `api: npm test`, `frontend: npx vitest run && npm run build`. Pasos pendientes del dueño: publicar desde Administración (programas
  Premium y perfiles de Oposiciones; todo llega `hidden`), foto propia para portadas, decidir release (no hay runner ni deploy). Trampas de entorno: los heredocs de Git Bash eliminan
  barras invertidas (usar Write/Edit); las capturas del navegador integrado salen recortadas por la derecha (verificar por DOM).
- **Para una release futura:** retarget de las guardas de la plantilla de runner (contadores de features/rutas/seeds), añadir `build-opposition-profiles --check` y
  `sync-opposition-model --check` al PrepareOnly; NO relajar guardas.

## 12 bis. Revisión completa con simulación (2026-12-16, rama `fix/full-app-review` sobre `0cc14de`; DESPLEGADO el 2026-12-16 en `76c96a8`, rollback `2d50013`; sin push)

- Progresión: tras un fallo o descarga se precargan las reps del plan; los fallos cuentan desde la última bajada de carga; peso corporal (tope 30) y tiempo siguen subiendo;
  `stepUp` evita que una carga fuera de la rejilla (22,5) suba dos escalones.
- `lib/sheet-history.js`: Atrás/Escape cierran la hoja superior (entrada de historial «guard»; no se retira al cerrar, se salta). Las hojas `locked` no se cierran.
- `program.activatedAt` (opcional): `weekReorderSuggestion` no cuenta sesiones anteriores al plan. Lo conserva `POST /api/trainer/member-program`.
- `enqueueSafely` / `freeStorage` en `lib/sync-recovery.js`: protección por fuera de `sync-client.js` (intacto) cuando el almacenamiento se llena.
- **Almacenamiento compacto (autorizado por el propietario):** `lib/sync-storage.js` (`compactStorage` + `CompactSyncClient`, que solo sustituye `persist`) guarda cada entreno
  una vez en `gym_sync_v2:<uid>` (`packed`) y en `:opx:` (cambios con referencias a la copia del servidor). `sync-client.js` y `api/lib/sync.js` siguen IDÉNTICOS al baseline;
  lo que se envía al servidor es byte a byte igual. Por debajo de ~100 000 caracteres se mantiene el formato anterior. Rollback seguro: la versión anterior ve un diario vacío y
  vuelve a descargar la cuenta; los `:opx:` pendientes se recuperan al volver a la nueva. **Release:** incluir el archivo nuevo en el manifiesto; las guardas SYNC no cambian.
- **Pendiente de decisión:** «Mantener mis cambios» no une peso corporal ni medidas del otro dispositivo; la cookie de sesión dura 90 días fijos sin renovarse.
- Otros: singulares en i18n (`COUNTS`), nombres accesibles de `Switch`, `check-locales` revisa también `t(x ? 'A' : 'B')`, lista de invitaciones viva.

### Segunda tanda (2026-12-16, misma rama): cambios, retiradas y novedades pedidas por el propietario

- **Retirado:** 10 idiomas (quedan es/en; `src/locales/*.js` y `src/instr/*.js` borrados), botones de IA sin IA conectada (`/api/config` → `ai: {scan, trainer}`, `lib/ai-available.js`),
  ajuste manual de volumen salvo personal o `S.rpVolumeManual` (Ajustes → Entrenamiento).
- **Cerrar sesión:** `SignOutSheet` + `lib/device-data.js`; opción de borrar los datos del móvil, que avisa si quedan cambios sin subir. Borrar la cuenta siempre limpia el móvil.
- **Inicio:** `NoticeStack` (un aviso, el resto plegado; orden en `HOME_NOTICES`). **Administración:** grupos `AdminGroup`. Sexo `S.body` nace en `null` («Sin indicar»).
- **Nombres de ejercicio:** solo la inicial en mayúscula, en `cap`/`nameFor` (i18n.js). **Recolocar semana:** nunca a más de 6 días de la sesión perdida.
- **Máquina ocupada:** `busyAlternatives` (alternatives.js), `swapForBusy` (history.js), `busyMachineSheet`.
- **Resumen mensual:** `lib/month-summary.js`, `components/MonthSummary.jsx`; bloque `month` de Inicio los primeros días del mes (`S.monthSeen`); se comparte con 2J Story.
- **Primeros 30 días:** `lib/first-days.js`, `components/FirstDays.jsx`; se calcula con lo que el socio hace, solo se guarda `S.firstDays.hidden`.
- **Revisión en un minuto (personal):** `/trainer/:memberId/review`, `GET|POST /api/trainer/followup/quick-review`, `api/lib/quick-review.js`. Las tres respuestas cierran los ciclos vivos
  (`S.coachReview`). «Subir» escribe `S.coachRaise[id] = {w, from, d}`: peso de salida de la próxima sesión (`coachRaised` en progression.js); no toca rutina ni historial, se agota al
  entrenar el ejercicio, no se aplica a %1RM ni a Premium/Oposiciones. Usa `directReceipt`/`saveDirect` (revisión + operationId).
- Un programa Premium u Oposiciones cuenta como plan en el seguimiento (antes salía «sin rutina ni programa»).
- **Release:** el manifiesto debe incluir los archivos nuevos y las bajas de `locales/` e `instr/`; no relajar guardas. Claves de estado nuevas clasificadas en `api/test/state-key-classes.mjs`.

## 12 ter. Preparar la siguiente rutina (2026-12-16; DESPLEGADO el 2026-12-16 en `5630ef2`, rollback `76c96a8`)

- `/trainer/:memberId/next` (`?r=<rutina>` para una sola): borrador del programa activo o de las rutinas en uso, corregible y aprobado en un solo guardado. Diseño y plan en `docs/superpowers/`.
- Servidor: `api/lib/next-routine.js` (hechos, validación, aplicar, recuperar) y `next-routine-routes.js` (`GET|POST /api/trainer/next-routine`, `POST /api/trainer/routine-restore`). La etapa
  empieza en la última renovación, máximo 12 semanas. Premium, Oposiciones y programas con semanas prescritas no se tocan.
- Reglas del borrador: `frontend/src/lib/next-routine.js`. Completa repeticiones → sube (si el salto es > 25 %, antes 2 repeticiones); básico estancado → menos peso y otro esquema, y si ya se hizo, variante;
  accesorio estancado → otro del mismo músculo. `cfg.role` (`basic`/`accessory`) es la corrección del entrenador.
- Sin claves de estado nuevas: la rutina que acaba queda en `routineVersions[id]` con `cycle` (fechas, sesiones, resultados) y conserva su id; los pesos de salida van en `coachRaise` con `exact: true`
  (pueden bajar). No toca entrenos.
- Claude: `api/coach/next-routine-ai.js` (+ `prompts/next-routine.md`), con la credencial, el modelo y el tope de la IA del panel. Recibe ejercicios y resultados sin nombre, ids, fechas ni notas; solo puede
  corregir filas con ejercicios ofrecidos por la app. `staff-ai-job.js` es el ejecutor común con `followup-ai.js`. Privacidad actualizada.
- `state-action.js`: tras un 409, repetir la misma respuesta con el plan recién leído es una operación nueva (antes fallaba siempre).
- Claude se ha probado con respuestas simuladas; falta una petición real con la cuenta del centro.
- **Release:** base `76c96a8`; el manifiesto debe incluir los archivos nuevos y el prompt. `sync-client.js` y `api/lib/sync.js` sin cambios.

### Ciclo de revisión, pantalla única del personal y menú (2026-12-16, misma rama)

- **Pedir revisión** (`api/lib/review-request.js`, `GET|POST /api/review-request`): el socio puede avisar cuando un ciclo está `due`/`overdue`; al revisarlo el entrenador se cierra solo (se deduce de los
  ciclos). Solo guarda `reviewRequest: { d }` en la ficha del usuario, no en el estado sincronizado. Sin revisión previa, el primer ciclo cuenta desde el primer entreno. Avisa a los entrenadores
  asignados o, si no hay, a todos.
- **Semanas del ciclo**: `weeks` (2 a 16, opcional) en la revisión rápida y en la siguiente rutina; se guarda como la fecha manual que ya existía (`dueOverride` / `nextReviewOverride`). Sin `weeks`, 4 semanas.
- **Tu nueva rutina** (`/new-routine`, `lib/new-routine.js`): lee `routineVersions[].cycle`, que ahora guarda `starts` y `swaps`. Clave de estado nueva: `newRoutineSeen`.
- **Renovar una tras otra** (`lib/renew-queue.js`): la cola va en la dirección (`?n=&q=`). Entran ciclos terminados con entrenos en los últimos 28 días o pedidos por el socio; nunca programas prescritos.
- **Gestión del centro** (`/center`) es la única pantalla de socios: Hoy, Seguimiento, Socios y Entrenadores. `/admin/members`, `/admin/attention` y `/trainer/seguimiento` redirigen.
- **Menú**: Inicio, Biblioteca, Entrenar, Progreso y Perfil, también en modo simple. Ajustes y Social se abren desde Perfil.

### Línea de producción fusionada con `main` de GitHub (2026-12-16)

- `main` de GitHub (`3d8678a`, hasta el PR #117) y la línea de producción (`5630ef2`) se han unido en un commit de fusión con los dos padres. La base real era `4a76179`: `aeeb71a` ya lo había integrado
  sin enlazar el historial, y por eso Git veía 69 conflictos donde había 3. Desde ahora se parte siempre de `main`.
- `POST /api/trainer/followup/quick-review` entra en `STAFF_FOLLOWUP_WRITES` (exige el `professionalFollowUp` del socio cuando el enforcement está encendido).
- **Producción NO lleva todavía** lo que trae `main` de los PR #105 a #117 (puente 2J Hub, ajustes de webhooks): todo apagado por defecto. La siguiente release parte de `5630ef2` y necesita su «AUTORIZO DEPLOY».

## 13. Workflow con Claude (ahorro de contexto)

1. Leer este archivo. 2. Inspeccionar solo los archivos relevantes. 3. No reauditar toda la app.
4. No explicar planes largos antes de actuar. 5. Implementar → tests → informe. 6. No tocar áreas
fuera del sprint. 7. No desplegar salvo prompt explícito. 8. No crear runner hasta que el sprint
esté aprobado. 9. No releer conversaciones previas si este archivo tiene la respuesta.
10. Actualizar este archivo al final de cada sprint importante. Comunicar en español.
Entorno: los heredocs de Git Bash alteran las barras invertidas — usar la herramienta Write para
scripts con `\b`, `\x..` o `\u..`.

## Protocolo de relevo

- Git y el código actual son la fuente de verdad; este archivo es un resumen operativo.
- Antes de continuar: rama, `git status`, últimos commits y diff.
- No rehacer trabajo marcado como completado sin demostrar un problema.
- Antes de entregar, ejecutar los tests relevantes.
- Si hay cambios sin commit, indicarlos explícitamente.
- Si una decisión puede causar pérdida de datos, cambio de arquitectura, auth, sync o seguridad,
  detenerse y preguntar.
- Claude y Codex no deben editar simultáneamente el mismo working tree.
