import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { FibraCalculator } from './FibraCalculator';
import React from 'react';

const mockAnalysisData = [
  {
    ticker: 'FMTY14',
    market: { price: 11.5 }
  },
  {
    ticker: 'DANHOS13',
    market: { price: 25.0 }
  }
];

describe('FibraCalculator', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    
    // Mock chrome storage
    (globalThis as any).chrome = {
      storage: {
        local: {
          get: vi.fn((_keys: string[], cb: (result: any) => void) => cb({})),
          set: vi.fn()
        }
      }
    };
  });

  it('renders correctly with default values', () => {
    render(<FibraCalculator analysisData={mockAnalysisData} />);
    
    // Verify default capital is 10000
    const capitalInput = screen.getByDisplayValue('10000');
    expect(capitalInput).toBeTruthy();
    
    // Default price is 0, so titles should be 0
    expect(screen.getByText('0')).toBeTruthy(); 
  });

  it('autocompletes price when selecting a FIBRA from analysisData', async () => {
    render(<FibraCalculator analysisData={mockAnalysisData} />);
    
    const select = screen.getByRole('combobox', { name: /fibra \(opcional\)/i });
    fireEvent.change(select, { target: { value: 'DANHOS13' } });
    
    // DANHOS price is 25.0
    await waitFor(() => {
      const priceInput = screen.getByDisplayValue('25');
      expect(priceInput).toBeTruthy();
    });

    // 10000 / 25 = 400 titles
    expect(screen.getByText('400')).toBeTruthy();
  });

  it('calculates titles, invested, and leftover correctly', () => {
    render(<FibraCalculator analysisData={mockAnalysisData} />);
    
    const capitalInput = screen.getByLabelText(/capital a invertir/i);
    const priceInput = screen.getByLabelText(/precio \/ título/i);
    
    fireEvent.change(capitalInput, { target: { value: '10000' } });
    fireEvent.change(priceInput, { target: { value: '30' } });
    
    // 10000 / 30 = 333 titles
    expect(screen.getByText('333')).toBeTruthy();
    
    // Invested = 333 * 30 = 9990
    // We should see $9990.00
    expect(screen.getByText('$9990.00')).toBeTruthy();
    
    // Leftover = 10000 - 9990 = 10
    expect(screen.getByText('$10.00')).toBeTruthy();
  });

  it('calculates annual dividend and simple projection', () => {
    render(<FibraCalculator analysisData={mockAnalysisData} />);
    
    const capitalInput = screen.getByLabelText(/capital a invertir/i);
    const priceInput = screen.getByLabelText(/precio \/ título/i);
    const divInput = screen.getByLabelText(/div \/ título/i);
    
    fireEvent.change(capitalInput, { target: { value: '10000' } });
    fireEvent.change(priceInput, { target: { value: '25' } }); // 400 titles
    fireEvent.change(divInput, { target: { value: '0.1' } }); // Dividend
    
    const freqSelect = screen.getByLabelText(/frecuencia/i);
    fireEvent.change(freqSelect, { target: { value: 'quarterly' } });
    
    // Annual Div: 400 titles * 0.1 * 4 quarters = 160
    expect(screen.getByText('$160.00')).toBeTruthy();

    // 5 years projection without DRIP: 10000 + (160 * 5) = 10800
    expect(screen.getByText('$10800.00')).toBeTruthy();
  });
});
