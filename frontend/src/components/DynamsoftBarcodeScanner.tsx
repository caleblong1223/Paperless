import { useState, useEffect, useRef } from 'react';
import { CameraIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { BarcodeReader } from 'dynamsoft-javascript-barcode';
import audioFeedbackService from '../services/audioFeedbackService';

// Dynamsoft license key (you'll need to get one from https://www.dynamsoft.com/customer/license/trialLicense)
// For now using public trial key
BarcodeReader.license = 'DLS2eyJoYW5kc2hha2VDb2RlIjoiMjAwMDAxLTE2NDk4Mjk3OTI2MzUiLCJvcmdhbml6YXRpb25JRCI6IjIwMDAwMSIsInNlc3Npb25QYXNzd29yZCI6IndTcGR6Vm05WDJrcEQ5YUoifQ==';

interface DynamsoftBarcodeScannerProps {
  onScanSuccess: (barcode: string) => void;
  onScanError?: (error: string) => void;
  onManualEntry: (barcode: string) => void;
  className?: string;
}

export default function DynamsoftBarcodeScanner({
  onScanSuccess,
  onScanError: _onScanError,
  onManualEntry,
  className = ''
}: DynamsoftBarcodeScannerProps) {
  const [isScanning, setIsScanning] = useState(false);
  const [manualBarcode, setManualBarcode] = useState('');
  const [scanMode, setScanMode] = useState<'camera' | 'manual' | 'usb'>('camera');
  const [errorMessage, setErrorMessage] = useState('');
  const [isInitialized, setIsInitialized] = useState(false);
  
  const readerRef = useRef<BarcodeReader | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const usbInputRef = useRef<HTMLInputElement>(null);

  // Initialize audio and Dynamsoft
  useEffect(() => {
    audioFeedbackService.initialize();
    initializeDynamsoft();
  }, []);

  const initializeDynamsoft = async () => {
    try {
      console.log('[Dynamsoft] Initializing...');
      const reader = await BarcodeReader.createInstance();
      
      // Configure for all common barcode formats
      const settings = await reader.getRuntimeSettings();
      settings.barcodeFormatIds = 
        BarcodeReader.EnumBarcodeFormat.BF_CODE_128 |
        BarcodeReader.EnumBarcodeFormat.BF_CODE_39 |
        BarcodeReader.EnumBarcodeFormat.BF_CODE_93 |
        BarcodeReader.EnumBarcodeFormat.BF_CODABAR |
        BarcodeReader.EnumBarcodeFormat.BF_EAN_13 |
        BarcodeReader.EnumBarcodeFormat.BF_EAN_8 |
        BarcodeReader.EnumBarcodeFormat.BF_UPC_A |
        BarcodeReader.EnumBarcodeFormat.BF_UPC_E |
        BarcodeReader.EnumBarcodeFormat.BF_QR_CODE |
        BarcodeReader.EnumBarcodeFormat.BF_DATAMATRIX |
        BarcodeReader.EnumBarcodeFormat.BF_PDF417;
      
      settings.expectedBarcodesCount = 1;
      settings.timeout = 10000; // 10 second timeout per frame
      
      await reader.updateRuntimeSettings(settings);
      readerRef.current = reader;
      setIsInitialized(true);
      console.log('[Dynamsoft] ✅ Initialized successfully');
    } catch (error: any) {
      console.error('[Dynamsoft] Initialization error:', error);
      setErrorMessage('Failed to initialize barcode reader: ' + error.message);
    }
  };

  const startScanning = async () => {
    if (!readerRef.current || !videoRef.current) {
      setErrorMessage('Scanner not initialized');
      return;
    }

    try {
      setErrorMessage('');
      setIsScanning(true);
      audioFeedbackService.playScan();
      
      // Get all available cameras
      const devices = await navigator.mediaDevices.enumerateDevices();
      const videoDevices = devices.filter(device => device.kind === 'videoinput');
      
      console.log('[Dynamsoft] Available cameras:', videoDevices.length);
      
      // Find back camera (environment facing)
      let selectedDeviceId: string | undefined;
      const backCamera = videoDevices.find(device => 
        device.label.toLowerCase().includes('back') || 
        device.label.toLowerCase().includes('rear') ||
        device.label.toLowerCase().includes('environment')
      );
      
      if (backCamera) {
        selectedDeviceId = backCamera.deviceId;
        console.log('[Dynamsoft] Using back camera:', backCamera.label);
      } else if (videoDevices.length > 0) {
        // Fallback to first available camera
        selectedDeviceId = videoDevices[0].deviceId;
        console.log('[Dynamsoft] No back camera found, using:', videoDevices[0].label);
      }
      
      // Request MAXIMUM resolution with forced back camera
      const constraints: MediaStreamConstraints = {
        video: selectedDeviceId ? {
          deviceId: { exact: selectedDeviceId }, // Force specific camera
          width: { ideal: 3840, min: 1920 }, // Force 4K or minimum 1080p
          height: { ideal: 2160, min: 1080 },
          frameRate: { ideal: 60, min: 30 },
          aspectRatio: { ideal: 16/9 }
        } : {
          facingMode: { exact: 'environment' }, // Force back camera if no device ID
          width: { ideal: 3840, min: 1920 },
          height: { ideal: 2160, min: 1080 },
          frameRate: { ideal: 60, min: 30 },
          aspectRatio: { ideal: 16/9 }
        }
      };
      
      console.log('[Dynamsoft] Requesting camera with constraints:', constraints);
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      
      // Log actual resolution obtained
      const videoTrack = stream.getVideoTracks()[0];
      const settings = videoTrack.getSettings();
      console.log('[Dynamsoft] Camera resolution:', settings.width, 'x', settings.height);
      console.log('[Dynamsoft] Camera facing mode:', settings.facingMode);
      
      videoRef.current.srcObject = stream;
      await videoRef.current.play();
      
      console.log('[Dynamsoft] Camera started, beginning scan...');
      
      // Start continuous scanning
      scanFrame();
      
    } catch (error: any) {
      console.error('[Dynamsoft] Camera error:', error);
      setErrorMessage(error.message || 'Failed to start camera');
      audioFeedbackService.playError();
      setIsScanning(false);
    }
  };

  const scanFrame = async () => {
    if (!isScanning || !readerRef.current || !videoRef.current) return;
    
    try {
      const results = await readerRef.current.decode(videoRef.current);
      
      if (results && results.length > 0) {
        const barcode = results[0].barcodeText;
        console.log('[Dynamsoft] ✅ Detected:', barcode);
        audioFeedbackService.playSuccess();
        onScanSuccess(barcode);
        stopScanning();
        return;
      }
      
      // Continue scanning
      if (isScanning) {
        requestAnimationFrame(scanFrame);
      }
    } catch (error) {
      // Continue scanning even on errors
      if (isScanning) {
        requestAnimationFrame(scanFrame);
      }
    }
  };

  const stopScanning = () => {
    setIsScanning(false);
    
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach(track => track.stop());
      videoRef.current.srcObject = null;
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

  // Cleanup
  useEffect(() => {
    return () => {
      stopScanning();
      if (readerRef.current) {
        readerRef.current.destroyContext();
      }
    };
  }, []);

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
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
            <p className="text-sm text-blue-800 mb-2">
              <strong>Dynamsoft Professional Scanner</strong>
            </p>
            <p className="text-xs text-blue-700">
              Industrial-grade barcode detection with advanced camera controls.
              {!isInitialized && ' Initializing...'}
            </p>
          </div>

          {/* Video Preview */}
          <div className="relative bg-black rounded-lg overflow-hidden" style={{ aspectRatio: '4/3' }}>
            <video
              ref={videoRef}
              className="w-full h-full object-cover"
              playsInline
              muted
            />
            
            {isScanning && (
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <div className="w-64 h-64 border-4 border-green-500 rounded-lg">
                  <div className="absolute top-0 left-0 w-8 h-8 border-t-4 border-l-4 border-green-500"></div>
                  <div className="absolute top-0 right-0 w-8 h-8 border-t-4 border-r-4 border-green-500"></div>
                  <div className="absolute bottom-0 left-0 w-8 h-8 border-b-4 border-l-4 border-green-500"></div>
                  <div className="absolute bottom-0 right-0 w-8 h-8 border-b-4 border-r-4 border-green-500"></div>
                </div>
              </div>
            )}
          </div>

          {!isScanning ? (
            <button
              onClick={startScanning}
              disabled={!isInitialized}
              className="w-full bg-blue-600 hover:bg-blue-700 text-white font-medium py-3 px-4 rounded-lg flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <CameraIcon className="h-5 w-5 mr-2" />
              {isInitialized ? 'Start Scanning' : 'Initializing...'}
            </button>
          ) : (
            <div className="space-y-4">
              <div className="bg-green-50 border-2 border-green-400 rounded-lg p-3">
                <p className="text-sm font-bold text-green-900">
                  🔍 Scanning with Dynamsoft...
                </p>
                <p className="text-xs text-green-700">
                  Position barcode in the green frame
                </p>
              </div>
              
              <button
                onClick={stopScanning}
                className="w-full bg-red-600 hover:bg-red-700 text-white font-medium py-3 px-4 rounded-lg flex items-center justify-center"
              >
                <XMarkIcon className="h-5 w-5 mr-2" />
                Stop Camera
              </button>
            </div>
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

