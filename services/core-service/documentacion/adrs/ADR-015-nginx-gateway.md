# ADR-015: Nginx como API Gateway (Gatekeeper)

**Fecha:** 2024-11-24  
**Estado:** Aceptado

## Contexto

El sistema tiene múltiples componentes backend:
- **Core Service** (puerto 3002, PM2 4 workers) - Monolito modular principal
- **Payment Service** (puerto 3006, PM2 2 workers) - Servicio auxiliar independiente
- **LSO Mock Service** (puerto 3003) - Worker, no expone API pública (solo `/health`)
- Frontend necesita un punto único de entrada para evitar problemas de CORS y simplificar configuración

**Aspectos tecnológicos:**
- Necesidad de punto único de entrada para múltiples servicios backend
- Requerimiento de routing y load balancing
- Soporte para WebSockets (Socket.IO)
- Necesidad de SSL termination y seguridad centralizada

Además, los requerimientos especifican:
- "Todas las comunicaciones entre los distintos Sistemas, así como el acceso a los mismos, se debe realizar de forma segura"
- Soportar picos 10x sin degradación
- Alta disponibilidad

Opciones consideradas:
- Exponer servicios directamente (múltiples puertos, CORS complejo)
- API Gateway dedicado (Kong, AWS API Gateway)
- Nginx como reverse proxy (simple, eficiente, open-source)

## Decisión

Nosotros adoptamos **Nginx como API Gateway** (llamado "Gatekeeper") con las siguientes características:

1. **Funcionalidades**:
   - **Reverse Proxy**: Enruta requests a servicios backend apropiados
   - **Load Balancing**: Distribuye carga entre instancias (preparado para escalado)
   - **SSL Termination**: Punto único para certificados SSL (futuro)
   - **Rate Limiting**: Protección contra abuso (configurable)

2. **Routing (Nginx Gatekeeper - Puerto 80)**:
   - `/api/*` → Core Service (puerto 3002, upstream: `core_backend`)
   - `/api/payments/*` → Payment Service (puerto 3006, upstream: `payment_service`)
   - `/socket.io/*` → Core Service (puerto 3002, WebSocket proxy con upgrade headers)
   - `/` → Health check endpoint (retorna JSON status)

3. **Upstreams Configurados**:
   - `core_backend`: `host.docker.internal:3002` (Apunta a servicio PM2 en host)
   - `payment_service`: `host.docker.internal:3006` (Apunta a servicio PM2 en host)


3. **Configuración WebSocket**:
   - Proxy HTTP upgrade para Socket.IO
   - Headers especiales: `Upgrade`, `Connection`
   - Timeouts extendidos para conexiones persistentes
   - Buffering deshabilitado para baja latencia

4. **Seguridad**:
   - Punto único de entrada (reduce superficie de ataque)
   - Headers de seguridad configurados
   - Validación de requests antes de llegar a servicios

5. **Performance**:
   - Nosotros configuramos caché de respuestas estáticas (si aplica)
   - Compresión gzip
   - Connection pooling

## Justificación

Nginx fue elegido porque:
- **Simplicidad**: Configuración relativamente simple comparado con gateways complejos
- **Performance**: Muy eficiente (event-driven, bajo consumo de recursos)
- **Open-source**: Sin costos de licencia
- **Madurez**: Tecnología probada y ampliamente usada
- **Funcionalidades**: Soporta reverse proxy, load balancing, SSL termination, WebSockets
- **Cumple requerimientos**: Facilita comunicación segura y punto único de entrada

**Suposiciones:**
- Nginx puede manejar el volumen de requests esperado
- La configuración de routing no será excesivamente compleja
- SSL termination se implementará en el futuro

**Restricciones:**
- Requerimiento de comunicación segura entre sistemas
- Presupuesto limitado (requiere solución open-source)
- Necesidad de soportar picos 10x

**Requisitos:**
- Punto único de entrada para múltiples servicios
- Comunicación segura entre sistemas
- Soporte para WebSockets (Socket.IO)
- Soportar picos 10x sin degradación

## Estado

**Aceptado**

## Consecuencias

### Positivas

**Seguridad:**
- Punto único de entrada facilita implementar seguridad centralizada
- Puede agregar WAF (Web Application Firewall) en un solo lugar
- Facilita logging y monitoreo de requests
- Oculta puertos internos de servicios

**Disponibilidad:**
- Puede implementar health checks y circuit breakers
- Redirección automática si un servicio falla
- Load balancing mejora disponibilidad

**Escalabilidad:**
- Facilita agregar más instancias de servicios
- Load balancing distribuye carga
- Puede manejar alto volumen de requests

**Performance:**
- Nginx es muy eficiente (event-driven, bajo consumo de memoria)
- Puede cachear respuestas
- Compresión reduce ancho de banda
- Mejor que exponer servicios directamente

**Simplicidad para Frontend:**
- Un solo origen (evita problemas de CORS)
- URLs más limpias (`/api/*` vs `http://localhost:3002/api/*`)
- Facilita cambio de servicios backend sin afectar frontend

**Operaciones:**
- Configuración centralizada
- Fácil agregar nuevos servicios
- Monitoreo centralizado

### Negativas

**Complejidad:**
- Componente adicional a mantener
- Configuración de routing puede volverse compleja
- Necesidad de entender Nginx

**Single Point of Failure:**
- Si Nginx falla, todo el sistema es inaccesible
- Necesidad de alta disponibilidad para Nginx (clustering)

**Latencia:**
- Hop adicional introduce latencia mínima
- Aunque Nginx es muy rápido, agrega ~1-2ms

**Debugging:**
- Requests pasan por capa adicional
- Necesidad de logs en Nginx y servicios
- Más difícil rastrear problemas

**Configuración:**
- Necesidad de mantener configuración de Nginx
- Cambios requieren reinicio o reload
- Posibles errores de configuración

- Consume recursos adicionales (aunque mínimo)
- Necesita monitoreo

## Riesgos

- **Single Point of Failure**: Si Nginx cae, todo el acceso externo se pierde. Mitigado por reinicio automático de Docker.
- **Cuello de Botella**: Si no se configura bien el número de workers/conexiones, puede saturarse.
- **Seguridad**: Rate limiting está configurado pero **deshabilitado** (comentado), lo que expone a ataques DDoS.
- **Dependencia de Host**: Uso de `host.docker.internal` acopla el contenedor a la red del host, dificultando despliegue en orquestadores puros (K8s) sin ajustes.

## Estado de Implementación

### Implementado
- **Contenedor Nginx**: Servicio `gatekeeper` en `docker-compose.yml` (puerto 80).
- **Routing**:
  - `/api` -> `core_backend` (host:3002)
  - `/api/payments` -> `payment_service` (host:3006)
  - `/socket.io` -> `core_backend` (WebSocket upgrade habilitado)
- **Upstreams**: Configurados apuntando a `host.docker.internal` para alcanzar servicios PM2.

### Pendiente (Alcance Futuro)
- **Rate Limiting**: Descomentar configuración en `nginx.conf` para activar protección DDoS.
- **SSL Termination**: Configurar certificados HTTPS (actualmente solo HTTP en puerto 80).
- **Caching**: Habilitar caché para respuestas estáticas o idempotentes.
- **WAF**: Implementar reglas de firewall de aplicación (ModSecurity o similar).

