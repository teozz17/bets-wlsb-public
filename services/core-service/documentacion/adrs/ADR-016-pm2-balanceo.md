# ADR-016: Uso de PM2 para Balanceo de Carga y Alta Disponibilidad

**Fecha:** 2024-11-24  
**Estado:** Aceptado

## Contexto

Los requerimientos especifican:
- "La Plataforma Web debe soportar picos 10x, para eventos de alta demanda de apuestas"
- "Se debe verificar que los sistemas que forman parte de esta solución estén siempre disponibles"
- Actualizaciones en tiempo real son "cruciales para el negocio"

**Aspectos tecnológicos:**
- Node.js es single-threaded y necesita múltiples procesos para aprovechar múltiples cores
- Necesidad de balanceo de carga entre instancias
- Requerimiento de auto-restart en caso de fallo
- Necesidad de gestión de procesos y monitoreo

**Costos de proyecto:**
- PM2 es open-source sin costos de licencia
- Mayor consumo de memoria (múltiples procesos)
- Facilita escalabilidad sin costos adicionales

El Core Service (monolito modular) necesita:
- Manejar alta concurrencia de requests
- Procesar múltiples eventos y apuestas simultáneamente
- Mantener disponibilidad aunque un worker falle
- Aprovechar múltiples CPUs/cores del servidor
- Soportar picos 10x según requerimientos

Opciones consideradas:
- Una sola instancia Node.js (no aprovecha múltiples cores)
- Cluster module nativo de Node.js (más control, más complejo)
- PM2 con modo cluster (simple, gestión automática)
- Kubernetes (overkill para este proyecto)

## Decisión

Nosotros adoptamos **PM2 (Process Manager 2)** en modo cluster para el Core Service con las siguientes características:

1. **Configuración**:
   - Modo: `cluster` (múltiples instancias)
   - Instancias: 4 workers (configurable según CPU)
   - Estrategia: Round-robin load balancing
   - Auto-restart en caso de fallo

2. **Beneficios**:
   - **Load Balancing**: PM2 distribuye requests entre workers
   - **Alta Disponibilidad**: Si un worker falla, otros continúan
   - **Aprovechamiento de CPU**: Usa todos los cores disponibles
   - **Zero-downtime reloads**: Puede actualizar sin interrumpir servicio

3. **Configuración en `ecosystem.config.js`**:
   ```javascript
   instances: 4,
   exec_mode: "cluster"
   ```

4. **Monitoreo**:
   - PM2 proporciona dashboard para monitoreo
   - Logs centralizados
   - Métricas de CPU y memoria por worker

5. **Payment Service**:
   - Nosotros también configuramos Payment Service con PM2 cluster (2 instancias)
   - Permite escalar independientemente

## Justificación

PM2 fue elegido porque:
- **Cumple requerimientos**: Soporta picos 10x mediante múltiples workers y alta disponibilidad
- **Simplicidad**: Configuración simple comparado con Cluster module nativo
- **Gestión automática**: Auto-restart, monitoreo, logs centralizados
- **Open-source**: Sin costos de licencia
- **Madurez**: Tecnología probada y ampliamente usada
- **Zero-downtime**: Permite actualizaciones sin interrumpir servicio


**Suposiciones:**
- El servidor tiene múltiples cores disponibles
- El estado compartido se maneja mediante Redis/PostgreSQL
- Socket.IO requiere Redis adapter para múltiples workers

**Restricciones:**
- Requerimiento de soportar picos 10x
- Requerimiento de alta disponibilidad
- Presupuesto limitado (requiere solución open-source)

**Requisitos:**
- Soportar picos 10x para eventos de alta demanda
- Sistemas siempre disponibles
- Actualizaciones en tiempo real cruciales para el negocio
- Aprovechar múltiples CPUs/cores

## Estado

**Aceptado**

## Consecuencias

### Positivas

**Performance:**
- Aprovecha todos los cores del servidor
- Mejor throughput (más requests procesados simultáneamente)
- Distribución de carga entre workers
- Mejor utilización de recursos

**Escalabilidad:**
- Fácil escalar número de workers según demanda
- Soporta mejor picos de tráfico
- Puede manejar más requests concurrentes
- Preparado para picos 10x

**Disponibilidad:**
- Si un worker falla, otros continúan operando
- Auto-restart de workers caídos
- Zero-downtime deployments posibles
- Mayor resiliencia

**Simplicidad:**
- Configuración simple (solo `instances` y `exec_mode`)
- Gestión automática de workers
- No requiere código adicional
- Herramientas de monitoreo incluidas

**Operaciones:**
- Fácil monitoreo y gestión
- Logs centralizados
- Métricas por worker
- Comandos simples (start, stop, restart, reload)

### Negativas

**Recursos:**
- Múltiples procesos consumen más memoria
- Cada worker tiene su propio heap de Node.js
- Mayor consumo de CPU (aunque mejor aprovechado)

**Estado Compartido:**
- Workers no comparten memoria
- Necesidad de almacenamiento externo (Redis, DB) para estado compartido
- Socket.IO requiere Redis adapter para múltiples workers

**Debugging:**
- Más difícil debuggear (múltiples procesos)
- Logs de múltiples workers pueden mezclarse
- Necesidad de identificar qué worker procesó un request

**Complejidad:**
- Componente adicional (PM2) a mantener
- Configuración adicional
- Necesidad de entender comportamiento de cluster

**Sticky Sessions:**
- Para algunas aplicaciones puede requerir sticky sessions
- Socket.IO necesita configuración especial (Redis adapter)

- Overhead mínimo de comunicación entre master y workers
- PM2 consume recursos adicionales

## Riesgos

- **Socket.IO en Cluster**: Actualmente **NO está implementado el Redis Adapter**. Con 4 workers, los clientes conectados al Worker A no recibirán eventos emitidos por el Worker B. Esto rompe la funcionalidad de tiempo real en producción.
- **Estado en Memoria**: Cualquier estado guardado en variables globales (no DB/Redis) se pierde entre requests si cambian de worker.
- **Logs Fragmentados**: Debuggear logs intercalados de 4 workers es complejo sin herramientas de agregación (Elasticsearch ayuda aquí).

## Estado de Implementación

### Implementado
- **PM2 Config**: Archivo `ecosystem.config.js` configurado.
  - `wlsb-core`: 4 instancias, modo cluster.
  - `payment-service`: 2 instancias, modo cluster.
  - `lso-mock`: 1 instancia, modo fork.
- **Scripts**: `script.sh` utiliza `pm2 start ecosystem.config.js`.

### Pendiente (Alcance Futuro)
- **Redis Adapter para Socket.IO**: **CRÍTICO**. Necesario para que WebSockets funcionen correctamente en modo cluster.
- **Sticky Sessions**: Nginx no tiene sticky sessions configuradas, lo que puede causar problemas de handshake en Socket.IO (aunque WebSockets puros suelen funcionar, el fallback a polling fallará).
- **Graceful Shutdown**: Verificar que `SIGINT`/`SIGTERM` se manejen correctamente para cerrar conexiones DB antes de matar procesos.

