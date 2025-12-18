# ADR-003: Tecnología de Cache

## Estado

**Aceptado**

## Contexto

El requerimiento REQ5 especifica que la consulta de saldo debe ser "óptima y eficiente ya que es una información muy requerida por los usuarios". Además, el sistema debe:
- Soportar picos de demanda 10x sin degradación
- Proporcionar respuestas rápidas para consultas frecuentes
- Reducir carga en bases de datos principales
- Mantener consistencia razonable sin sacrificar performance

**Aspectos tecnológicos:**
- Necesidad de reducir latencia en consultas muy frecuentes (saldo de usuario)
- Requerimiento de soportar picos de demanda sin degradación
- Necesidad de reducir carga en PostgreSQL para mejorar escalabilidad
- Balance entre consistencia y performance

Las consultas más frecuentes son:
- Saldo de usuario (muy frecuente)
- Listado de eventos activos
- Información de eventos específicos
- Estado de apuestas

## Decisión

Nosotros adoptamos **Redis** como sistema de caché distribuido con **dos instancias separadas**:

1. **Redis Core (Puerto 6397)**: Para el Core Service
2. **Redis LSO Mock (Puerto 6379)**: Para el LSO Mock Service

**Características:**

1. **Estrategia de Cache-Aside (Lazy Loading)**:
   - La aplicación consulta primero Redis
   - Si no existe (cache miss), consulta la base de datos
   - Almacena el resultado en Redis con TTL
   - Invalidación explícita en operaciones de escritura

2. **Implementación Actual (Redis Core - Puerto 6397)**:
   
   **Caché de Saldo (Implementado):**
   - Saldo de usuario: TTL de 1 hora (`CACHE_TTL_HORA` = 3600 segundos)
   - Estructura de clave: `wallet:{userId}`
   - Invalidación proactiva:
     - Al realizar apuesta: `cacheModule.del('wallet:{userId}')`
     - Al depositar saldo: `cacheModule.del('wallet:{userId}')`
     - Al pagar apuesta ganadora: `cacheModule.del('wallet:{userId}')`
   - Configuración vía variable de entorno `CACHE_TTL_HORA`

3. **Alcance Futuro (No Implementado)**:
   
   Las siguientes funcionalidades de caché están documentadas pero pendientes de implementación:
   - **Eventos**: TTL de 30 segundos, estructura `event:{eventId}`
   - **Criterios de validación**: TTL de 5 minutos, estructura `criteria:{id}`
   - **Listados de eventos**: `events:live` y `events:upcoming`
   - Invalidación de caché al actualizar eventos o sincronizar

Nosotros implementamos el módulo de cache (`cacheModule.ts`) que encapsula la lógica de Redis y proporciona una interfaz simple para get/set/del/keys/mget con manejo de errores. Actualmente se utiliza principalmente para caché de saldo de usuario.

## Justificación

Redis fue elegido porque:
- **Performance**: Latencia sub-milisegundo para operaciones en memoria
- **Simplicidad**: API simple y directa para operaciones de cache
- **Escalabilidad**: Soporte para clustering y replicación
- **Costo**: Open-source, eficiente en recursos
- **Ecosistema**: Ampliamente usado, buena documentación y soporte

La estrategia Cache-Aside fue elegida porque:
- Permite control explícito sobre qué datos se cachean
- Facilita invalidación proactiva cuando los datos cambian
- Fallback natural a base de datos si cache falla

**Alternativas rechazadas:**

1. **Memcached**: Rechazado por:
   - Menor funcionalidad comparado con Redis
   - No soporta estructuras de datos complejas
   - Menor ecosistema y comunidad

2. **Cache en memoria de aplicación**: Rechazado por:
   - No compartido entre instancias (PM2 cluster)
   - Pérdida de datos al reiniciar aplicación
   - No escalable horizontalmente
   - Consume memoria del proceso de aplicación

3. **Cache en PostgreSQL (materialized views)**: Rechazado por:
   - No reduce carga en base de datos (sigue siendo consulta SQL)
   - Menor performance que cache en memoria
   - Mayor complejidad de mantenimiento

4. **Sin cache**: Rechazado por:
   - No cumple con REQ5 (consulta de saldo debe ser óptima)
   - Mayor carga en PostgreSQL en picos de demanda
   - Menor escalabilidad

**Suposiciones:**
- La eventual consistency durante TTL es aceptable para el dominio
- Los usuarios pueden ver datos ligeramente desactualizados (hasta 1 hora para saldo)
- Redis estará disponible la mayor parte del tiempo

**Restricciones:**
- Presupuesto limitado (requiere solución open-source)
- Necesidad de mantener simplicidad operacional

**Requisitos:**
- REQ5: Consulta de saldo debe ser óptima y eficiente
- Soportar picos 10x sin degradación

## Estado

**Aceptado**

## Consecuencias

### Positivas

**Performance:**
- Reducción drástica de latencia para consultas frecuentes (de ~50-100ms a ~1-5ms)
- Reducción significativa de carga en PostgreSQL
- Mejora en throughput del sistema

**Escalabilidad:**
- Redis puede manejar miles de operaciones por segundo
- Permite escalar horizontalmente mediante Redis Cluster
- Reduce necesidad de escalar bases de datos principales

**Disponibilidad:**
- Redis puede configurarse con replicación para alta disponibilidad
- Fallo en cache no afecta funcionalidad (solo degrada performance)

**Costo:**
- Redis es open-source y eficiente en recursos
- Reduce necesidad de instancias más grandes de PostgreSQL

### Negativas

**Consistencia:**
- Cache puede tener datos desactualizados durante TTL
- Necesidad de invalidación cuidadosa para evitar datos stale
- Posible inconsistencia temporal entre cache y base de datos

**Complejidad:**
- Lógica adicional de invalidación
- Manejo de errores de cache (fallback a base de datos)
- Monitoreo de hit/miss rates

**Memoria:**
- Redis consume memoria RAM
- Necesidad de configurar políticas de evicción (LRU)
- Crecimiento de memoria con más usuarios/eventos

**Operaciones:**
- Necesidad de monitorear y mantener Redis
- Backup de cache (aunque no crítico, puede ser útil)

## Riesgos

- **Fallo de Redis**: Mitigado con fallback automático a base de datos (patrón Cache-Aside). El sistema sigue funcionando con degradación de performance
- **Datos stale en caché**: Mitigado con TTL de 1 hora e invalidación proactiva en operaciones de escritura (apuestas, depósitos, pagos)
- **Cache stampede**: Riesgo bajo actualmente (solo caché de saldo). Para implementación futura de eventos, considerar estrategias como lock o refresh anticipado
- **Memoria insuficiente**: Configurar políticas de evicción LRU en Redis para prevenir out-of-memory

## Estado de Implementación

### Implementado
- Caché de saldo de usuario con TTL de 1 hora
- Invalidación proactiva en apuestas, depósitos y pagos
- Módulo `cacheModule.ts` con operaciones básicas
- Fallback a base de datos en caso de fallo de caché
- Logging de cache hits/misses en Elasticsearch

### Pendiente (Alcance Futuro)
- Caché de eventos con TTL de 30 segundos
- Caché de criterios de validación con TTL de 5 minutos
- Caché de listados de eventos (live/upcoming)
- Invalidación de caché de eventos al sincronizar
- Métricas de hit/miss rate en dashboard
