# Salida del mando manual · Cockpit #75

Investigación del 21/12/2026 sobre `main` en `63d3a98`. [Seguimiento](https://github.com/Seguridad-Autonoma/cockpit/issues/75).

## Evidencia y límites

El operador informó una salida breve con ROS `87186e0` y ESP32 `89e9c613`. El puente y ROS mostraban `manual_enabled=true`, `drive_enabled=false`, fuente NONE y 0 m/s. La parada remota completó la cancelación. No se informó movimiento imprevisto. En `b487d63` y `9aec94e6` se observó reposo en manual sin constancia de salida. Faltan la traza del cliente y la secuencia de sesiones del incidente para atribuirle una causa.

Se reprodujeron fallos independientes en Cockpit.

- En la prueba de transferencia con servidor de Cockpit y WebSocket de SALUS simulado, el servidor habilitaba manual para frenar y bloqueaba la sesión sin pedir la salida. La aserción final esperaba falso y recibió verdadero. El bloqueo de la sesión en `websocket_server.py` cambia la autorización. El árbitro de navegación conserva el modo hasta la desactivación explícita. Una sesión espectadora por sí sola no tiene permiso de conducción.
- En la prueba de maniobra breve faltaba la consigna cero antes de la salida. El bucle podía seguir transmitiendo hasta el acuse. La interfaz copiaba la intención al estado del rover y elegía la acción del botón por el estado local. El dispatcher admitía acuses por nombre aunque no coincidiera el ID.
- Al inyectar `manual_control.enabled=true` en una segunda sesión, esta emitía una consigna sin adquisición local. La telemetría actual usa `manual_enabled`. Una consigna por sí sola no habilita el árbitro.
- Se ejecutaron por separado el códec Python y la clase pura `CommandArbiter` de ambos commits ROS con tipos de mensajes simulados. A los 500 ms el watchdog de 400 ms produjo cero con manual todavía activo. Tras desactivar, el árbitro borró orden y marca de tiempo e ignoró una orden tardía. No se ejecutaron nodos ROS, DDS ni hardware.

## Secuencias verificables

1. Enviar `set_manual_mode(true)`, recibir el acuse correspondiente y mantener W brevemente. Al pedir la salida se corta el bucle, se limpian las entradas y se envía cero lineal y angular conservando el freno si estaba pulsado. Se solicita `set_manual_mode(false)` sin esperar el acuse de la consigna.
2. Cockpit genera un ID de modo por solicitud. El proxy asigna un UUID al tramo SALUS y restituye el ID original al responder. El cliente exige `ack`, operación e ID coincidentes, éxito y ausencia de contradicción en `enabled_after`. Solicita `get_state` y espera un `manual_enabled=false` recibido después del acuse en estado o telemetría. El límite es de cinco segundos para el acuse y otros cinco para el estado. Si falta confirmación, no se arranca la misión ni se recupera el bucle. Se puede reintentar. Un estado posterior activo se señala en español.
3. Al reconectar se descartan las entradas y los acuses anteriores no conceden control local. Una nueva pulsación es necesaria. Las pestañas Manual y Auto del móvil seleccionan vistas. El botón de desactivación aparece en ambas. La parada remota conserva su solicitud independiente.
4. En el traspaso con frenado se mantienen el segundo de freno y el bloqueo. Antes de conceder control se pide la salida y se consulta el estado con un ID nuevo. Si ROS sigue en manual o faltan las condiciones de bloqueo y misión en reposo, la transferencia no se completa. La opción de preservar una ruta autónoma conserva su verificación previa.

Ejecutar `npm run build`, `npm run test` y `npm run test:auth`. Las regresiones están en `manualExit.test.ts`, `navigationSidebar.test.tsx`, `services.test.ts`, `keybindingHost.test.tsx`, `identity.integration.mjs` y `roverControl.test.mjs`.

Queda validar en simulación integral con el puente ROS y dos navegadores, registrando tiempos, ambos identificadores del proxy, acuse, estado de navegación y consigna final. El orden de recepción de la telemetría no acredita por sí solo el instante de muestreo ROS. La prueba local no demuestra entrega física de la consigna ni autoriza un ensayo real.

## Resultado local

Compilación web correcta. En dos ejecuciones de la suite con los valores predeterminados, cámara y admisión GNSS excedieron 5 s. Con `npm run test -- --maxWorkers=3 --minWorkers=1 --testTimeout=15000` pasaron los 59 archivos, con 315 pruebas aprobadas y una omitida. Las 21 pruebas de `npm run test:auth` pasaron, incluida la restitución del ID ante dos clientes con el mismo identificador y respuestas invertidas. Sin Tauri ni cambios en ROS.

## Actualización del operador · Una sola sesión

La secuencia más probable según el operador fue desbloquear controles, activar manual, maniobrar brevemente y volver a bloquear sin pulsar Manual. No se requiere otra sesión para reproducir el síntoma. El traspaso descrito arriba es un caso independiente.

En `2f104c7`, el botón enviaba solo `set_control_lock(true)`. Con W y giro mantenidos y 100 ms de demora simulada en el acuse, el dispatcher envió dos consignas adicionales a intervalos de 50 ms. Tras el acuse cesó el envío. Esto no demuestra que en campo se mantuvieran pulsadas las teclas ni que hubiese movimiento posterior.

En una segunda prueba aislada se ejecutaron el códec, OperatorControlGuard, OperatorLease y CommandArbiter de `87186e0` y `b487d63`. Con una sola sesión A y mensajes simulados se desbloqueó, se activó manual (A-0) y se enviaron reversa con giro, avance y cero (A-1 a A-3). Al bloquear, la autorización rechazó nuevas consignas. El árbitro conservó manual activo y el watchdog produjo cero a los 500 ms. Al añadir la salida (A-4) antes de bloquear, ambos commits dieron bloqueo activo, manual inactivo y orden vacía. Los IDs son sintéticos.

El botón de bloqueo de quien controla ahora corta el bucle y envía cero, salida y bloqueo en ese orden, sin esperar acuses para enviar el bloqueo. La confirmación de bloqueo y la del modo manual son independientes. Si falla la salida, el bloqueo se conserva y la interfaz avisa de la discrepancia. El espectador sigue limitado al bloqueo. Se cubre también una activación en vuelo y el desbloqueo posterior sin recuperar entradas. Falta verificar con ROS integrado y medir la latencia real del puente.

Validación de esta actualización. Compilación web correcta tras regenerar la caché de TypeScript. Con los parámetros predeterminados y también con tres procesos, 59 archivos aprobados, 318 pruebas aprobadas y una omitida.

## Verificación integrada del bloqueo · 21/12/2026

Se compiló un archivo Git de `salus_robot@b487d63` en ROS 2 Humble con `salus_interfaces`, `salus_navigation` y `salus_web`. Los tres paquetes son idénticos en `87186e0`. Se usó Docker sin red externa, dominio 75, localhost, bloqueo inicial activo y descubrimiento de servicios de 0,15 s. Se ejecutaron `web_bridge` y `nav_command_server`. Se invocaron las acciones de NavigationService con RobotDispatcher y createSalusLink contra el WebSocket local. Una sonda rclpy independiente consultó `/nav_command_server/get_state` y observó `/cmd_vel_teleop` y `/cmd_vel_final`. Sin navegador, Gazebo, misiones ni actuadores.

- Con el servicio de Cockpit en `2f104c7` se reprodujo el síntoma. Tras reversa con giro, avance, soltar y bloquear, el puente y ROS informaron manual activo con consigna cero, incluso un segundo después.
- En `a85c337` se detectó otra ventana de fallo. Justo después del acuse de activación, la telemetría compacta podía informar falso antes de reflejar el estado actual. Cockpit cortaba el bucle y podía omitir la salida al bloquear. La sonda encontró manual activo antes y después del bloqueo. La corrección conserva la salida pendiente de verificar y pide estado completo. Una muestra activa posterior no reinicia el mando.
- Nueve bloqueos finales confirmados en ambas capas. Seis maniobras con reversa y giro (−1,2 m/s, −0,415 rad/s), avance (+1,2 m/s), soltar y bloquear sin pulsar Manual. Una con avance mantenido hasta el bloqueo. Dos con discrepancia al activar, sin maniobra. En las nueve, manual inactivo y consignas lineal y angular cero al consultar tras el bloqueo y un segundo después. Al desbloquear de nuevo durante 500 ms no llegaron nuevas órdenes. En la variante mantenida, la ventana del cambio incluyó una salida previa de avance seguida de cero. No se midió latencia física.
- Ejemplo de salida en la segunda maniobra. Solicitud y acuse con `client_req_id=robot.set_manual_mode.1780284612-323582534-3225787746-3891835283`, `ok=true`, `enabled_after=false`. El estado completo del puente dio `control_locked=true` y `manual_enabled=false`. La consulta ROS independiente confirmó `false, 0, 0`.

La discrepancia de activación todavía puede impedir iniciar la maniobra. Se mantiene el corte de consignas ante información contradictoria. No se verificaron dos navegadores con ROS ni el vehículo físico.

## Corrección de la activación con telemetría atrasada · 21/12/2026

El acuse del servicio y la publicación periódica de navegación avanzan por vías distintas. El puente puede enviar una muestra inactiva de su caché después de confirmar la activación. En `3de74d2` esa muestra podía cortar el mando local recién adquirido. En dos pruebas se retuvo una muestra inactiva real del puente y se entregó al dispatcher después del acuse. En ambas ROS quedó activo con el mando local inactivo antes de la maniobra.

Cockpit mantiene pendiente la activación tras el acuse correlacionado. Espera hasta cinco segundos por una telemetría activa y pide un nuevo `get_state`. Antes de transmitir comprueba la respuesta de navegación disponible y activa, el desbloqueo, la ausencia de parada remota y que no haya llegado otra muestra inactiva durante la consulta. Un bloqueo, desconexión o parada local interrumpe la activación. Una muestra inactiva con el mando ya establecido sigue cortando las consignas. Una respuesta tardía por sí sola no reinicia la conducción.

Se repitió la prueba integrada anterior con una sesión, sin navegador ni hardware. Se verificaron reversa con giro, avance, bloqueo sin pulsar Manual y nuevo desbloqueo. En cada grupo se mantuvo avance hasta el bloqueo en la última corrida.

| Condición | Secuencias completas | Tiempo de activación observado |
| --- | ---: | --- |
| Muestra inactiva retenida hasta después del acuse | 4/4 | Sin medición |
| Navegación a 5 Hz, sin intervenir mensajes | 4/4 | 213–261 ms |
| Navegación a 1 Hz, sin intervenir mensajes | 4/4 | 258–731 ms |

Con 5 Hz también ocurrió espontáneamente la secuencia acuse positivo, telemetría inactiva, telemetría activa y estado confirmado. La activación tardó 261 ms. En las doce corridas, el puente y la consulta ROS directa confirmaron manual inactivo al bloquear. Las consignas quedaron en cero, sin órdenes nuevas en el segundo posterior ni en los 500 ms tras volver a desbloquear. Son tiempos locales con el perfil aislado anterior. No estiman la latencia en campo.

Compilación web correcta y suite predeterminada de 59 archivos con 324 pruebas aprobadas y una omitida. Se mantienen pendientes la revisión y la validación de interfaz con dos navegadores y ROS.

## Dos navegadores y traspaso · 21/12/2026

Cockpit `05a9073`, dos procesos de Chrome 159 sin interfaz gráfica, perfiles separados y dos administradores temporales. Se usó la compilación web autenticada con control de operador, el servidor y proxy de Cockpit y una conexión compartida al puente de `salus_robot@b487d63`. El contenedor aislado ejecutó web_bridge, nav_command_server a 5 Hz, route_executor y patrol_mission_coordinator. Se registraron tramas de cada navegador, GetNavState y los tópicos de teleoperación y salida final. Sin hardware, Gazebo ni ruta autónoma en ejecución.

A desbloqueó, activó manual, giró en reversa (−1,2 m/s, −0,415 rad/s), avanzó (+1,2 m/s), soltó las teclas y bloqueó sin pulsar Manual. Ambos navegadores recibieron bloqueo activo y manual inactivo. B como espectador no emitió órdenes durante esa maniobra.

| Traspaso mediante Tomar control y frenar | Observación |
| --- | --- |
| A → B con controles bloqueados | Sin consignas ni activación manual. |
| B → A manteniendo avance | Una consigna de avance y luego 20 de freno. |
| A → B desbloqueado, sin manual | 20 consignas de freno a velocidad cero. |
| B → A desbloqueado, sin manual, tras reconectar al espectador | 21 consignas de freno a velocidad cero. Se midió manual activo durante el frenado. |
| A → B manteniendo reversa | Una consigna de reversa y luego 20 de freno. Tras desbloquear B, A mantuvo la tecla 2,1 s sin nuevas consignas. |

En los cinco casos el nuevo controlador recibió el rover bloqueado, con manual inactivo y consignas lineal y angular en cero. No hubo reactivación posterior ni al desbloquear. También se desconectó y reconectó B como controlador con manual activo. Hubo 20 consignas de freno y volvió bloqueado sin mando manual. Las ventanas de captura con teclas mantenidas incluyen el instante previo al clic y no permiten medir latencia física.

Cuando los controles están desbloqueados y manual apagado, el servidor activa manual temporalmente para aplicar freno durante un segundo. Se registró velocidad y giro cero y freno al 100 %. En el traspaso muestreado cada 125 ms, ROS indicó manual inactivo antes de que el navegador recibiera el rol de controlador.

**Pendiente de interfaz.** Con B al mando y desbloqueado, una pulsación nueva de W en A como espectador emitió una solicitud de activación pese al botón deshabilitado. El proxy la descartó sin acuse. Se vio «Activando mando…» en A, sin cambio en ROS ni consignas. Esta validación no modificó la lógica de control.

## Corrección de los atajos del espectador · 21/12/2026

El botón consultaba el rol local, pero el teclado dependía del bloqueo que comparten ambas sesiones. Al desbloquear el controlador, el espectador podía intentar adquirir el mando. En las conexiones con gestión de acceso, el servicio de navegación ahora exige una conexión activa y el rol de controlador en esa sesión. Al perder el permiso, invalida activaciones pendientes, detiene el bucle y borra entradas sin cambiar el modo del nuevo dueño. El proxy sigue autorizando cada operación. El rol se actualiza por la respuesta de acceso y los latidos de la sesión, por lo que el proxy sigue siendo necesario durante el traspaso.

Se repitió la prueba anterior con dos procesos de Chrome, cuentas distintas y el mismo puente ROS. Cada serie incluyó W, A, S, D, Espacio, F y M. Se inspeccionaron las tramas salientes del espectador, la interfaz, GetNavState y las consignas de ROS.

- Seis series, 42 pulsaciones. Cero solicitudes de modo o consigna del espectador y ningún aviso de activación pendiente. Se cubrieron el espectador inicial con el mando apagado y con el mando activo en reposo, ambos usuarios tras perder el control, una reconexión como espectador y otro traspaso en reposo.
- El controlador condujo en reversa con giro y avanzó. Al bloquear sin salir de manual se confirmó manual inactivo. El segundo operador pudo activar con W y avanzar a 1,2 m/s en la simulación.
- Tres traspasos completados. Con bloqueo previo no hubo consignas. Con W pulsada hubo 20 órdenes de freno y, en reposo desbloqueado, 21 de freno. En ambos casos se conservó el mecanismo de frenado. El mando quedó inactivo en los tres. El nuevo desbloqueo no recuperó la tecla mantenida por el operador anterior.
- Se verificó el botón de bloqueo del espectador con ROS. La parada remota independiente quedó cubierta por la prueba de servicio. No se accionó sobre hardware.

La verificación se realizó sobre la rama local, sin fusionar ni desplegar.

Compilación web correcta. Suite predeterminada de 59 archivos con 326 pruebas aprobadas y una omitida. Las 21 pruebas del servidor pasaron.
