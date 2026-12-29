# Nav Live con Q

Abrí el Rover desde la vista principal y pulsá Q. La ventana secundaria
solo consulta capturas. Al cambiar el foco se conserva la liberación del
mando principal. En modo gestionado hace falta una conexión autorizada
de la misma sesión, de control o espectador. La ventana usa el destino
seleccionado, sin adquirir otra instancia ni enviar heartbeat de control.

## Inspección

- Los botones de distancia centran el robot. La rueda, + y − ajustan la
  escala. Arrastrá para desplazar la vista y hacé doble clic para centrar.
- Frente ↑ rota el mapa según la pose de cada captura. La regla mide
  aproximadamente entre dos clics en el plano del mapa, en metros.
- Global muestra la vista general muestreada si está vigente. Mini recorre
  cuatro esquinas y vuelve a ocultarse. Hacé clic en el minimapa para ampliarlo.
- Los botones de capas alternan su visibilidad local. Un botón deshabilitado
  indica que la vista no tiene esa geometría. Los costes incluyen el efecto
  de las zonas prohibidas aunque ocultes su contorno.
- La ruta celeste, el tramo ámbar y el plan verde son referencias distintas.
  Un plan retenido se dibuja discontinuo. El recorrido violeta une poses
  recibidas, con cortes si hay huecos. No representa odometría de alta frecuencia.
- Orden es la velocidad solicitada. La geometría de una zona no confirma
  que el monitor esté frenando. Los datos de monitor y de ruta son opcionales.
- Edades al capturar indica los milisegundos de antigüedad en el servidor.
  El encabezado indica el tiempo desde la recepción local. El reloj ROS
  también puede ser simulado. La vista no sustituye las protecciones del robot.

## Historial y consumo

Pausar congela la secuencia visible y el deslizador permite retroceder.
Mientras la ventana sea visible continúa la captura en una segunda
ventana temporal de hasta 30 segundos y 31 imágenes. Volver al vivo
recupera la más reciente. Al ocultarla se detienen las solicitudes de
imagen. No se guardan archivos automáticamente. PNG exporta el mapa
seleccionado con sus capas, escala, regla, origen y tiempo ROS.

El objetivo es 1 Hz y una única solicitud pendiente. Por encima de 800 ms
o de 18 000 bytes recibidos durante una solicitud, se omite el siguiente
turno de un segundo. El pie estima tráfico de aplicación sin cabeceras
de transporte. Un error mantiene identificado el último cuadro del mismo
destino y pide una base completa al recuperar la conexión.

La llamada get_nav_snapshot solicita format=layers-v1. El formato PNG simple
conserva la captura integrada y permite zoom, historial y descarga original.
Las herramientas métricas y las capas independientes requieren GetNavScene
de salus_robot. El cambio de paleta en el PNG clásico también requiere esa
versión del servidor. Ver Seguridad-Autonoma/salus_robot#469 y cockpit#81.
