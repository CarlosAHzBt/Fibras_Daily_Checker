import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../global.css';

export const App = () => {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Mofifica aquí la carga local storage (RFN-06) Cache local
    if (chrome && chrome.storage) {
      chrome.storage.local.get(['daily_analysis'], (result) => {
        if (result.daily_analysis) {
          setData(result.daily_analysis);
          setLoading(false);
          // Render inmediato del cache y refresh asíncrono (según Requisito 8.2 del Blueprint)
          fetchData(true);
        } else {
          // Fallback o intento de carga del API
          fetchData();
        }
      });
    } else {
      fetchData();
    }
  }, []);

  const fetchData = async (isBackground = false) => {
    if (!isBackground) setLoading(true);
    try {
      // API call al backend (definido en RNF-01 a backend propio)
      const resp = await fetch('http://localhost:8000/api/v1/analysis/daily');
      const json = await resp.json();
      setData(json);
      if (chrome && chrome.storage) {
        chrome.storage.local.set({ daily_analysis: json });
      }
    } catch (err) {
      console.error(err);
    } finally {
      if (!isBackground) setLoading(false);
    }
  };

  return (
    <div className="p-4">
      <h1 className="text-xl font-bold mb-4">Análisis de FIBRAs (MX)</h1>
      {loading ? (
        <p className="text-gray-500">Cargando...</p>
      ) : data ? (
        <div className="space-y-4">
          {data.map((fibra: any) => (
            <div key={fibra.ticker} className="bg-white p-3 rounded shadow">
              <div className="flex justify-between items-center mb-2">
                <h2 className="font-bold text-lg">{fibra.ticker}</h2>
                <span className={`px-2 py-1 rounded text-xs text-white ${
                  fibra.signal.action === 'accumulate' ? 'bg-green-500' :
                  fibra.signal.action === 'hold' ? 'bg-yellow-500' : 'bg-red-500'
                }`}>
                  {fibra.signal.action.toUpperCase()}
                </span>
              </div>
              <p className="text-sm font-semibold text-gray-800 mb-1">{fibra.headline}</p>
              {fibra.thesis_summary && (
                <p className="text-xs text-gray-600 mb-2 italic">"{fibra.thesis_summary}"</p>
              )}
              
              <div className="bg-gray-50 border border-gray-100 rounded-md p-2 mt-2 mb-2">
                 <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="text-gray-500 block">Precio / Descuento</span>
                      <span className="font-semibold">${fibra.market.price} <span className={fibra.valuation.discount_to_fair_value_low_pct < 0 ? "text-green-600" : "text-red-500"}>({fibra.valuation.discount_to_fair_value_low_pct}%)</span></span>
                    </div>
                    <div>
                      <span className="text-gray-500 block">Fair Value</span>
                      <span className="font-semibold">${fibra.valuation.fair_value_low} - ${fibra.valuation.fair_value_high}</span>
                    </div>
                 </div>
              </div>

              {fibra.signal.reasons && fibra.signal.reasons.length > 0 && (
                <div className="mt-2 text-xs">
                  <span className="font-semibold text-gray-700">Argumentos: </span>
                  <span className="text-gray-600">{fibra.signal.reasons.join(", ")}</span>
                </div>
              )}
            </div>
          ))}
        </div>
      ) : (
        <p className="text-red-500">Error al cargar datos.</p>
      )}
    </div>
  );
};

const rootElement = document.getElementById('root');
if (rootElement) {
  const root = createRoot(rootElement as HTMLElement);
  root.render(<App />);
}