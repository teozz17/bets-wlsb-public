# ADR-011: Tipo de Arquitectura del Sistema

**Fecha:** 2024-11-24  
**Estado:** Aceptado

## Contexto

Al diseñar la arquitectura del sistema WLSB, se consideraron diferentes estilos arquitectónicos:
- **Monolito**: Una sola aplicación con todas las funcionalidades
- **Microservicios**: Servicios pequeños, independientes, con una responsabilidad específica
- **Arquitectura Orientada a Servicios (SOA)**: Servicios más grandes con múltiples responsabilidades relacionadas
- **Monolito Modular**: Aplicación única pero con módulos bien definidos
- **Arquitectura Híbrida**: Combinación de diferentes estilos

**Aspectos tecnológicos:**
- Necesidad de transacciones ACID para operaciones financieras críticas
- Requerimiento de alta disponibilidad y escalabilidad
- Necesidad de separar responsabilidades claramente distintas (generación de eventos vs procesamiento)
- Integración con múltiples sistemas externos

El sistema necesita:
- Alta disponibilidad y no perder información
- Soportar picos 10x
- Actualizaciones en tiempo real
- Separación de responsabilidades
- Facilidad de desarrollo y mantenimiento

## Decisión

Nosotros adoptamos una **Arquitectura Híbrida: Monolito Modular con Servicios Auxiliares**:

1. **Core Service (Monolito Modular - Puerto 3002, PM2 Cluster 4 workers)**:
   - Servicio principal que contiene múltiples bounded contexts:
     - Autenticación y Autorización (auth.routes, authService)
     - Gestión de Eventos (events.routes, eventConsumer)
     - Gestión de Apuestas (bets.routes)
     - Gestión de Wallets (wallet.routes)
     - Gestión de Resultados (results.routes, resultService)
     - Configuración de Criterios (criteria.routes)
     - Reportes de Rentabilidad (profitability.routes)
     - Administración (admin.routes)
   - **Servicios Internos**:
     - EventConsumer: Consume eventos de RabbitMQ LSO Mock, procesa Pipeline
     - PostgresSyncService: Sincroniza eventos aceptados de MongoDB a PostgreSQL cada 30s
     - EventNotifierService: Emite actualizaciones vía Socket.IO
     - ElasticLogger: Logging centralizado a Elasticsearch
   - Todos comparten la misma base de código, base de datos y proceso
   - Organizado en módulos (routes, services, models, pipeline, middleware, config)
   - Comunicación interna mediante llamadas directas y Event Bus interno

2. **Servicios Auxiliares**:
   - **LSO Mock Service (Puerto 3003)**: Worker/Background service que genera eventos
     - No expone API pública (solo health check en `/health`)
     - Se comunica vía RabbitMQ LSO Mock (puerto 5672, asíncrono)
     - Componentes: EventGenerator, DividendUpdater, RandomAdjuster
     - Usa Redis LSO Mock (puerto 6379) para cache
     - Usa Google Gemini AI para generación de eventos
     - Responsabilidad única: generar eventos y dividendos
   - **Payment Service (Puerto 3006, PM2 Cluster 2 workers)**: Servicio simple de procesamiento de pagos
     - Separado para facilitar reemplazo futuro con servicio real
     - Comunicación síncrona vía HTTP (proxied por Nginx)
     - Endpoints: `/deposit`, `/refund`, `/health`
     - Responsabilidad única: validar y procesar pagos (mock)

3. **Frontend Separado**:
   - **WLSB Web**: Aplicación Angular standalone
   - Comunicación con backend vía REST API y WebSockets
   - Separación clara de responsabilidades (presentación vs lógica)

4. **Infraestructura Compartida**:
   - **Nginx Gatekeeper** (Puerto 80): API Gateway y reverse proxy
   - **PostgreSQL Primary** (Puerto 5433) y **Replica** (Puerto 5434): Separación read/write
   - **MongoDB** (Puerto 27017): Event Store
   - **Redis Core** (Puerto 6397) y **Redis LSO Mock** (Puerto 6379): Cache separado
   - **RabbitMQ LSO Mock** (Puerto 5672) y **RabbitMQ Internal** (Puerto 5673): Mensajería
   - **Socket.IO** (Puerto 3002): WebSockets para tiempo real
   - **Elasticsearch** (Puerto 9200) y **Kibana** (Puerto 5601): Logging y monitoreo

Organizamos el Core Service como monolito modular porque maneja dominios relacionados (apuestas, eventos, usuarios) que comparten datos y transacciones. Separamos servicios auxiliares (LSO Mock, Payment) porque tienen responsabilidades claramente distintas y desacopladas.

## Justificación

La arquitectura híbrida elegida balancea simplicidad con escalabilidad:
- **Monolito modular** para dominios relacionados que comparten transacciones
- **Servicios auxiliares** para responsabilidades claramente separables
- Facilita desarrollo y testing al reducir complejidad de coordinación
- Permite evolución gradual hacia microservicios si es necesario

**Alternativas rechazadas:**

1. **Microservicios puros**: Rechazado por:
   - Complejidad operacional excesiva para el tamaño del equipo
   - Necesidad de transacciones distribuidas (Saga pattern) para operaciones financieras
   - Mayor latencia en operaciones que cruzan múltiples servicios
   - Mayor costo de infraestructura y monitoreo
   - Overhead de coordinación entre servicios
   - Necesidad de manejar eventual consistency entre servicios

2. **Monolito puro**: Rechazado por:
   - Falta de separación de responsabilidades para servicios claramente distintos (LSO Mock, Payment)
   - Dificultad para escalar componentes independientemente
   - Acoplamiento excesivo entre generación de eventos y procesamiento
   - Dificultad para reemplazar servicios externos (Payment)

3. **Arquitectura Orientada a Servicios (SOA)**: Rechazado por:
   - Complejidad adicional sin beneficios claros para este proyecto
   - Mayor overhead de comunicación entre servicios
   - Necesidad de infraestructura más robusta (ESB, service registry)

**Suposiciones:**
- El equipo puede manejar la complejidad de múltiples servicios pero prefiere simplicidad
- Los servicios auxiliares pueden comunicarse de forma asíncrona (LSO Mock) o síncrona (Payment)
- PM2 cluster proporciona suficiente escalabilidad horizontal para el Core Service

**Restricciones:**
- Presupuesto limitado para infraestructura
- Equipo pequeño (requiere simplicidad)
- Tiempo de desarrollo limitado

**Requisitos:**
- Alta disponibilidad y no perder información
- Soportar picos 10x
- Actualizaciones en tiempo real
- Separación de responsabilidades

## Estado

**Aceptado**

## Consecuencias

### Positivas

**Simplicidad:**
- Menos servicios que mantener y monitorear
- Desarrollo más simple (código en un solo lugar)
- Testing más fácil (menos integración entre servicios)
- Debugging más directo

**Performance:**
- Comunicación interna es directa (sin overhead de red)
- Transacciones ACID más simples (misma base de datos)
- Menor latencia en operaciones que requieren múltiples dominios
- Mejor para operaciones que cruzan múltiples bounded contexts

**Consistencia:**
- Transacciones ACID garantizadas
- Consistencia inmediata (no eventual)
- Menos problemas de sincronización

**Desarrollo:**
- Equipos pueden trabajar en el mismo repositorio
- Refactoring más fácil
- Cambios que cruzan dominios son más simples
- Menos overhead de coordinación

**Costos:**
- Menos infraestructura (menos contenedores)
- Menos complejidad operacional
- Menor consumo de recursos

### Negativas

**Escalabilidad:**
- No se puede escalar dominios individuales independientemente
- Todo el Core Service escala junto (aunque PM2 ayuda)
- Puede ser limitante si un dominio tiene mucha más carga

**Acoplamiento:**
- Módulos comparten base de código y base de datos
- Cambios en un módulo pueden afectar otros
- Más difícil aislar fallos

**Tecnología:**
- Todos los módulos deben usar la misma stack tecnológica
- No se puede optimizar tecnología por dominio
- Migración tecnológica afecta todo el servicio

**Despliegue:**
- Despliegue monolítico (todo o nada)
- Rollback afecta todo el servicio
- No se puede desplegar módulos independientemente

**Tamaño:**
- El Core Service puede volverse grande
- Puede ser más difícil de entender para nuevos desarrolladores
- Compilación/build puede ser más lenta

**Comparación con Microservicios:**
- Menos independencia entre componentes
- Menos resiliencia (fallo en un módulo puede afectar otros)
- Menos flexibilidad para escalar selectivamente

## Riesgos

- **Escalabilidad del Monolito**: Si un módulo consume muchos recursos, afecta a todo el servicio. Mitigado con PM2 Cluster (4 instancias) que distribuye carga en múltiples núcleos
- **Punto Único de Fallo**: Un error crítico (ej: memory leak) puede tumbar el proceso entero. Mitigado con reinicio automático de PM2 y aislamiento de procesos workers
- **Despliegue "Todo o Nada"**: Necesidad de desplegar todo el servicio para un cambio pequeño. Mitigado con tiempos de inicio rápidos (<5s) y graceful reload de PM2
- **Acoplamiento Tecnológico**: Dificultad para usar diferentes lenguajes/frameworks por módulo. Aceptado como trade-off por simplicidad y consistencia

## Estado de Implementación

### Implementado
- **Core Service (Monolito Modular)**:
  - Ejecutándose en puerto 3002
  - Gestión de procesos: PM2 con 4 instancias en modo Cluster (`instances: 4`)
  - Estructura modular: `routes/` separados por dominio (auth, events, bets, wallet, results, criteria, profitability, admin)
  - Base de código compartida en `services/core-service`
- **Servicios Auxiliares**:
  - **LSO Mock**: Puerto 3003, PM2 fork mode (1 instancia), RabbitMQ + Redis dedicados
  - **Payment Service**: Puerto 3006, PM2 cluster mode (2 instancias)
- **Infraestructura**:
  - Nginx como Reverse Proxy y API Gateway (puerto 80)
  - PostgreSQL Primary (5433) y Replica (5434)
  - MongoDB (27017) y Redis (6397/6379)
  - RabbitMQ (5672/5673)
  - Elasticsearch y Kibana

### Pendiente (Alcance Futuro)
- Pipeline de CI/CD para despliegue automatizado
- Containerización completa del Core Service (actualmente PM2 en host para performance/simplicidad)
- Escalado horizontal a múltiples servidores (actualmente vertical en un servidor multicore)
- Service Mesh si la complejidad de comunicación aumenta
