# ADR-002: Tecnología de Base de Datos

## Estado

**Aceptado**

## Contexto

El sistema WLSB requiere almacenar diferentes tipos de datos:
- **Datos transaccionales críticos**: Usuarios, apuestas, wallets, transacciones (requieren ACID, integridad referencial)
- **Datos de eventos**: Eventos deportivos, historial de dividendos, estados (requieren alta velocidad de escritura, flexibilidad de esquema)
- **Datos de configuración**: Criterios de validación dinámicos, reglas de negocio

**Aspectos tecnológicos:**
- Necesidad de garantizar integridad para operaciones financieras críticas
- Requerimiento de alta velocidad de escritura para eventos en tiempo real
- Flexibilidad de esquema para eventos con estructuras variables del proveedor LSO
- Necesidad de soportar alta concurrencia de lecturas (consulta de saldo - REQ5)
- Requerimiento de consultas complejas y reportes analíticos


Además, el sistema debe:
- Soportar alta concurrencia de lecturas (consulta de saldo - REQ5)
- Mantener integridad en transacciones financieras
- Almacenar historial completo de eventos y dividendos
- Permitir consultas complejas y reportes

## Decisión

Nosotros adoptamos un **modelo de base de datos híbrido**:

1. **PostgreSQL Primary (Puerto 5433)**:
   - Almacena datos transaccionales críticos: Users, Wallets, Bets, WalletTransactions, Events (versión sincronizada), EventResults, DynamicRules
   - Esquema: `wlsb_core`
   - Usado para escrituras (transacciones, apuestas, resultados)
   - Sincronización desde MongoDB vía PostgresSyncService

2. **PostgreSQL Replica (Puerto 5434)**:
   - Réplica streaming de la Primary
   - Usado para lecturas (consultas de saldo, listado de eventos)
   - Optimizado para consultas de solo lectura
   - Sequelize usa automáticamente replica cuando `useMaster: false`

3. **MongoDB (Puerto 27017)**:
   - Almacena eventos en su estado original desde LSO
   - Base de datos: `betting_core`
   - Colecciones: `events`, `dividendHistory`
   - Estados intermedios durante el procesamiento del pipeline (accepted, rejected, synced)
   - Permite flexibilidad de esquema para eventos con estructuras variables

4. **Redis Core (Puerto 6397)**:
   - Caché para consultas frecuentes del Core Service
   - Saldo de usuario (TTL: 1 hora)
   - Eventos activos (TTL: 30 segundos)
   - Criterios de validación (TTL: 5 minutos)

5. **Redis LSO Mock (Puerto 6379)**:
   - Caché para el LSO Mock Service
   - Almacena eventos generados
   - Cache de dividendos calculados

**Sincronización:**
Nosotros implementamos la sincronización entre MongoDB y PostgreSQL mediante el `PostgresSyncService` que:
- Se ejecuta cada 30 segundos
- Lee eventos con estado `accepted` o `paused` o `finished` y `synced_to_postgres: false` desde MongoDB
- Sincroniza eventos validados a PostgreSQL Primary (puerto 5433)
- Emite eventos `EVENT_SYNCED` al Event Bus interno
- Maneja estados: pending, accepted, rejected, paused, finished (con flag synced_to_postgres)

## Justificación

El modelo híbrido PostgreSQL + MongoDB + Redis proporciona el mejor balance entre:
- **Integridad transaccional**: PostgreSQL garantiza ACID para operaciones financieras críticas
- **Performance**: Redis cache reduce latencia en consultas frecuentes
- **Flexibilidad**: MongoDB permite almacenar eventos con estructuras variables sin migraciones costosas
- **Escalabilidad**: Separación read/write permite optimizar cada tipo de operación
- **Costo**: Uso de tecnologías open-source reduce costos de licencias

**Alternativas rechazadas:**

1. **Solo PostgreSQL**: Rechazado por:
   - Esquema rígido dificulta manejo de eventos con estructuras variables del LSO
   - Migraciones costosas cada vez que cambia estructura de eventos
   - Menor performance en escrituras masivas de eventos
   - No optimizado para almacenamiento de documentos JSON complejos

2. **Solo MongoDB**: Rechazado por:
   - Falta de garantías ACID para transacciones financieras críticas
   - Complejidad en implementar integridad referencial
   - Menor soporte para consultas complejas y reportes analíticos
   - Transacciones multi-documento más complejas

3. **PostgreSQL + Redis (sin MongoDB)**: Rechazado por:
   - Necesidad de migraciones cada vez que cambia estructura de eventos
   - Menor flexibilidad para almacenar estados intermedios del pipeline
   - Mayor complejidad en manejo de eventos rechazados y su historial

4. **Base de datos única con cache**: Rechazado por:
   - No resuelve el problema de flexibilidad de esquema
   - No optimiza para diferentes patrones de acceso (lectura vs escritura)
   - Menor escalabilidad horizontal

**Suposiciones:**
- La eventual consistency entre MongoDB y PostgreSQL (30 segundos) es aceptable para el dominio
- Los eventos del LSO pueden tener estructuras variables que requieren flexibilidad
- El volumen de eventos no requiere particionamiento inmediato

**Restricciones:**
- Presupuesto limitado para infraestructura
- Necesidad de usar tecnologías open-source
- Equipo pequeño requiere simplicidad operacional

**Requisitos:**
- REQ5: Consulta de saldo debe ser óptima y eficiente
- Integridad transaccional para operaciones financieras
- Escalabilidad horizontal para lecturas

## Estado

**Aceptado**

## Consecuencias

### Positivas

**Performance:**
- Separación read/write permite optimizar cada tipo de operación
- Redis cache reduce significativamente la carga en PostgreSQL para consultas frecuentes
- MongoDB permite escrituras rápidas sin bloqueos de esquema

**Escalabilidad:**
- Replicación permite escalar lecturas horizontalmente
- MongoDB puede escalar horizontalmente para eventos
- Redis puede ser distribuido (cluster mode)

**Disponibilidad:**
- Replicación proporciona redundancia
- Fallo en replica no afecta escrituras
- MongoDB replica sets pueden proporcionar alta disponibilidad

**Flexibilidad:**
- MongoDB permite evolucionar esquema de eventos sin migraciones costosas
- PostgreSQL garantiza integridad en datos críticos

### Negativas

**Complejidad:**
- Dos sistemas de base de datos aumentan complejidad operacional
- Necesidad de sincronización entre MongoDB y PostgreSQL
- Mayor superficie de mantenimiento

**Consistencia:**
- Eventual consistency entre MongoDB y PostgreSQL
- Necesidad de manejar estados de sincronización
- Posible desincronización temporal

**Costos:**
- Mayor consumo de recursos (dos bases de datos + cache)
- Necesidad de replicación aumenta requerimientos de almacenamiento

**Operaciones:**
- Backup y restore más complejos (múltiples sistemas)
- Monitoreo de múltiples bases de datos

## Riesgos

- **Desincronización MongoDB-PostgreSQL**: Mitigado con retry logic, monitoring en Elasticsearch y estados de sincronización (`synced_to_postgres` flag)
- **Fallo en PostgreSQL Replica**: Mitigado con fallback automático a Primary mediante configuración de Sequelize (`useMaster: false`)
- **Cache invalidation**: Mitigado con TTLs conservadores (saldo: 1h, eventos: 30s, criterios: 5min) e invalidación manual en operaciones críticas
- **Eventual consistency**: Aceptable para el dominio (30 segundos máximo de delay), eventos críticos se validan contra PostgreSQL Primary

## Flujo de Datos

```
LSO Mock → RabbitMQ LSO → EventConsumer → MongoDB (eventos raw)
                                              ↓
                                    PostgresSyncService (cada 30s)
                                              ↓
                                    PostgreSQL Primary (escritura)
                                              ↓
                                    PostgreSQL Replica (lectura)
                                              ↓
                                         Redis Cache
                                              ↓
                                          Frontend
```

