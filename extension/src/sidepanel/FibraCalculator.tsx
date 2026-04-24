import React, { useState, useEffect, useMemo } from 'react';
import { Calculator, Wallet, TrendingUp, AlertCircle, RefreshCw } from 'lucide-react';

interface FibraCalculatorProps {
  analysisData: any[];
}

export const FibraCalculator: React.FC<FibraCalculatorProps> = ({ analysisData }) => {
  const [capital, setCapital] = useState<number>(10000);
  const [selectedFibra, setSelectedFibra] = useState<string>('');
  const [price, setPrice] = useState<number>(0);
  const [dividend, setDividend] = useState<number>(0);
  const [frequency, setFrequency] = useState<'monthly' | 'quarterly' | 'annual'>('quarterly');
  const [projectionYears, setProjectionYears] = useState<number>(5);

  // Load from local storage on mount
  useEffect(() => {
    if (chrome && chrome.storage) {
      chrome.storage.local.get(['fibra_calculator_state'], (result) => {
        if (result.fibra_calculator_state) {
          const state = result.fibra_calculator_state;
          setCapital(state.capital || 10000);
          setSelectedFibra(state.selectedFibra || '');
          setPrice(state.price || 0);
          setDividend(state.dividend || 0);
          setFrequency(state.frequency || 'quarterly');
          setProjectionYears(state.projectionYears || 5);
        }
      });
    }
  }, []);

  // Save to local storage on change
  useEffect(() => {
    if (chrome && chrome.storage) {
      chrome.storage.local.set({
        fibra_calculator_state: {
          capital,
          selectedFibra,
          price,
          dividend,
          frequency,
          projectionYears,
        }
      });
    }
  }, [capital, selectedFibra, price, dividend, frequency, projectionYears]);

  // Handle Autocomplete when selecting a FIBRA
  useEffect(() => {
    if (selectedFibra && analysisData) {
      const fibraData = analysisData.find(f => f.ticker === selectedFibra);
      if (fibraData && fibraData.market && fibraData.market.price) {
        setPrice(fibraData.market.price);
        // We don't have dividend in daily_analysis by default, so we leave it as is or reset if 0
      }
    }
  }, [selectedFibra, analysisData]);

  // Calculations
  const calculations = useMemo(() => {
    if (price <= 0 || capital <= 0) {
      return { titles: 0, invested: 0, leftover: 0, annualDividend: 0, projWithoutDRIP: 0, projWithDRIP: 0, finalTitlesWithDRIP: 0 };
    }

    const titles = Math.floor(capital / price);
    const invested = titles * price;
    const leftover = capital - invested;
    
    const periodsPerYear = frequency === 'monthly' ? 12 : frequency === 'quarterly' ? 4 : 1;
    const annualDividend = titles * dividend * periodsPerYear;

    // Projection without Reinvestment
    const projWithoutDRIP = invested + leftover + (annualDividend * projectionYears);

    // Projection with Reinvestment (DRIP - Dividend Reinvestment Plan)
    let currentTitles = titles;
    let currentCash = leftover;
    const totalPeriods = projectionYears * periodsPerYear;

    for (let i = 0; i < totalPeriods; i++) {
      // Receive dividend
      currentCash += currentTitles * dividend;
      // Buy new titles
      const newTitles = Math.floor(currentCash / price);
      currentTitles += newTitles;
      currentCash -= newTitles * price;
    }

    const projWithDRIP = (currentTitles * price) + currentCash;

    return {
      titles,
      invested,
      leftover,
      annualDividend,
      projWithoutDRIP,
      projWithDRIP,
      finalTitlesWithDRIP: currentTitles
    };
  }, [capital, price, dividend, frequency, projectionYears]);

  return (
    <div className="space-y-5">
      {/* Input Section */}
      <div className="bg-slate-900/50 backdrop-blur-md p-5 rounded-xl shadow-lg border border-slate-800 hover:border-slate-700/80 transition-colors duration-300">
        <h2 className="font-bold text-slate-100 flex items-center gap-2 mb-4 tracking-wide">
          <Calculator className="w-5 h-5 text-emerald-400" />
          Parámetros de Inversión
        </h2>
        
        <div className="space-y-4">
          <div>
            <label htmlFor="capital-input" className="block text-xs font-semibold text-slate-400 mb-1.5 uppercase tracking-wider">Capital a Invertir ($)</label>
            <input 
              id="capital-input"
              type="number" 
              value={capital || ''} 
              onChange={(e) => setCapital(Number(e.target.value))}
              className="w-full bg-slate-950/50 border border-slate-700 rounded-lg px-3 py-2.5 text-sm text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/50 transition-all shadow-inner"
              placeholder="Ej. 10000"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="fibra-select" className="block text-xs font-semibold text-slate-400 mb-1.5 uppercase tracking-wider">FIBRA (Opcional)</label>
              <select 
                id="fibra-select"
                value={selectedFibra} 
                onChange={(e) => setSelectedFibra(e.target.value)}
                className="w-full bg-slate-950/50 border border-slate-700 rounded-lg px-2 py-2.5 text-sm text-slate-200 focus:outline-none focus:border-emerald-500 transition-all shadow-inner"
              >
                <option value="">Manual...</option>
                {analysisData?.map(f => (
                  <option key={f.ticker} value={f.ticker}>{f.ticker}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="price-input" className="block text-xs font-semibold text-slate-400 mb-1.5 uppercase tracking-wider">Precio / Título ($)</label>
              <input 
                id="price-input"
                type="number" 
                value={price || ''} 
                onChange={(e) => setPrice(Number(e.target.value))}
                className="w-full bg-slate-950/50 border border-slate-700 rounded-lg px-3 py-2.5 text-sm text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/50 transition-all shadow-inner"
                placeholder="Ej. 25.50"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="dividend-input" className="block text-xs font-semibold text-slate-400 mb-1.5 uppercase tracking-wider">Div / Título ($)</label>
              <input 
                id="dividend-input"
                type="number" 
                step="0.0001"
                value={dividend || ''} 
                onChange={(e) => setDividend(Number(e.target.value))}
                className="w-full bg-slate-950/50 border border-slate-700 rounded-lg px-3 py-2.5 text-sm text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/50 transition-all shadow-inner"
                placeholder="Ej. 0.15"
              />
            </div>
            <div>
              <label htmlFor="frequency-select" className="block text-xs font-semibold text-slate-400 mb-1.5 uppercase tracking-wider">Frecuencia</label>
              <select 
                id="frequency-select"
                value={frequency} 
                onChange={(e) => setFrequency(e.target.value as any)}
                className="w-full bg-slate-950/50 border border-slate-700 rounded-lg px-2 py-2.5 text-sm text-slate-200 focus:outline-none focus:border-emerald-500 transition-all shadow-inner"
              >
                <option value="monthly">Mensual</option>
                <option value="quarterly">Trimestral</option>
                <option value="annual">Anual</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* Results Section */}
      <div className="bg-slate-900/50 backdrop-blur-md p-5 rounded-xl shadow-lg border border-slate-800 hover:border-slate-700/80 transition-colors duration-300">
        <h2 className="font-bold text-slate-100 flex items-center gap-2 mb-4 tracking-wide">
          <Wallet className="w-5 h-5 text-cyan-400" />
          Resultados Estimados
        </h2>

        <div className="grid grid-cols-2 gap-4 mb-5">
          <div className="bg-slate-800/40 p-4 rounded-xl border border-slate-700/50 shadow-inner group hover:bg-slate-800/60 transition-all">
            <span className="block text-[10px] text-slate-400 font-semibold mb-1 uppercase tracking-wider">Títulos a comprar</span>
            <span className="text-2xl font-black bg-gradient-to-r from-cyan-400 to-blue-400 bg-clip-text text-transparent">{calculations.titles.toLocaleString()}</span>
          </div>
          <div className="bg-slate-800/40 p-4 rounded-xl border border-slate-700/50 shadow-inner group hover:bg-slate-800/60 transition-all">
            <span className="block text-[10px] text-slate-400 font-semibold mb-1 uppercase tracking-wider">Dividendo Anual</span>
            <span className="text-2xl font-black bg-gradient-to-r from-emerald-400 to-teal-400 bg-clip-text text-transparent">${calculations.annualDividend.toFixed(2)}</span>
          </div>
        </div>

        <div className="flex justify-between items-center text-sm border-t border-slate-800/60 pt-4 mb-3">
          <span className="text-slate-400 font-medium">Capital Invertido:</span>
          <span className="font-semibold text-slate-200 tracking-wide">${calculations.invested.toFixed(2)}</span>
        </div>
        <div className="flex justify-between items-center text-sm">
          <span className="text-slate-400 font-medium">Sobrante (Cash):</span>
          <span className="font-semibold text-slate-200 tracking-wide">${calculations.leftover.toFixed(2)}</span>
        </div>
      </div>

      {/* Projection Section */}
      <div className="bg-slate-900/50 backdrop-blur-md p-5 rounded-xl shadow-lg border border-slate-800 hover:border-slate-700/80 transition-colors duration-300">
        <div className="flex justify-between items-center mb-5">
          <h2 className="font-bold text-slate-100 flex items-center gap-2 tracking-wide">
            <TrendingUp className="w-5 h-5 text-indigo-400" />
            Proyección a Plazo
          </h2>
          <select 
            value={projectionYears} 
            onChange={(e) => setProjectionYears(Number(e.target.value))}
            className="bg-slate-950 border border-slate-700 rounded-md px-2 py-1 text-xs font-semibold text-slate-200 focus:outline-none focus:border-indigo-500 shadow-sm"
          >
            <option value={1}>1 Año</option>
            <option value={3}>3 Años</option>
            <option value={5}>5 Años</option>
            <option value={10}>10 Años</option>
          </select>
        </div>

        <div className="space-y-4">
          <div className="flex items-center justify-between p-4 rounded-xl bg-slate-800/30 border border-slate-700/50 shadow-inner group hover:bg-slate-800/50 transition-all">
            <div>
              <span className="block text-sm font-semibold text-slate-200 mb-0.5">Sin Reinversión</span>
              <span className="block text-[10px] text-slate-500 uppercase tracking-wider">Valor de cartera + Cash</span>
            </div>
            <span className="font-bold text-slate-100 tracking-wide">${calculations.projWithoutDRIP.toFixed(2)}</span>
          </div>
          
          <div className="flex items-center justify-between p-4 rounded-xl bg-gradient-to-r from-emerald-900/30 to-teal-900/30 border border-emerald-500/20 relative overflow-hidden group hover:border-emerald-500/40 transition-all shadow-[0_4px_20px_rgba(16,185,129,0.05)]">
            <div className="relative z-10">
              <span className="block text-sm font-bold text-emerald-400 flex items-center gap-1.5 mb-0.5">
                Con Reinversión <RefreshCw className="w-3 h-3 animate-[spin_4s_linear_infinite]" />
              </span>
              <span className="block text-[10px] text-emerald-500/80 uppercase tracking-wider">{calculations.finalTitlesWithDRIP.toLocaleString()} títulos finales</span>
            </div>
            <span className="font-black text-emerald-400 text-xl relative z-10 tracking-tight drop-shadow-sm">${calculations.projWithDRIP.toFixed(2)}</span>
            <div className="absolute top-0 right-0 w-24 h-24 bg-emerald-500/10 rounded-full blur-2xl opacity-60 translate-x-1/3 -translate-y-1/3 group-hover:opacity-100 transition-opacity duration-500"></div>
          </div>
        </div>
      </div>

      {/* Disclaimer */}
      <div className="flex gap-3 p-4 bg-amber-500/10 text-amber-400/90 rounded-xl text-xs border border-amber-500/20 shadow-sm leading-relaxed">
        <AlertCircle className="w-5 h-5 shrink-0 text-amber-500" />
        <p>
          <strong className="text-amber-500">Aviso:</strong> Estas son estimaciones matemáticas teóricas. Asumen que el precio y el dividendo se mantienen constantes, y no contemplan impuestos ni comisiones del broker.
        </p>
      </div>
    </div>
  );
};
