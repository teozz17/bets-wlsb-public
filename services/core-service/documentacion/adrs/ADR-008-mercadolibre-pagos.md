# ADR-008: Uso de MercadoLibre Pagos

**Fecha:** 2024-11-24  
**Estado:** Aceptado (Mock Implementation)

## Contexto

El requerimiento REQ2 especifica:
- "Se deberá investigar y seleccionar una plataforma de pago que cumpla con las normativas básicas de pagos con tarjeta de crédito"
- "O en caso que se quiera desarrollar esta integración en una etapa posterior del proyecto, se puede desarrollar una plataforma que simule este comportamiento/normativas"

**Aspectos tecnológicos:**
- Necesidad de simular procesamiento de pagos con tarjeta de crédito
- Requerimiento de validación de datos de tarjeta según estándares
- Integración con Core Service vía HTTP
- Separación de responsabilidades (servicio auxiliar)

Opciones consideradas:
- Integración real con procesador de pagos (Stripe, PayPal, Mercado Pago)
- Servicio mock que simula procesamiento de pagos
- Desarrollo interno completo

Criterios:
- Cumplimiento con normativas (PCI DSS)
- Facilidad de integración
- Costo
- Tiempo de desarrollo
- Flexibilidad para testing

## Decisión

Desarrollar un **servicio mock de pagos** llamado "MercadoLibre Payment Service" que:

1. **Simula Procesamiento de Pagos**:
   - Valida formato de tarjeta (16 dígitos)
   - Valida CVV (3 dígitos)
   - Valida fecha de vencimiento (MM/AA)
   - Simula autorización/denegación basado en reglas simples

2. **Normativas Simuladas**:
   - Validación de datos de tarjeta según estándares
   - Simulación de tiempos de procesamiento
   - Manejo de errores (tarjeta rechazada, fondos insuficientes, etc.)

3. **Arquitectura**:
   - Servicio auxiliar independiente (Node.js/Express, puerto 3006)
   - Expone endpoints:
     - `POST /deposit`: Recibe `{ amount, cardDetails }`, retorna `{ success, transactionId, message }`
     - `POST /refund`: Recibe `{ id }`, retorna `{ success, message }`
   - Core Service llama vía HTTP con `PAYMENT_SERVICE_URL`
   - Separado del Core Service para facilitar reemplazo futuro
   - Configurado en PM2 con 2 instancias (cluster mode)

4. **Integración Futura**:
   - Diseñado para facilitar reemplazo con servicio real
   - Interfaz clara permite intercambiar implementación
   - Core Service no conoce detalles de implementación

5. **Implementación**:
   - Nosotros elegimos "MercadoLibre" como referencia a plataforma conocida en región
   - Validación de tarjeta: 16 dígitos numéricos
   - Validación CVV: 3 dígitos
   - Validación fecha: formato MM/AA, no vencida
   - Validación monto: 0 < amount <= 100,000
   - Simulación de fallo aleatorio: 20% de rechazos
   - Delay de procesamiento: 1 segundo
   - Generación de transactionId: `TXN{UUID}`

## Justificación

El servicio mock fue elegido porque:
- **Cumple REQ2**: Permite desarrollar integración en etapa posterior
- **Rapidez**: Implementación rápida sin integración externa
- **Flexibilidad**: Control total para testing y desarrollo
- **Costo**: Sin costos de transacción ni suscripciones
- **Separación**: Servicio auxiliar independiente facilita reemplazo futuro

**Suposiciones:**
- El servicio mock será reemplazado por integración real en producción
- La simulación es suficiente para desarrollo y testing
- Los datos de tarjeta en testing no son reales

**Restricciones:**
- REQ2 permite desarrollo de plataforma que simule comportamiento
- Presupuesto limitado (evitar costos iniciales)
- Tiempo de desarrollo limitado

**Requisitos:**
- REQ2: Investigar y seleccionar plataforma de pago o simular comportamiento
- Cumplir con normativas básicas de pagos con tarjeta
- Flexibilidad para testing

## Estado

**Aceptado**

## Consecuencias

### Positivas

**Desarrollo:**
- Implementación rápida (no requiere integración externa)
- Control total sobre comportamiento para testing
- No requiere aprobación de procesador de pagos
- Facilita testing de escenarios edge cases

**Costo:**
- Sin costos de transacción
- Sin suscripciones a servicios externos
- Sin tarifas de integración

**Flexibilidad:**
- Fácil modificar lógica de validación
- Puede simular cualquier escenario (éxito, fallo, demoras)
- No depende de disponibilidad de servicio externo

**Seguridad:**
- No maneja datos reales de tarjetas (menor riesgo)
- No requiere certificación PCI DSS para desarrollo
- Permite testing sin exponer datos sensibles

**Arquitectura:**
- Mantiene separación de responsabilidades
- Facilita reemplazo futuro con servicio real
- Permite escalar independientemente

### Negativas

**Funcionalidad:**
- No procesa pagos reales (limitación para producción)
- No cumple con normativas reales de procesamiento
- Requiere desarrollo adicional para producción

**Seguridad:**
- No implementa todas las medidas de seguridad reales
- No valida contra sistemas antifraude reales
- Puede crear falsa sensación de seguridad

**Testing:**
- Testing no refleja comportamiento real de procesadores
- Posibles diferencias con servicio real al migrar
- Necesidad de re-testing completo al cambiar

**Normativas:**
- No cumple con PCI DSS real (solo simula)
- Puede requerir cambios significativos para producción
- Posible necesidad de auditoría al migrar

**Mantenimiento:**
- Requiere mantener código de simulación
- Posible confusión entre mock y servicio real
- Necesidad de documentar claramente que es mock

## Riesgos

- **No procesa pagos reales**: Sistema no puede usarse en producción sin reemplazo. Mitigado con documentación clara y arquitectura que facilita reemplazo
- **Falsa sensación de seguridad**: Validaciones mock no equivalen a PCI DSS. Mitigado con documentación y plan de migración a servicio real
- **Diferencias con servicio real**: Comportamiento mock puede diferir de procesador real. Requiere re-testing completo al migrar
- **Datos de prueba en logs**: TransactionIds y datos de tarjeta pueden aparecer en logs. Mitigado con sanitización de logs
- **Fallo aleatorio 20%**: Puede afectar testing determinístico. Considerar flag para deshabilitar en tests automatizados

## Estado de Implementación

### Implementado
- Servicio Node.js/Express independiente (puerto 3006)
- Endpoint `POST /deposit` con validaciones:
  - Número de tarjeta: 16 dígitos numéricos
  - CVV: 3 dígitos
  - Fecha de vencimiento: formato MM/AA, validación de expiración
  - Nombre del titular: mínimo 2 caracteres
  - Monto: 0 < amount <= 100,000
- Endpoint `POST /refund` para reembolsos
- Simulación de fallo aleatorio (20% de rechazos)
- Delay de procesamiento de 1 segundo
- Generación de transactionId: `TXN{UUID}`
- Integración con Core Service vía `PAYMENT_SERVICE_URL`
- Configuración PM2: 2 instancias en cluster mode
- Manejo de errores: 400 para validación, 402 para rechazo, 500 para error interno

### Pendiente (Producción)
- Integración con procesador de pagos real (Stripe, Mercado Pago, etc.)
- Certificación PCI DSS
- Sistema antifraude
- Tokenización de tarjetas
- 3D Secure / Strong Customer Authentication
- Webhooks para notificaciones asincrónicas
- Reconciliación de transacciones
