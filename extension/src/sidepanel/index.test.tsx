import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { App } from './index';

const cachedAnalysis = [
  {
    ticker: 'DANHOS13',
    headline: 'Snapshot cacheado',
    thesis_summary: 'Texto cacheado',
    market: { price: 27.7 },
    valuation: { fair_value_low: 31, fair_value_high: 34, discount_to_fair_value_low_pct: -10.65 },
    signal: { action: 'accumulate', reasons: ['Razón'], risks: [], confidence: 0.8 }
  }
];

const freshAnalysis = [
  {
    ticker: 'FMTY14',
    headline: 'Snapshot fresco',
    thesis_summary: 'Texto nuevo',
    market: { price: 11.8 },
    valuation: { fair_value_low: 12.2, fair_value_high: 13.8, discount_to_fair_value_low_pct: -3.2 },
    signal: { action: 'hold', reasons: ['Razón nueva'], risks: [], confidence: 0.7 }
  }
];

describe('Sidepanel daily analysis', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('carga_el_analisis_del_dia_si_ya_existe', async () => {
    // Debe renderizar cache existente y luego refrescar en background con datos nuevos.
    (globalThis as any).chrome = {
      storage: {
        local: {
          get: vi.fn((_keys: string[], cb: (result: any) => void) => cb({ daily_analysis: cachedAnalysis })),
          set: vi.fn()
        }
      }
    };

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        json: async () => freshAnalysis
      })
    );

    render(<App />);

    expect(await screen.findByText('DANHOS13')).toBeTruthy();
    expect(screen.queryByText('Error al cargar datos.')).toBeNull();

    await waitFor(() => {
      expect(screen.getByText('FMTY14')).toBeTruthy();
    });
  });

  it('muestra_carga_y_luego_contenido_real', async () => {
    // Debe mostrar loading inicial y después contenido real del endpoint.
    (globalThis as any).chrome = {
      storage: {
        local: {
          get: vi.fn((_keys: string[], cb: (result: any) => void) => cb({})),
          set: vi.fn()
        }
      }
    };

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        json: async () => freshAnalysis
      })
    );

    render(<App />);

    expect(screen.getByText('Cargando...')).toBeTruthy();
    expect(await screen.findByText('FMTY14')).toBeTruthy();
    expect(screen.queryByText('Cargando...')).toBeNull();
  });
});