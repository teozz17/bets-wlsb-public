# ADR-012: Separación de Lectura/Escritura en PostgreSQL

**Fecha:** 2024-11-24  
**Estado:** Aceptado

## Contexto

El requerimiento REQ5 especifica que la consulta de saldo debe ser "óptima y eficiente ya que es una información muy requerida por los usuarios". El sistema tiene:
- **Alta frecuencia de lecturas**: Consulta de saldo, listado de eventos, consulta de apuestas
- **Menor frecuencia de escrituras**: Apuestas, actualizaciones de saldo, resultados
- **Necesidad de escalabilidad**: Soportar picos 10x sin degradación

**Aspectos tecnológicos:**
- PostgreSQL soporta replicación streaming nativa
- Sequelize permite especificar instancia (master/replica) por operación
- Replicación lag típicamente < 1 segundo
- Necesidad de manejar eventual consistency

**Costos de proyecto:**
- Replicación nativa de PostgreSQL sin costos adicionales
- Mayor consumo de recursos (dos instancias)
- Mejor utilización de recursos al distribuir carga

PostgreSQL puede convertirse en cuello de botella si todas las operaciones (lectura y escritura) van a la misma instancia, especialmente bajo alta carga.

## Decisión

Nosotros implementamos **separación de lectura/escritura (Read/Write Splitting)** en PostgreSQL:

1. **Arquitectura**:
   - **Primary (Master)**: Instancia de escritura en puerto 5433
   - **Replica (Slave)**: Instancia de lectura en puerto 5434
   - Replicación streaming desde Primary a Replica

2. **Configuración en Sequelize**:
   - `useMaster: true` para operaciones de escritura (crear, actualizar, eliminar)
   - `useMaster: false` para operaciones de lectura (find, findAll)
   - Por defecto, Sequelize usa replica para lecturas

3. **Rutas que usan Primary**:
   - POST /api/bets (crear apuesta)
   - POST /api/wallet/deposit (depósito)
   - POST /api/results (ingresar resultado)
   - PUT /api/admin/events/:id/status (actualizar estado)

4. **Rutas que usan Replica**:
   - GET /api/events (listado de eventos)
   - GET /api/wallet/me (consulta de saldo - REQ5)
   - GET /api/bets (consultar apuestas)

5. **Beneficios**:
   - Distribución de carga entre instancias
   - Escalabilidad horizontal de lecturas
   - Mejor performance en consultas frecuentes

## Justificación

La separación read/write fue elegida porque:
- **Cumple REQ5**: Consulta de saldo óptima al no competir con escrituras
- **Escalabilidad**: Permite escalar lecturas horizontalmente agregando réplicas
- **Performance**: Lecturas y escrituras no se bloquean mutuamente
- **Nativo**: PostgreSQL soporta replicación streaming sin herramientas adicionales
- **Costo**: Sin costos de licencia adicionales

**Alternativas rechazadas:**

1. **Instancia única de PostgreSQL**: Rechazado por:
   - No cumple con REQ5 (consulta de saldo compite con escrituras)
   - Cuello de botella bajo alta carga
   - Menor escalabilidad horizontal
   - No soporta picos 10x eficientemente

2. **Cache solo (sin réplica)**: Rechazado por:
   - Cache no resuelve competencia entre lecturas y escrituras en BD
   - Cache puede estar desactualizado
   - No distribuye carga de lecturas en base de datos

3. **Read replicas con delay significativo**: Rechazado por:
   - Eventual consistency puede ser inaceptable para algunos casos
   - Necesidad de configurar replicación con lag mínimo

**Suposiciones:**
- El lag de replicación (< 1 segundo) es aceptable para el dominio
- La eventual consistency es aceptable para consultas de lectura
- El volumen de escrituras no saturará la réplica

**Restricciones:**
- REQ5: Consulta de saldo debe ser óptima y eficiente
- Necesidad de soportar picos 10x
- Presupuesto limitado (requiere solución sin costos adicionales)

**Requisitos:**
- REQ5: Consulta de saldo óptima y eficiente
- Alta frecuencia de lecturas
- Escalabilidad para picos de demanda

## Estado

**Aceptado**

## Consecuencias

### Positivas

**Performance:**
- Lecturas no bloquean escrituras
- Escrituras no bloquean lecturas
- Mejor utilización de recursos
- Reducción de contención en base de datos

**Escalabilidad:**
- Puede agregarse más réplicas para escalar lecturas
- Primary puede optimizarse para escrituras
- Soporta mejor picos de demanda

**Disponibilidad:**
- Replica puede servir como backup
- En caso de fallo de Primary, Replica puede promoverse (con configuración adicional)
- Redundancia de datos

**REQ5 Específico:**
- Consulta de saldo (muy frecuente) no impacta escrituras
- Mejor tiempo de respuesta para usuarios
- Soporta alta concurrencia de consultas

### Negativas

**Complejidad:**
- Configuración más compleja (dos instancias)
- Necesidad de manejar replicación lag
- Posible inconsistencia temporal (eventual consistency)

**Latencia de Replicación:**
- Replica puede tener datos ligeramente desactualizados
- Lag típico: < 1 segundo, pero puede aumentar bajo carga
- Necesidad de considerar esto en diseño

**Recursos:**
- Mayor consumo de recursos (dos instancias)
- Mayor almacenamiento (datos duplicados)
- Mayor costo operacional

**Operaciones:**
- Backup más complejo (dos instancias)
- Monitoreo de replicación lag
- Manejo de fallos de replicación

**Desarrollo:**
- Necesidad de especificar explícitamente qué instancia usar
- Posibles errores si se usa instancia incorrecta
- Testing más complejo

## Riesgos

- **Replication Lag**: Si el lag es alto, usuarios pueden ver datos desactualizados (ej: saldo después de depósito). Mitigado con configuración síncrona/asíncrona ajustada y uso de `useMaster: true` para operaciones críticas
- **Fallo de Réplica**: Si la réplica cae, lecturas fallan. Mitigado con configuración de failover o apuntar lecturas al master temporalmente
- **Complejidad de Configuración**: Errores en configuración de puertos/hosts pueden romper conexión. Mitigado con variables de entorno claras y validación al inicio
- **Sobrecarga del Master**: Si todas las lecturas van al master por error, se pierde el beneficio. Mitigado con revisión de código y monitoreo de conexiones

## Estado de Implementación

### Implementado
- **Configuración Sequelize**:
  - `replication` option habilitada en `postgresdb.ts`
  - **Write**: `DB_WRITE_HOST` (localhost), `DB_WRITE_PORT` (5433)
  - **Read**: `DB_READ_HOST` (localhost), `DB_READ_PORT` (5434)
  - Schema definido: `wlsb_core`
  - Pool de conexiones configurado (max 90)
- **Infraestructura**:
  - Contenedor PostgreSQL Primary en puerto 5433
  - Contenedor PostgreSQL Replica en puerto 5434
- **Uso en Código**:
  - Sequelize usa automáticamente réplica para `find`, `findAll`
  - Sequelize usa automáticamente master para `create`, `update`, `delete`
  - Posibilidad de forzar master con `useMaster: true`

### Pendiente (Alcance Futuro)
- Monitoreo automático de replication lag
- Failover automático (promoción de réplica a master)
- Load balancing entre múltiples réplicas de lectura (actualmente array soporta múltiples pero solo 1 configurada)
- PgBouncer para gestión avanzada de pool de conexiones

