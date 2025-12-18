# WLSB - Plataforma de Apuestas Deportivas en Vivo

Plataforma completa de apuestas de fútbol en vivo desarrollada con arquitectura híbrida (monolito modular con servicios auxiliares). El sistema permite a usuarios realizar apuestas en tiempo real sobre eventos deportivos, gestionar sus wallets, y proporciona herramientas administrativas para fiscales.

## 🎯 Características Principales

- **Apuestas en Tiempo Real**: Sistema de apuestas deportivas con actualizaciones de dividendos en vivo
- **Autenticación Federada**: Login con Google OAuth para usuarios, autenticación interna para fiscales
- **Gestión de Wallet**: Depósitos, consulta de saldo y transacciones
- **Panel Fiscal**: Herramientas para gestionar eventos, resultados y reportes de rentabilidad
- **Validación Dinámica**: Criterios de validación configurables en tiempo de ejecución
- **Notificaciones**: Sistema extensible de notificaciones (Slack, Email-ready)
- **Escalabilidad**: Diseñado para soportar picos 10x con alta disponibilidad

## 🏗️ Arquitectura

El sistema sigue una **arquitectura híbrida: monolito modular con servicios auxiliares**:

- **Core Service**: Monolito modular principal (Node.js/Express) que maneja eventos, apuestas, wallets y resultados
- **LSO Mock Service**: Servicio auxiliar que simula proveedor externo de datos deportivos
- **Payment Service**: Servicio mock de pagos (MercadoLibre Payment Service)
- **WLSB Web**: Frontend Angular standalone
- **Nginx Gateway**: API Gateway y reverse proxy

### Stack Tecnológico

**Backend:**
- Node.js + TypeScript
- Express.js
- PM2 (cluster mode, 4 workers)
- Socket.IO (WebSockets)

**Bases de Datos:**
- PostgreSQL (Primary + Replica) - Datos transaccionales
- MongoDB - Eventos y flexibilidad de esquema
- Redis - Cache distribuido (2 instancias)

**Mensajería:**
- RabbitMQ (2 instancias) - Comunicación asíncrona

**Frontend:**
- Angular (standalone)
- Socket.IO Client

**Infraestructura:**
- Docker & Docker Compose
- Nginx (API Gateway)
- Elasticsearch + Kibana (Logging)

**Autenticación:**
- Google OAuth 2.0
- JWT (JSON Web Tokens)

**IA:**
- Google Gemini AI (generación de eventos)

## 📋 Requisitos Previos

- **Node.js** >= 18.x
- **npm** >= 9.x
- **Docker** >= 20.x
- **Docker Compose** >= 2.x
- **Git**

## 🚀 Instalación y Ejecución

### Inicio Rápido

Desde la raíz del proyecto, ejecuta:

```bash
./script.sh
```

Este script automáticamente:
1. Instala todas las dependencias (root + servicios)
2. Levanta la infraestructura con Docker Compose
3. Espera a que los servicios estén listos
4. Inicia la aplicación con PM2
5. Muestra los logs en tiempo real

### Inicio Manual

Si prefieres ejecutar paso a paso:

```bash
# 1. Instalar dependencias
npm install

# 2. Levantar infraestructura (Docker)
docker-compose up -d

# 3. Esperar a que los servicios estén listos (~2 minutos)
# Verificar con: docker-compose ps

# 4. Iniciar aplicación con PM2
npm run start

# 5. Ver logs
npm run logs
# o
pm2 logs
```

### Detener Servicios

```bash
# Detener PM2
npm run stop
# o
pm2 stop all

# Detener Docker Compose
docker-compose down
```

## 🌐 Servicios y Puertos

| Servicio | Puerto | Descripción |
|----------|--------|-------------|
| **WLSB Web** (Frontend) | 4200 | Aplicación Angular |
| **Nginx Gateway** | 80 | API Gateway y reverse proxy |
| **Core Service** | 3002 | Servicio principal (PM2 cluster) |
| **LSO Mock Service** | 3003 | Simulador de proveedor externo |
| **Payment Service** | 3006 | Servicio de pagos mock |
| **PostgreSQL Primary** | 5433 | Base de datos principal |
| **PostgreSQL Replica** | 5434 | Base de datos de lectura |
| **MongoDB** | 27017 | Base de datos de eventos |
| **Redis Core** | 6397 | Cache del Core Service |
| **Redis LSO Mock** | 6379 | Cache del LSO Mock Service |
| **RabbitMQ LSO Mock** | 5672 | Message broker externo |
| **RabbitMQ Internal** | 5673 | Message broker interno |
| **RabbitMQ Management** | 15672, 15673 | Consolas de gestión |
| **Elasticsearch** | 9200 | Motor de búsqueda y logging |
| **Kibana** | 5601 | Visualización de logs |

## 📁 Estructura del Proyecto

```
.
├── services/
│   ├── core-service/          # Servicio principal (monolito modular)
│   │   ├── src/
│   │   │   ├── routes/        # Endpoints API
│   │   │   ├── services/      # Lógica de negocio
│   │   │   ├── models/        # Modelos de datos
│   │   │   ├── middleware/    # Middleware de autenticación
│   │   │   ├── pipeline/      # Pipeline de validación
│   │   │   └── config/        # Configuración de BD y servicios
│   │   └── documentacion/
│   │       └── adrs/          # Architecture Decision Records
│   ├── lso-mock/              # Servicio mock de proveedor externo
│   ├── mercadolibre-payment-service/  # Servicio mock de pagos
│   └── wlsb-web/              # Frontend Angular
├── nginx/                     # Configuración de Nginx Gateway
├── docker-compose.yml         # Orquestación de servicios
├── ecosystem.config.js        # Configuración PM2
├── script.sh                  # Script de inicio automático
```

### ADRs Principales

- [ADR-001: Arquitectura General](services/core-service/documentacion/adrs/ADR-001-arquitectura-general.md)
- [ADR-002: Tecnología de Base de Datos](services/core-service/documentacion/adrs/ADR-002-tecnologia-base-datos.md)
- [ADR-003: Tecnología de Cache](services/core-service/documentacion/adrs/ADR-003-tecnologia-cache.md)
- [ADR-004: Tecnología de Mensajería](services/core-service/documentacion/adrs/ADR-004-tecnologia-mensajeria.md)
- [ADR-011: Tipo de Arquitectura del Sistema](services/core-service/documentacion/adrs/ADR-011-arquitectura-tipo-sistema.md)

## 🔧 Comandos Útiles

```bash
# Gestión de PM2
npm run start      # Iniciar aplicación
npm run stop       # Detener aplicación
npm run logs       # Ver logs
npm run monit      # Monitor en tiempo real

# Docker Compose
docker-compose up -d              # Levantar servicios
docker-compose down               # Detener servicios
docker-compose ps                 # Ver estado de servicios
docker-compose logs -f [service]  # Ver logs de un servicio

# Desarrollo
cd services/core-service && npm run dev    # Modo desarrollo Core Service
cd services/wlsb-web && npm start         # Modo desarrollo Frontend
```

## 🔐 Variables de Entorno

Los servicios requieren variables de entorno. Ver archivos `.env.example` en cada servicio o consultar la documentación específica.

Variables principales:
- `JWT_SECRET`: Secreto para firmar tokens JWT
- `MESSAGE_SECRET`: Secreto para validación HMAC de mensajes
- `GOOGLE_CLIENT_ID`: Client ID de Google OAuth
- `GEMINI_API_KEY`: API Key de Google Gemini
- Credenciales de bases de datos y servicios

## 🧪 Testing

```bash
# Load testing (si está configurado)
docker-compose run --rm k6 run /src/services/load-test.js 
```

## 📊 Monitoreo

- **PM2 Dashboard**: `pm2 monit`
- **RabbitMQ Management**: http://localhost:15672 (user/password)
- **Kibana**: http://localhost:5601
- **Logs**: `logs/pm2.log` o `npm run logs`

## 🚦 Flujo Principal

1. **LSO Mock Service** genera eventos deportivos usando Google Gemini AI
2. Publica eventos y actualizaciones de dividendos a **RabbitMQ**
3. **Core Service** consume mensajes y valida mediante **Pipeline de Validación**
4. Eventos válidos se sincronizan a **PostgreSQL** y se notifican vía **Socket.IO**
5. **WLSB Web** muestra eventos y permite realizar apuestas
6. Usuarios gestionan wallets y realizan depósitos mediante **Payment Service**
7. Fiscales gestionan resultados y generan reportes de rentabilidad

## 🔒 Seguridad

- Autenticación JWT para todas las APIs
- Validación HMAC de mensajes entre servicios
- Rate limiting en endpoints críticos
- Helmet.js para headers de seguridad
- Variables de entorno para secretos

## 📈 Escalabilidad

- **PM2 Cluster**: 4 workers para Core Service, 2 para Payment Service
- **Read/Write Splitting**: PostgreSQL Primary + Replica
- **Redis Cache**: Reduce carga en bases de datos
- **RabbitMQ**: Procesamiento asíncrono escalable
- **Nginx Load Balancing**: Preparado para múltiples instancias

## 👥 Equipo

Proyecto desarrollado para el curso de Ingeniería de Software - Universidad ORT Uruguay
- Malvina Jaume - 151281
- Carolina Panizza - 229053
- Mateo Barbachan - 292880
