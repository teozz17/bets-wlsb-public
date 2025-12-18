# ADR-011-B: Consideración de Microservicios (No Adoptado)

**Fecha:** 2024-11-24  
**Estado:** Rechazado

**Referencia:** Ver ADR-011-arquitectura-tipo-sistema.md para la arquitectura adoptada


## Contexto

El sistema WLSB requiere:
- Alta disponibilidad (no perder información si un sistema falla)
- Escalabilidad para soportar picos 10x
- Actualizaciones en tiempo real (crucial para el negocio)
- Separación de responsabilidades claras
- Despliegue independiente de componentes
- Resiliencia ante fallos

La consigna especifica que "se debe verificar que los sistemas que forman parte de esta solución estén siempre disponibles y, en caso de que no lo estén, no perder la información que se está enviando de un extremo al otro."

## Decisión

**NO se adopta una arquitectura de microservicios pura**. En su lugar, se adopta una **arquitectura híbrida: monolito modular con servicios auxiliares** (ver ADR-011-arquitectura-tipo-sistema.md).

**Razones para NO usar microservicios puros:**
- El Core Service maneja dominios relacionados que comparten datos y transacciones
- Separar en microservicios puros introduciría complejidad innecesaria (transacciones distribuidas, eventual consistency)
- Los dominios (eventos, apuestas, wallets) están fuertemente acoplados y se benefician de transacciones ACID
- Facilita desarrollo y testing (menos servicios que coordinar)
- Permite evolución gradual hacia microservicios si es necesario en el futuro

**Arquitectura adoptada (ver ADR-011-arquitectura-tipo-sistema.md):**

En lugar de microservicios puros, se adoptó una **arquitectura híbrida: monolito modular con servicios auxiliares**:

1. **Core Service (Monolito Modular)**:
   - Contiene múltiples bounded contexts en un solo servicio
   - Módulos: auth, eventos, apuestas, wallets, resultados, criterios, reportes
   - Transacciones ACID compartidas
   - Escalado horizontal con PM2 cluster

2. **Servicios Auxiliares**:
   - **LSO Mock Service**: Worker/background service (no expone API pública)
   - **Payment Service**: Servicio independiente simple (facilita reemplazo futuro)

3. **Frontend Separado**:
   - WLSB Web (Angular standalone)

Esta arquitectura evita la complejidad de microservicios puros mientras mantiene separación de responsabilidades donde tiene sentido.

## Consecuencias

### Razones del Rechazo

**Complejidad innecesaria:**
- Transacciones distribuidas serían complejas (apuestas requieren ACID)
- Eventual consistency introduciría problemas de sincronización
- Mayor complejidad operacional sin beneficios claros

**Acoplamiento de dominios:**
- Eventos, apuestas y wallets están fuertemente acoplados
- Comparten datos y requieren transacciones atómicas
- Separarlos en microservicios complicaría las operaciones

**Overhead de comunicación:**
- Comunicación entre servicios añade latencia
- Necesidad de manejar timeouts y reintentos
- Más puntos de fallo en la comunicación

**Desarrollo y testing:**
- Más difícil desarrollar y testear (múltiples servicios)
- Debugging más complejo (logs distribuidos)
- Necesidad de coordinar despliegues

**Arquitectura adoptada es más apropiada:**
- Monolito modular mantiene simplicidad
- Servicios auxiliares solo donde tiene sentido (LSO Mock, Payment)
- Mejor balance entre simplicidad y separación de responsabilidades

