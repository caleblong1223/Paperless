import React, { useState, useEffect, useRef } from 'react';
import { CameraIcon, XMarkIcon } from '@heroicons/react/24/outline';
import audioFeedbackService from '../services/audioFeedbackService';
import { Html5Qrcode } from 'html5-qrcode';

interface BarcodeScannerProps {
  onScanSuccess: (barcode: string) => void;
  onScanError?: (error: string) => void;
  onManualEntry: (barcode: string) => void;
  className?: string;
  autoStart?: boolean;
}

export default function BarcodeScanner({
  onScanSuccess,
  onScanError: _onScanError,
  onManualEntry,
  className = '',
  autoStart: _autoStart = false
}: BarcodeScannerProps) {
  const [isScanning, setIsScanning] = useState(false);
  const [manualBarcode, setManualBarcode] = useState('');
  const [usbBarcode, setUsbBarcode] = useState('');
  const [scanMode, setScanMode] = useState<'camera' | 'manual' | 'usb'>('usb');
  const [errorMessage, setErrorMessage] = useState('');
  
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const usbInputRef = useRef<HTMLInputElement>(null);

  // Initialize audio
  useEffect(() => {
    audioFeedbackService.initialize();
  }, []);

  // Initialize scanner
  useEffect(() => {
    if (scanMode === 'camera') {
      const scanner = new Html5Qrcode('barcode-reader');
      scannerRef.current = scanner;
      
      return () => {
        if (scannerRef.current && isScanning) {
          scannerRef.current.stop().catch(console.error);
        }
      };
    }
  }, [scanMode]);

  // Start camera scanning
  const startScanning = async () => {
    if (!scannerRef.current) return;
    
    try {
      setErrorMessage('');
      await scannerRef.current.start(
        { facingMode: 'environment' },
        {
          fps: 10,
          qrbox: { width: 250, height: 250 }
        },
        (decodedText) => {
          console.log('[BarcodeScanner] Detected:', decodedText);
          audioFeedbackService.playSuccess();
          onScanSuccess(decodedText);
          stopScanning();
        },
        (errorMessage) => {
          // Silent - scanning errors are normal
        }
      );
      setIsScanning(true);
      audioFeedbackService.playScan();
    } catch (error: any) {
      console.error('[BarcodeScanner] Start error:', error);
      setErrorMessage(error.message || 'Failed to start camera');
      audioFeedbackService.playError();
    }
  };

  // Stop camera scanning
  const stopScanning = async () => {
    if (scannerRef.current && isScanning) {
      try {
        await scannerRef.current.stop();
        setIsScanning(false);
      } catch (error) {
        console.error('[BarcodeScanner] Stop error:', error);
      }
    }
  };

  // Handle manual entry
  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = manualBarcode.trim();
    if (trimmed) {
      audioFeedbackService.playSuccess();
      onManualEntry(trimmed);
      setManualBarcode('');
    }
  };

  // Handle USB scanner
  const handleUsbInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const scanned = e.target.value.trim();
    if (scanned) {
      audioFeedbackService.playSuccess();
      onScanSuccess(scanned);
      e.target.value = '';
    }
  };

  // Focus USB input
  useEffect(() => {
    if (scanMode === 'usb' && usbInputRef.current) {
      usbInputRef.current.focus();
    }
  }, [scanMode]);

  return (
    <div className={`barcode-scanner ${className}`}>
      {/* Mode Selection */}
      <div className="flex space-x-2 mb-4">
        <button
          onClick={() => setScanMode('camera')}
          className={`flex-1 py-2 px-4 rounded-lg font-medium ${
            scanMode === 'camera'
              ? 'bg-blue-600 text-white'
              : 'bg-gray-200 text-gray-700'
          }`}
        >
          Camera
        </button>
        <button
          onClick={() => setScanMode('usb')}
          className={`flex-1 py-2 px-4 rounded-lg font-medium ${
            scanMode === 'usb'
              ? 'bg-blue-600 text-white'
              : 'bg-gray-200 text-gray-700'
          }`}
        >
          USB Scanner
        </button>
        <button
          onClick={() => setScanMode('manual')}
          className={`flex-1 py-2 px-4 rounded-lg font-medium ${
            scanMode === 'manual'
              ? 'bg-blue-600 text-white'
              : 'bg-gray-200 text-gray-700'
          }`}
        >
          Manual
        </button>
      </div>

      {/* Camera Mode */}
      {scanMode === 'camera' && (
        <div className="space-y-4">
          <div id="barcode-reader" className="w-full"></div>
          
          {!isScanning ? (
            <button
              onClick={startScanning}
              className="w-full bg-blue-600 hover:bg-blue-700 text-white font-medium py-3 px-4 rounded-lg flex items-center justify-center"
            >
              <CameraIcon className="h-5 w-5 mr-2" />
              Start Camera
            </button>
          ) : (
            <button
              onClick={stopScanning}
              className="w-full bg-red-600 hover:bg-red-700 text-white font-medium py-3 px-4 rounded-lg flex items-center justify-center"
            >
              <XMarkIcon className="h-5 w-5 mr-2" />
              Stop Camera
            </button>
          )}
        </div>
      )}

      {/* USB Scanner Mode */}
      {scanMode === 'usb' && (
        <div className="space-y-4">
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
            <p className="text-sm text-blue-800">
              Scan with your USB scanner - input will be automatically processed.
            </p>
          </div>
          <input
            ref={usbInputRef}
            type="text"
            onChange={handleUsbInput}
            placeholder="Waiting for USB scanner..."
            className="w-full px-4 py-3 border-2 border-blue-300 rounded-lg text-lg font-mono"
            autoFocus
          />
        </div>
      )}

      {/* Manual Entry Mode */}
      {scanMode === 'manual' && (
        <form onSubmit={handleManualSubmit} className="space-y-4">
          <input
            type="text"
            value={manualBarcode}
            onChange={(e) => setManualBarcode(e.target.value)}
            placeholder="Enter barcode manually"
            className="w-full px-4 py-3 border-2 border-gray-300 rounded-lg text-lg font-mono"
          />
          <button
            type="submit"
            className="w-full bg-blue-600 hover:bg-blue-700 text-white font-medium py-3 px-4 rounded-lg"
          >
            Submit
          </button>
        </form>
      )}

      {/* Error Message */}
      {errorMessage && (
        <div className="mt-4 bg-red-50 border border-red-200 rounded-lg p-4">
          <p className="text-sm text-red-800">{errorMessage}</p>
        </div>
      )}
    </div>
  );
}
