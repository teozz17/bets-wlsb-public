# ADR-007: Uso de JWT

**Fecha:** 2024-11-24  
**Estado:** Aceptado

## Contexto

Después de la autenticación (OAuth o interna), el sistema necesita:
- Identificar al usuario en cada request
- Autorizar acceso a recursos según rol
- Evitar consultas a base de datos en cada request
- Mantener sesión sin estado (stateless) para escalabilidad
- Validar que el token no haya sido alterado

**Aspectos tecnológicos:**
- Necesidad de autenticación stateless para escalabilidad horizontal
- Requerimiento de validación rápida sin consultas a base de datos
- Necesidad de incluir información de rol en el token
- Validación de integridad mediante firma criptográfica

Opciones consideradas:
- JWT (JSON Web Tokens)
- Session-based authentication (cookies + servidor)
- OAuth tokens directamente
- API keys

## Decisión

Adoptamos **JWT (JSON Web Tokens)** para autenticación interna después de la autenticación inicial:

1. **Generación**:
   - Después de autenticación exitosa (Google OAuth o credenciales), se genera JWT
   - Payload contiene: `{ userId, email, roles, iat, exp }`
   - Firma con `JWT_SECRET` usando algoritmo HS256 (por defecto en jsonwebtoken)
   - TTL: 24 horas (`expiresIn: '1d'`)
   - Implementado en `authService.generateInternalJwt()`

2. **Almacenamiento en Cliente**:
   - Frontend almacena JWT en `localStorage`
   - Se envía en header `Authorization: Bearer <token>`

3. **Validación**:
   - Middleware `auth.middleware.ts` valida JWT en cada request
   - Verifica firma, expiración, y extrae `userId` y `role`
   - Rechaza requests con token inválido o expirado

4. **Autorización**:
   - Middleware `requireRoles(['user'])` valida roles específicos
   - Rutas protegidas según rol en `server.ts`
   - Extrae `userId`, `userEmail`, `userRoles` del payload y los agrega al request

5. **Implementación**:
   - `authService.generateInternalJwt()`: Genera JWT con `jwt.sign()`
   - `auth.middleware.ts`: Middleware `authenticateToken()` valida con `jwt.verify()`
   - `requireRoles()`: Factory que crea middleware de autorización por rol
   - Header esperado: `Authorization: Bearer <token>`

## Justificación

JWT fue elegido porque:
- **Stateless**: Permite escalabilidad horizontal sin sticky sessions
- **Performance**: No requiere consultas a base de datos en cada request
- **Estándar**: Ampliamente adoptado y bien documentado
- **Seguridad**: Firma criptográfica previene alteración
- **Flexibilidad**: Puede incluir información adicional (rol, permisos)

**Suposiciones:**
- JWT_SECRET se mantiene seguro y no se compromete
- La expiración de 24 horas es aceptable para el dominio
- Los tokens en localStorage son aceptables (riesgo de XSS mitigado)

**Restricciones:**
- Necesidad de autenticación stateless para escalabilidad
- Presupuesto limitado (requiere solución sin costos adicionales)

**Requisitos:**
- Identificar usuario en cada request
- Autorizar según rol
- Evitar consultas a BD en cada request
- Escalabilidad horizontal

## Riesgos

- **Compromiso de JWT_SECRET**: Si se expone, atacantes pueden generar tokens válidos. Mitigado con almacenamiento seguro en variables de entorno y rotación periódica del secreto
- **Tokens robados (XSS)**: JWT en localStorage vulnerable a XSS. Mitigado con sanitización de inputs y CSP headers. Considerar httpOnly cookies
- **No revocación**: Tokens no se pueden revocar hasta expiración (24h). Considerar implementar blacklist de tokens o refresh tokens con TTL más corto
- **Replay attacks**: Token robado puede usarse hasta expiración. Mitigado con TTL de 24h. Considerar agregar IP validation o device fingerprinting
- **JWT en logs**: Tokens pueden aparecer en logs de servidor. Mitigado con sanitización de logs y no loggear headers Authorization

## Estado de Implementación

### Implementado
- Generación de JWT con `jsonwebtoken` library
- Payload: `{ userId, email, roles }` (roles es array)
- Firma con `JWT_SECRET` usando HS256
- TTL de 24 horas (`expiresIn: '1d'`)
- Middleware `authenticateToken()` valida JWT con `jwt.verify()`
- Middleware `requireRoles()` para autorización basada en roles
- Extracción de `userId`, `userEmail`, `userRoles` en request
- Manejo de errores: 401 para token inválido/expirado, 403 para sin permisos
- Validación de header `Authorization: Bearer <token>`

### Pendiente (Alcance Futuro)
- Refresh tokens para renovación sin re-autenticación
- Blacklist de tokens revocados (Redis)
- httpOnly cookies como alternativa a localStorage
- Rotación automática de JWT_SECRET
- Device fingerprinting para prevenir replay attacks
- Logging sanitizado (no loggear tokens)

## Consecuencias

### Positivas

**Escalabilidad:**
- Stateless: no requiere almacenamiento de sesión en servidor
- Permite escalar horizontalmente sin sticky sessions
- Cada servidor puede validar tokens independientemente

**Performance:**
- No requiere consulta a base de datos en cada request
- Validación rápida (solo verificación de firma)
- Reduce latencia y carga en base de datos

**Seguridad:**
- Token firmado previene alteración
- Expiración automática limita ventana de ataque
- No hay riesgo de CSRF (no usa cookies por defecto)

**Simplicidad:**
- Implementación relativamente simple
- Estándar ampliamente adoptado
- Buen soporte en librerías

**Flexibilidad:**
- Puede incluir información adicional en payload
- Fácil de integrar con múltiples servicios
- Compatible con arquitectura modular y servicios auxiliares

### Negativas

**Seguridad:**
- Tokens en localStorage son vulnerables a XSS
- No se pueden revocar fácilmente (hasta expiración)
- Si se compromete JWT_SECRET, todos los tokens son inválidos

**Tamaño:**
- JWT puede ser más grande que session ID
- Aumenta tamaño de headers HTTP
- Puede afectar en requests muy pequeños

**Debugging:**
- Más difícil debuggear problemas de autenticación
- Tokens no son fácilmente legibles (aunque son decodificables)

**Renovación:**
- Necesidad de implementar refresh tokens para mejor UX
- O requerir re-autenticación cuando expira

**Almacenamiento:**
- localStorage puede ser accedido por scripts maliciosos
- Alternativa: httpOnly cookies (pero más complejo en SPA)