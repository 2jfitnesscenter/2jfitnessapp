# Preparar la siguiente rutina — diseño

Aprobado por el propietario el 2026-12-16 («sí, apruebo la propuesta, ponte con ello»).

## Por qué
Cuando un socio termina una etapa, el entrenador monta la siguiente rutina desde cero. La app ya sabe qué ha levantado el socio: que proponga
la siguiente y el entrenador solo revise, corrija y apruebe. Objetivo: quitar trabajo, no quitar la decisión.

## Qué ve el entrenador
- Botón **«Preparar la siguiente rutina»** en la ficha del socio y al elegir «Cambiar» en la revisión de un minuto.
- Una pantalla con cada día de la rutina y, por ejercicio: qué pasó, qué propone la app y por qué. Cada fila se corrige allí: peso, series,
  repeticiones, otro ejercicio, dejar el de antes, marcar como básico o accesorio.
- **Aprobar** lo aplica todo a la vez. Antes de aprobar no se escribe nada en el socio.
- **Mejorar con Claude** (solo con la IA del panel conectada): una petición escrita devuelve cambios sobre ESTE borrador, marcados como de la IA.
- La rutina anterior queda guardada con fechas, sesiones y resultados, y se puede recuperar.

## Reglas
| Ejercicio | Progresa | Estancado |
|---|---|---|
| Básico | se mantiene; sube al siguiente peso real si completó la última sesión con margen | se mantiene; baja el peso y cambia series × repeticiones |
| Accesorio | igual | se cambia por otro del mismo músculo con material de la sala |

- Básico estancado **otra vez** después de ese ajuste → variante cercana del mismo movimiento.
- Básico = movimiento multiarticular con peso libre (sentadilla, peso muerto, press, remo, hip thrust) o dominadas/fondos. Máquinas, poleas y
  monoarticulares son accesorios. El entrenador puede cambiarlo y se recuerda en el ejercicio (`role`).
- «Estancado» es el criterio que ya usa la revisión (`routine-review.js`: ≥ 4 sesiones sin mejorar un 2 %). Con menos de 3 sesiones no se propone nada.
- Un ejercicio nuevo no inventa peso: usa el último que el socio hizo con él o queda «por decidir en la primera sesión».
- Nunca se propone un ejercicio que ya esté en el plan, sin material, oculto o retirado de la biblioteca, ni el que se acaba de quitar.
- Planes Premium, Oposiciones y programas oficiales con semanas fijadas: los pesos los marca su programa; no se ofrece.

## Enfoques considerados
1. **Todo con IA**: depende de conexión y cupo, y no es reproducible. Descartado como base.
2. **Cálculo propio y Claude opcional** (elegido): funciona siempre, explica cada cambio y cuesta cero; Claude añade matices cuando se le pide.
3. **Duplicar y editar a mano**: es casi lo que hay hoy; no quita trabajo.

## Piezas (decisión mía, sobre lo que ya existe)
- `api/lib/next-routine.js`: hechos por ejercicio (solo lectura) y aplicación atómica. `GET`/`POST /api/trainer/next-routine`, `POST /api/trainer/routine-restore`.
- La rutina anterior se guarda en `routineVersions` (ya existe, solo la escribe el servidor) con un bloque `cycle`. Sin claves de estado nuevas.
- Los pesos de salida usan `coachRaise` con `exact: true` para que también puedan bajar y lleven las repeticiones nuevas.
- `frontend/src/lib/next-routine.js`: el borrador (puro y con pruebas). `views/trainer/NextRoutine.jsx`: la pantalla.
- Claude: `api/coach/next-routine-ai.js`, mismo patrón que `followup-ai.js`. Recibe ejercicios, series, pesos, repeticiones y esfuerzo. **Nunca** nombre,
  identificadores, salud ni peso corporal. Su respuesta se valida: solo filas del borrador, ejercicios de la lista enviada y pesos en rango.

## No entra
Rehacer el Constructor, generar rutinas desde cero con otra IA, avisos nuevos al socio, cambios en Sync V2.
