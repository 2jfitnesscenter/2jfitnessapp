# Conexión con asistentes (Claude, ChatGPT…), solo lectura

El socio pega `https://<dominio>/api/mcp` como conector personalizado en su asistente; este le trae a 2J, y 2J le pide permiso. Código: `api/assistant/`, pantallas `AssistantSettings.jsx` y `AssistantConnect.jsx`.

- **Apagado por defecto.** Se activa con `ASSISTANTS_ENABLED=1`. Necesita HTTPS público y la versión nueva de `web/nginx.conf` (`/.well-known/oauth-*`).
- **Alcance aprobado por el propietario (2026-12-22):** rutinas, plan de la semana, entrenos hechos y progreso por ejercicio. Nunca peso corporal, medidas, salud, pulso, notas, fotos ni datos del Coach. No escribe nada. Ampliarlo necesita otra decisión. Cada respuesta de `tools.js` se construye campo a campo.
- **Permiso:** solo con sesión de passkey, en una pantalla que muestra a qué dominio van los datos. Dura 90 días como máximo; hasta 5 conexiones por socio.
- **Claves:** acceso de 24 h y renovación con rotación; una renovación repetida pasado un minuto, o un código usado dos veces, termina la conexión. `assistants.json` solo guarda huellas. La clave no abre ninguna otra ruta de la API.
- **Termina** al desconectar en Ajustes, con «cerrar sesión en todos los dispositivos», al desactivar la cuenta o al borrarla. Si 2J Hub retira `workoutHistory`, deja de responder.
- **Lo que no se puede deshacer:** lo que el asistente ya leyó queda en la empresa que lo gestiona. La pantalla lo dice. Conviene revisar la política de privacidad (`frontend/public/privacy.html`) antes de activarlo.
- No se admiten «client metadata documents»: el servidor nunca descarga una dirección que le dé un desconocido.

Basado en openGym 1.4.7 (`api/oauth.js`, `mcp/src/tools.js`), AGPL-3.0.
