import React, { useEffect, useRef, useState } from 'react';
import JsBarcode from 'jsbarcode';

interface BarcodeDisplayProps {
  value: string;
  width?: number;
  height?: number;
  format?: string;
  displayValue?: boolean;
  className?: string;
}

/**
 * PRD Barcode Format: CRSYYFBPP#####
 * - CRS: Crossroads Solar (company prefix)
 * - YY: Year (2 digits, e.g., 25 for 2025)
 * - F: Frame type (W=silver, B=black)
 * - B: Backsheet type (T=transparent, W=white, B=black)
 * - PP: Panel type (36, 40, 60, 72, 144)
 * - #####: Sequential number (4-6 alphanumeric characters, A-Z and 0-9)
 * 
 * Length: 13-17 characters depending on panel type and sequence
 */
const PRD_BARCODE_REGEX = /^CRS\d{2}[WB][TWB](36|40|60|72|144)[A-Z0-9]{4,6}$/;
const PRD_MIN_LENGTH = 13;
const PRD_MAX_LENGTH = 17;

// Check if JsBarcode library is available
const isJsBarcodeAvailable = (): boolean => {
  return typeof JsBarcode === 'function';
};

/**
 * BarcodeDisplay Component
 * Generates a scannable barcode (Code128 format) from a PRD-compliant panel barcode
 * Suitable for scanning by EL and Sun simulator machines
 */
export default function BarcodeDisplay({
  value,
  width = 2,
  height = 60,
  format = 'CODE128',
  displayValue = true,
  className = ''
}: BarcodeDisplayProps) {
  const barcodeRef = useRef<SVGSVGElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [libraryLoaded, setLibraryLoaded] = useState<boolean>(true);

  // Validate barcode against PRD spec
  const isValidPrdBarcode = (barcode: string | null | undefined): boolean => {
    if (!barcode || typeof barcode !== 'string') {
      return false;
    }
    const trimmed = barcode.trim().toUpperCase();
    
    // Check length bounds
    if (trimmed.length < PRD_MIN_LENGTH || trimmed.length > PRD_MAX_LENGTH) {
      return false;
    }
    
    // Validate against PRD format regex
    return PRD_BARCODE_REGEX.test(trimmed);
  };

  // Check library availability on mount
  useEffect(() => {
    if (!isJsBarcodeAvailable()) {
      console.error('JsBarcode library not loaded');
      setLibraryLoaded(false);
      setError('Barcode library not available');
    }
  }, []);

  useEffect(() => {
    // Skip if library not loaded
    if (!libraryLoaded) {
      return;
    }

    // Reset error state when value changes
    setError(null);

    if (!barcodeRef.current) {
      return;
    }

    // Validate barcode value against PRD spec
    if (!isValidPrdBarcode(value)) {
      console.warn('Barcode does not match PRD format:', value);
      setError('Invalid barcode format');
      barcodeRef.current.innerHTML = '';
      return;
    }

    const normalizedValue = value.trim().toUpperCase();

    try {
      // Clear previous barcode
      barcodeRef.current.innerHTML = '';
      
      // Generate barcode
      JsBarcode(barcodeRef.current, normalizedValue, {
        format: format,
        width: width,
        height: height,
        displayValue: displayValue,
        fontSize: 12,
        margin: 5,
        background: '#ffffff',
        lineColor: '#000000'
      });

      // Verify barcode was actually rendered
      requestAnimationFrame(() => {
        if (barcodeRef.current && barcodeRef.current.children.length === 0) {
          setError('Barcode failed to render');
        }
      });
    } catch (err: any) {
      console.error('Error generating barcode:', err);
      setError('Failed to generate barcode');
      if (barcodeRef.current) {
        barcodeRef.current.innerHTML = '';
      }
    }
  }, [value, format, width, height, displayValue, libraryLoaded]);

  // Don't render if library not loaded
  if (!libraryLoaded) {
    return (
      <div className={`flex flex-col items-center ${className}`}>
        <div className="text-xs text-gray-500 p-2">
          Loading...
        </div>
      </div>
    );
  }

  // Don't render if no valid value
  if (!isValidPrdBarcode(value)) {
    return null;
  }

  // Show error state if barcode generation failed
  if (error) {
    return (
      <div className={`flex flex-col items-center ${className}`}>
        <div className="text-xs text-red-600 p-2 bg-red-50 rounded border border-red-200">
          Barcode Error
        </div>
      </div>
    );
  }

  return (
    <div className={`flex flex-col items-center ${className}`}>
      <svg 
        ref={barcodeRef} 
        className="max-w-full"
        style={{ minHeight: `${height}px` }}
        aria-label={`Barcode for ${value}`}
      />
    </div>
  );
}
