import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import BarcodeDisplay from '../BarcodeDisplay';

// Mock JsBarcode
jest.mock('jsbarcode', () => {
  return jest.fn((element, value, options) => {
    if (element && element.innerHTML !== undefined) {
      // Simulate adding a child element to indicate successful render
      const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      element.appendChild(rect);
    }
  });
});

describe('BarcodeDisplay', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('PRD Format Validation', () => {
    it('renders barcode for valid PRD format - 36 cell panel', () => {
      render(<BarcodeDisplay value="CRS25WT3600001" />);
      const svg = document.querySelector('svg');
      expect(svg).toBeInTheDocument();
    });

    it('renders barcode for valid PRD format - 60 cell panel', () => {
      render(<BarcodeDisplay value="CRS25BB6000123" />);
      const svg = document.querySelector('svg');
      expect(svg).toBeInTheDocument();
    });

    it('renders barcode for valid PRD format - 72 cell panel', () => {
      render(<BarcodeDisplay value="CRS25WT7200001" />);
      const svg = document.querySelector('svg');
      expect(svg).toBeInTheDocument();
    });

    it('renders barcode for valid PRD format - 144 cell panel', () => {
      render(<BarcodeDisplay value="CRS25BT144A00224" />);
      const svg = document.querySelector('svg');
      expect(svg).toBeInTheDocument();
    });

    it('renders barcode for valid PRD format - 40 cell panel', () => {
      render(<BarcodeDisplay value="CRS25WW4000001" />);
      const svg = document.querySelector('svg');
      expect(svg).toBeInTheDocument();
    });

    it('handles all frame types (W=silver, B=black)', () => {
      const { rerender } = render(<BarcodeDisplay value="CRS25WT3600001" />);
      expect(document.querySelector('svg')).toBeInTheDocument();
      
      rerender(<BarcodeDisplay value="CRS25BT3600001" />);
      expect(document.querySelector('svg')).toBeInTheDocument();
    });

    it('handles all backsheet types (T=transparent, W=white, B=black)', () => {
      const { rerender } = render(<BarcodeDisplay value="CRS25WT3600001" />);
      expect(document.querySelector('svg')).toBeInTheDocument();
      
      rerender(<BarcodeDisplay value="CRS25WW3600001" />);
      expect(document.querySelector('svg')).toBeInTheDocument();
      
      rerender(<BarcodeDisplay value="CRS25WB3600001" />);
      expect(document.querySelector('svg')).toBeInTheDocument();
    });

    it('handles alphanumeric sequences (4-6 characters)', () => {
      // 4 character sequence
      render(<BarcodeDisplay value="CRS25WT360001" />);
      expect(document.querySelector('svg')).toBeInTheDocument();
    });
  });

  describe('Invalid Barcode Handling', () => {
    it('returns null for empty value', () => {
      const { container } = render(<BarcodeDisplay value="" />);
      expect(container.firstChild).toBeNull();
    });

    it('returns null for null value', () => {
      // @ts-ignore - Testing invalid input
      const { container } = render(<BarcodeDisplay value={null} />);
      expect(container.firstChild).toBeNull();
    });

    it('returns null for undefined value', () => {
      // @ts-ignore - Testing invalid input
      const { container } = render(<BarcodeDisplay value={undefined} />);
      expect(container.firstChild).toBeNull();
    });

    it('returns null for barcode too short', () => {
      const { container } = render(<BarcodeDisplay value="CRS25" />);
      expect(container.firstChild).toBeNull();
    });

    it('returns null for barcode too long', () => {
      const { container } = render(<BarcodeDisplay value="CRS25WT14400000000000" />);
      expect(container.firstChild).toBeNull();
    });

    it('returns null for invalid company prefix', () => {
      const { container } = render(<BarcodeDisplay value="ABC25WT3600001" />);
      expect(container.firstChild).toBeNull();
    });

    it('returns null for invalid frame type', () => {
      const { container } = render(<BarcodeDisplay value="CRS25XT3600001" />);
      expect(container.firstChild).toBeNull();
    });

    it('returns null for invalid backsheet type', () => {
      const { container } = render(<BarcodeDisplay value="CRS25WX3600001" />);
      expect(container.firstChild).toBeNull();
    });

    it('returns null for invalid panel type', () => {
      const { container } = render(<BarcodeDisplay value="CRS25WT9900001" />);
      expect(container.firstChild).toBeNull();
    });
  });

  describe('Component Props', () => {
    it('applies custom className', () => {
      render(<BarcodeDisplay value="CRS25WT3600001" className="custom-class" />);
      const container = document.querySelector('.custom-class');
      expect(container).toBeInTheDocument();
    });

    it('renders with custom width', () => {
      render(<BarcodeDisplay value="CRS25WT3600001" width={3} />);
      expect(document.querySelector('svg')).toBeInTheDocument();
    });

    it('renders with custom height', () => {
      render(<BarcodeDisplay value="CRS25WT3600001" height={80} />);
      const svg = document.querySelector('svg');
      expect(svg).toHaveStyle({ minHeight: '80px' });
    });

    it('renders without display value when displayValue is false', () => {
      render(<BarcodeDisplay value="CRS25WT3600001" displayValue={false} />);
      expect(document.querySelector('svg')).toBeInTheDocument();
    });

    it('sets aria-label for accessibility', () => {
      render(<BarcodeDisplay value="CRS25WT3600001" />);
      const svg = document.querySelector('svg');
      expect(svg).toHaveAttribute('aria-label', 'Barcode for CRS25WT3600001');
    });
  });

  describe('Case Handling', () => {
    it('normalizes lowercase input to uppercase', () => {
      render(<BarcodeDisplay value="crs25wt3600001" />);
      const svg = document.querySelector('svg');
      expect(svg).toBeInTheDocument();
    });

    it('handles mixed case input', () => {
      render(<BarcodeDisplay value="CrS25Wt3600001" />);
      const svg = document.querySelector('svg');
      expect(svg).toBeInTheDocument();
    });
  });

  describe('Whitespace Handling', () => {
    it('trims leading whitespace', () => {
      render(<BarcodeDisplay value="  CRS25WT3600001" />);
      const svg = document.querySelector('svg');
      expect(svg).toBeInTheDocument();
    });

    it('trims trailing whitespace', () => {
      render(<BarcodeDisplay value="CRS25WT3600001  " />);
      const svg = document.querySelector('svg');
      expect(svg).toBeInTheDocument();
    });

    it('trims both leading and trailing whitespace', () => {
      render(<BarcodeDisplay value="  CRS25WT3600001  " />);
      const svg = document.querySelector('svg');
      expect(svg).toBeInTheDocument();
    });
  });
});

