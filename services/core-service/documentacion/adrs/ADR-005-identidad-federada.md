# ADR-005: Uso de Identidad Federada para Autenticación

## Estado

**Aceptado**

## Contexto

El requerimiento REQ1 especifica:
- "Se requiere integrar una solución de autenticación mediante una plataforma externa"
- "Los usuarios actuales prefieren este tipo de soluciones"
- "La empresa WLSB no desea tener registro de las credenciales de los usuarios"

**Aspectos tecnológicos:**
- Necesidad de integrar con proveedor OAuth 2.0 externo
- Requerimiento de mantener autenticación interna para empleados
- Necesidad de generar tokens internos después de autenticación externa
- Validación de tokens OAuth en backend

Además, desde el punto de vista de seguridad:
- No almacenar contraseñas reduce superficie de ataque
- Usuarios no necesitan crear nuevas credenciales
- Reduce fricción en el proceso de registro
- Mejora experiencia de usuario

Sin embargo, también se requiere autenticación para fiscales (REQ6) que debe ser interna, ya que son empleados de la empresa.

## Decisión

Adoptamos un **modelo de autenticación híbrido**:

1. **Identidad Federada para Usuarios (REQ1)**:
   - Usuarios normales se autentican mediante OAuth 2.0 con proveedor externo
   - No se almacenan contraseñas de usuarios
   - Se almacena solo: email, nombre, oauth_provider, oauth_id
   - El proveedor externo valida las credenciales

2. **Autenticación Interna para Fiscales (REQ6)**:
   - Fiscales se autentican con email y contraseña
   - Contraseñas se almacenan hasheadas con bcrypt
   - Solo empleados de WLSB tienen credenciales internas

3. **Gestión de Roles**:
   - Usuarios normales: role = 'user' (solo OAuth)
   - Fiscales: role = 'fiscal' (solo autenticación interna)
   - Admins: role = 'admin' (solo autenticación interna)
   - Constraint en base de datos: usuarios OAuth no pueden tener password_hash

4. **Token JWT Interno**:
   - JWT generado después de autenticación exitosa (OAuth o interna)
   - JWT contiene: `userId`, `email`, `roles` (array con role)
   - JWT firmado con `JWT_SECRET`
   - TTL de 24 horas (`expiresIn: '1d'`)
   - Usado para autenticación en todas las APIs internas

5. **Implementación**:
   - `authService.loginWithGoogle()`: Valida token OAuth, crea/busca usuario, genera JWT
   - `authService.loginFiscal()`: Valida email/password con bcrypt, genera JWT
   - `authService.registerFiscal()`: Crea fiscal con password hasheado (bcrypt, 10 rounds)
   - Endpoints: `/auth/google/login` y `/auth/fiscal/login`

## Justificación

El modelo híbrido fue elegido porque:
- **Cumple REQ1**: Usuarios usan identidad federada (OAuth)
- **Cumple REQ6**: Fiscales tienen autenticación interna segura
- **Seguridad**: No almacenar contraseñas de usuarios reduce riesgo
- **UX**: Login más rápido y sin fricción para usuarios
- **Separación clara**: Usuarios externos vs empleados internos

**Suposiciones:**
- Los usuarios tienen o pueden crear cuenta de Google
- La mayoría de usuarios prefieren OAuth sobre registro tradicional
- Fiscales son empleados confiables que pueden tener credenciales internas

**Restricciones:**
- REQ1: Requiere identidad federada para usuarios
- REQ6: Requiere autenticación interna para fiscales
- WLSB no desea gestionar credenciales de usuarios

**Requisitos:**
- REQ1: Integrar solución de autenticación mediante plataforma externa
- REQ6: Autenticación interna para fiscales
- No almacenar contraseñas de usuarios

## Riesgos

- **Dependencia de Google OAuth**: Si Google OAuth falla, usuarios no pueden autenticarse. Mitigado con mensajes de error claros y posibilidad de agregar múltiples proveedores OAuth en el futuro
- **Compromiso de JWT_SECRET**: Si se expone, atacantes pueden generar tokens válidos. Mitigado con rotación periódica de secreto y almacenamiento seguro en variables de entorno
- **Tokens robados**: JWT con TTL de 24h puede ser usado si es robado. Considerar implementar refresh tokens y revocación de tokens
- **Contraseñas de fiscales débiles**: Mitigado con validación mínima (6 caracteres) y bcrypt con 10 rounds. Considerar políticas más estrictas
- **Falta de 2FA**: Sistema no tiene autenticación de dos factores. Considerar implementar para fiscales

## Consecuencias

### Positivas

**Seguridad:**
- No almacenar contraseñas de usuarios reduce riesgo de exposición
- Proveedor externo maneja seguridad de contraseñas (2FA, recuperación, etc.)
- Separación de responsabilidades (WLSB no gestiona credenciales de usuarios)
- Menor superficie de ataque (no hay base de datos de contraseñas)

**Experiencia de Usuario:**
- Registro/login más rápido (un click)
- Usuarios no necesitan recordar otra contraseña
- Menor fricción en onboarding
- Mayor tasa de conversión

**Mantenimiento:**
- No necesidad de implementar recuperación de contraseñas
- No necesidad de políticas de complejidad de contraseñas
- Menos soporte relacionado con credenciales

**Escalabilidad:**
- Proveedor externo maneja escalabilidad de autenticación
- Menor carga en servidores de WLSB

### Negativas

**Dependencia Externa:**
- Dependencia de disponibilidad del proveedor OAuth
- Si el proveedor falla, usuarios no pueden autenticarse
- Cambios en API del proveedor pueden afectar el sistema

**Control Limitado:**
- Menor control sobre el proceso de autenticación
- Dependencia de políticas de seguridad del proveedor
- Posible costo si se exceden límites del proveedor

**Complejidad:**
- Implementación más compleja (integración OAuth)
- Manejo de múltiples flujos de autenticación (OAuth vs interno)
- Necesidad de validar tokens OAuth y generar JWT interno

**Privacidad:**
- Proveedor OAuth puede tener acceso a información de uso
- Posibles restricciones de privacidad según proveedor

**Migración:**
- Dificultad para migrar usuarios si se cambia de proveedor
- Usuarios pueden tener múltiples cuentas (diferentes proveedores)

## Estado de Implementación

### Implementado
- OAuth 2.0 con Google (`google-auth-library`)
- Validación de token Google con `OAuth2Client`
- Creación automática de usuario y wallet en primer login OAuth
- Autenticación interna para fiscales con bcrypt (10 rounds)
- Modelo User con campos: `oauth_provider`, `oauth_id`, `password_hash`, `role`
- JWT interno con `jsonwebtoken` (TTL: 24h)
- Endpoints: `/auth/google/login` y `/auth/fiscal/login`
- Registro de fiscales con validación de email y contraseña
- Separación clara: usuarios OAuth no tienen `password_hash`

### Pendiente (Alcance Futuro)
- Múltiples proveedores OAuth (Facebook, GitHub, etc.)
- Refresh tokens para renovación de JWT
- Revocación de tokens (blacklist)
- Autenticación de dos factores (2FA) para fiscales
- Políticas de contraseña más estrictas (complejidad, expiración)
- Recuperación de contraseña para fiscales