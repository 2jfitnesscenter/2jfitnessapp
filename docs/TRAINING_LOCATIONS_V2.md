# Centros de entrenamiento V2

Cada lugar tiene su material, sus cargas y su estado. La sesión se comprueba contra el lugar antes de empezar y, si algo no encaja, se ofrece adaptar **solo esa sesión**.

## Dónde está cada cosa

| Pieza | Archivo |
|---|---|
| Catálogo de material, estados, cargas, compatibilidad (puro) | `frontend/src/lib/gym-inventory.js` |
| Lugares del socio, ámbito de la elección, lugar de la sesión (puro) | `frontend/src/lib/gym-profile-model.js` |
| Lo mismo aplicado al estado y a la copia del inventario de 2J | `frontend/src/lib/gym-profiles.js` |
| Cargas que se pueden montar | `frontend/src/lib/equipment.js` (`placeLoads`, `fitLoad`, `barAt`) |
| Comprobar, proponer y aplicar sustituciones | `frontend/src/lib/routine-adapt.js` |
| Preguntar antes de empezar | `frontend/src/components/PlaceAdapt.jsx` (`placeGate`, llamado desde `startFlow` en `sheets.jsx`) |
| Historial y totales por lugar | `frontend/src/lib/place-history.js`, `PlaceStats.jsx`, `History.jsx` |
| Inventario oficial en el servidor | `api/lib/gym-profile-config.js`, `POST /api/admin/gym-profile/official` |
| Comprobar la respuesta de la IA | `api/coach/place-gate.js` |

`api/lib/gym-profiles.js`, `gym-inventory.js` y `workout-activity.js` son copias generadas: `node scripts/sync-gym-profiles.mjs` y `node scripts/sync-workout-activity.mjs` desde la raíz (`--check` para comprobar).

## Datos

`S.gymProfiles` (clave ya sincronizada; Sync V2 no cambia):

- Como antes: `activeId`, `overrides`, `custom[{id,name,type,availableEquipment}]`.
- Nuevo, todo opcional: `details[placeId]` = inventario; `temp` = `{id, scope:'workout'|'today', until}`; `habitualId`; `ask`.
- Inventario: `{ unit, rev, known[], items:{[id]:{status,min,max,step,loads,count}}, bars, plates, ex }`. `known` = secciones cuya lista está completa.
- La sesión y el entreno terminado llevan `gym:{id,name,type,rev?,temp?}`; un ejercicio sustituido lleva `sub:{from,why}`.

El inventario va aparte de `custom` porque una app antigua conserva las claves que no conoce, pero recorta las de cada lugar.

**Sin migración.** Un lugar sin rellenar se comporta como antes (categorías, discos y mancuernas generales). Los entrenos antiguos quedan como «Centro sin registrar»: no se atribuyen a 2J ni se reescriben.

El inventario de 2J vive en el servidor, en el mismo archivo que las categorías; el administrador es el único que lo escribe y cada teléfono guarda una copia para usarla sin conexión. Una app antigua que guarda solo categorías no borra el detalle.

## Reglas

1. Lugar que cuenta: el de la sesión → el temporal → el elegido. Cambiar Ajustes a mitad de entreno no mueve la sesión; moverla pide confirmación y no toca las series.
2. Estados de compatibilidad: compatible, en parte, sin confirmar, fuera de servicio, sin material. **Sin confirmar nunca se presenta como que falta**, ni hace saltar la pregunta.
3. La rutina, el calendario y el historial no cambian al adaptar. La sustitución conserva series, repeticiones y descanso, no hereda el peso del original y usa su propio historial si lo hay.
4. Las sustituciones respetan las restricciones declaradas, el patrón de movimiento y lo que ya está en la sesión. Los programas Premium avisan, pero no proponen cambios.
5. Se sugiere solo carga que el lugar puede dar. Lo escrito a mano se respeta y se avisa.
6. Bunker usa siempre el inventario de 2J.
7. A la IA le llegan material, cargas y averías, nunca nombres de lugares. Si propone algo que no hay, se le pide una vez que lo corrija; si insiste, vale su respuesta y la app ofrece el cambio al empezar.
8. El personal ve el tipo de lugar de un entreno ajeno, no el nombre que le puso el socio.

9. Mientras nadie haya rellenado el inventario de 2J, allí no se pregunta nada: lo retirado se salta con aviso, como siempre. Y a quien nunca ha elegido lugar (`hasPlaceChoice`) la IA no le filtra la biblioteca.
10. Al registrar un entreno pasado, los pesos y ejercicios quedan como están escritos.

## Vuelta atrás

La versión anterior ignora las claves nuevas y sigue leyendo categorías y lugares. Las claves se conservan para cuando vuelva.
