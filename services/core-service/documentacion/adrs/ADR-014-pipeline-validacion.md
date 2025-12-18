# ADR-014: Pipeline de Validación de Eventos

**Fecha:** 2024-11-24  
**Estado:** Aceptado

## Contexto

Los requerimientos especifican:
- **REQ7**: Configuración de criterios de aprobación de eventos en tiempo de ejecución
- **REQ8**: Aplicar criterios para filtrar eventos antes de enviarlos a WLSB Web
- Criterios dinámicos: ligas fraudulentas, multiplicación de dividendos > 20, dividendo > 6

**Aspectos tecnológicos:**
- Necesidad de validación configurable en tiempo de ejecución
- Requerimiento de extensibilidad sin modificar código existente
- Separación de responsabilidades mediante estrategias
- Uso de colas internas para procesamiento asíncrono

El sistema necesita:
- Validar eventos con criterios configurables
- Agregar/quitar criterios sin modificar código
- Mantener código extensible y testeable
- Aplicar validaciones de forma eficiente

Opciones consideradas:
- Validación hardcodeada (no flexible)
- Chain of Responsibility pattern
- Pipeline pattern con estrategias
- Rules Engine externo (Drools, etc.)

## Decisión

Nosotros implementamos **Pipeline Pattern con Strategy Pattern** para validación de eventos:

1. **Arquitectura**:
   - `Pipeline`: Orquesta ejecución de estrategias
   - `IValidationStrategy`: Interfaz para estrategias de validación
   - `EventPipelineContext`: Contexto compartido entre estrategias

2. **Estrategias Implementadas**:
   - `StructureValidationStrategy`: Valida estructura básica del evento
   - `DynamicRulesStrategy`: Aplica reglas dinámicas desde base de datos
   - Fácil agregar nuevas estrategias

3. **Reglas Dinámicas (REQ7)**:
   - Almacenadas en PostgreSQL (`dynamic_rules`)
   - Configurables en tiempo de ejecución vía API
   - Operadores: GREATER_THAN, LESS_THAN, EQUALS, CONTAINS, etc.
   - Activación/desactivación sin reiniciar servicio

4. **Flujo Completo**:
   - EventConsumer recibe evento de RabbitMQ LSO Mock (puerto 5672)
   - Verifica firma HMAC del mensaje
   - Crea EventPipelineContext con datos del evento
   - Pipeline ejecuta estrategias en orden usando colas internas (RabbitMQ Internal, puerto 5673)
   - StructureValidationStrategy valida estructura básica
   - DynamicRulesStrategy aplica reglas dinámicas desde PostgreSQL
   - Si alguna falla, evento se rechaza y persiste en MongoDB como 'rejected'
   - Si pasa todas, evento se acepta y persiste en MongoDB como 'accepted'
   - PostgresSyncService sincroniza eventos 'accepted' a PostgreSQL Primary cada 30 segundos
   - EventNotifierService emite actualizaciones vía Socket.IO

5. **Extensibilidad**:
   - Nosotros diseñamos el sistema para agregar nueva estrategia: implementar `IValidationStrategy`
   - Agregar a pipeline: registrar en array de estrategias
   - No requiere modificar código existente

## Justificación

El Pipeline Pattern con Strategy Pattern fue elegido porque:
- **Cumple REQ7**: Permite configuración de criterios en tiempo de ejecución mediante reglas dinámicas
- **Cumple REQ8**: Garantiza que solo eventos válidos lleguen a WLSB Web
- **Extensibilidad**: Fácil agregar nuevas validaciones sin modificar código existente
- **Testabilidad**: Cada estrategia puede testearse independientemente
- **Separación de responsabilidades**: Cada estrategia tiene una responsabilidad clara
- **Mantenibilidad**: Código organizado y claro

**Suposiciones:**
- Las validaciones se ejecutan en orden secuencial
- La eventual consistency es aceptable (validación asíncrona)
- Las reglas dinámicas se configuran correctamente

**Restricciones:**
- REQ7: Configuración de criterios en tiempo de ejecución
- REQ8: Aplicar criterios antes de enviar a WLSB Web
- Necesidad de mantener código extensible y testeable

**Requisitos:**
- REQ7: Configuración de criterios en tiempo de ejecución
- REQ8: Filtrar eventos antes de enviarlos a WLSB Web
- Criterios dinámicos configurables
- Extensibilidad sin modificar código

## Estado

**Aceptado**

## Consecuencias

### Positivas

**Flexibilidad (REQ7):**
- Criterios configurables en tiempo de ejecución
- No requiere reiniciar servicio para cambiar reglas
- Fácil agregar nuevos criterios
- Cumple con requerimiento de configuración dinámica

**Mantenibilidad:**
- Código organizado y claro
- Separación de responsabilidades
- Fácil entender y modificar
- Cada estrategia es independiente

**Testabilidad:**
- Fácil testear cada estrategia independientemente
- Mockear estrategias en tests
- Tests más rápidos y aislados

**Extensibilidad:**
- Fácil agregar nuevas validaciones
- No requiere modificar código existente
- Permite evolución del sistema

**Performance:**
- Validaciones se ejecutan en orden
- Puede optimizarse (paralelizar si es posible)
- Early exit si validación falla

**REQ8 Específico:**
- Pipeline garantiza que solo eventos válidos lleguen a Web
- Aplicación automática de criterios
- Logging de eventos rechazados

### Negativas

**Complejidad:**
- Más código para mantener
- Necesidad de entender pattern
- Curva de aprendizaje

**Performance:**
- Múltiples validaciones pueden ser más lentas
- Necesidad de optimizar orden de estrategias
- Overhead de contexto compartido

**Debugging:**
- Más difícil identificar qué validación falló
- Necesidad de logging detallado
- Contexto puede volverse complejo

**Testing:**
- Más componentes a testear
- Necesidad de tests de integración del pipeline
- Mocking más complejo

- Validación de reglas mal configuradas
- Posibles errores en configuración

## Riesgos

- **Latencia Acumulada**: Cada paso del pipeline añade latencia (colas + procesamiento). Mitigado con procesamiento asíncrono y prefetch optimizado.
- **Punto de Fallo Único**: Si el Pipeline falla, ningún evento llega a la web. Mitigado con manejo de errores robusto y Dead Letter Queue (pendiente).
- **Complejidad de Debugging**: Difícil rastrear un evento a través de múltiples colas. Mitigado con logging centralizado (Elasticsearch) y `core_event_id`.
- **Reglas Dinámicas**: Una regla mal configurada (ej: operador inválido) puede rechazar todos los eventos. Mitigado con validación de reglas antes de guardar (pendiente).

## Estado de Implementación

### Implementado
- **Pipeline Core**: Clase `Pipeline` con soporte para `IValidationStrategy` y topología de colas.
- **Estrategias**:
  - `StructureValidationStrategy`: Validaciones básicas (equipos, fechas).
  - `DynamicRulesStrategy`: Motor de reglas consultando tabla `dynamic_rules`.
- **Infraestructura**:
  - `QueueFactory` usa RabbitMQ interno (port 5673).
  - `EventConsumer` orquesta la ingesta y persistencia.
- **Persistencia**:
  - Eventos aceptados/rechazados se guardan en MongoDB.
  - Historial de cambios (`DividendHistoryModel`).

### Pendiente (Alcance Futuro)
- **Interfaz de Gestión de Reglas**: API/UI para crear y editar reglas dinámicas (actualmente solo SQL directo).
- **Validación de Reglas**: Verificar sintaxis y lógica de reglas antes de activarlas.
- **Dead Letter Queue (DLQ)**: Para eventos que causan crash en el pipeline.
- **Paralelización**: Ejecutar estrategias independientes en paralelo para reducir latencia.

