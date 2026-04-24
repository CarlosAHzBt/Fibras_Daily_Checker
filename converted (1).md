**Especificación detallada para una extensión de Chrome
Análisis diario de FIBRAs mexicanas**

_Documento orientado a ejecución por un agente desarrollador
Versión 2.0 — blueprint operativo para minimizar ambigüedad_

Este documento especifica cómo construir una extensión de Chrome dedicada exclusivamente al análisis diario de FIBRAs mexicanas. Está redactado para entregarse a un agente programador y reducir al mínimo la ambigüedad de producto, arquitectura, contratos API, orquestación de LLM, reglas de decisión, seguimiento automático y mantenimiento.

La solución propuesta separa tres capas: extensión Chrome para experiencia de usuario, backend para datos y cálculos reproducibles, y capa LLM para explicación estructurada. El LLM no calcula cifras base: sólo interpreta métricas ya normalizadas y validadas.

# 1\. Objetivo del producto

Construir una extensión que entregue cada día un análisis actualizado, comparable y accionable sobre FIBRAs mexicanas, incluyendo señales de acumulación, mantenimiento o venta, alertas automáticas y justificación textual legible.

*   ranking diario del universo de FIBRAs;
*   panel lateral persistente dentro de Chrome;
*   seguimiento de watchlist y cartera personal;
*   alertas cuando cambien señales o se crucen bandas;
*   comparativa hoy vs. ayer con explicación exacta del cambio;
*   asignación sugerida de presupuesto por perfil de riesgo.

# 2\. Principios de diseño

*   Cálculo determinista primero, explicación después.
*   JSON estructurado para toda salida del LLM.
*   Degradación elegante si fallan backend o fuentes.
*   Separación estricta entre datos, reglas y explicación.
*   Bandas de valor razonable en lugar de precio objetivo mágico.
*   Historial auditable de cambios de tesis.

# 3\. Alcance funcional

**Bloque**

**MVP**

**V2**

Dashboard diario en side panel

Sí

Sí

Watchlist personalizada

Sí

Sí

Comparador entre FIBRAs

Sí

Sí

Alertas diarias

Sí

Sí

Portafolio personal

Opcional

Sí

Backtesting de reglas

No

Sí

Exportación CSV/PDF

Opcional

Sí

Modo multiusuario

No

Opcional

# 4\. Casos de uso

1.  Ver el ranking diario y el semáforo de compra/espera/venta.
2.  Abrir el detalle de una FIBRA y entender por qué cambió la señal.
3.  Recibir notificación cuando una FIBRA entre a zona de acumulación o venta conservadora.
4.  Registrar posiciones propias para personalizar la recomendación.
5.  Comparar dos a cuatro FIBRAs y ver cuál tiene mejor combinación de descuento, calidad y riesgo.
6.  Pedir una distribución de compra para un presupuesto específico.

# 5\. Requisitos funcionales

**ID**

**Descripción**

RF-01

Autenticación contra backend propio con sesión o token de corta vida.

RF-02

Dashboard diario con precio, métricas, señal, explicación y timestamp.

RF-03

Watchlist configurable por usuario.

RF-04

Actualización automática diaria mediante alarmas de Chrome.

RF-05

Notificaciones cuando cambie la señal o se crucen umbrales.

RF-06

Cache local del último análisis, preferencias y watchlist.

RF-07

Backend con ingesta de precios, reportes, distribuciones y eventos.

RF-08

Cálculo de AFFO/FFO, yield, LTV, descuentos y score.

RF-09

Explicación con LLM usando salida JSON validada.

RF-10

Comparación hoy vs. ayer.

RF-11

Perfiles conservador, balanceado y oportunista.

RF-12

Endpoint para distribución de presupuesto.

RF-13

Reglas especiales para OPAs y eventos corporativos.

# 6\. Requisitos no funcionales

**ID**

**Descripción**

RNF-01

Disponibilidad objetivo del backend >= 99.5% mensual.

RNF-02

Carga del dashboard cacheado < 1 segundo.

RNF-03

Toda respuesta del LLM debe venir en JSON validado por esquema.

RNF-04

Todos los cálculos deben poder reproducirse sin el LLM.

RNF-05

Fallo parcial de una fuente no debe tumbar todo el pipeline.

RNF-06

Logs estructurados, métricas y trazas de jobs.

RNF-07

Pesos, reglas y umbrales configurables.

RNF-08

Migraciones compatibles para storage local y base de datos.

RNF-09

Secretos fuera de la extensión y permisos mínimos.

RNF-10

Respeto a licencias y términos de datos.

# 7\. Arquitectura general

Arquitectura recomendada: cliente-servidor. La extensión maneja interfaz, cache local, tareas programadas y notificaciones. El backend centraliza datos, cálculo, snapshots diarios y orquestación del LLM.

\[Chrome Extension MV3\]
  - side panel
  - service worker
  - storage
  - alarms
  - notifications
  - options page
\[Backend\]
  - auth api
  - fibras api
  - analysis api
  - alerts api
  - portfolio api
\[Data Pipeline\]
  - price ingestion
  - reports ingestion
  - document parser
  - metrics engine
  - valuation engine
  - llm explainer
\[Persistence\]
  - postgres
  - redis opcional
  - object storage
  - search index opcional

# 8\. Arquitectura de la extensión

**Componente**

**Responsabilidad**

**Tecnología sugerida**

manifest.json

Permisos, side panel, worker y páginas

Manifest V3

service-worker.ts

Alarmas, fetch, comparación de snapshots, notificaciones

TypeScript

sidepanel app

Dashboard, detalle, comparador

React/Vite o Preact

options page

Preferencias, watchlist, perfil, horario

React o vanilla TS

storage layer

Cache local y configuración

chrome.storage

messaging

Comunicación panel-worker

chrome.runtime messaging

## 8.1 Permisos exactos sugeridos

{
  "manifest\_version": 3,
  "name": "Fibra Analyst MX",
  "version": "0.1.0",
  "minimum\_chrome\_version": "116",
  "permissions": \["storage", "alarms", "notifications"\],
  "host\_permissions": \["https://api.tudominio.com/\*"\],
  "background": {"service\_worker": "service-worker.js", "type": "module"},
  "action": {"default\_title": "Abrir análisis de FIBRAs"},
  "side\_panel": {"default\_path": "sidepanel.html"},
  "options\_page": "options.html"
}

Evitar permisos amplios de host. Si toda la lógica vive en tu backend, la extensión sólo necesita hablar con tu propia API.

## 8.2 Ciclo de vida

1.  Instalación: crear configuración inicial, hora de resumen, watchlist y alarmas.
2.  Startup del navegador: verificar alarmas y frescura del cache.
3.  Apertura del side panel: render inmediato del cache y refresh asíncrono.
4.  Alarma diaria: descargar análisis del backend, comparar contra snapshot previo, guardar y notificar.
5.  Error remoto: mostrar último análisis y marcarlo como stale.

# 9\. Arquitectura backend

**Servicio**

**Responsabilidad**

**Notas**

Auth Service

Sesiones, tokens, usuarios

JWT corto + refresh seguro

Market Data Service

Precios e histórico

Normalizar por fecha y moneda

Reports Service

PDFs, metadatos, eventos

Guardar archivo bruto y metadatos

Document Extraction

Texto, tablas, entidades

OCR sólo de respaldo

Metrics Service

Métricas por CBFI y scores

Determinista y testeable

Valuation Service

Bandas razonables y señales

Configurable por perfil

LLM Analysis Service

Explicaciones y comparativas

Sólo interpreta inputs calculados

Alerts Service

Detección de cruces y cambios

Idempotencia obligatoria

Portfolio Service

Posiciones y sugerencias personalizadas

Opcional en MVP

Scheduler

Jobs diarios y reintentos

Cron, cola o scheduler serverless

# 10\. Modelo de datos

**Entidad**

**Campos clave**

fibra

id, ticker, nombre, tipo\_activo, estado, fuente\_principal

price\_snapshot

fibra\_id, date, close, open, high, low, volume, source

distribution\_snapshot

fibra\_id, period, distribution\_per\_cbfi, payout\_date, source

financial\_snapshot

fibra\_id, period, affo\_per\_cbfi, ffo\_per\_cbfi, nav\_per\_cbfi, book\_value\_per\_cbfi, occupancy\_total, occupancy\_office, occupancy\_industrial, occupancy\_commercial, ltv, net\_debt\_ebitda, source\_doc\_id

event\_snapshot

fibra\_id, date, event\_type, title, description, severity, source\_doc\_id

analysis\_snapshot

fibra\_id, analysis\_date, profile, fair\_value\_low, fair\_value\_high, action\_zone, score\_total, score\_json, explanation\_json, inputs\_hash

user\_watchlist

user\_id, fibra\_id, enabled

user\_position

user\_id, fibra\_id, buy\_date, quantity, avg\_cost, target\_sell\_low, target\_sell\_high

user\_alert\_rule

user\_id, fibra\_id, rule\_type, threshold\_json, enabled

notification\_log

user\_id, fibra\_id, event\_time, channel, payload\_hash, delivered

## 10.1 Esquema JSON de análisis

{
  "ticker": "DANHOS13",
  "analysis\_date": "2026-04-22",
  "profile": "conservador",
  "market": {"price": 27.70, "currency": "MXN", "price\_change\_1d\_pct": -1.8},
  "fundamentals": {"affo\_per\_cbfi": 2.8487, "distribution\_per\_cbfi": 1.80, "occupancy\_total\_pct": 91.5, "ltv\_pct": 13.5},
  "valuation": {"fair\_value\_low": 31.0, "fair\_value\_high": 34.0, "discount\_to\_fair\_value\_low\_pct": -10.65, "yield\_pct": 6.50, "multiple\_affo": 9.72},
  "signal": {"action": "accumulate", "confidence": 0.82, "reasons": \["multiple bajo frente a histórico interno", "balance defensivo"\], "risks": \["recuperación incompleta en oficinas"\]},
  "compare\_to\_yesterday": {"changed": true, "drivers": \["precio cayó 1.8%", "aumentó margen de seguridad"\]}
}

# 11\. Ingesta de datos

La capa de datos es el activo principal del producto. Diseñar conectores por tipo de dato, con fallback, validación y score de confianza.

**Tipo de dato**

**Fuente recomendada**

**Frecuencia**

**Notas**

Precio diario

Proveedor autorizado o fuente confiable

Diaria

Evitar scraping HTML frágil

Histórico de precios

Proveedor o snapshots propios

Diaria

Base para comparativas y gráficos

Distribuciones

IR de emisora / hechos relevantes

Por evento

Persistir fuente exacta

Reportes trimestrales

IR / BMV / BIVA

Trimestral

Guardar PDF original

Eventos corporativos

Hechos relevantes

Durante el día

Clasificar severidad

Tipo de cambio y tasas

Fuente macro

Diaria

Contexto y sensibilidad de valuación

Recomendación: la extracción documental puebla snapshots normalizados; el análisis diario no debe depender de releer PDFs en tiempo real.

## 11.1 Pipeline documental

1.  Descargar PDF y guardar metadatos.
2.  Extraer texto y tablas.
3.  Detectar periodo, moneda y unidades.
4.  Mapear campos con reglas por emisor.
5.  Asignar confidence score.
6.  Persistir snapshot curado y enlazarlo con documento fuente.

# 12\. Capa de cálculo

Las fórmulas deben vivir en un módulo puro y testeado. Sugerencias:

*   yield corriente = distribución anual por CBFI / precio actual
*   múltiplo AFFO = precio actual / AFFO anual por CBFI
*   descuento a NAV = (precio / NAV) - 1
*   margen de seguridad = (fair\_value\_low / precio) - 1
*   score balance = función de LTV, deuda neta/UAFIDA y vencimientos
*   score operación = ocupación, spreads de renta, mezcla de portafolio y estabilidad contractual
*   score valuación = descuento a banda razonable, descuento a NAV y múltiplos
*   score evento = penalización por OPA, litigio, recorte de guía o deterioro fuerte

## 12.1 Scoring sugerido

score\_total =
  0.35 \* score\_valuation +
  0.25 \* score\_balance +
  0.20 \* score\_operations +
  0.10 \* score\_distribution\_quality +
  0.10 \* score\_event\_risk
80-100 -> Strong Accumulate
65-79  -> Accumulate
50-64  -> Hold / Selective Buy
35-49  -> Wait
<35    -> Reduce / Avoid
Ajustes:
\- OPA activa: capear score\_total salvo modo event-driven
\- Deterioro de dos periodos: máximo Hold
\- price > fair\_value\_high \* 1.10: sugerir trim parcial

## 12.2 Valor razonable

**Método**

**Cuándo pesa más**

**Salida**

Múltiplo AFFO/FFO objetivo

FIBRAs estabilizadas comparables

rango de precio

Descuento a NAV ajustado

Cuando NAV sea útil y haya castigo sectorial

rango de precio

Yield objetivo

En emisoras maduras con enfoque de renta

rango de precio

Reglas cualitativas

Para castigar oficinas débiles o deuda alta

ajuste al rango

# 13\. Capa LLM: rol exacto

El LLM no debe calcular ni adivinar datos de mercado. Debe recibir un paquete de métricas validadas y devolver explicación, resumen y comparativa en JSON estricto.

**Permitido**

**No permitido**

Explicar por qué cambia una señal

Inventar cifras o eventos

Resumir riesgos y catalizadores

Corregir métricas base sin trazabilidad

Comparar FIBRAs con inputs calculados

Responder con formato libre no parseable

Traducir técnica a lenguaje claro

Dar asesoría fiscal o promesas de rendimiento

## 13.1 Input al LLM

{
  "task": "daily\_fibra\_analysis",
  "profile": "conservador",
  "market\_context": {"as\_of\_date": "2026-04-22", "macro\_notes": \["tasas estables"\]},
  "fibra": {"ticker": "FUNO11", "name": "Fibra Uno"},
  "metrics": { ... },
  "scores": { ... },
  "events": \[ ... \],
  "compare\_to\_previous": { ... },
  "policy": {"style": "directo, técnico, en español claro"}
}

## 13.2 Output del LLM

{
  "headline": "FUNO sigue barata por descuento al NAV, pero oficinas siguen siendo el principal castigo.",
  "thesis\_summary": "texto breve",
  "decision": {"action": "accumulate", "rationale": \["descuento relevante", "yield atractivo"\], "risks": \["oficinas", "apalancamiento mayor al de DANHOS"\]},
  "today\_vs\_yesterday": {"changed": true, "what\_changed": \["precio bajó 1.1%", "aumentó margen de seguridad"\]},
  "portfolio\_note": "Si ya tienes posición grande en DANHOS, FUNO puede equilibrar compra nueva.",
  "confidence": 0.79
}

## 13.3 Prompt base

System:
Eres un analista especializado en FIBRAs mexicanas. Sólo puedes usar los datos del JSON de entrada. Nunca inventes cifras. Debes responder exclusivamente con JSON válido.
Developer:
1\. Explica la tesis en español claro.
2\. Prioriza valuación, calidad operativa, balance y eventos especiales.
3\. Si existe OPA u otro evento corporativo, dilo antes que cualquier otra conclusión.
4\. Si cambió la señal frente al análisis previo, explica por qué.
5\. No emitas promesas. Usa lenguaje probabilístico.
User:
<JSON con datos de la FIBRA>

# 14\. Motor de decisiones

1) Validar frescura de datos
2) Detectar eventos de alto impacto
3) Calcular métricas y score
4) Obtener fair\_value\_low y fair\_value\_high
5) Asignar acción base:
   - price < fair\_value\_low \* 0.95 -> Accumulate
   - fair\_value\_low \* 0.95 <= price <= fair\_value\_high -> Hold / Selective Buy
   - price > fair\_value\_high \* 1.10 -> Trim / Sell Partial
6) Ajustar por perfil del usuario
7) Ajustar por concentración de cartera
8) Generar explicación textual

Reglas especiales: OPA activa = event-driven; ausencia de AFFO actualizado = bajar confianza; gran movimiento de precio sin cambio fundamental = marcar “cambio de mercado, no de tesis”.

# 15\. Seguimiento automático diario

**Proceso**

**Dónde corre**

**Frecuencia**

refresh\_user\_cache

Extensión

Al abrir navegador y panel

daily\_analysis\_job

Backend

1 vez al día

market\_close\_refresh

Backend

Al cierre o minutos después

document\_watch\_job

Backend

Cada 15 a 60 min hábil

alert\_evaluator

Backend

Después de cada snapshot nuevo

stale\_cache\_cleanup

Extensión o backend

Diaria

chrome.runtime.onInstalled -> create default alarms
chrome.runtime.onStartup -> ensure alarms exist
chrome.alarms.onAlarm -> fetch /analysis/daily -> compare local snapshot -> save storage -> notify if signal changed

# 16\. Notificaciones

**Evento**

**Prioridad**

**Ejemplo**

Cambio de señal

Alta

DANHOS pasó de Mantener a Acumular por mayor margen de seguridad.

Entrada a zona de venta

Alta

FMTY entró a tu rango de venta conservadora.

Nuevo reporte

Media

Se detectó nuevo reporte trimestral de FUNO.

Cambio material en deuda u ocupación

Alta

Se detectó deterioro operativo y cambió la señal.

Sin cambios relevantes

Baja

Resumen diario disponible sin cambios de tesis.

Deduplicar notificaciones por hash de payload y añadir ventanas de silencio configurables.

# 17\. UI

1.  Dashboard: ranking, semáforos, filtros y resumen.
2.  Detalle: precio, métricas, banda razonable, explicación, cambio vs. ayer.
3.  Comparador: 2 a 4 FIBRAs.
4.  Configuración: perfil, horarios, alertas, watchlist.
5.  Portafolio opcional: posiciones, costo promedio, zonas personalizadas.

La UI debe etiquetar con claridad si un dato es “último cierre”, “intradiario”, “último reporte disponible” o “estimación interna”.

# 18\. APIs sugeridas

**Método**

**Ruta**

**Descripción**

POST

/api/v1/auth/login

Autenticación

GET

/api/v1/fibras

Catálogo de FIBRAs

GET

/api/v1/analysis/daily

Análisis diario consolidado

GET

/api/v1/analysis/fibra/{ticker}

Detalle por ticker

GET

/api/v1/analysis/compare?t=FUNO11,DANHOS13

Comparativa

POST

/api/v1/analysis/allocation

Distribución sugerida por presupuesto

GET

/api/v1/alerts

Alertas activas

POST

/api/v1/user/watchlist

Guardar watchlist

POST

/api/v1/user/positions

Guardar posiciones

GET

/api/v1/history/{ticker}

Historial de snapshots

POST /api/v1/analysis/allocation
{
  "budget\_mxn": 10000,
  "profile": "conservador",
  "existing\_positions": \[{"ticker": "DANHOS13", "quantity": 100, "avg\_cost": 25.17}\],
  "allowed\_tickers": \["FUNO11", "DANHOS13", "FMTY14", "FIBRAPL14"\],
  "max\_positions": 4,
  "allow\_cash\_buffer\_pct": 10
}

# 19\. Seguridad y privacidad

*   No guardar API keys ni secretos del LLM en la extensión.
*   Usar backend propio como único punto de acceso a fuentes y LLM.
*   Minimizar permisos de navegador y host\_permissions.
*   Aplicar rate limiting, logs de acceso y validación exhaustiva de JSON.
*   Separar datos personales de datos analíticos si hay cuentas.

# 20\. Mantenimiento operativo

**Área**

**Qué mantener**

**Frecuencia**

Conectores de datos

Endpoints, licencias, formatos

Continua

Mapeos documentales

Nuevas tablas por emisora

Cada reporte relevante

Pesos y umbrales

Scoring y bandas razonables

Mensual o trimestral

Prompts y esquemas

JSON estructurado y tono

Cuando cambie UX o modelo

Extensión

Compatibilidad con nuevas versiones de Chrome

Continua

Pruebas

Regresión de cálculo, UI y alertas

Cada release

Monitoreo

Errores, latencia, jobs fallidos

Diaria

# 21\. Observabilidad

*   Logs estructurados con correlation\_id.
*   Métricas de jobs, fallos por fuente, análisis generados y alertas enviadas.
*   Dashboard de salud de conectores y frescura de datos.
*   Auditoría de cambios de señal por ticker y fecha.
*   inputs\_hash para rastrear exactamente qué datos usó cada snapshot.

# 22\. Testing

1.  Unit tests de fórmulas, scoring y bandas.
2.  Contract tests de APIs y esquemas JSON.
3.  UI tests del side panel y estados stale/loading/error.
4.  Integration tests del pipeline completo.
5.  Golden tests del LLM con fixtures fijos.

Preparar snapshots congelados por ticker para evitar cambios silenciosos en la recomendación.

# 23\. Roadmap

**Fase**

**Duración estimada**

**Entregables**

Fase 0

1 semana

Esqueleto MV3, side panel, worker, storage y auth fake

Fase 1

2 a 4 semanas

MVP analítico con 4 a 6 FIBRAs, dashboard y alertas básicas

Fase 2

2 a 3 semanas

Ingesta documental y eventos relevantes

Fase 3

1 a 2 semanas

Portafolio personal y recomendaciones personalizadas

Fase 4

1 a 2 semanas

Observabilidad, seguridad y hardening

Fase 5

según alcance

Backtesting, exportación y V2

# 24\. Definition of Done

*   El side panel abre y carga cache en menos de 1 segundo.
*   Existe job diario que genera snapshots por ticker.
*   Cada snapshot tiene precio, métricas, score, banda razonable y explicación JSON válida.
*   Las notificaciones sólo salen si cambia la señal o se cruza una banda.
*   El usuario puede guardar watchlist y posiciones propias.
*   La extensión funciona con cache si backend o LLM fallan.
*   Hay pruebas unitarias y de contrato.
*   La recomendación para FIBRAs de ejemplo se puede reproducir con fixtures.

# 25\. Checklist exacto para el agente

1.  Crear monorepo con /extension y /backend.
2.  Configurar MV3 con side panel, worker, alarms, notifications y options page.
3.  Implementar shell UI.
4.  Montar backend y base de datos.
5.  Construir conectores de precios y reportes.
6.  Persistir financial\_snapshot y analysis\_snapshot.
7.  Implementar fórmulas y scoring con tests.
8.  Integrar LLM por Responses API con Structured Outputs.
9.  Crear scheduler diario y alert evaluator.
10.  Conectar extensión al backend y cache local.
11.  Agregar telemetría y manejo de errores.
12.  Preparar fixtures y scripts de seed.
13.  Empaquetar release alpha y probar en Chrome estable.

# 26\. Decisiones abiertas que el agente debe cerrar por escrito

*   Framework de backend.
*   Stack UI de la extensión.
*   Base de datos y estrategia de cache.
*   Scheduler/colas.
*   Proveedor de precios y licenciamiento.
*   Método de extracción documental.
*   Modelo de autenticación y soporte multiusuario.
*   Nivel de soporte offline y expiración de cache.

El agente debe documentar explícitamente estas decisiones antes de comenzar la codificación para evitar ambigüedad residual.

# 27\. Riesgos y mitigaciones

**Riesgo**

**Impacto**

**Mitigación**

Fuente de precios inestable

Alto

abstracción de proveedor y conectores pluggables

Extracción incorrecta de reportes

Alto

reglas por emisor, confidence score y revisión manual

Salida inconsistente del LLM

Medio

Structured Outputs y fallback deterministic

Exceso de notificaciones

Medio

deduplicación y ventanas de silencio

Cambios en APIs de Chrome

Medio

pruebas continuas en Chrome estable

Sobreconcentración en una FIBRA

Medio

límites por posición y ajuste por cartera existente

# 28\. Estructura sugerida del repositorio

repo/
  extension/
    src/
      service-worker/
      sidepanel/
      options/
      lib/
      types/
    public/
    manifest.json
  backend/
    app/
      api/
      services/
      models/
      jobs/
      llm/
      rules/
      parsers/
      repositories/
      schemas/
    tests/
    migrations/
  docs/
    architecture.md
    api-contracts/
    prompts/
    fixtures/
  infra/
    docker/
    deployment/

# 29\. Pseudocódigo de señal

def derive\_signal(price, fair\_low, fair\_high, score\_total, event\_flags, profile):
    if event\_flags.opa\_active:
        return "event-driven"
    if price < fair\_low \* 0.95 and score\_total >= 65:
        return "accumulate"
    if fair\_low \* 0.95 <= price <= fair\_high and score\_total >= 50:
        return "hold"
    if price > fair\_high \* 1.10:
        return "trim"
    if score\_total < 35:
        return "avoid"
    return "wait"

# 30\. Referencias técnicas consultadas

Documentación oficial utilizada como base técnica para esta especificación:

*   Chrome Extensions: Manifest file format.
*   Chrome Extensions: Develop / core concepts.
*   Chrome Side Panel API.
*   Chrome Alarms API.
*   Chrome Storage API.
*   Chrome Runtime API.
*   OpenAI API docs: Responses API overview.
*   OpenAI API docs: Structured Outputs.
*   OpenAI API docs: Text generation, streaming y response creation.
*   OpenAI API docs: migration notes to Responses API.