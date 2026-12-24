# Entrenos en el calendario del socio

Una dirección privada `.ics` que Google, Apple u Outlook leen por su cuenta. Código: `api/calendar/`, pantalla `frontend/src/views/CalendarSettings.jsx`.

- **Apagado por defecto.** Se activa con `CALENDAR_FEED_ENABLED=1` en el servidor; después cada socio crea su dirección en Ajustes → Mi calendario.
- **Qué incluye:** la rutina de cada día (7 días atrás, 56 adelante) con sus ejercicios. Si el socio lo pide, también los entrenos hechos de los últimos 90 días. Nunca peso, medidas, salud, notas ni fotos.
- **Qué día toca:** `api/lib/plan-day.js` repite la regla de `frontend/src/lib/history.js` y `day-plan.js`. Si una cambia, cambia la otra.
- **La clave es la dirección** (256 bits). `calendar.json` guarda su huella y una copia cifrada para poder enseñársela a su dueño. No aparece en los registros de nginx ni de la API, ni en la exportación de la cuenta.
- **Termina** al crear otra, al desactivarla, con «cerrar sesión en todos los dispositivos», al desactivar la cuenta o al borrarla. Si 2J Hub retira `workoutHistory`, deja de responder.
- Los nombres en español salen de `api/lib/exercise-names-es.json`, generado por `scripts/build-coach-library.mjs`.

Basado en openGym 1.4.7 (`api/integrations/calendar.js`), AGPL-3.0.
