# ADR-009: Selección de Proveedor de LLM: Google Gemini

**Fecha:** 2024-11-24  
**Estado:** Aceptado

## Contexto

El requerimiento REQ12 especifica que la Plataforma LSO Mock debe generar eventos usando "cualquier LLM o herramienta de Inteligencia Artificial". El sistema necesita:
- Generar eventos deportivos realistas (equipos, campeonatos, fechas)
- Simular resultados parciales de partidos
- Calcular dividendos probabilísticamente basados en estado del partido
- Generar datos variados y creíbles

**Aspectos tecnológicos:**
- Necesidad de generar datos estructurados (JSON) de manera confiable
- Requerimiento de entendimiento de contexto deportivo
- Integración con Node.js mediante SDK
- Validación y parsing de respuestas del LLM

Criterios:
- Calidad de generación de datos
- Costo
- Facilidad de integración
- Límites de rate
- Disponibilidad de API

## Decisión

Nosotros seleccionamos **Google Gemini AI (Gemini Pro)** como proveedor de LLM con las siguientes características:

1. **Uso en LSO Mock Service**:
   - Generación de eventos semanales (REQ12)
   - Simulación de resultados parciales para cálculo de dividendos (REQ13)
   - Ajuste de dividendos pre-partido

2. **Implementación**:
   - Uso de Google Generative AI SDK (`@google/generative-ai`)
   - Prompts estructurados para generar JSON con eventos
   - Validación y parsing de respuestas

3. **Prompts Diseñados**:
   - Eventos: Genera equipos reales, campeonatos, fechas/horas
   - Resultados: Simula goles basado en probabilidades
   - Dividendos: Calcula cuotas basadas en estado del partido

4. **Manejo de Errores**:
   - Retry logic para fallos temporales
   - Fallback a datos mock si API falla
   - Logging de errores para debugging

5. **Configuración**:
   - API Key almacenada en variable de entorno `GEMINI_API_KEY`
   - Modelo: `gemini-2.5-flash` (versión actualizada de gemini-pro)
   - Generación de eventos: configurable vía `EVENTS_TO_GENERATE` (default: 50)
   - Ajustes aleatorios: cada 5-15 minutos para eventos futuros
   - Rate limiting: Configurado en nginx.conf (10 req/s con burst=20) pero actualmente deshabilitado (comentado)

6. **Implementación**:
   - `EventGeneratorService` en LSO Mock
   - Método `generateWeeklyEventsFromAI()`: Genera eventos iniciales
   - Método `performRandomAdjustment()`: Ajusta dividendos de eventos futuros
   - Prompts estructurados con reglas específicas para dividendos
   - Validación y limpieza de JSON (elimina ```json markers)
   - Publicación a RabbitMQ y caché en Redis

## Justificación

Google Gemini fue elegido porque:
- **Cumple REQ12**: Permite usar cualquier LLM o herramienta de IA
- **Calidad**: Genera datos realistas y coherentes con buen entendimiento de contexto deportivo
- **Costo**: Tier gratuito generoso y costos razonables
- **Integración**: SDK oficial para Node.js, API simple y bien documentada
- **Disponibilidad**: Alta disponibilidad de infraestructura de Google


**Suposiciones:**
- El volumen de uso no excederá límites del tier gratuito
- La calidad de generación de Gemini es suficiente para el caso de uso
- Google mantendrá disponibilidad y soporte continuo

**Restricciones:**
- REQ12: Usar cualquier LLM o herramienta de IA
- Presupuesto limitado (requiere solución con tier gratuito)
- Necesidad de generar datos estructurados confiables

**Requisitos:**
- REQ12: Generar eventos usando LLM o herramienta de IA
- Generar eventos deportivos realistas
- Simular resultados parciales y calcular dividendos

## Estado

**Aceptado**

## Consecuencias

### Positivas

**Calidad:**
- Gemini genera datos realistas y coherentes
- Buen entendimiento de contexto deportivo
- Genera JSON estructurado de manera confiable

**Costo:**
- Gemini Pro tiene tier gratuito generoso
- Costos razonables para uso moderado
- Mejor relación precio/calidad que GPT-4

**Integración:**
- API simple y bien documentada
- SDK oficial para Node.js
- Respuestas rápidas

**Disponibilidad:**
- Alta disponibilidad de infraestructura de Google
- Buen soporte y documentación
- Actualizaciones frecuentes del modelo

**Flexibilidad:**
- Fácil ajustar prompts para diferentes necesidades
- Puede generar variaciones creativas
- Buen manejo de instrucciones complejas

### Negativas

**Dependencia:**
- Dependencia de disponibilidad de API de Google
- Cambios en API pueden afectar el sistema
- Posibles límites de rate en uso intensivo

**Costo a Escala:**
- Costos pueden aumentar con alto volumen
- Necesidad de monitorear uso
- Posibles límites del tier gratuito

**Calidad Variable:**
- Respuestas pueden variar en calidad
- Necesidad de validar y sanitizar datos generados
- Posibles inconsistencias en datos generados

**Latencia:**
- Llamadas a API introducen latencia
- Depende de velocidad de red
- Puede afectar tiempo de generación de eventos

**Privacidad:**
- Datos enviados a API de Google
- Posibles restricciones de privacidad
- Necesidad de revisar términos de servicio

## Riesgos

- **Dependencia de API de Google**: Si Gemini API falla, LSO Mock no puede generar eventos. Mitigado con retry logic y logging. Considerar fallback a datos mock estáticos
- **Costos variables**: Uso intensivo puede exceder tier gratuito. Mitigado con `EVENTS_TO_GENERATE` configurable y generación semanal (no continua)
- **Calidad inconsistente**: IA puede generar datos inválidos o inconsistentes. Mitigado con validación de JSON y prompts estructurados con reglas específicas
- **Latencia**: Llamadas a API introducen delay en generación de eventos. Aceptable para generación semanal. Delay de 200ms entre eventos para evitar rate limiting
- **Cambios en API**: Google puede cambiar modelo o API. Mitigado con uso de SDK oficial que se actualiza. Modelo actualizado de `gemini-pro` a `gemini-2.5-flash`

## Estado de Implementación

### Implementado
- Integración con Google Gemini usando `@google/generative-ai` SDK
- Modelo: `gemini-2.5-flash` (versión actualizada)
- Generación de eventos semanales con IA:
  - Configurable vía `EVENTS_TO_GENERATE` (default: 50)
  - Distribución: 2/3 eventos en vivo, 1/3 eventos futuros
  - Prompts estructurados con reglas de dividendos
  - Validación: multiplicación < 20, dividendos individuales < 6
  - 5 eventos "sospechosos" para testing de filtros
- Ajuste aleatorio de dividendos:
  - Cada 5-15 minutos (aleatorio)
  - Solo para eventos que aún no comenzaron
  - Ajustes pequeños (±5% a ±15%)
  - Prompts para simular operador de casa de apuestas
- Manejo de respuestas:
  - Limpieza de JSON (elimina ```json markers)
  - Parsing y validación de estructura
  - Logging de errores
- Integración:
  - Publicación a RabbitMQ LSO Mock
  - Caché en Redis con clave `event:{id}:{start_date}`
  - Delay de 200ms entre eventos para evitar rate limiting
- Configuración:
  - `GEMINI_API_KEY` requerida (validación al inicio)
  - `EVENTS_TO_GENERATE` opcional

### Pendiente (Alcance Futuro)
- **Rate limiting en Nginx**: Configurado (10 req/s, burst=20) pero actualmente deshabilitado. Descomentar líneas en nginx.conf para activar
- Fallback a datos mock estáticos si API falla
- Rate limiting específico para llamadas a Gemini API
- Métricas de uso y costo de API
- Caché de prompts frecuentes
- Fine-tuning de modelo para mejor calidad
- Soporte para múltiples proveedores LLM (OpenAI, Claude)
