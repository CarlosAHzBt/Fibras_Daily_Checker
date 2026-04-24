# 📊 Fibras Daily Checker

Extensión de Chrome para análisis diario automatizado de FIBRAs mexicanas, con inteligencia artificial (Kimi / Moonshot AI) y precios en tiempo real vía Yahoo Finance.

## ✨ Funcionalidades

- **Análisis en tiempo real** — Precios actualizados de Yahoo Finance con señales de trading automáticas (Accumulate / Hold / Trim)
- **IA integrada** — Análisis contextual generado por Kimi AI con headline, tesis de inversión y argumentos
- **Carga progresiva** — Los precios aparecen en < 1 segundo; la IA se carga en segundo plano con shimmer animado
- **Calculadora de FIBRAs** — Estima títulos, capital invertido, dividendos y proyección a plazo con/sin reinversión
- **Notificaciones inteligentes** — Alertas nativas solo cuando una FIBRA cambia su señal de trading
- **Dark Mode Premium** — Interfaz con glassmorphism, tipografía Inter y micro-animaciones

## 📁 Estructura

```
├── backend/             # API FastAPI (Python)
│   ├── app/
│   │   ├── main.py      # Endpoints y lógica de análisis
│   │   └── config.py    # Configuración via .env
│   ├── .env             # ← Tu API Key aquí (no se sube a git)
│   └── .env.example     # Plantilla de configuración
├── extension/           # Extensión de Chrome MV3
│   ├── src/
│   │   ├── sidepanel/   # React UI (index.tsx, FibraCalculator.tsx)
│   │   └── service-worker/ # Background tasks y notificaciones
│   ├── manifest.json
│   └── package.json
└── docs/                # Documentación de arquitectura
```

## 🚀 Cómo arrancar en local

### 1. Backend

```bash
# Desde la raíz del proyecto
source .venv/bin/activate
cd backend
pip install -r requirements.txt
uvicorn app.main:app --reload
```

El backend correrá en `http://localhost:8000`.

### 2. Configuración

Crea el archivo `backend/.env` con tu API Key de Moonshot (ver `.env.example`):

```env
KIMI_API_KEY=tu_api_key_aquí
```

> Sin API Key, la extensión funciona con señales deterministas (sin texto de IA).

### 3. Extensión de Chrome

```bash
cd extension
npm install
npm run build
```

Luego en Chrome:
1. Ve a `chrome://extensions/`
2. Activa **"Modo de desarrollador"**
3. Clic en **"Cargar descomprimida"** → selecciona la carpeta `extension/dist`

### 4. Tests

```bash
cd extension
npm run test
```

## 🔧 Agregar una nueva FIBRA

Solo edita el diccionario `FIBRAS_CONFIG` en `backend/app/main.py`:

```python
"NUEVA_FIBRA": {
    "yf_ticker": "TICKER.MX",
    "fallback_price": 50.0,
    "profile": "balanceado",
    "fair_value_low": 45.0,
    "fair_value_high": 55.0,
    "fundamentals": {"affo_per_cbfi": 3.0, "distribution_per_cbfi": 2.5, ...},
    "yield_pct": 5.0,
    "multiple_affo": 10.0,
},
```

No se requieren cambios en frontend ni service worker.

## 📐 Arquitectura

- **Carga en dos fases**: El endpoint `/api/v1/analysis/daily` devuelve precios instantáneos con señal determinista. La IA se procesa en `BackgroundTask` y se consulta vía polling en `/api/v1/analysis/daily/ai`.
- **Stack**: React + TailwindCSS v4 + Vite (frontend) | FastAPI + Pydantic (backend) | Chrome Extension Manifest V3

Más detalles en [`docs/architecture/decisiones.md`](docs/architecture/decisiones.md).

## ⚠️ Disclaimer

Los análisis y señales son estimaciones generadas por algoritmos e inteligencia artificial. **No constituyen asesoría financiera.** Consulta a un profesional antes de tomar decisiones de inversión.