import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { QrCodeIcon, CameraIcon, XMarkIcon, ArrowRightIcon } from '@heroicons/react/24/outline';
import audioFeedbackService from '../services/audioFeedbackService';
import barcodeScanningService from '../services/barcodeScanningService';
// import { barcodePerformanceService } from '../services/barcodePerformanceService'; // DISABLED
const barcodePerformanceService = { recordScanMetrics: () => {}, checkPerformanceAlerts: () => {} }; // Mock

interface BarcodeScannerProps {
  onScanSuccess: (barcode: string) => void;
  onScanError: (error: string) => void;
  onManualEntry: (barcode: string) => void;
  className?: string;
  autoStart?: boolean;
}

interface CameraDevice {
  id: string;
  label: string;
}

export default function BarcodeScanner({
  onScanSuccess,
  onScanError,
  onManualEntry,
  className = '',
  autoStart = false
}: BarcodeScannerProps) {
  const [isScanning, setIsScanning] = useState(false);
  const [cameras, setCameras] = useState<CameraDevice[]>([]);
  const [selectedCamera, setSelectedCamera] = useState<string>('');
  const [manualBarcode, setManualBarcode] = useState('');
  const [scanStatus, setScanStatus] = useState<'idle' | 'scanning' | 'success' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState('');
  const [errorCount, setErrorCount] = useState(0);
  const [maxErrors] = useState(5);
  const [scanMode, setScanMode] = useState<'camera' | 'manual' | 'usb'>('camera' as 'camera' | 'manual' | 'usb');
  const usbInputRef = useRef<HTMLInputElement>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [maxRetries] = useState(3);
  const [isCameraActive, setIsCameraActive] = useState(false);
  
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const videoContainerRef = useRef<HTMLDivElement>(null);
  const scannerElementIdRef = useRef<string>(`barcode-scanner-video-${Math.random().toString(36).slice(2)}`);

  // Initialize audio feedback service
  useEffect(() => {
    audioFeedbackService.initialize();
    return () => {
      audioFeedbackService.dispose();
    };
  }, []);

  // Initialize camera devices
  useEffect(() => {
    const initializeCameras = async () => {
      try {
        if (videoContainerRef.current) {
          const html5QrCode = new Html5Qrcode(scannerElementIdRef.current);
          scannerRef.current = html5QrCode;
          
          const devices = await (Html5Qrcode as any).getCameras();
          setCameras(devices);
          
          if (devices.length > 0) {
            setSelectedCamera(devices[0].id);
          }
        }
      } catch (error) {
        console.error('Failed to initialize cameras:', error);
        setErrorMessage('Failed to access camera. Please check permissions.');
        audioFeedbackService.playError();
      }
    };

    initializeCameras();

    return () => {
      if (scannerRef.current && isScanning) {
        scannerRef.current.stop().catch(console.error);
      }
      setIsCameraActive(false);
    };
  }, []);

  // Auto-start camera if requested
  useEffect(() => {
    if (autoStart && selectedCamera && !isScanning && cameras.length > 0) {
      startScanning();
    }
  }, [autoStart, selectedCamera, isScanning, cameras.length]);

  // Start scanning
  const startScanning = useCallback(async () => {
    if (!scannerRef.current || !selectedCamera) {
      setErrorMessage('No camera selected or scanner not initialized');
      audioFeedbackService.playError();
      return;
    }

    const scanStartTime = performance.now();
    let cameraInitTime = 0;
    let barcodeDetectionTime = 0;
    let validationTime = 0;

    try {
      setIsScanning(true);
      setScanStatus('scanning');
      setErrorMessage('');
      setIsCameraActive(false);
      
      // Play scan start sound
      audioFeedbackService.playScan();

      const cameraInitStart = performance.now();
      try {
        await scannerRef.current.start(
          { deviceId: { exact: selectedCamera } } as any,
          {
            fps: 10,
            qrbox: { width: 250, height: 250 },
            aspectRatio: 1.0,
            disableFlip: false
          },
          (decodedText: string) => {
            const detectionStart = performance.now();
            barcodeDetectionTime = detectionStart - scanStartTime;
            
            // Validate barcode format (CRSYYFBPP#####)
            const validationStart = performance.now();
            if (isValidBarcode(decodedText)) {
              const validationEnd = performance.now();
              validationTime = validationEnd - validationStart;
              
              setScanStatus('success');
              audioFeedbackService.playSuccess();
              
              // Record successful scan metrics
              const totalTime = performance.now() - scanStartTime;
              barcodePerformanceService.recordScanMetrics({
                scanTime: totalTime,
                cameraInitTime,
                barcodeDetectionTime,
                validationTime,
                totalProcessingTime: totalTime,
                scanMode: 'camera',
                success: true,
                timestamp: Date.now()
              });
              
              onScanSuccess(decodedText);
              stopScanning();
            } else {
              const validationEnd = performance.now();
              validationTime = validationEnd - validationStart;
              
              setScanStatus('error');
              const validation = barcodeScanningService.validateBarcodeFormat(decodedText);
              setErrorMessage(validation.error || 'Invalid barcode format. Expected: CRSYYFBPP#####');
              audioFeedbackService.playError();
              
              // Record failed scan metrics
              const totalTime = performance.now() - scanStartTime;
              barcodePerformanceService.recordScanMetrics({
                scanTime: totalTime,
                cameraInitTime,
                barcodeDetectionTime,
                validationTime,
                totalProcessingTime: totalTime,
                scanMode: 'camera',
                success: false,
                errorType: 'validation_failed',
                timestamp: Date.now()
              });
            }
          },
          (error: any) => {
            console.log('Scan error:', error);
            handleScanError(error);
            
            // Record error metrics
            const totalTime = performance.now() - scanStartTime;
            barcodePerformanceService.recordScanMetrics({
              scanTime: totalTime,
              cameraInitTime,
              barcodeDetectionTime,
              validationTime,
              totalProcessingTime: totalTime,
              scanMode: 'camera',
              success: false,
              errorType: error.name || 'scan_error',
              timestamp: Date.now()
            });
          }
        );
        setIsCameraActive(true);
      } catch (primaryErr) {
        // Fallback to rear camera by facingMode
        console.warn('Primary camera start failed, falling back to facingMode: environment', primaryErr);
        await scannerRef.current.start(
          { facingMode: { exact: 'environment' } } as any,
          {
            fps: 10,
            qrbox: { width: 250, height: 250 },
            aspectRatio: 1.0,
            disableFlip: false
          },
          (decodedText: string) => {
            const detectionStart = performance.now();
            barcodeDetectionTime = detectionStart - scanStartTime;
            const validationStart = performance.now();
            if (isValidBarcode(decodedText)) {
              const validationEnd = performance.now();
              validationTime = validationEnd - validationStart;
              setScanStatus('success');
              audioFeedbackService.playSuccess();
              const totalTime = performance.now() - scanStartTime;
              barcodePerformanceService.recordScanMetrics({
                scanTime: totalTime,
                cameraInitTime,
                barcodeDetectionTime,
                validationTime,
                totalProcessingTime: totalTime,
                scanMode: 'camera',
                success: true,
                timestamp: Date.now()
              });
              onScanSuccess(decodedText);
              stopScanning();
            }
          },
          (error: any) => {
            console.log('Scan error (fallback):', error);
            handleScanError(error);
          }
        );
        setIsCameraActive(true);
      }
      
      cameraInitTime = performance.now() - cameraInitStart;
    } catch (err: any) {
      console.error('Failed to start scanning:', err);
      setErrorMessage(err?.message || 'Failed to start camera');
      setIsCameraActive(false);
      setIsScanning(false);
    }
  }, [selectedCamera]);

  const stopScanning = useCallback(async () => {
    if (!scannerRef.current) return;
    try {
      await scannerRef.current.stop();
      setIsScanning(false);
      setScanStatus('idle');
      setIsCameraActive(false);
    } catch (error) {
      console.error('Failed to stop scanning:', error);
    }
  }, []);

  const resetErrorState = useCallback(() => {
    setErrorMessage('');
    setErrorCount(0);
    setRetryCount(0);
  }, []);

  const isValidBarcode = (text: string) => {
    // CRSYYFBPP##### where F=[W|B], B=[T|W|B], PP in (36,40,60,72,144)
    return /^CRS\d{2}[WB][TWB](36|40|60|72|144)\d{5}$/.test(text.trim());
  };

  // Enhanced error handling
  const handleScanError = useCallback((error: any) => {
    const newErrorCount = errorCount + 1;
    setErrorCount(newErrorCount);
    
    // Check if we should fallback to manual entry
    if (newErrorCount >= maxErrors) {
      setScanMode('manual');
      setErrorMessage('Camera scanning failed multiple times. Please use manual entry.');
      audioFeedbackService.playError();
      onScanError('Camera scanning failed. Please use manual entry.');
      return;
    }
    
    // Don't show every scan error to user, only critical ones
    if (error.name === 'NotFoundException') {
      // This is normal - no barcode found in frame
      return;
    }
    
    // Show critical errors
    if (error.name === 'NotAllowedError') {
      setErrorMessage('Camera access denied. Please check permissions and try again.');
      audioFeedbackService.playError();
    } else if (error.name === 'NotFoundError') {
      setErrorMessage('No camera found. Please check your device.');
      audioFeedbackService.playError();
    } else if (error.name === 'NotSupportedError') {
      setErrorMessage('Camera not supported. Please use manual entry.');
      audioFeedbackService.playError();
      setScanMode('manual');
    }
  }, [errorCount, maxErrors, onScanError]);

  // Retry mechanism
  const retryScanning = useCallback(async () => {
    if (retryCount >= maxRetries) {
      setErrorMessage('Maximum retry attempts reached. Please use manual entry.');
      setScanMode('manual');
      return;
    }
    
    setRetryCount(prev => prev + 1);
    setErrorMessage('');
    setScanStatus('idle');
    
    // Wait a bit before retrying
    setTimeout(() => {
      startScanning();
    }, 1000);
  }, [retryCount, maxRetries]);

  // Handle manual/USB barcode submission
  const handleManualSubmit = () => {
    if (manualBarcode.trim()) {
      const startTime = performance.now();
      
      const validation = barcodeScanningService.validateBarcodeFormat(manualBarcode.trim());
      const validationTime = performance.now() - startTime;
      
      if (validation.isValid) {
        audioFeedbackService.playSuccess();
        
        // Record successful manual entry metrics
        const totalTime = performance.now() - startTime;
        barcodePerformanceService.recordScanMetrics({
          scanTime: totalTime,
          cameraInitTime: 0,
          barcodeDetectionTime: 0,
          validationTime,
          totalProcessingTime: totalTime,
          scanMode: (scanMode as string) as any,
          success: true,
          timestamp: Date.now()
        });
        
        onManualEntry(manualBarcode.trim());
        setManualBarcode('');
      } else {
        setErrorMessage(validation.error || 'Invalid barcode format. Expected: CRSYYFBPP#####');
        audioFeedbackService.playError();
        
        // Record failed manual entry metrics
        const totalTime = performance.now() - startTime;
        barcodePerformanceService.recordScanMetrics({
          scanTime: totalTime,
          cameraInitTime: 0,
          barcodeDetectionTime: 0,
          validationTime,
          totalProcessingTime: totalTime,
          scanMode: (scanMode as string) as any,
          success: false,
          errorType: 'validation_failed',
          timestamp: Date.now()
        });
      }
    }
  };

  // Focus USB input when mode switches to usb
  useEffect(() => {
    if ((scanMode as string) === 'usb' && usbInputRef.current) {
      usbInputRef.current.focus();
    }
  }, [scanMode]);

  // Handle camera selection change
  const handleCameraChange = (cameraId: string) => {
    setSelectedCamera(cameraId);
    if (isScanning) {
      stopScanning().then(() => {
        setTimeout(() => startScanning(), 500);
      });
    }
  };

  return (
    <div className={`space-y-4 ${className}`}>
      {/* Scan Mode Toggle - persistent across modes */}
      <div className="flex space-x-2">
        <button
          onClick={() => {
            setScanMode('camera');
            resetErrorState();
          }}
          className={`px-3 py-1 rounded text-sm ${
            (scanMode as string) === 'camera' 
              ? 'bg-primary-100 text-primary-800' 
              : 'bg-gray-100 text-gray-600'
          }`}
        >
          Camera
        </button>
        <button
          onClick={() => {
            setScanMode('manual');
            resetErrorState();
          }}
          className={`px-3 py-1 rounded text-sm ${
            (scanMode as string) === 'manual' 
              ? 'bg-primary-100 text-primary-800' 
              : 'bg-gray-100 text-gray-600'
          }`}
        >
          Manual
        </button>
        <button
          onClick={() => {
            setScanMode('usb');
            resetErrorState();
          }}
          className={`px-3 py-1 rounded text-sm ${
            (scanMode as string) === 'usb' 
              ? 'bg-primary-100 text-primary-800' 
              : 'bg-gray-100 text-gray-600'
          }`}
        >
          USB Scanner
        </button>
      </div>
      {/* Camera Selection */}
      {scanMode === 'camera' && (
        <div className="card">
          <h3 className="text-lg font-medium text-gray-900 mb-4">Camera Selection</h3>
          <div className="space-y-3">
            <label htmlFor="camera-select" className="label">
              Select Camera
            </label>
            <select
              id="camera-select"
              value={selectedCamera}
              onChange={(e) => handleCameraChange(e.target.value)}
              className="input"
              disabled={isScanning}
            >
              {cameras.map((camera) => (
                <option key={camera.id} value={camera.id}>
                  {camera.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {/* Video Container */}
      {scanMode === 'camera' && (
        <div className="card">
        <div className="text-center">
          <div 
            ref={videoContainerRef}
            className="mx-auto bg-gray-100 rounded-lg overflow-hidden mb-4 relative"
            style={{ width: '320px', height: '240px' }}
          >
            <div id={scannerElementIdRef.current} className="w-full h-full" />
            {/* Overlay (sibling), not inside scanner element */}
            {!isCameraActive && (
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="text-center">
                  <CameraIcon className="h-16 w-16 text-gray-400 mx-auto mb-2" />
                  <p className="text-sm text-gray-500">Camera preview will appear here</p>
                </div>
              </div>
            )}
            {isScanning && !isCameraActive && (
              <div className="absolute inset-0 bg-gray-900/60 rounded flex items-center justify-center">
                <div className="text-white text-center">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-white mx-auto mb-2"></div>
                  <p className="text-sm">Starting camera...</p>
                </div>
              </div>
            )}
          </div>
          
          <div className="space-y-3">
            <div className="flex items-center">
              <h3 className="text-lg font-medium text-gray-900">
                {scanStatus === 'scanning' ? 'Scanning...' : 'Ready to Scan'}
              </h3>
            </div>
            
            {scanStatus === 'scanning' && (
              <p className="text-gray-600">
                Position the barcode within the scanning area
              </p>
            )}
            
            {scanStatus === 'success' && (
              <p className="text-success-600 font-medium">
                ✓ Barcode scanned successfully!
              </p>
            )}
            
            {scanStatus === 'error' && (
              <div className="space-y-2">
                <p className="text-error-600 font-medium">
                  {errorMessage}
                </p>
                {errorCount > 0 && errorCount < maxErrors && (
                  <p className="text-sm text-gray-600">
                    Errors: {errorCount}/{maxErrors}
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="mt-6 space-x-3">
            {scanMode === 'camera' && (
              <>
                {!isScanning ? (
                  <button
                    onClick={startScanning}
                    disabled={!selectedCamera}
                    className="touch-button btn-primary"
                  >
                    <QrCodeIcon className="h-5 w-5 mr-2" />
                    Start Scanning
                  </button>
                ) : (
                  <button
                    onClick={stopScanning}
                    className="touch-button btn-secondary"
                  >
                    <XMarkIcon className="h-5 w-5 mr-2" />
                    Stop Scanning
                  </button>
                )}
                
                {/* Retry button for errors */}
                {scanStatus === 'error' && retryCount < maxRetries && (
                  <button
                    onClick={retryScanning}
                    className="touch-button btn-secondary"
                  >
                    <ArrowRightIcon className="h-5 w-5 mr-2" />
                    Retry ({retryCount}/{maxRetries})
                  </button>
                )}
                
                {/* Reset button */}
                {errorCount > 0 && (
                  <button
                    onClick={resetErrorState}
                    className="touch-button btn-secondary"
                  >
                    Reset
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </div>
      )}

      {/* Manual Entry */}
      {(scanMode as string) === 'manual' && (
        <div className="card">
          <h3 className="text-lg font-medium text-gray-900 mb-4">Manual Entry</h3>
          <div className="space-y-4">
            <div className="form-group">
              <label htmlFor="manual-barcode" className="label">
                Panel Barcode
              </label>
              <input
                type="text"
                id="manual-barcode"
                value={manualBarcode}
                onChange={(e) => setManualBarcode(e.target.value)}
                className="input"
                placeholder="Enter barcode manually (CRS25WT3600001)"
                onKeyPress={(e) => e.key === 'Enter' && handleManualSubmit()}
                autoFocus
              />
            </div>
            <div className="flex space-x-3">
              <button 
                onClick={handleManualSubmit}
                disabled={!manualBarcode.trim()}
                className="touch-button btn-primary"
              >
                <QrCodeIcon className="h-5 w-5 mr-2" />
                Submit Barcode
              </button>
              <button
                onClick={() => {
                  setScanMode('camera');
                  resetErrorState();
                }}
                className="touch-button btn-secondary"
              >
                <CameraIcon className="h-5 w-5 mr-2" />
                Try Camera
              </button>
            </div>
          </div>
        </div>
      )}

      {/* USB Scanner (Keyboard Wedge) */}
      {(scanMode as string) === 'usb' && (
        <div className="card">
          <h3 className="text-lg font-medium text-gray-900 mb-4">USB Scanner</h3>
          <div className="space-y-4">
            <div className="form-group">
              <label htmlFor="usb-barcode" className="label">
                Scan with USB Barcode Scanner
              </label>
              <input
                type="text"
                id="usb-barcode"
                ref={usbInputRef}
                value={manualBarcode}
                onChange={(e) => setManualBarcode(e.target.value)}
                className="input"
                placeholder="Scan (e.g., CRS25WT3600001)"
                onKeyPress={(e) => e.key === 'Enter' && handleManualSubmit()}
                autoFocus
              />
            </div>
            <div className="flex space-x-3">
              <button 
                onClick={handleManualSubmit}
                disabled={!manualBarcode.trim()}
                className="touch-button btn-primary"
              >
                <QrCodeIcon className="h-5 w-5 mr-2" />
                Submit Scan
              </button>
              <button
                onClick={() => {
                  setScanMode('camera');
                  resetErrorState();
                }}
                className="touch-button btn-secondary"
              >
                <CameraIcon className="h-5 w-5 mr-2" />
                Try Camera
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Error Display */}
      {errorMessage && (
        <div className="card bg-error-50 border-error-200">
          <div className="flex items-center">
            <XMarkIcon className="h-5 w-5 text-error-600 mr-2" />
            <span className="text-error-800">{errorMessage}</span>
          </div>
        </div>
      )}
    </div>
  );
}
