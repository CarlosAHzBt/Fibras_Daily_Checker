# Decisiones Abiertas y de Arquitectura (Sección 26)

De acuerdo a las especificaciones del blueprint y con el objetivo de maximizar la mantenibilidad, confiabilidad y agilidad de desarrollo, propongo el siguiente stack y arquitectura:

1. **Framework de backend:** 
   - **FastAPI (Python)**. Python es el estándar de facto para ingesta de datos, cálculos cuantitativos y orquestación con LLMs. FastAPI ofrece validación asíncrona y estructurada mediante Pydantic, ideal para garantizar salida JSON (RNF-03).

2. **Stack UI de la extensión:** 
   - **React con Vite y TailwindCSS**. Esto nos dará gran modularidad para componentes complejos como los comparadores y el dashboard. Vite permite construir rápidamente y empaquetar para MV3.

3. **Base de datos y estrategia de cache:** 
   - **PostgreSQL** para la capa transaccional permanente (snapshots, scores, usuarios, configuración).
   - **Redis** para colas de tareas y fallback de cache en memoria.
   - En la extensión, **`chrome.storage.local`** para persistir el último JSON conocido y proveer carga casi instantánea (<1s, RNF-02).

4. **Scheduler/colas:** 
   - **Celery + Redis** para encolar los workers encargados de consultar diariamente los precios (`daily_analysis_job`), y parsear reportes. Alternativamente, integraciones built-in de FastAPI con schedulers asíncronos para el MVP y migramos a Celery en V2.

5. **Proveedor de precios y licenciamiento:** 
   - **Yahoo Finance (`yfinance`)** para la ingesta de precios MVP de FIBRAs (la mayoría listadas en Mx como FUNO11.MX).
   - En fases posteriores se migrará a APIs de mercado institucionales (ej. Refinitiv, Bloomberg, o APIs de BMV/BIVA) sujetas a costo comercial de acuerdo a presupuesto.

6. **Método de extracción documental:** 
   - **PyMuPDF / pdfplumber** para el text y table parsing de los recortes de reportes trimestrales en el backend. 
   - Opcionalmente usar un pipeline de OpenAI Vision estructurado (gpt-4o) con `Structured Outputs` para convertir directamente las tablas de balance general a JSON si las plantillas cambian constantemente.

7. **Modelo de autenticación y soporte multiusuario:** 
   - **JWT (JSON Web Tokens)** gestionados por el backend en FastAPI. 
   - Los tokens se guardarán de forma segura y se refrescarán periódicamente. MVP soportará creación básica local de cuenta. Para MVP podemos utilizar un solo "Dummy user" o local user si prefieres una versión "single-user" primero.

8. **Nivel de soporte offline y expiración de cache:** 
   - *Offline-first* de lectura: el Service Worker consultará `chrome.storage.local` en el startup. 
   - *Expiración:* El snapshot del día expira automáticamente cuando cambia el horario de cierre del mercado (ej: 4 PM CDMX) del siguiente día hábil. Si el backend cae, la UI mostrará un banner amarillo "Datos oxidados (Stale): de ayer" degradándose elegantemente (RNF-05).

---
*Este documento resuelve el requerimiento del paso 26 del blueprint.*