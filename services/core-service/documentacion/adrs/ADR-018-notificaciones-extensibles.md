# ADR-018: Notificaciones Extensibles (Strategy Pattern)

**Fecha:** 2024-11-24  
**Estado:** Aceptado

## Contexto

Los requerimientos especifican:
- **REQ10**: Envío de reporte de rentabilidad del evento a Slack
- **REQ11**: Envío de reporte de rentabilidad semanal a Slack
- **Requerimiento adicional**: "Si bien actualmente las notificaciones se enviarán a Slack, es importante destacar que esto puede llegar a cambiar y/o agregarse otro medio de notificación, por ejemplo, Slack + Email"

**Aspectos tecnológicos:**
- Necesidad de extensibilidad para agregar nuevos canales de notificación
- Requerimiento de desacoplamiento entre lógica de negocio y canales de notificación
- Facilidad para testing mediante mocking
- Composición de múltiples canales simultáneamente

**Costos de proyecto:**
- Strategy Pattern no agrega costos adicionales
- Facilita mantenimiento y extensión
- Reduce complejidad futura al agregar canales

El sistema necesita:
- Flexibilidad para agregar nuevos canales de notificación
- No acoplarse a una implementación específica
- Facilitar testing (mockear notificaciones)
- Mantener código limpio y extensible

## Decisión

Nosotros implementamos **Strategy Pattern para notificaciones** con las siguientes características:

1. **Interfaz/Abstracción**:
   - `NotificationService` interface define contrato común
   - Métodos: `sendEventReport()`, `sendWeeklyReport()`

2. **Implementaciones**:
   - `SlackService`: Implementa notificación vía Slack Webhooks
   - Futuro: `EmailService`, `SMSService`, etc.

3. **Composición**:
   - `NotificationOrchestrator` puede usar múltiples servicios
   - Permite enviar a Slack + Email simultáneamente
   - Fácil agregar nuevos canales

4. **Uso en Core Service**:
   - `resultService` usa `slackService` para reportes de eventos
   - `profitabilityRoutes` usa `slackService` para reportes semanales
   - Fácil intercambiar o agregar implementaciones

5. **Configuración**:
   - Nosotros almacenamos URLs y credenciales en variables de entorno
   - Habilitación/deshabilitación por canal
   - Manejo de errores independiente por canal

## Justificación

El Strategy Pattern fue elegido porque:
- **Cumple requerimiento explícito**: Permite cambiar y agregar medios de notificación
- **Extensibilidad**: Fácil agregar nuevos canales sin modificar código existente
- **Desacoplamiento**: Lógica de negocio no depende de implementación específica
- **Testabilidad**: Fácil mockear servicios de notificación en tests
- **Composición**: Permite usar múltiples canales simultáneamente (Slack + Email)
- **Mantenibilidad**: Código más organizado y claro

**Alternativas rechazadas:**

1. **Hardcodeado a Slack**: Rechazado por:
   - No cumple con requerimiento de extensibilidad
   - Requiere modificar código para agregar nuevos canales
   - Mayor acoplamiento
   - Dificulta testing

2. **Factory Pattern sin interfaces**: Rechazado por:
   - Menor claridad de contratos
   - Type safety limitado
   - Más difícil de testear

3. **Event-driven con subscribers**: Rechazado por:
   - Mayor complejidad operacional
   - Overhead adicional de mensajería
   - Overkill para los requerimientos actuales

**Suposiciones:**
- Se agregarán nuevos canales de notificación en el futuro
- La composición de múltiples canales es deseable
- El overhead de abstracción es aceptable

**Restricciones:**
- Requerimiento explícito de extensibilidad para notificaciones
- REQ10 y REQ11 requieren notificaciones a Slack
- Necesidad de mantener código limpio y extensible

**Requisitos:**
- REQ10: Envío de reporte de rentabilidad del evento a Slack
- REQ11: Envío de reporte de rentabilidad semanal a Slack
- Extensibilidad para agregar otros medios de notificación (Email, etc.)

## Estado

**Aceptado**

## Consecuencias

### Positivas

**Flexibilidad:**
- Fácil agregar nuevos canales (Email, SMS, etc.)
- No requiere modificar código existente
- Cumple con requerimiento de extensibilidad

**Mantenibilidad:**
- Código más organizado
- Separación de responsabilidades
- Fácil entender y modificar

**Testabilidad:**
- Fácil mockear servicios de notificación
- Tests no requieren servicios externos reales
- Mejor cobertura de tests

**Escalabilidad:**
- Puede agregar múltiples canales sin afectar performance
- Cada canal puede optimizarse independientemente
- Permite diferentes estrategias por tipo de notificación

**Resiliencia:**
- Si un canal falla, otros pueden continuar
- Manejo de errores independiente
- No hay dependencia crítica de un solo canal

**Cumplimiento:**
- Cumple con requerimiento explícito de extensibilidad
- Demuestra diseño pensado en evolución
- Facilita cumplir con futuros requerimientos

### Negativas

**Complejidad:**
- Más código para mantener
- Necesidad de mantener interfaces actualizadas
- Posible over-engineering si solo se usa Slack

**Overhead:**
- Capa adicional de abstracción
- Llamadas a múltiples servicios pueden ser más lentas
- Mayor consumo de recursos si se usan muchos canales

**Configuración:**
- Más variables de entorno
- Configuración más compleja
- Necesidad de documentar cada canal

**Debugging:**
- Más difícil rastrear problemas (múltiples canales)
- Logs distribuidos
- Necesidad de identificar qué canal falló

- Necesidad de tests de integración para cada canal
- Mocking más complejo

## Riesgos

- **Latencia en Notificaciones**: Si un servicio (ej: Slack) responde lento, puede demorar el proceso si no se maneja asíncronamente. Mitigado con `Promise.allSettled`.
- **Fallo Silencioso**: Si todos los servicios fallan, la notificación se pierde. Mitigado con logs de error.
- **Dependencia Externa**: Slack puede estar caído.

## Estado de Implementación

### Implementado
- **Interfaz**: `INotificationService` definida.
- **Estrategia Slack**: `SlackNotificationService` implementada y funcional.
- **Orquestador**: `NotificationManager` permite agregar múltiples servicios y los ejecuta en paralelo.
- **Configuración**: `notificationConfig.ts` inicializa el manager según variables de entorno.

### Pendiente (Alcance Futuro)
- **Estrategia Email**: Implementar `EmailNotificationService` (ej: SendGrid/SMTP).
- **Retries**: Mecanismo de reintento si un servicio falla temporalmente.
- **Colas de Notificación**: Desacoplar el envío usando una cola (RabbitMQ) para no bloquear el flujo principal (actualmente es `await` en algunos puntos, aunque `Promise.allSettled` ayuda).

