# ADR-017: Validación de Integridad de Mensajes (HMAC)

**Fecha:** 2024-11-24  
**Estado:** Aceptado

## Contexto

Los requerimientos adicionales especifican:
- "Se debe validar que la información enviada entre los sistemas no haya sido adulterada en el canal de envío"
- "Todas las comunicaciones entre los distintos Sistemas, así como el acceso a los mismos, se debe realizar de forma segura"

**Aspectos tecnológicos:**
- Necesidad de validación de integridad en mensajería asíncrona
- Requerimiento de autenticación del origen del mensaje
- Validación eficiente sin overhead significativo
- Manejo de secretos compartidos

El sistema tiene comunicación asíncrona vía RabbitMQ entre:
- LSO Mock Service → Core Service (eventos y dividendos)

Necesitamos garantizar:
- Autenticidad: El mensaje viene del emisor correcto
- Integridad: El mensaje no fue modificado en tránsito
- No repudio: El emisor no puede negar haber enviado el mensaje

Opciones consideradas:
- Firma digital con certificados (complejo, overhead)
- HMAC (Hash-based Message Authentication Code) - simple, eficiente
- JWT firmado (similar a HMAC pero con estructura)
- Encriptación simétrica (más overhead, no necesario si ya hay TLS)

## Decisión

Nosotros implementamos **validación de integridad mediante HMAC** con las siguientes características:

1. **Implementación**:
   - **Emisor (LSO Mock)**: Calcula HMAC-SHA256 del mensaje usando `MESSAGE_SECRET`
   - **Receptor (Core Service)**: Valida HMAC antes de procesar mensaje
   - Secreto compartido: `MESSAGE_SECRET` (variable de entorno)

2. **Proceso**:
   - Mensaje serializado a JSON
   - Se calcula HMAC del JSON string
   - HMAC se incluye en header del mensaje RabbitMQ
   - Receptor recalcula HMAC y compara

3. **Validación en EventConsumer**:
   - Antes de procesar mensaje, valida HMAC
   - Si HMAC no coincide, rechaza mensaje y lo envía a DLQ
   - Logging de intentos de mensajes inválidos

4. **Seguridad**:
   - `MESSAGE_SECRET` almacenado en variables de entorno
   - No se expone en código o logs
   - Diferente para cada ambiente (dev, prod)

5. **Manejo de Errores**:
   - Nosotros rechazamos mensajes inválidos (nack)
   - *Nota: DLQ no está configurada explícitamente en código, por lo que mensajes se descartan.*


## Justificación

HMAC fue elegido porque:
- **Cumple requerimientos**: Valida que información no haya sido adulterada
- **Simplicidad**: Implementación simple comparado con certificados digitales
- **Performance**: Bajo overhead computacional (cálculo rápido)
- **Eficiencia**: No requiere infraestructura adicional (PKI, certificados)
- **Estándar**: Algoritmo ampliamente usado y probado
- **Seguridad**: Proporciona autenticidad, integridad y no repudio

**Alternativas rechazadas:**

1. **Firma digital con certificados**: Rechazado por:
   - Mayor complejidad operacional (gestión de certificados, PKI)
   - Overhead adicional (generación y validación de firmas)
   - Requiere infraestructura adicional
   - Overkill para comunicación interna entre servicios

2. **JWT firmado**: Rechazado por:
   - Estructura adicional no necesaria para este caso
   - Similar a HMAC pero con overhead de estructura JSON
   - HMAC directo es más simple y eficiente

3. **Encriptación simétrica**: Rechazado por:
   - Mayor overhead computacional
   - No necesario si ya hay TLS en RabbitMQ
   - Encriptación no garantiza autenticidad por sí sola
   - HMAC es más eficiente para validación de integridad

4. **Sin validación**: Rechazado por:
   - No cumple con requerimiento explícito de validación
   - Vulnerable a manipulación de mensajes
   - No garantiza autenticidad del origen

**Suposiciones:**
- MESSAGE_SECRET se mantiene seguro y no se compromete
- TLS en RabbitMQ proporciona encriptación en tránsito
- La validación HMAC es suficiente para el nivel de seguridad requerido

**Restricciones:**
- Requerimiento explícito de validar que información no haya sido adulterada
- Necesidad de mantener simplicidad operacional
- Presupuesto limitado (requiere solución sin infraestructura adicional)

**Requisitos:**
- Validar que información no haya sido adulterada en canal de envío
- Comunicación segura entre sistemas
- Autenticidad, integridad y no repudio

## Estado

**Aceptado**

## Consecuencias

### Positivas

**Seguridad:**
- Garantiza que mensajes no fueron alterados
- Previene inyección de mensajes maliciosos
- Autentica origen del mensaje
- Cumple con requerimiento de validación de integridad

**Detección:**
- Detecta intentos de manipulación
- Permite identificar problemas de comunicación
- Facilita debugging de problemas de integración

**Simplicidad:**
- HMAC es simple de implementar
- Bajo overhead computacional
- No requiere infraestructura adicional (certificados, PKI)

**Performance:**
- Cálculo de HMAC es muy rápido
- No agrega latencia significativa
- Eficiente en CPU

**Cumplimiento:**
- Cumple con requerimiento explícito de la consigna
- Demuestra atención a seguridad
- Facilita auditorías

### Negativas

**Gestión de Secretos:**
- Necesidad de gestionar `MESSAGE_SECRET` de forma segura
- Rotación de secretos requiere coordinación
- Si se compromete, todos los mensajes son vulnerables

**Complejidad:**
- Lógica adicional en emisor y receptor
- Manejo de errores de validación
- Testing más complejo

**Overhead:**
- Cálculo de HMAC en cada mensaje (aunque mínimo)
- Tamaño ligeramente mayor de mensajes (header adicional)

**Operaciones:**
- Necesidad de monitorear mensajes rechazados
- Manejo de DLQ con mensajes inválidos
- Rotación periódica de secretos

- Necesidad de logs detallados
- Validación puede ocultar problemas de formato

## Riesgos

- **Pérdida de Mensajes**: Al no tener DLQ configurada, los mensajes con firma inválida se descartan definitivamente (`nack(false, false)`).
- **Gestión de Secretos**: `MESSAGE_SECRET` en variables de entorno es seguro, pero si se filtra, un atacante puede inyectar eventos falsos.
- **Replay Attacks**: HMAC por sí solo no previene replay attacks si no se incluye un timestamp o nonce validado (el código incluye timestamp pero no valida antigüedad/unicidad estricta).

## Estado de Implementación

### Implementado
- **Validación HMAC**: Función `verifyMessageSignature` en `EventConsumer.ts`.
- **Algoritmo**: HMAC-SHA256 usando `crypto` nativo de Node.js.
- **Rechazo**: Mensajes inválidos son rechazados con `nack`.
- **Seguridad**: Uso de `crypto.timingSafeEqual` para prevenir timing attacks.

### Pendiente (Alcance Futuro)
- **Dead Letter Queue (DLQ)**: Configurar argumentos de cola en RabbitMQ (`x-dead-letter-exchange`) para preservar mensajes rechazados.
- **Prevención de Replay**: Validar que el timestamp del mensaje esté dentro de una ventana de tiempo aceptable (ej: 5 min).
- **Rotación de Secretos**: Mecanismo para rotar `MESSAGE_SECRET` sin downtime.

