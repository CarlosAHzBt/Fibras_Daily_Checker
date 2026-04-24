import sys
import os
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from fastapi import FastAPI, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import datetime
import yfinance as yf
import os
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from openai import OpenAI
from app.schemas import FibraAnalysisResponse
from typing import Any

app = FastAPI(title="Fibra Analyst MX API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], # Only in development, restrict in prod
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

import json
from app.config import settings

# Estado en memoria para MVP
SNAPSHOT_STORE: dict[tuple[str, str], dict[str, Any]] = {}
WATCHLIST_STORE: dict[str, set[str]] = {}
PREFERENCES_STORE: dict[str, dict[str, Any]] = {}
ALERT_STATE: dict[tuple[str, str, str], bool] = {}
NOTIFICATION_LOG: list[dict[str, Any]] = []

# Caché de resultados de IA (ticker -> {data, timestamp})
AI_CACHE: dict[str, dict[str, Any]] = {}
AI_PROCESSING: bool = False  # Flag para saber si hay un job de IA en curso

# Configuración centralizada de FIBRAs
FIBRAS_CONFIG = {
    "DANHOS13": {
        "yf_ticker": "DANHOS13.MX",
        "fallback_price": 28.41,
        "profile": "conservador",
        "fair_value_low": 31.0,
        "fair_value_high": 34.0,
        "fundamentals": {"affo_per_cbfi": 2.8487, "distribution_per_cbfi": 1.80, "occupancy_total_pct": 91.5, "ltv_pct": 13.5},
        "yield_pct": 6.50,
        "multiple_affo": 9.72,
    },
    "FUNO11": {
        "yf_ticker": "FUNO11.MX",
        "fallback_price": 22.50,
        "profile": "balanceado",
        "fair_value_low": 24.0,
        "fair_value_high": 28.0,
        "fundamentals": {"affo_per_cbfi": 2.10, "distribution_per_cbfi": 1.50, "occupancy_total_pct": 93.5, "ltv_pct": 40.5},
        "yield_pct": 6.66,
        "multiple_affo": 10.71,
    },
    "FMTY14": {
        "yf_ticker": "FMTY14.MX",
        "fallback_price": 11.80,
        "profile": "conservador",
        "fair_value_low": 12.2,
        "fair_value_high": 13.8,
        "fundamentals": {"affo_per_cbfi": 1.08, "distribution_per_cbfi": 0.95, "occupancy_total_pct": 95.2, "ltv_pct": 30.5},
        "yield_pct": 8.05,
        "multiple_affo": 10.92,
    },
    "FIBRAPL14": {
        "yf_ticker": "FIBRAPL14.MX",
        "fallback_price": 84.41,
        "profile": "balanceado",
        "fair_value_low": 78.0,
        "fair_value_high": 90.0,
        "fundamentals": {"affo_per_cbfi": 6.50, "distribution_per_cbfi": 5.20, "occupancy_total_pct": 96.0, "ltv_pct": 28.0},
        "yield_pct": 6.16,
        "multiple_affo": 12.99,
    },
}


class WatchlistRequest(BaseModel):
    user_id: str
    ticker: str
    enabled: bool = True


class PreferenceRequest(BaseModel):
    user_id: str
    profile: str
    sort_by: str = "discount"


class DeriveSignalRequest(BaseModel):
    price: float
    fair_low: float
    fair_high: float
    score_total: int = 60
    opa_active: bool = False


class AlertEvaluateRequest(BaseModel):
    user_id: str
    ticker: str
    price: float
    fair_value_low: float


class AllocationRequest(BaseModel):
    budget_mxn: float
    profile: str
    existing_positions: list[dict[str, Any]] = []
    allowed_tickers: list[str] = []
    max_positions: int = 4
    allow_cash_buffer_pct: float = 10


def derive_signal(price: float, fair_low: float, fair_high: float, score_total: int, opa_active: bool) -> str:
    if opa_active:
        return "event-driven"
    if price < fair_low * 0.95 and score_total >= 65:
        return "accumulate"
    if fair_low * 0.95 <= price <= fair_high and score_total >= 50:
        return "hold"
    if price > fair_high * 1.10:
        return "trim"
    if score_total < 35:
        return "avoid"
    return "wait"

def get_current_price(ticker_symbol: str) -> float:
    try:
        ticker = yf.Ticker(ticker_symbol)
        todays_data = ticker.history(period='1d')
        if not todays_data.empty:
            return round(todays_data['Close'].iloc[-1], 2)
    except Exception as e:
        print(f"Error fetched {ticker_symbol}: {e}")
    return None

def analyze_with_llm(ticker: str, price: float, valuation: dict):
    if not settings.kimi_api_key:
        # Fallback determinista si no hay token
        action = "accumulate" if price < valuation["fair_value_low"] else "hold"
        return {
            "headline": f"{ticker} cotiza a {price} MXN. Considera la señal recomendada por algoritmo.",
            "thesis_summary": "Sin explicación por IA (Falta API Key).",
            "decision": {"action": action, "rationale": ["Cálculo determinista por precio vs fair_low"], "risks": ["Volatilidad general"]},
            "today_vs_yesterday": {"changed": False, "what_changed": []},
            "confidence": 0.8
        }
    
    try:
        # Kimi utiliza compatibilidad con la librería de OpenAI, pero apuntando a la URL de Moonshot.
        client = OpenAI(
            api_key=settings.kimi_api_key,
            base_url="https://api.moonshot.ai/v1"
        )
        prompt = f"""
        Haz un analisis cortisimo.
        Fibra: {ticker}
        Precio actual: {price}
        Fair Value Low: {valuation['fair_value_low']}
        Fair Value High: {valuation['fair_value_high']}
        """

        system_prompt = """
        Eres un experto en FIBRAs mexicanas. Emite un dictamen basado en la relación entre el precio actual y el 'Fair Value Low'. 
        Tu respuesta DEBE ser ÚNICAMENTE un objeto JSON válido con exactamente esta estructura y sin formato markdown:
        {
          "headline": "Titular corto",
          "thesis_summary": "Resumen breve",
          "decision": {"action": "accumulate|hold|trim", "rationale": ["razon1"], "risks": ["riesgo1"]},
          "today_vs_yesterday": {"changed": false, "what_changed": []},
          "confidence": 0.9
        }
        """

        print(f"\n---> [INICIO] Llamada a Kimi AI para {ticker} <---")
        print(f"Datos enviados - Precio: {price}, Rango Justo: {valuation['fair_value_low']} - {valuation['fair_value_high']}")

        response = client.chat.completions.create(
            model="kimi-k2.6",
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": prompt}
            ],
            response_format={"type": "json_object"},
            extra_body={
                "thinking": {"type": "disabled"}
            }
        )
        
        # Como no todos los LLMs soportan Parse mode nativo de Pydantic, usamos JSON parsing manual
        content = response.choices[0].message.content
        
        print(f"---> [RESPUESTA] Kimi AI para {ticker} <---")
        print(content)
        print("-" * 50 + "\n")

        data = json.loads(content)
        return data
    except Exception as e:
        print(f"LLM Error: {e}")
        return {
            "headline": f"{ticker} cotiza a {price} MXN. LLM no disponible.",
            "thesis_summary": "Error de conexión a Kimi AI.",
            "decision": {"action": "hold", "rationale": ["Fallback"], "risks": []},
            "today_vs_yesterday": {"changed": False, "what_changed": []},
            "confidence": 0.5
        }

@app.get("/")
def read_root():
    return {"message": "Welcome to Fibra Analyst MX API"}


def build_fast_analysis() -> list[dict[str, Any]]:
    """Fase 1: Obtiene precios de Yahoo Finance en paralelo y devuelve datos rápidos con señal determinista.
    No llama al LLM. Responde en ~1-2 segundos."""
    # Obtener precios en paralelo usando ThreadPoolExecutor
    prices = {}
    with ThreadPoolExecutor(max_workers=3) as executor:
        futures = {}
        for ticker, cfg in FIBRAS_CONFIG.items():
            futures[ticker] = executor.submit(get_current_price, cfg["yf_ticker"])
        for ticker, future in futures.items():
            prices[ticker] = future.result() or FIBRAS_CONFIG[ticker]["fallback_price"]

    analysis = []
    for ticker, cfg in FIBRAS_CONFIG.items():
        price = prices[ticker]
        fv_low = cfg["fair_value_low"]
        fv_high = cfg["fair_value_high"]
        # Señal determinista rápida
        action = "accumulate" if price < fv_low else ("trim" if price > fv_high * 1.10 else "hold")

        analysis.append({
            "ticker": ticker,
            "analysis_date": datetime.date.today().isoformat(),
            "profile": cfg["profile"],
            "market": {"price": price, "currency": "MXN", "price_change_1d_pct": 0.0},
            "fundamentals": cfg["fundamentals"],
            "valuation": {
                "fair_value_low": fv_low,
                "fair_value_high": fv_high,
                "discount_to_fair_value_low_pct": round(((price / fv_low) - 1) * 100, 2),
                "yield_pct": cfg["yield_pct"],
                "multiple_affo": cfg["multiple_affo"],
            },
            "signal": {
                "action": action,
                "confidence": 0.7,
                "reasons": ["Cálculo determinista por precio vs fair_low"],
                "risks": ["Volatilidad general"],
            },
            "compare_to_yesterday": {"changed": False, "what_changed": []},
            "headline": f"{ticker} cotiza a {price} MXN.",
            "thesis_summary": None,  # None = IA aún no ha procesado
            "ai_loading": True,
        })

    return analysis


def process_ai_enrichment():
    """Proceso en segundo plano: Llama al LLM para cada FIBRA y cachea resultados."""
    global AI_PROCESSING
    AI_PROCESSING = True
    today = datetime.date.today().isoformat()

    try:
        for ticker, cfg in FIBRAS_CONFIG.items():
            # Verificar si ya tenemos resultado de IA para hoy
            cached = AI_CACHE.get(ticker)
            if cached and cached.get("date") == today:
                continue

            # Obtener precio fresco para el LLM
            price = get_current_price(cfg["yf_ticker"]) or cfg["fallback_price"]
            valuation = {"fair_value_low": cfg["fair_value_low"], "fair_value_high": cfg["fair_value_high"]}
            ai_result = analyze_with_llm(ticker, price, valuation)

            AI_CACHE[ticker] = {
                "date": today,
                "data": ai_result,
                "price_at_analysis": price,
            }
    except Exception as e:
        print(f"Error en proceso de IA: {e}")
    finally:
        AI_PROCESSING = False


def build_daily_analysis() -> list[dict[str, Any]]:
    """Función legacy que devuelve análisis completo (precios + IA). Usada por el job."""
    fast = build_fast_analysis()
    today = datetime.date.today().isoformat()
    for item in fast:
        ticker = item["ticker"]
        cached = AI_CACHE.get(ticker)
        if cached and cached.get("date") == today:
            ai = cached["data"]
            item["signal"]["action"] = ai.get("decision", {}).get("action", item["signal"]["action"])
            item["signal"]["confidence"] = ai.get("confidence", 0.8)
            item["signal"]["reasons"] = ai.get("decision", {}).get("rationale", item["signal"]["reasons"])
            item["signal"]["risks"] = ai.get("decision", {}).get("risks", item["signal"]["risks"])
            item["headline"] = ai.get("headline", item["headline"])
            item["thesis_summary"] = ai.get("thesis_summary", "")
            item["compare_to_yesterday"] = ai.get("today_vs_yesterday", {})
            item["ai_loading"] = False
    return fast


@app.get("/api/v1/analysis/daily")
def get_daily_analysis(background_tasks: BackgroundTasks):
    """Endpoint principal: devuelve precios instantáneos y dispara IA en el fondo."""
    analysis = build_fast_analysis()
    today = datetime.date.today().isoformat()

    # Enriquecer con IA cacheada si ya existe
    for item in analysis:
        ticker = item["ticker"]
        cached = AI_CACHE.get(ticker)
        if cached and cached.get("date") == today:
            ai = cached["data"]
            item["signal"]["action"] = ai.get("decision", {}).get("action", item["signal"]["action"])
            item["signal"]["confidence"] = ai.get("confidence", 0.8)
            item["signal"]["reasons"] = ai.get("decision", {}).get("rationale", item["signal"]["reasons"])
            item["signal"]["risks"] = ai.get("decision", {}).get("risks", item["signal"]["risks"])
            item["headline"] = ai.get("headline", item["headline"])
            item["thesis_summary"] = ai.get("thesis_summary", "")
            item["compare_to_yesterday"] = ai.get("today_vs_yesterday", {})
            item["ai_loading"] = False

    # Disparar IA en background si no está ya corriendo
    if not AI_PROCESSING:
        background_tasks.add_task(process_ai_enrichment)

    return analysis


@app.get("/api/v1/analysis/daily/ai")
def get_ai_enrichment():
    """Endpoint de polling: el frontend consulta aquí cada ~3s para saber si la IA ya terminó."""
    today = datetime.date.today().isoformat()
    enrichments = {}
    all_ready = True

    for ticker in FIBRAS_CONFIG:
        cached = AI_CACHE.get(ticker)
        if cached and cached.get("date") == today:
            enrichments[ticker] = cached["data"]
        else:
            all_ready = False

    return {
        "ready": all_ready and not AI_PROCESSING,
        "processing": AI_PROCESSING,
        "enrichments": enrichments,
    }


@app.post("/api/v1/jobs/daily-analysis/run")
def run_daily_analysis_job():
    analysis = build_daily_analysis()
    for item in analysis:
        key = (item["analysis_date"], item["ticker"])
        SNAPSHOT_STORE[key] = item

    return {
        "analysis_date": datetime.date.today().isoformat(),
        "snapshots_total": len(SNAPSHOT_STORE),
        "tickers_processed": [item["ticker"] for item in analysis],
    }


@app.get("/api/v1/history/{ticker}")
def get_history(ticker: str, date: str | None = None):
    rows = []
    for (snapshot_date, snapshot_ticker), payload in SNAPSHOT_STORE.items():
        if snapshot_ticker == ticker and (date is None or date == snapshot_date):
            rows.append(payload)
    rows.sort(key=lambda x: x["analysis_date"], reverse=True)
    return rows


@app.post("/api/v1/user/watchlist")
def save_watchlist(body: WatchlistRequest):
    current = WATCHLIST_STORE.setdefault(body.user_id, set())
    if body.enabled:
        current.add(body.ticker)
    else:
        current.discard(body.ticker)
    return {"user_id": body.user_id, "tickers": sorted(list(current))}


@app.get("/api/v1/user/watchlist")
def get_watchlist(user_id: str):
    return {"user_id": user_id, "tickers": sorted(list(WATCHLIST_STORE.get(user_id, set())))}


@app.post("/api/v1/user/preferences")
def save_preferences(body: PreferenceRequest):
    PREFERENCES_STORE[body.user_id] = {"profile": body.profile, "sort_by": body.sort_by}
    return {"user_id": body.user_id, **PREFERENCES_STORE[body.user_id]}


@app.get("/api/v1/user/preferences")
def get_preferences(user_id: str):
    return {"user_id": user_id, **PREFERENCES_STORE.get(user_id, {"profile": "balanceado", "sort_by": "discount"})}


@app.post("/api/v1/rules/derive-signal")
def derive_signal_endpoint(body: DeriveSignalRequest):
    action = derive_signal(
        price=body.price,
        fair_low=body.fair_low,
        fair_high=body.fair_high,
        score_total=body.score_total,
        opa_active=body.opa_active,
    )
    return {"action": action}


@app.post("/api/v1/alerts/evaluate")
def evaluate_alert(body: AlertEvaluateRequest):
    event_type = "accumulate_zone_entry"
    crossed = body.price < body.fair_value_low * 0.95
    state_key = (body.user_id, body.ticker, event_type)
    was_active = ALERT_STATE.get(state_key, False)

    if crossed and not was_active:
        ALERT_STATE[state_key] = True
        notification = {
            "user_id": body.user_id,
            "ticker": body.ticker,
            "event_type": event_type,
            "date": datetime.date.today().isoformat(),
        }
        NOTIFICATION_LOG.append(notification)
        return {"created": True, "notification": notification}

    if not crossed:
        ALERT_STATE[state_key] = False

    return {"created": False, "notification": None}


@app.get("/api/v1/alerts")
def get_alerts(user_id: str):
    return [n for n in NOTIFICATION_LOG if n["user_id"] == user_id]


@app.post("/api/v1/analysis/allocation")
def allocation(body: AllocationRequest):
    tickers = body.allowed_tickers[: body.max_positions] if body.allowed_tickers else ["DANHOS13", "FUNO11", "FMTY14"]
    if not tickers:
        return {"allocations": [], "cash_buffer_mxn": body.budget_mxn}

    cash_buffer = body.budget_mxn * (body.allow_cash_buffer_pct / 100)
    investable = max(body.budget_mxn - cash_buffer, 0)

    weights = {t: 1.0 for t in tickers}
    for pos in body.existing_positions:
        t = pos.get("ticker")
        q = float(pos.get("quantity", 0))
        if t in weights and q >= 100:
            # penaliza sobreexposición
            weights[t] = 0.5

    total_weight = sum(weights.values())
    allocations = []
    for ticker in tickers:
        pct = weights[ticker] / total_weight if total_weight else 0
        allocations.append(
            {
                "ticker": ticker,
                "allocation_pct": round(pct * 100, 2),
                "amount_mxn": round(investable * pct, 2),
            }
        )

    return {"allocations": allocations, "cash_buffer_mxn": round(cash_buffer, 2)}

if __name__ == "__main__":
    import uvicorn
    import sys
    import os
    # Asegurar que el directorio `backend` esté en sys.path para poder resolver "app.main"
    sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    uvicorn.run("app.main:app", host="0.0.0.0", port=8000, reload=True)