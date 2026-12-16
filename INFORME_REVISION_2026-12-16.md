# Revisión completa de la app 2J Fitness

16 de diciembre de 2026 · rama `fix/full-app-review`, a partir de la última versión de trabajo (`0cc14de`)

## Resumen

- La base es sólida: recorrí todas las pantallas como socio, entrenador y administrador y no hubo cierres inesperados, imágenes rotas ni cifras absurdas. Los permisos entre roles funcionan.
- La simulación de tres meses y medio sacó fallos que no se ven en un día: la app proponía mal las cargas con el paso de las semanas. Están corregidos.
- El riesgo más serio, que el móvil se quedara sin sitio con un historial largo, está corregido con tu visto bueno.
- Nada está publicado, subido ni guardado en un commit. Pasan todas las pruebas automáticas: 2.138 de la app y 990 del servidor. Con el ordenador cargado, unas diez pruebas de pantallas superan su límite de 5 segundos al arrancar; con más margen pasan todas.

## 1. Qué he probado

Todo en una copia aislada con socios inventados. No he tocado datos reales ni producción.

| Rol | Qué hice |
|---|---|
| Socio | Crear plan, guía inicial, chequeo diario, entreno completo, medidas, progreso, historial, borrar un entreno, exportar copia, cerrar sesión y volver a entrar, entrenar sin conexión, dos móviles a la vez |
| Entrenador | Lista de clientes, seguimiento, crear una rutina y verla llegar al socio, biblioteca de bloques, programas |
| Administrador | Nombrar entrenador, enlace de recuperación, editar perfil, bioimpedancia, noticias, invitaciones, equipamiento, ejercicios, oposiciones, funciones activables, Bunker |

**Simulación del 1 de septiembre al 15 de diciembre**

| Socio simulado | Cómo entrena | Entrenos | Resultado |
|---|---|---|---|
| Marta | 3 días por semana, con una semana de parón | 42 | Todo guardado y sincronizado |
| Luis | Irregular, falla series | 32 | Todo guardado y sincronizado |
| Nerea | 4 días, programa Fuerza 5/3/1 | 56 | Todo guardado; los ciclos avanzan bien |

**No he podido probar:** la IA (no está configurada en la copia), los avisos push en un móvil real, la app nativa de Android, Whoop / Apple Health y la pantalla del Bunker durante un entreno en vivo. Amigos y chat solo los abrí; no intercambié mensajes.

## 2. Errores corregidos

### Cargas y progresión
1. **Subidas de +10 kg en vez de +5.** Si la carga no era múltiplo de 5 (22,5 o 42,5 kg) se redondeaba dos veces: de 22,5 proponía 32,5. Ahora propone 27,5.
2. **Los objetivos se hundían tras un mal día.** Al fallar una serie, la siguiente sesión salía con las repeticiones falladas en vez de las del plan.
3. **Descargas encadenadas.** Después de una descarga, un solo fallo provocaba otra.
4. **Ejercicios con peso corporal y por tiempo estancados.** Subían una vez y no volvían a subir. Ahora avanzan y, a las 30 repeticiones, recomiendan añadir lastre o una variante más difícil.

### Uso diario
5. **El botón Atrás del móvil** cambiaba la pantalla de detrás y dejaba la ventana abierta encima. Ahora cierra la ventana, y la tecla Escape también.
6. **«Recolocar semana» el primer día.** A un socio nuevo le aparecían sesiones perdidas de antes de tener plan.
7. **Móvil sin espacio.** Cada cambio pendiente guardaba dos copias completas del historial, y el navegador solo da unos 5 MB. Ahora cada entreno se guarda una sola vez. Si aun así se llena, la app libera lo que puede volver a descargar y avisa.

   | Entrenos guardados | Cambios sin conexión, antes | Ahora |
   |---|---|---|
   | 300 | 5 | 25 o más |
   | 500 | 2 | 25 o más |
   | 1.000 | 2 | 25 o más |
   | 2.000 | 0 | 25 o más |

   Medido en Chrome con entrenos de la simulación; no probé más de 25 cambios seguidos. Guardar tarda lo mismo que antes.

### Administración
8. La lista de invitaciones no se actualizaba al crear o anular un código.
9. Los entrenadores no se distinguían en la lista de socios.
10. En el Bunker, el aviso de «nadie ha entrado» apenas se leía.

### Textos y accesibilidad
11. Textos en inglés: «Exclude from progression», favoritos, referencias de IMC y grasa, programas Premium y otros. El comprobador de traducciones ahora detecta este tipo de olvido.
12. Singulares: «1 entrenamientos» → «1 entrenamiento»; «hace 0 días» → «hoy».
13. Los interruptores no decían su nombre a quien usa lector de pantalla.
14. «Cargar plan inicial (PPL)» abría un asistente; ahora dice «Crear mi plan en un minuto».

## 3. Lo que necesita tu decisión

- **Sesión de 90 días.** Todos los socios tienen que volver a entrar cada 90 días aunque usen la app a diario. Los datos no se pierden. Propongo que se renueve con el uso.
- **Dos móviles con cambios a la vez.** Al elegir «Mantener mis cambios» los entrenos se unen, pero el peso apuntado en el otro móvil se pierde. Propongo unir también peso y medidas.
- **La carga no sube si el socio no valora las series.** Es la regla de seguridad que elegiste, pero la app no se lo explica. Propongo mostrar: «Dinos cómo fue la primera serie y podremos subir el peso».

## 4. Qué cambiaría

- **Inicio del socio:** se juntan hasta cuatro avisos (revisión del programa, medición atrasada, noticia y disposición). Mostraría uno y el resto plegado.
- **Inicio de administración:** unas 17 tarjetas iguales. Las agruparía en Socios, Contenido, Sala y Ajustes.
- **Plan del cliente (entrenador):** las fechas de revisión salen repetidas y los botones ocupan todo el ancho en ordenador.
- **Constructor:** ocultaría el análisis 2J mientras no haya ejercicios.
- **«Recolocar semana»:** a veces propone una fecha 12 días después. Lo limitaría a una semana.
- **Nombres de ejercicios:** «Press De Banca Con Mancuernas» debería ser «Press de banca con mancuernas».
- **Noticias:** la etiqueta «En directo» parece una retransmisión; pondría «Publicada».
- **Sexo en el perfil:** aparece «Masculino» aunque nadie lo haya elegido.

## 5. Qué quitaría

- **Los 10 idiomas a medias.** Solo están traducidos al 19 %. Dejaría español e inglés.
- **Los botones de IA** mientras la IA no esté configurada.
- **El ajuste manual de volumen por músculo** (unos 120 botones pequeños). Lo dejaría solo para entrenadores.
- **Los datos que quedan en el móvil al cerrar sesión,** con opción de borrarlos si el teléfono es compartido.

## 6. Novedades que pondría

1. **Aviso de socio en riesgo:** quien baja de frecuencia dos semanas aparece al entrenador con un mensaje listo para enviar.
2. **Resumen mensual del socio:** entrenos, récords, peso y constancia, para compartir.
3. **Revisión del entrenador en un minuto:** una pantalla con lo que cambió desde la última vez y tres botones: mantener, subir o cambiar.
4. **Máquina ocupada:** alternativa inmediata con el equipamiento real del gimnasio.
5. **Reserva de clases o de cita con el entrenador.**
6. **Retos del gimnasio por equipos,** con marcador en la pantalla de la sala.
7. **Primeros 30 días guiados** para socios nuevos.

Empezaría por la 1 y la 7: son las que más ayudan a que la gente no se dé de baja.

## 7. Orden que recomiendo

1. Revisar y publicar estas correcciones.
2. Renovar la sesión con el uso y unir peso y medidas entre móviles.
3. Ordenar los inicios de socio y administración.
4. Aviso de socio en riesgo y primeros 30 días.

La preparación de publicación de `0cc14de`, de la otra sesión, quedó cortada en las pruebas de la app. Hay que repetirla antes de publicar.
