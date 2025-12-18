# ADR-001: Arquitectura General de la Solución

## Contexto

WLSB necesita desarrollar una plataforma de apuestas de fútbol en vivo que debe:
- Procesar eventos y dividendos en tiempo real desde un proveedor externo (LSO)
- Aplicar criterios de validación dinámicos para filtrar eventos fraudulentos
- Soportar picos de demanda 10x sin degradación significativa
- Garantizar disponibilidad y no perder información en caso de fallos
- Proporcionar actualizaciones en tiempo real a los usuarios
- Integrar con servicios externos (autenticación, pagos, notificaciones)

**Aspectos tecnológicos:**
- Necesidad de procesamiento asíncrono para eventos en tiempo real
- Requerimiento de alta disponibilidad y escalabilidad horizontal
- Integración con múltiples sistemas externos (Google OAuth, Payment Gateway, Slack)
- Necesidad de separación entre datos transaccionales y datos de eventos

El sistema debe ser escalable, seguro, y mantener alta disponibilidad mientras procesa grandes volúmenes de datos en tiempo real.

## Decisión

Nosotros adoptamos una **arquitectura híbrida: monolito modular con servicios auxiliares** con los siguientes componentes principales:

1. **WLSB Web (Frontend)**: Aplicación Angular standalone que consume APIs REST y WebSockets
2. **Core Service (Backend - Monolito Modular)**: Servicio principal en Node.js/Express que contiene múltiples bounded contexts (auth, eventos, apuestas, wallets, resultados, criterios, reportes) organizados en módulos
3. **LSO Mock Service (Servicio Auxiliar)**: Worker/Background service que genera eventos y dividendos, se comunica vía RabbitMQ
4. **Payment Service (Servicio Auxiliar)**: Servicio simple e independiente para procesamiento de pagos, separado para facilitar reemplazo futuro
5. **Infraestructura**:
   - Nginx como API Gateway y reverse proxy (Gatekeeper, puerto 80)
   - PostgreSQL Primary (puerto 5433) y Replica (puerto 5434) para read/write separation
   - MongoDB (puerto 27017) para almacenamiento de eventos y historial
   - Redis Core (puerto 6397) para caché del Core Service
   - Redis LSO Mock (puerto 6379) para caché del LSO Mock Service
   - RabbitMQ LSO Mock (puerto 5672) para mensajería de eventos desde LSO
   - RabbitMQ Internal (puerto 5673) para mensajería interna del Core Service
   - Socket.IO (puerto 3002) para comunicación en tiempo real
   - Elasticsearch (puerto 9200) y Kibana (puerto 5601) para logging y monitoreo

La comunicación entre componentes se realiza mediante:
- **REST APIs** para operaciones síncronas (Frontend ↔ Core Service vía Nginx, Core Service ↔ Payment Service)
- **RabbitMQ LSO Mock** (puerto 5672) para mensajería asíncrona (LSO Mock → Core Service: eventos y dividendos)
- **RabbitMQ Internal** (puerto 5673) para mensajería interna del Core Service
- **WebSockets (Socket.IO)** para actualizaciones en tiempo real (Core Service ↔ Frontend)
- **Event Bus interno** para comunicación entre servicios del Core Service (EventConsumer, PostgresSyncService, EventNotifierService)
- **Comunicación interna** en Core Service mediante llamadas directas a funciones/clases
- **Elasticsearch** para logging centralizado de todas las operaciones
- Todas las comunicaciones externas están autenticadas y validadas

## Justificación

La arquitectura híbrida elegida balancea simplicidad de desarrollo con escalabilidad y separación de responsabilidades. El Core Service como monolito modular permite:
- Desarrollo más rápido al evitar complejidad de microservicios puros
- Transacciones ACID simples para operaciones financieras críticas
- Comunicación interna eficiente sin overhead de red
- Facilidad de testing y debugging

Los servicios auxiliares (LSO Mock, Payment) están separados porque:
- Tienen responsabilidades claramente distintas y desacopladas
- Pueden evolucionar independientemente
- Facilitan reemplazo futuro (especialmente Payment Service)

**Alternativas rechazadas:**

1. **Microservicios puros**: Rechazado por:
   - Complejidad operacional excesiva para el tamaño del equipo
   - Necesidad de transacciones distribuidas (Saga pattern) para operaciones financieras
   - Mayor latencia en operaciones que cruzan múltiples servicios
   - Mayor costo de infraestructura y monitoreo
   - Overhead de coordinación entre servicios

2. **Monolito puro**: Rechazado por:
   - Falta de separación de responsabilidades para servicios claramente distintos (LSO Mock, Payment)
   - Dificultad para escalar componentes independientemente
   - Acoplamiento excesivo entre generación de eventos y procesamiento

3. **Arquitectura orientada a eventos pura (Event Sourcing)**: Rechazado por:
   - Complejidad adicional para requerimientos actuales
   - Necesidad de reconstrucción de estado para consultas
   - Mayor costo de desarrollo inicial

**Suposiciones:**
- El equipo puede manejar la complejidad de múltiples bases de datos
- La sincronización MongoDB → PostgreSQL cada 30 segundos es aceptable
- Los servicios auxiliares pueden comunicarse de forma asíncrona

**Restricciones:**
- Presupuesto limitado para infraestructura
- Equipo pequeño (requiere simplicidad)
- Tiempo de desarrollo limitado

## Estado

**Aceptado**

## Consecuencias

### Positivas

**Seguridad:**
- Separación de responsabilidades permite aislar vulnerabilidades
- Cada servicio puede tener su propia estrategia de autenticación/autorización
- Validación de datos en múltiples capas

**Disponibilidad:**
- Fallos en un servicio no afectan directamente a otros
- Replicación de base de datos (PostgreSQL Primary/Replica) permite alta disponibilidad
- Message broker (RabbitMQ) garantiza que no se pierdan mensajes
- PM2 Cluster (4 workers) permite tolerancia a fallos de procesos
- Health checks en todos los servicios para recuperación automática
- Elasticsearch permite monitoreo y detección temprana de problemas

**Escalabilidad:**
- Core Service escala horizontalmente con PM2 cluster
- Servicios auxiliares pueden escalarse independientemente
- Separación read/write en PostgreSQL permite optimizar consultas
- Cache distribuido (Redis) reduce carga en bases de datos
- Nginx como API Gateway permite load balancing

**Performance:**
- Actualizaciones en tiempo real vía WebSockets reducen latencia
- Caché distribuido (Redis Core y Redis LSO) mejora tiempos de respuesta para consultas frecuentes
- Procesamiento asíncrono (RabbitMQ) evita bloqueos en operaciones largas
- Separación read/write (PostgreSQL Primary/Replica) optimiza consultas
- Pipeline de validación procesa eventos en paralelo
- PostgresSyncService sincroniza eventos aceptados de MongoDB a PostgreSQL cada 30 segundos
- EventNotifierService notifica cambios vía Socket.IO sin bloquear requests

### Negativas

**Complejidad:**
- Mayor complejidad operacional que monolito puro (múltiples servicios a monitorear)
- Necesidad de orquestación (Docker Compose) para desarrollo
- Mayor superficie de ataque que monolito puro (más endpoints expuestos)
- Menor complejidad que microservicios puros (menos servicios, menos coordinación)

**Latencia:**
- Comunicación entre servicios puede introducir latencia adicional
- Necesidad de manejar timeouts y reintentos

**Consistencia:**
- Eventual consistency entre MongoDB y PostgreSQL requiere sincronización
- Necesidad de manejar transacciones distribuidas

**Costos:**
- Mayor consumo de recursos (múltiples contenedores)
- Necesidad de infraestructura más robusta

## Riesgos
- **Sincronización MongoDB-PostgreSQL**: Mitigado con retry logic y monitoring
- **Single point of failure en Nginx**: Mitigado con health checks y restart automático