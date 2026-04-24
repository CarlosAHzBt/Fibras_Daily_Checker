import React, { useEffect, useState, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import '../global.css';
import { FibraCalculator } from './FibraCalculator';
import { BarChart2, Calculator, BellRing, Sparkles } from 'lucide-react';

// Componente Shimmer para indicar carga de IA
const ShimmerLine = ({ width = 'w-full', height = 'h-3' }: { width?: string; height?: string }) => (
  <div className={`${width} ${height} rounded-md bg-gradient-to-r from-slate-800 via-slate-700 to-slate-800 bg-[length:200%_100%] animate-[shimmer_1.5s_ease-in-out_infinite]`} />
);

const AILoadingBlock = () => (
  <div className="space-y-2 mt-2">
    <div className="flex items-center gap-2 mb-2">
      <Sparkles className="w-3 h-3 text-cyan-400 animate-pulse" />
      <span className="text-[10px] text-cyan-400 font-semibold uppercase tracking-widest">Analizando con IA...</span>
    </div>
    <ShimmerLine width="w-full" />
    <ShimmerLine width="w-3/4" />
    <ShimmerLine width="w-5/6" />
  </div>
);

export const App = () => {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'analysis' | 'calculator'>('analysis');
  const [aiReady, setAiReady] = useState(false);
  const pollingRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    // Render inmediato del cache local
    if (chrome && chrome.storage) {
      chrome.storage.local.get(['daily_analysis'], (result) => {
        if (result.daily_analysis) {
          setData(result.daily_analysis);
          setLoading(false);
          // Verificar si el cache ya tiene IA
          const hasAi = result.daily_analysis.every((f: any) => !f.ai_loading);
          setAiReady(hasAi);
        }
        // Siempre refrescar desde el servidor
        fetchFastData();
      });
    } else {
      fetchFastData();
    }

    return () => {
      if (pollingRef.current) clearInterval(pollingRef.current);
    };
  }, []);

  const fetchFastData = async () => {
    try {
      const resp = await fetch('http://localhost:8000/api/v1/analysis/daily');
      const json = await resp.json();
      setData(json);
      setLoading(false);

      // Guardar en cache local
      if (chrome && chrome.storage) {
        chrome.storage.local.set({ daily_analysis: json });
      }

      // Verificar si ya viene con IA
      const allAiReady = json.every((f: any) => !f.ai_loading);
      if (allAiReady) {
        setAiReady(true);
      } else {
        // Iniciar polling para resultados de IA
        startAiPolling();
      }
    } catch (err) {
      console.error('Error fetching fast data:', err);
      setLoading(false);
    }
  };

  const startAiPolling = () => {
    if (pollingRef.current) clearInterval(pollingRef.current);

    pollingRef.current = setInterval(async () => {
      try {
        const resp = await fetch('http://localhost:8000/api/v1/analysis/daily/ai');
        const aiResult = await resp.json();

        if (aiResult.ready && aiResult.enrichments) {
          // Merge AI data into current data
          setData((prev: any) => {
            if (!prev) return prev;
            return prev.map((fibra: any) => {
              const ai = aiResult.enrichments[fibra.ticker];
              if (ai) {
                return {
                  ...fibra,
                  signal: {
                    ...fibra.signal,
                    action: ai.decision?.action || fibra.signal.action,
                    confidence: ai.confidence || fibra.signal.confidence,
                    reasons: ai.decision?.rationale || fibra.signal.reasons,
                    risks: ai.decision?.risks || fibra.signal.risks,
                  },
                  headline: ai.headline || fibra.headline,
                  thesis_summary: ai.thesis_summary || '',
                  compare_to_yesterday: ai.today_vs_yesterday || fibra.compare_to_yesterday,
                  ai_loading: false,
                };
              }
              return fibra;
            });
          });

          setAiReady(true);
          if (pollingRef.current) clearInterval(pollingRef.current);

          // Actualizar cache
          if (chrome && chrome.storage) {
            setData((current: any) => {
              if (current) chrome.storage.local.set({ daily_analysis: current });
              return current;
            });
          }
        }
      } catch (err) {
        console.error('AI polling error:', err);
      }
    }, 3000);
  };

  return (
    <div className="flex flex-col min-h-screen bg-slate-950 text-slate-200">
      <div className="bg-slate-950/80 backdrop-blur-md px-4 pt-4 pb-3 shadow-sm z-10 sticky top-0 border-b border-slate-800">
        <h1 className="text-2xl font-bold mb-4 bg-gradient-to-r from-emerald-400 to-cyan-400 bg-clip-text text-transparent tracking-tight">FIBRAs Daily</h1>
        
        {/* Tabs */}
        <div className="flex bg-slate-900/80 p-1.5 rounded-xl ring-1 ring-slate-800">
          <button 
            onClick={() => setActiveTab('analysis')}
            className={`flex-1 flex items-center justify-center gap-2 py-2 text-sm font-semibold rounded-lg transition-all duration-300 ${activeTab === 'analysis' ? 'bg-slate-800 text-emerald-400 shadow-lg ring-1 ring-slate-700/50' : 'text-slate-500 hover:text-slate-300 hover:bg-slate-800/50'}`}
          >
            <BarChart2 className="w-4 h-4" />
            Análisis
          </button>
          <button 
            onClick={() => setActiveTab('calculator')}
            className={`flex-1 flex items-center justify-center gap-2 py-2 text-sm font-semibold rounded-lg transition-all duration-300 ${activeTab === 'calculator' ? 'bg-slate-800 text-emerald-400 shadow-lg ring-1 ring-slate-700/50' : 'text-slate-500 hover:text-slate-300 hover:bg-slate-800/50'}`}
          >
            <Calculator className="w-4 h-4" />
            Calculadora
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        {activeTab === 'analysis' ? (
          loading ? (
            <div className="flex justify-center py-12">
              <div data-testid="spinner" className="w-8 h-8 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin"></div>
            </div>
          ) : data ? (
            <div className="space-y-4">
              {data.map((fibra: any) => (
                <div key={fibra.ticker} className="bg-slate-900/50 backdrop-blur-sm p-4 rounded-xl shadow-lg border border-slate-800 hover:border-slate-700 transition-colors duration-300">
                  <div className="flex justify-between items-center mb-3">
                    <h2 className="font-bold text-lg text-slate-100 tracking-wide">{fibra.ticker}</h2>
                    <span className={`px-2.5 py-1 rounded-md text-[10px] uppercase font-bold tracking-wider shadow-sm transition-all ${
                      fibra.signal.action === 'accumulate' ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 shadow-[0_0_10px_rgba(16,185,129,0.1)]' :
                      fibra.signal.action === 'hold' ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20' : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                    }`}>
                      {fibra.signal.action}
                    </span>
                  </div>

                  {/* Headline + Thesis: shimmer si IA cargando, fade-in si listo */}
                  {fibra.ai_loading ? (
                    <AILoadingBlock />
                  ) : (
                    <div className="animate-[fadeIn_0.5s_ease-in-out]">
                      <p className="text-sm font-medium text-slate-200 mb-2 leading-snug">{fibra.headline}</p>
                      {fibra.thesis_summary && (
                        <p className="text-xs text-slate-400 mb-3 italic border-l-2 border-slate-700 pl-3">"{fibra.thesis_summary}"</p>
                      )}
                    </div>
                  )}
                  
                  <div className="bg-slate-950/50 border border-slate-800/80 rounded-lg p-3 mt-2 mb-3">
                     <div className="grid grid-cols-2 gap-3 text-xs">
                        <div>
                          <span className="text-slate-500 block mb-1 font-medium">Precio / Descto.</span>
                          <span className="font-bold text-slate-200 text-sm">${fibra.market.price} <span className={fibra.valuation.discount_to_fair_value_low_pct < 0 ? "text-emerald-400" : "text-rose-400"}>({fibra.valuation.discount_to_fair_value_low_pct}%)</span></span>
                        </div>
                        <div>
                          <span className="text-slate-500 block mb-1 font-medium">Fair Value</span>
                          <span className="font-bold text-slate-200 text-sm">${fibra.valuation.fair_value_low} - ${fibra.valuation.fair_value_high}</span>
                        </div>
                     </div>
                  </div>

                  {!fibra.ai_loading && fibra.signal.reasons && fibra.signal.reasons.length > 0 && (
                    <div className="mt-3 text-xs bg-slate-800/30 p-3 rounded-lg border border-slate-800/50 animate-[fadeIn_0.5s_ease-in-out]">
                      <span className="font-semibold text-slate-300 block mb-1.5 flex items-center gap-1">
                        <div className="w-1 h-1 bg-emerald-500 rounded-full"></div> Argumentos:
                      </span>
                      <ul className="list-disc list-inside text-slate-400 space-y-1 ml-1">
                        {fibra.signal.reasons.map((r: string, idx: number) => (
                          <li key={idx} className="leading-relaxed">{r}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              ))}
              
              {/* Developer Testing Button */}
              <button 
                onClick={() => {
                  if (chrome && chrome.runtime) {
                    chrome.runtime.sendMessage({ action: 'test_notification' }, (response) => {
                      if (chrome.runtime.lastError) {
                        alert("Error de conexión: " + chrome.runtime.lastError.message + "\n\nAsegúrate de haber recargado la extensión en chrome://extensions");
                      } else if (response && response.status === "error") {
                        alert("Error interno: " + response.error);
                      } else {
                        console.log("Alerta simulada con éxito", response);
                      }
                    });
                  } else {
                    alert("No estás corriendo esto dentro de la extensión de Chrome.");
                  }
                }}
                className="w-full mt-4 flex items-center justify-center gap-2 py-3 bg-slate-800/50 hover:bg-slate-700/50 border border-slate-700 rounded-xl text-slate-400 hover:text-slate-200 transition-colors duration-300 text-xs font-semibold uppercase tracking-widest"
              >
                <BellRing className="w-4 h-4" />
                Simular Alerta de Trading
              </button>
            </div>
          ) : (
            <div className="bg-rose-500/10 border border-rose-500/20 rounded-xl p-4 text-center">
              <p className="text-rose-400 font-medium">Error al cargar datos.</p>
            </div>
          )
        ) : (
          <FibraCalculator analysisData={data || []} />
        )}
      </div>
    </div>
  );
};

const rootElement = document.getElementById('root');
if (rootElement) {
  const root = createRoot(rootElement as HTMLElement);
  root.render(<App />);
}