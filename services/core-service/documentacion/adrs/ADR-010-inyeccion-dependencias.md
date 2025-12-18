# ADR-010: Inyección de Dependencias con Interfaces en Controllers

**Fecha:** 2024-11-24  
**Estado:** Aceptado

## Contexto

El sistema requiere:
- Desacoplamiento entre capas (routes, services, data access)
- Testabilidad (poder mockear dependencias en tests)
- Flexibilidad para cambiar implementaciones
- Mantenibilidad del código

**Aspectos tecnológicos:**
- Necesidad de desacoplamiento entre componentes
- Requerimiento de testabilidad mediante mocking
- TypeScript proporciona type safety para interfaces
- Node.js/Express no tiene DI nativo

En Node.js/Express, las opciones son:
- Inyección manual de dependencias
- Uso de contenedor de DI (InversifyJS, TSyringe)
- Factory pattern
- Dependency Injection nativo (si se usa framework que lo soporte)

El código actual usa inyección manual, pero se puede mejorar con interfaces para mayor desacoplamiento.

## Decisión

Adoptar **inyección de dependencias mediante interfaces TypeScript** con las siguientes características:

1. **Interfaces para Abstracciones**:
   - `IValidationStrategy` para estrategias de validación (Strategy Pattern)
   - `QueueProvider` para abstracción de message broker
   - Interfaces para servicios principales (AuthService, EventService, etc.)

2. **Implementación**:
   - Interfaces definen contratos claros
   - Implementaciones concretas satisfacen interfaces
   - Controllers/Services reciben dependencias vía constructor o parámetros

3. **Ejemplos en el Código**:
   - `Pipeline` usa `IValidationStrategy[]` para estrategias
   - `QueueFactory` retorna `QueueProvider` (abstracción)
   - `RabbitQueueAdapter` implementa `QueueProvider`

4. **Beneficios**:
   - Fácil intercambiar implementaciones (ej: cambiar RabbitMQ por otro broker)
   - Testabilidad: mockear interfaces en tests
   - Claridad: contratos explícitos entre componentes

5. **No se usa contenedor DI pesado**:
   - Inyección manual es suficiente para el tamaño del proyecto
   - Evita complejidad adicional
   - TypeScript proporciona type safety

6. **Patrón Singleton para Servicios**:
   - Servicios exportados como instancias únicas: `export const authService = new AuthService()`
   - Facilita importación y uso en múltiples módulos
   - No requiere instanciación manual en cada uso

**Suposiciones:**
- El tamaño del proyecto no requiere contenedor DI complejo
- Las interfaces proporcionan suficiente desacoplamiento
- TypeScript type safety es suficiente para validación

**Restricciones:**
- Necesidad de mantener simplicidad
- Presupuesto limitado (evitar librerías adicionales si no son necesarias)

**Requisitos:**
- Desacoplamiento entre capas
- Testabilidad mediante mocking
- Flexibilidad para cambiar implementaciones

## Estado

**Aceptado**

## Consecuencias

### Positivas

**Testabilidad:**
- Fácil crear mocks de interfaces para unit tests
- Tests más rápidos (no requieren implementaciones reales)
- Mejor cobertura de tests

**Flexibilidad:**
- Fácil cambiar implementaciones sin afectar consumidores
- Ejemplo: cambiar RabbitMQ por Kafka solo requiere nueva implementación de `QueueProvider`
- Facilita evolución del sistema

**Mantenibilidad:**
- Código más claro (contratos explícitos)
- Separación de responsabilidades
- Facilita comprensión del sistema

**Desacoplamiento:**
- Componentes no dependen de implementaciones concretas
- Reduce acoplamiento entre módulos
- Facilita desarrollo paralelo

**Type Safety:**
- TypeScript valida que implementaciones cumplan interfaces
- Errores detectados en compile-time
- Mejor IDE support (autocomplete, refactoring)

### Negativas

**Complejidad:**
- Más archivos (interfaces + implementaciones)
- Curva de aprendizaje para desarrolladores nuevos
- Necesidad de mantener interfaces actualizadas

**Overhead:**
- Más código para mantener
- Posible over-engineering si no se necesita flexibilidad
- Tiempo adicional en diseño inicial

**Abstracción:**
- Puede ocultar detalles de implementación importantes
- Debugging puede ser más difícil (múltiples capas)
- Necesidad de documentar interfaces claramente

**Performance:**
- Overhead mínimo de indirección (insignificante en Node.js)
- No afecta performance en práctica

## Riesgos

- **Falta de contenedor DI**: Sin contenedor, la gestión de dependencias es manual. Puede volverse complejo si el proyecto crece significativamente. Mitigado con tamaño actual del proyecto y simplicidad de arquitectura
- **Singletons globales**: Servicios exportados como singletons pueden dificultar testing. Mitigado con interfaces que permiten mocking. Considerar factory functions si se necesita más flexibilidad
- **Acoplamiento implícito**: Importaciones directas de singletons crean acoplamiento. Mitigado con interfaces en componentes críticos (Pipeline, Queue)
- **Testing de integración**: Singletons compartidos entre tests pueden causar efectos secundarios. Requiere cuidado en limpieza de estado entre tests
- **Escalabilidad**: Patrón actual puede no escalar bien con muchos servicios. Considerar DI container (InversifyJS, TSyringe) si proyecto crece 3x+

## Estado de Implementación

### Implementado
- **Interfaces para abstracciones**:
  - `IValidationStrategy`: Interface para Strategy Pattern en Pipeline
  - `IQueue<T>`: Interface genérica para abstracción de message broker
- **Implementaciones concretas**:
  - `StructureValidationStrategy` y `DynamicRulesStrategy` implementan `IValidationStrategy`
  - `RabbitMQQueueAdapter<T>` implementa `IQueue<T>`
- **Inyección via constructor**:
  - `Pipeline` recibe `strategies: IValidationStrategy[]` y `queueFactory: (name: string) => IQueue<T>`
  - `EventGeneratorService` (LSO Mock) recibe `apiKey: string` en constructor
- **Factory Pattern**:
  - `QueueFactory.getQueueFactory<T>(queueName)` retorna `IQueue<T>`
  - Permite cambiar implementación de queue sin afectar consumidores
- **Singleton Pattern para servicios**:
  - `authService`, `eventConsumer`, `postgresSyncService`, `elasticLogger`, etc.
  - Exportados como `export const service = new Service()`
  - Facilita importación y uso consistente
- **Type Safety**:
  - TypeScript valida que implementaciones cumplan interfaces
  - Errores detectados en compile-time

### Pendiente (Alcance Futuro)
- Contenedor DI (InversifyJS, TSyringe) si proyecto crece significativamente
- Factory functions para servicios en lugar de singletons (mejor testabilidad)
- Scoped dependencies (request-scoped, etc.)
- Lifecycle management automático (startup, shutdown)
- Decorators para inyección automática (@Injectable, @Inject)
