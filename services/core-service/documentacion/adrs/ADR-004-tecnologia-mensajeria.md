# ADR-004: Tecnología de Mensajería

## Estado

**Aceptado**

## Contexto

El sistema requiere comunicación asíncrona entre servicios para:
- **REQ12**: LSO Mock debe enviar eventos al Sistema Core
- **REQ13**: LSO Mock debe enviar dividendos cada 1 minuto a Sistema Core
- **REQ8**: Sistema Core debe aplicar criterios y enviar eventos a WLSB Web

**Aspectos tecnológicos:**
- Necesidad de comunicación asíncrona entre servicios desacoplados
- Requerimiento de garantía de entrega (no perder eventos)
- Alto volumen de mensajes (dividendos cada minuto para múltiples eventos)
- Necesidad de validación de integridad de mensajes
- Escalabilidad para picos de demanda

Además, los requerimientos adicionales especifican:
- No perder información si un sistema no está disponible
- Validar que la información no haya sido adulterada
- Garantizar disponibilidad y resiliencia

El sistema debe manejar:
- Alto volumen de mensajes (dividendos cada minuto para múltiples eventos)
- Garantía de entrega (no perder eventos)
- Desacoplamiento entre productores y consumidores
- Escalabilidad para picos de demanda

## Decisión

Nosotros adoptamos **RabbitMQ** como message broker con **dos instancias separadas**:

1. **RabbitMQ LSO Mock (Puerto 5672)**: Para comunicación entre LSO Mock y Core Service
   - Exchange: `lso_events` (topic exchange)
   - Routing key: `events` (única routing key para simplificar)
   - Cola: `core_service_events_queue`
   - Mensajes firmados con HMAC-SHA256

2. **RabbitMQ Internal (Puerto 5673)**: Para mensajería interna del Core Service
   - Usado por Pipeline de validación
   - Colas para cada etapa del pipeline
   - Cola final: `pipeline-final-accepted`
   - Cola rechazados: `pipeline-rejected`

**Configuración LSO Mock:**

2. **Patrón Producer-Consumer (RabbitMQ LSO Mock)**:
   - **Productor**: LSO Mock Service (puerto 3003) publica eventos y dividendos
   - **Consumidor**: Core Service EventConsumer (puerto 3002) consume y procesa mensajes
   - Desacoplamiento completo entre servicios
   - Mensajes persistentes garantizan no pérdida de datos

3. **Garantías de Entrega**:
   - **Persistent Messages**: Mensajes se persisten en disco
   - **Acknowledgment**: Core Service confirma procesamiento (ack) o rechaza (nack)
   - **Durability**: Queues y exchanges son durables

4. **Validación de Integridad**:
   - Firma de mensajes con `MESSAGE_SECRET` usando HMAC
   - Validación en el consumidor antes de procesar
   - Rechazo de mensajes no válidos

5. **Manejo de Errores**:
   - Reintentos automáticos mediante nack sin requeue en caso de fallo
   - Logging detallado de errores en Elasticsearch
   - Validación de firma rechaza mensajes adulterados
   - **Dead Letter Queue (DLQ)**: Planeado para futuro (no implementado actualmente)

6. **Queue Factory Pattern (RabbitMQ Internal)**:
   - Nosotros implementamos abstracción mediante `IQueue<T>` interface
   - Implementación `RabbitQueueAdapter` para RabbitMQ
   - `QueueFactory` crea colas para Pipeline de validación
   - Facilita cambio de tecnología en el futuro
   - Colas por estrategia: `filter-0-structurevalidation`, `filter-1-dynamicrules`, etc.

## Justificación

RabbitMQ fue elegido porque:
- **Garantía de entrega**: Mensajes persistentes aseguran que no se pierdan eventos
- **Desacoplamiento**: Productores y consumidores no necesitan conocerse
- **Escalabilidad**: Permite múltiples consumidores procesando en paralelo
- **Open-source**: Sin costos de licencia
- **Madurez**: Tecnología probada y ampliamente usada
- **Flexibilidad**: Soporta múltiples patrones de mensajería (pub/sub, queues, routing)

La separación en dos instancias permite:
- Aislar mensajería externa (LSO Mock) de mensajería interna
- Diferentes configuraciones según necesidades
- Mejor seguridad (separación de redes)

**Alternativas rechazadas:**

1. **Apache Kafka**: Rechazado por:
   - Complejidad operacional excesiva para los requerimientos actuales
   - Overkill para el volumen de mensajes esperado
   - Mayor consumo de recursos
   - Curva de aprendizaje más pronunciada

2. **Redis Pub/Sub**: Rechazado por:
   - No garantiza entrega (mensajes se pierden si no hay consumidores)
   - No soporta mensajes persistentes de forma nativa
   - Menor funcionalidad para patrones complejos
   - No diseñado como message broker

3. **AWS SQS / Azure Service Bus**: Rechazado por:
   - Costos adicionales por mensaje
   - Dependencia de proveedor cloud específico
   - Vendor lock-in
   - Mayor latencia (comunicación externa)

4. **HTTP Polling**: Rechazado por:
   - Ineficiente (muchas requests innecesarias)
   - Mayor latencia
   - Mayor carga en servidores
   - No garantiza entrega

5. **WebSockets directos**: Rechazado por:
   - No garantiza entrega si consumidor está desconectado
   - Requiere mantener conexiones persistentes
   - Menor escalabilidad
   - No adecuado para comunicación entre servicios backend

**Suposiciones:**
- El volumen de mensajes no requiere particionamiento inmediato
- La latencia de mensajería asíncrona es aceptable
- RabbitMQ estará disponible la mayor parte del tiempo

**Restricciones:**
- Presupuesto limitado (requiere solución open-source)
- Necesidad de mantener simplicidad operacional

**Requisitos:**
- REQ12: LSO Mock debe enviar eventos al Sistema Core
- REQ13: LSO Mock debe enviar dividendos cada 1 minuto
- No perder información si un sistema no está disponible
- Validar integridad de mensajes

## Estado

**Aceptado**

## Consecuencias

### Positivas

**Disponibilidad:**
- Mensajes persisten aunque el consumidor esté caído
- No se pierden mensajes en caso de fallos temporales
- RabbitMQ puede configurarse con clustering para alta disponibilidad

**Escalabilidad:**
- Múltiples consumidores pueden procesar mensajes en paralelo
- Permite escalar procesamiento horizontalmente
- Load balancing automático entre consumidores

**Desacoplamiento:**
- Productores y consumidores no necesitan conocerse
- Facilita evolución independiente de servicios
- Permite agregar nuevos consumidores sin modificar productores

**Performance:**
- Procesamiento asíncrono no bloquea operaciones
- Permite procesar mensajes en batch
- Reduce latencia percibida por usuarios

**Seguridad:**
- Validación de integridad previene adulteración
- Autenticación en RabbitMQ (usuarios/contraseñas)
- Posibilidad de usar TLS para comunicación encriptada

### Negativas

**Complejidad:**
- Necesidad de configurar y mantener RabbitMQ
- Manejo de colas, exchanges, routing keys
- Monitoreo de colas y mensajes pendientes

**Latencia:**
- Mensajería asíncrona introduce latencia adicional
- No es adecuada para operaciones que requieren respuesta inmediata

**Consistencia:**
- Procesamiento eventual (no inmediato)
- Posible duplicación de mensajes (necesidad de idempotencia)

**Recursos:**
- RabbitMQ consume recursos adicionales
- Necesidad de almacenamiento para mensajes persistentes
- Overhead de red para comunicación

**Operaciones:**
- Necesidad de monitorear colas y detectar acumulación
- Manejo de mensajes fallidos (actualmente descartados con nack)
- Backup y restore de configuración

## Riesgos

- **Fallo de RabbitMQ**: Mitigado con mensajes persistentes y durables. Los mensajes no se pierden aunque RabbitMQ se reinicie. Reconexión automática cada 10 segundos
- **Mensajes adulterados**: Mitigado con firma HMAC-SHA256 usando `MESSAGE_SECRET`. Mensajes sin firma válida son rechazados inmediatamente
- **Acumulación de mensajes**: Riesgo de cola creciente si consumidor es más lento que productor. Mitigado con `prefetch(50)` y procesamiento en cluster (4 instancias PM2)
- **Mensajes duplicados**: Sistema debe ser idempotente. Core Event ID generado con hash SHA256 de datos únicos previene duplicados en MongoDB
- **Falta de DLQ**: Mensajes que fallan son descartados (nack sin requeue). Considerar implementar DLQ para análisis de fallos

## Estado de Implementación

### Implementado
- RabbitMQ LSO Mock (puerto 5672) para comunicación externa
- RabbitMQ Internal (puerto 5673) para pipeline interno
- Firma HMAC-SHA256 con validación de integridad
- Mensajes persistentes y durables
- Acknowledgment (ack/nack) con manejo de errores
- Queue Factory pattern con abstracción `IQueue<T>`
- Pipeline de validación con múltiples estrategias
- Reconexión automática en caso de fallo
- Logging en Elasticsearch de todos los eventos

### Pendiente (Alcance Futuro)
- Dead Letter Queue (DLQ) para análisis de mensajes fallidos
- Métricas de throughput y latencia en dashboard
- Clustering de RabbitMQ para alta disponibilidad
- TLS/SSL para comunicación encriptada

