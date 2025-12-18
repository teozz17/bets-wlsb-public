# ADR-013: Uso de Socket.IO para Actualizaciones en Tiempo Real

**Fecha:** 2024-11-24  
**Estado:** Aceptado

## Contexto

Los requerimientos especifican:
- **REQ13**: "Este requerimiento debe ejecutarse de la forma más eficiente posible, ya que la actualización de estos datos en el Sistema Web, es de crucial importancia para el negocio"
- **REQ3**: Mostrar dividendos "al momento" para eventos en vivo
- Actualizaciones de dividendos cada 1 minuto desde LSO

**Aspectos tecnológicos:**
- Necesidad de comunicación bidireccional en tiempo real
- Requerimiento de baja latencia para actualizaciones críticas
- Soporte para múltiples clientes simultáneos
- Reconnection automática en caso de desconexión

El sistema necesita:
- Actualizar dividendos en tiempo real sin que usuarios recarguen página
- Notificar cambios de estado de eventos
- Reducir latencia en actualizaciones críticas para el negocio
- Soportar múltiples clientes simultáneos

Opciones consideradas:
- Polling HTTP (ineficiente, alta latencia)
- Server-Sent Events (SSE) - unidireccional
- WebSockets (bidireccional, baja latencia)
- Socket.IO (WebSockets con fallbacks)

## Decisión

Nosotros adoptamos **Socket.IO** para comunicación en tiempo real con las siguientes características:

1.  **Arquitectura**:
    -   **Servidor**: Socket.IO Server en Core Service
    -   **Cliente**: Socket.IO Client en Angular Frontend
    -   Protocolo: WebSocket con fallback a polling

2.  **Rooms y Suscripciones**:
    -   Room global: `global_dividend_feed` para todas las actualizaciones
    -   Clientes se suscriben a todo el feed: `subscribe-all-updates`
    -   *Nota: Suscripción por evento individual planificada pero no implementada actualmente.*

3.  **Eventos**:
    -   `dividend_update`: Emitido cuando hay actualización de dividendos
    -   `subscribe-all-updates`: Cliente solicita suscripción al feed global

4.  **Integración con Event Notifier**:
    -   `EventNotifierService` escucha eventos `EVENT_SYNCED` del Event Bus interno
    -   Event Bus conecta PostgresSyncService con EventNotifierService
    -   Emite actualizaciones vía Socket.IO al room `global_dividend_feed`
    -   Notifica cambios de dividendos en tiempo real

5.  **Configuración**:
    -   Nosotros configuramos CORS para permitir conexiones desde frontend
    -   Reconnection automática en caso de desconexión
    -   Timeout y reintentos configurados

## Justificación

Socket.IO fue elegido porque:
-   **Cumple REQ13**: "Forma más eficiente posible" mediante WebSockets con fallback
-   **Baja latencia**: WebSockets más rápido que polling HTTP
-   **Resiliencia**: Fallback automático a polling si WebSocket falla
-   **Madurez**: Tecnología probada y ampliamente usada
-   **Ecosistema**: Buen soporte para Node.js y Angular
-   **Escalabilidad**: Puede escalar horizontalmente con Redis adapter

**Suposiciones:**
-   Los clientes soportan WebSockets o polling como fallback
-   La latencia de WebSocket es aceptable para el dominio
-   El volumen de conexiones no requiere escalado inmediato

**Restricciones:**
-   REQ13: Actualizaciones deben ser "más eficientes posibles"
-   REQ3: Mostrar dividendos "al momento"
-   Presupuesto limitado (requiere solución open-source)

**Requisitos:**
-   REQ13: Actualizaciones eficientes y cruciales para el negocio
-   REQ3: Mostrar dividendos al momento
-   Actualizaciones cada 1 minuto desde LSO
-   Soportar múltiples clientes simultáneos

## Consecuencias

### Positivas

**Performance:**
-   Latencia mínima (WebSocket es más rápido que HTTP polling)
-   Actualizaciones push (no polling constante)
-   Reduce carga en servidor (no hay requests repetitivos)
-   Eficiente para múltiples clientes

**Experiencia de Usuario:**
-   Actualizaciones instantáneas de dividendos
-   No requiere recargar página
-   Mejor experiencia en tiempo real

**Escalabilidad:**
-   Socket.IO maneja múltiples conexiones eficientemente
-   Puede escalar horizontalmente con Redis adapter
-   Mejor que polling para muchos clientes

**REQ13 Específico:**
-   Cumple con "forma más eficiente posible"
-   Actualizaciones "cruciales para el negocio" llegan inmediatamente
-   Reduce latencia percibida

**Resiliencia:**
-   Reconnection automática
-   Fallback a polling si WebSocket falla
-   Manejo robusto de errores

### Negativas

**Complejidad:**
-   Configuración adicional de Socket.IO
-   Manejo de conexiones y desconexiones
-   Necesidad de gestionar rooms y suscripciones

**Recursos:**
-   Mantiene conexiones abiertas (consume memoria)
-   Mayor consumo de recursos del servidor
-   Necesidad de monitorear conexiones activas

**Escalabilidad Horizontal:**
-   Requiere Redis adapter para múltiples instancias
-   Sticky sessions o Redis pub/sub para compartir estado
-   Mayor complejidad en despliegue distribuido

**Debugging:**
-   Más difícil debuggear problemas de conexión
-   Logs distribuidos entre cliente y servidor
-   Necesidad de herramientas especializadas

**Seguridad:**
-   Conexiones persistentes pueden ser objetivo de ataques
-   Necesidad de autenticación en conexión WebSocket
-   Validación de mensajes entrantes

**Compatibilidad:**
-   Algunos proxies/firewalls pueden bloquear WebSockets
-   Fallback a polling puede degradar performance
-   Necesidad de configurar correctamente CORS

## Riesgos

-   **Sobrecarga de Mensajes**: Al usar un feed global (`global_dividend_feed`), todos los clientes reciben todas las actualizaciones, lo que puede saturar el ancho de banda si hay muchos eventos. Mitigado actualmente por bajo volumen de eventos.
-   **Conexiones Fantasma**: Clientes desconectados que no limpian recursos. Mitigado por heartbeat de Socket.IO.
-   **Seguridad**: `origin: "*"` en CORS es permisivo para desarrollo pero riesgoso para producción.
-   **Escalabilidad**: Una sola instancia de Socket.IO (sin Redis Adapter) no escala a múltiples procesos/nodos.

## Estado de Implementación

### Implementado
-   **Servidor Socket.IO**: Configurado en `socketio.ts` con CORS permisivo.
-   **Global Feed**: Room `global_dividend_feed` implementado.
-   **Eventos**:
    -   `subscribe-all-updates`: Para unirse al room global.
    -   `dividend_update`: Emitido por `EventNotifierService` al recibir `EVENT_SYNCED`.
-   **Integración**: `EventNotifierService` conecta `AppEvents` con Socket.IO.

### Pendiente (Alcance Futuro)
-   **Suscripción Granular**: Rooms por evento (`dividends:{eventId}`) para reducir tráfico innecesario al cliente.
-   **Redis Adapter**: Para soportar múltiples instancias del Core Service (actualmente Socket.IO solo funciona en la instancia que recibe la conexión).
-   **Autenticación**: Validar token JWT en handshake de Socket.IO.
-   **CORS Restrictivo**: Limitar orígenes permitidos en producción.