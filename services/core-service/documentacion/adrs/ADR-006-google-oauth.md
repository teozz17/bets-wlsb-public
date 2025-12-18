# ADR-006: Selección del Proveedor de Identidad Federada: Google OAuth

## Estado

**Aceptado**

## Contexto

Habiendo decidido usar identidad federada (ADR-005), se requiere seleccionar un proveedor OAuth 2.0. Las opciones principales son:
- Google OAuth 2.0
- Facebook Login
- Microsoft Azure AD
- GitHub OAuth
- Auth0 (servicio gestionado)

**Aspectos tecnológicos:**
- Necesidad de integración con API OAuth 2.0 estándar
- Requerimiento de validación de tokens en backend
- Necesidad de librerías oficiales para Node.js y JavaScript
- Soporte para OpenID Connect

Criterios de selección:
- Popularidad y adopción por usuarios
- Facilidad de integración
- Costo (gratuito vs pago)
- Confiabilidad y disponibilidad
- Seguridad y cumplimiento normativo
- Documentación y soporte

## Decisión

Nosotros seleccionamos **Google OAuth 2.0** como proveedor de identidad federada con las siguientes características:

1. **Implementación**:
   - Uso de `google-auth-library` para Node.js en backend
   - Google Sign-In JavaScript API en frontend Angular
   - Flujo: Frontend obtiene ID token → Backend valida token → Backend genera JWT interno

2. **Configuración**:
   - Client ID configurado en Google Cloud Console
   - Orígenes autorizados: localhost:4200 (desarrollo), dominio de producción
   - Scopes: `openid`, `email`, `profile`

3. **Validación**:
   - Backend valida ID token con Google usando `verifyIdToken()`
   - Verificación de audience (Client ID)
   - Extracción de: email, name, sub (Google user ID)

4. **Almacenamiento**:
   - Nosotros almacenamos `oauth_provider = 'google'`
   - `oauth_id = sub` (Google user ID único)
   - `password_hash = NULL` (constraint en BD)

## Justificación

Google OAuth fue elegido porque:
- **Adopción masiva**: Más de 3 mil millones de usuarios activos
- **Gratuito**: Sin costos para uso estándar
- **Madurez**: API probada y estable
- **Documentación**: Excelente documentación y ejemplos
- **Librerías**: Librerías oficiales para Node.js y JavaScript
- **Confiabilidad**: Alta disponibilidad (99.9%+)
- **Seguridad**: Cumple estándares OAuth 2.0 e OpenID Connect

**Suposiciones:**
- La mayoría de usuarios tienen cuenta de Google
- Los usuarios están cómodos usando Google para autenticación
- Google mantendrá disponibilidad y soporte continuo

**Restricciones:**
- Presupuesto limitado (requiere solución gratuita)
- Necesidad de solución con alta adopción de usuarios

**Requisitos:**
- REQ1: Integrar solución de autenticación mediante plataforma externa
- Usuarios prefieren este tipo de soluciones
- WLSB no desea gestionar credenciales de usuarios

## Estado

**Aceptado**

## Consecuencias

### Positivas

**Adopción:**
- Google tiene más de 3 mil millones de usuarios activos
- Alta probabilidad de que usuarios tengan cuenta de Google
- Familiaridad de usuarios con el proceso

**Técnicas:**
- API madura y bien documentada
- Librerías oficiales para múltiples lenguajes
- Integración relativamente simple
- Buen soporte y comunidad

**Costo:**
- Gratuito para uso estándar
- Sin límites estrictos para autenticación básica
- No requiere suscripción

**Confiabilidad:**
- Alta disponibilidad (99.9%+)
- Infraestructura global de Google
- Buen historial de seguridad

**Seguridad:**
- Cumple estándares OAuth 2.0 e OpenID Connect
- Soporte para 2FA nativo
- Buenas prácticas de seguridad implementadas

### Negativas

**Dependencia:**
- Dependencia total de Google para autenticación de usuarios
- Cambios en políticas de Google pueden afectar el sistema
- Posible bloqueo de cuentas de Google afecta acceso de usuarios

**Privacidad:**
- Google tiene acceso a información de uso
- Posibles restricciones según región (GDPR, etc.)
- Usuarios pueden tener preocupaciones de privacidad

**Limitaciones:**
- Usuarios sin cuenta de Google no pueden usar el sistema (a menos que se agreguen más proveedores)
- Posibles restricciones en algunos países/regiones

**Personalización:**
- Menor control sobre UI/UX del proceso de login
- Limitado a opciones proporcionadas por Google

**Migración:**
- Dificultad para cambiar de proveedor en el futuro
- Usuarios asociados a Google OAuth ID específico

## Riesgos

- **Dependencia única de Google**: Si Google OAuth falla, todos los usuarios quedan sin acceso. Mitigado con mensajes de error claros. Considerar agregar proveedores alternativos (Facebook, GitHub)
- **Cambios en políticas de Google**: Google puede cambiar términos de servicio o API. Mitigado con monitoreo de anuncios de Google y uso de librería oficial que se actualiza
- **Bloqueo de cuentas de Google**: Usuarios bloqueados por Google no pueden acceder. Sin mitigación actual. Considerar soporte de múltiples proveedores
- **Privacidad y GDPR**: Google procesa datos de usuarios. Mitigado con política de privacidad clara y consentimiento explícito
- **Usuarios sin cuenta Google**: Barrera de entrada para usuarios sin Google. Considerar proveedores adicionales o autenticación tradicional opcional

## Estado de Implementación

### Implementado
- Google OAuth 2.0 con `google-auth-library` v9+
- Validación de ID token en backend con `OAuth2Client.verifyIdToken()`
- Configuración con `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET`
- Extracción de datos: `email`, `name`, `sub` (Google user ID)
- Almacenamiento: `oauth_provider='google'`, `oauth_id=sub`
- Endpoint: `/auth/google/login`
- Creación automática de usuario y wallet en primer login
- Scopes: `openid`, `email`, `profile`

### Pendiente (Alcance Futuro)
- Proveedores OAuth adicionales (Facebook, GitHub, Microsoft)
- Selección de proveedor en frontend
- Vinculación de múltiples proveedores a una cuenta
- Migración de usuarios entre proveedores
- Autenticación tradicional opcional para usuarios sin Google
