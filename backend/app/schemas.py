from pydantic import BaseModel, Field

class FibraAnalysisResponse(BaseModel):
    headline: str = Field(..., description="Resumen principal y titular del análisis.")
    thesis_summary: str = Field(..., description="Texto breve explicando la tesis.")
    decision: dict = Field(..., description="Objeto con 'action' (accumulate, hold, sell, etc), 'rationale' y 'risks'.")
    today_vs_yesterday: dict = Field(..., description="Objeto indicando si hubo cambios frente al día previo.")
    confidence: float = Field(..., description="Nivel de confianza en la recomendación (0.0 a 1.0).")