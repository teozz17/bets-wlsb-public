# WLSB LSO Mock Service

## Descripción

Este es un microservicio de simulación (mock service) diseñado para actuar como un proveedor externo de datos deportivos (referido como "LSO"). Su propósito es alimentar al `core-service` (Sistema Core) con datos de eventos y actualizaciones de dividendos en vivo mediante un sistema de mensajería asíncrona, cumpliendo con los requerimientos

Este servicio **no** es una API pública, sino un "worker" que se ejecuta en segundo plano y publica eventos a través de RabbitMQ.

## Arquitectura

El servicio utiliza un patrón **Productor-Consumidor**:
- **Productor:** Genera eventos y actualizaciones de dividendos
- **Message Broker:** RabbitMQ (exchange `lso_events`)
- **Consumidor:** El `core-service` escucha y procesa los mensajes
- **Cache:** Redis para almacenar y consultar eventos de manera eficiente

## Características

Este servicio implementa tres lógicas de negocio principales que se ejecutan en paralelo:

### 1. Generador de Eventos

* **Generación al Arranque:** Al iniciar el servicio, utiliza **Google Gemini AI** para generar eventos deportivos realistas:
    * La cantidad es configurable vía `EVENTS_TO_GENERATE` (por defecto 25)
    * 50% eventos "en vivo" (que comenzaron en las últimas 0-90 minutos)
    * 50% eventos futuros (programados para los próximos días)
    * **Incluye eventos problemáticos para testing:**
      - 3 eventos de "Liga de Uganda" (para probar filtro de ligas fraudulentas)
      - 2 eventos con dividendos sospechosos (multiplicación > 20 o dividendo > 6)
      - Resto (~20) eventos válidos del Campeonato Uruguayo
* **Publicación a RabbitMQ:** Cada evento se publica en el exchange `lso_events` con routing key `events`
* **Almacenamiento en Redis:** Los eventos se guardan en caché para consultas eficientes
* **Generación Semanal:** Utiliza `node-cron` para programar una tarea que se ejecuta todos los **lunes a las 4:00 AM (zona horaria de Montevideo)**, generando nuevos eventos para la semana

### 2. Ajustes Aleatorios de Dividendos (Pre-partido)

* **Simulación de Operador:** Simula un operador de casa de apuestas que ajusta dividendos antes de que inicien los partidos
* **Frecuencia Aleatoria:** Cada 5-15 minutos (intervalo aleatorio), selecciona 1-3 eventos futuros al azar
* **Actualización con IA:** Utiliza Gemini AI para generar ajustes realistas (±5% a ±15%) basados en "nueva información del mercado"
* **Restricción:** Solo actualiza eventos que **NO** han comenzado. Una vez iniciado el partido, este proceso no puede modificar los dividendos
* **Publicación:** Los cambios se publican con routing key `events`

### 3. Actualizador de Dividendos en Vivo

* **Bucle de 1 Minuto:** Inicia un bucle robusto (`setTimeout` recursivo) que se ejecuta cada 60 segundos
* **Consulta de Eventos en Vivo:** En cada ciclo, consulta Redis mediante `MGET` para obtener todos los eventos y filtra los que están actualmente en juego (comenzaron hace 0-105 minutos)
* **Simulación de Partidos con IA:** Utiliza Gemini AI en modo batch para simular el próximo minuto de **todos** los eventos en vivo simultáneamente, aplicando probabilidades realistas:
    * **30%** de probabilidad de gol local (dividendo local baja ×0.6, otros suben ×1.3)
    * **15%** de probabilidad de gol visitante (dividendo visitante baja ×0.6, otros suben ×1.3)
    * **55%** de probabilidad de no gol (empate baja ×0.9, otros ajustan ×1.05)
* **Actualización Eficiente:** Todos los dividendos actualizados se publican en RabbitMQ con routing key `events` y se actualizan en Redis
* **Restricción:** Solo actualiza eventos que **YA comenzaron**. Eventos futuros son ignorados por este proceso

### 4. Monitoreo

* **Health Check:** Expone una ruta `GET /health` en el puerto `PORT` (def. 3003) que devuelve un JSON `{"status":"healthy", ...}`. Esta ruta es usada por el `HEALTHCHECK` de Docker.

## Requisitos

* Node.js (v20+)
* Docker (para despliegue)
* RabbitMQ (para mensajería)
* Redis (para caché de eventos)
* Google Gemini API Key (para generación de eventos y simulación)

## Configuración (Variables de Entorno)

Este servicio se configura mediante variables de entorno (usualmente en un archivo `.env` o en `docker-compose.yml`).

| Variable | Requerido | Por Defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `AMQP_URL` | **Sí** | (Ninguno) | URL de conexión a RabbitMQ. Formato: `amqp://user:password@host:port` |
| `GEMINI_API_KEY` | **Sí** | (Ninguno) | API Key de Google Gemini para generación de eventos con IA |
| `REDIS_HOST` | No | `localhost` | Host del servidor Redis |
| `REDIS_PORT` | No | `6379` | Puerto del servidor Redis |
| `PORT` | No | `3003` | Puerto interno para el health check HTTP |
| `EVENTS_TO_GENERATE` | No | `25` | Número total de eventos a generar. La mitad serán "en vivo", la otra mitad futuros. Por defecto incluye ~5 eventos problemáticos para testing de filtros |

**Ejemplo de `.env`:**

```ini
# URL de RabbitMQ
AMQP_URL=amqp://user:password@rabbitmq:5672

# API Key de Google Gemini
GEMINI_API_KEY=AIzaSy*********************

# Configuración de Redis
REDIS_HOST=redis
REDIS_PORT=6379

# Puerto interno para health check
PORT=3003

# Número de eventos a generar (por defecto 25)
# La mitad serán "en vivo" y la otra mitad futuros
# Incluye ~5 eventos problemáticos para testing (Uganda, dividendos altos)
EVENTS_TO_GENERATE=25
```

## Flujo de Datos

```
┌─────────────────────────────────────────────────────────────┐
│                    LSO Mock Service                          │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│  ┌──────────────────┐         ┌─────────────────────┐      │
│  │ Event Generator  │────────>│   Gemini AI API     │      │
│  │   (al arranque   │         │  (genera eventos)   │      │
│  │   + lunes 4 AM)  │<────────│                     │      │
│  └────────┬─────────┘         └─────────────────────┘      │
│           │                                                  │
│           │ Publica eventos                                 │
│           ▼                                                  │
│  ┌──────────────────┐         ┌─────────────────────┐      │
│  │  RabbitMQ        │────────>│   Redis Cache       │      │
│  │  Exchange        │         │  (event:*)          │      │
│  │  'lso_events'    │         └─────────────────────┘      │
│  │  routing keys:   │                    ▲                  │
│  │  - events.new    │                    │                  │
│  │  - events.update │                    │                  │
│  └────────┬─────────┘                    │                  │
│           │                              │                  │
│           │                              │ Consulta         │
│  ┌────────▼─────────┐         ┌─────────┴─────────┐       │
│  │ Random Adjuster  │────────>│   Gemini AI API   │       │
│  │ (cada 5-15 min)  │         │ (ajusta cuotas)   │       │
│  │ Solo pre-partido │<────────│                   │       │
│  └──────────────────┘         └───────────────────┘       │
│                                                             │
│  ┌──────────────────┐         ┌─────────────────────┐     │
│  │ Dividend Updater │────────>│   Gemini AI API     │     │
│  │  (cada 1 min)    │         │ (simula partidos)   │     │
│  │ Solo en vivo     │<────────│                     │     │
│  └──────────────────┘         └─────────────────────┘     │
│                                                             │
└─────────────────────────────────────────────────────────────┘
                        │
                        │ Consume mensajes
                        ▼
              ┌─────────────────────┐
              │    Core Service     │
              │  (Consumidor)       │
              └─────────────────────┘
```

## Routing Keys

El servicio utiliza una **única routing key** para simplificar la arquitectura:

| Routing Key | Descripción | Cuándo se publica |
| :--- | :--- | :--- |
| `events` | Eventos nuevos y actualizaciones de dividendos | Generación inicial, ajustes pre-partido, y actualizaciones en vivo |

**¿Por qué una sola routing key?**
- El CORE realiza UPSERT idempotente en todos los casos
- Simplifica la lógica del consumidor
- Evita duplicación de código
- Tolera pérdida de mensajes (el UPSERT maneja eventos nuevos y actualizaciones por igual)

## Separación de Responsabilidades

| Servicio | Opera en | Puede actualizar | No puede actualizar |
| :--- | :--- | :--- | :--- |
| **Event Generator** | Eventos futuros | Dividendos antes del inicio | Eventos ya iniciados |
| **Dividend Updater** | Eventos en vivo | Dividendos durante el partido (0-105 min) | Eventos futuros |

Esta separación garantiza que:
- Los dividendos pre-partido se ajustan como lo haría un operador real
- Los dividendos en vivo se actualizan con la dinámica del partido
- No hay conflictos entre ambos procesos

## Eventos de Testing

El generador incluye eventos problemáticos para validar los filtros del CORE:

| Tipo de problema | Cantidad | Descripción |
| :--- | :--- | :--- |
| Liga fraudulenta | 3 eventos | "Liga de Uganda" - Debe ser filtrado por campeonato |
| Multiplicación alta | 1 evento | Producto de dividendos > 20 |
| Dividendo individual alto | 1 evento | Al menos un dividendo > 6 |
| Eventos válidos | ~20 eventos | "Campeonato Uruguayo" con dividendos normales (1.20-5.50) |

**Resultado esperado en CORE:**
- 25 eventos recibidos
- ~20 eventos habilitados y enviados a Web
- ~5 eventos deshabilitados (guardados en DB pero no enviados a Web)

## Ejecución Local

```bash
# Instalar dependencias
npm install

# Configurar variables de entorno
cp .env.example .env
# Editar .env con tus credenciales

# Ejecutar en desarrollo
npm run dev

# Ejecutar en producción
npm run build
npm start
```

## Ejecución con Docker

```bash
# Construir imagen
docker build -t lso-mock-service .

# Ejecutar con docker-compose
docker-compose up -d
```

## Health Check

```bash
curl http://localhost:3003/health
```

Respuesta esperada:
```json
{
  "status": "healthy",
  "timestamp": "2025-11-15T12:34:56.789Z",
  "services": {
    "rabbitmq": "connected",
    "redis": "connected"
  }
}
```

## Logs

El servicio proporciona logs detallados de todas las operaciones:

```
[EventGenerator] Iniciando generación de eventos de IA...
[EventGenerator] Contactando a Gemini para generar 25 eventos (12 en vivo, 13 futuros, ~5 para filtrar)...
[EventGenerator] IA generó 25 eventos.
[EventGenerator] Evento E0001 (EN VIVO) publicado y cacheado.
[EventGenerator] Evento E0021 (FUTURO) - Liga de Uganda publicado y cacheado.
[EventGenerator] Evento E0023 (FUTURO) - Dividendo alto publicado y cacheado.
[EventGenerator] Generación de eventos completada (12 en vivo, 13 futuros).
[EventGenerator] Iniciando ajustes aleatorios de dividendos...
[DividendUpdater] Iniciando bucle de actualización (cada 1 min)...
[DividendUpdater] 12 eventos en vivo encontrados. Contactando a IA...
[DividendUpdater] IA actualizó 12 eventos en vivo.
[EventGenerator] Ajustando 3 eventos de forma aleatoria...
[EventGenerator] Dividendos del evento E0018 actualizados exitosamente.
```

## Costos de API

Con la cuota gratuita de Google Cloud ($300 USD por 90 días), el sistema puede operar 24/7 por más de un año. Ver documentación de costos para más detalles.

## Notas Importantes

1. **Sin TTL en Redis:** Los eventos se guardan sin expiración automática, ya que el código maneja la lógica de "eventos viejos" naturalmente
2. **Optimización MGET:** Se utiliza `MGET` para obtener múltiples eventos en una sola llamada a Redis
3. **Batch AI:** Todos los eventos en vivo se procesan en una sola llamada a Gemini para eficiencia
4. **Idempotencia:** Los mensajes de RabbitMQ deben procesarse de manera idempotente en el consumidor