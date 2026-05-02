# Fibras Daily Checker

Proyecto para análisis diario automatizado de FIBRAs (MX).

## Estructura

- `/extension`: Extensión de Chrome MV3 en React + Vite + TailwindCSS.
- `/backend`: API en FastAPI para cálculo y servir resultados.

## Cómo arrancar en local

### Backend
Desde la raíz del proyecto (`Fibras_Daily_Checker`):
1. `cd backend`
2. `source venv/bin/activate`
3. `pip install -r requirements.txt`
4. `python app/main.py`
(El backend correrá en http://localhost:8000)

### Extensión
1. `cd extension`
2. `npm install`
3. `npm run dev` o `npx vite build`
4. En Chrome, ve a `chrome://extensions/`
5. Activa el "Modo de desarrollador" y haz clic en "Cargar descomprimida". Selecciona la carpeta `/extension/dist` (una vez compilado con vite build).

## Decisiones de Arquitectura
Consultar `/docs/architecture/decisiones.md`.