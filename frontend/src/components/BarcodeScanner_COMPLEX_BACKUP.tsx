import React, { useState, useEffect, useRef, useCallback } from 'react';
import { CameraIcon, XMarkIcon, ArrowRightIcon } from '@heroicons/react/24/outline';
import audioFeedbackService from '../services/audioFeedbackService';
import { 
  DecodeHintType, 
  BarcodeFormat,
  BinaryBitmap,
  HybridBinarizer,
  RGBLuminanceSource,
  MultiFormatReader
} from '@zxing/library';
import { createWorker } from 'tesseract.js';
import Quagga from '@ericblade/quagga2';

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
  const [scanStatus, setScanStatus] = useState<'idle' | 'scanning' | 'success' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState('');
  const [scanMode, setScanMode] = useState<'camera' | 'manual' | 'usb'>('camera');
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [lastScannedCode, setLastScannedCode] = useState<string>('');
  const [scanAttempts, setScanAttempts] = useState<number>(0);
  const [useOCR, setUseOCR] = useState(false);
  const [ocrWorker, setOcrWorker] = useState<any>(null);
  const [captureMode, setCaptureMode] = useState<'continuous' | 'snapshot'>('snapshot'); // Default to snapshot mode
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [capturedImageUrl, setCapturedImageUrl] = useState<string>('');
  
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const usbInputRef = useRef<HTMLInputElement>(null);
  const scanningIntervalRef = useRef<number | null>(null);
  const readerRef = useRef<MultiFormatReader | null>(null);

  // Initialize audio feedback service
  useEffect(() => {
    audioFeedbackService.initialize();
    return () => {
      stopCamera();
    };
  }, []);

  // Initialize OCR worker
  useEffect(() => {
    const initOCR = async () => {
      try {
        const worker = await createWorker();
        setOcrWorker(worker);
      } catch (error) {
        console.error('[BarcodeScanner] Failed to initialize OCR worker:', error);
      }
    };
    
    initOCR();
    
    // Cleanup
    return () => {
      if (ocrWorker) {
        ocrWorker.terminate();
      }
    };
  }, []);


  // Enhanced image preprocessing for Code 128
  const preprocessImage = (imageData: ImageData): ImageData => {
    const data = new Uint8ClampedArray(imageData.data);
    
    // Convert to grayscale and enhance contrast for Code 128
    for (let i = 0; i < data.length; i += 4) {
      // Convert to grayscale using luminance formula
      const gray = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
      
      // Enhance contrast for better barcode detection
      const enhanced = Math.min(255, Math.max(0, (gray - 128) * 1.5 + 128));
      
      data[i] = enhanced;     // Red
      data[i + 1] = enhanced; // Green  
      data[i + 2] = enhanced; // Blue
      // Alpha stays the same
    }
    
    return new ImageData(data, imageData.width, imageData.height);
  };

  // HIGH CONTRAST - Aggressive contrast enhancement
  const applyHighContrast = (imageData: ImageData): ImageData => {
    const data = new Uint8ClampedArray(imageData.data);
    
    for (let i = 0; i < data.length; i += 4) {
      const gray = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
      // Super aggressive contrast - push to extremes
      const enhanced = gray > 128 ? 255 : 0;
      
      data[i] = enhanced;
      data[i + 1] = enhanced;
      data[i + 2] = enhanced;
    }
    
    return new ImageData(data, imageData.width, imageData.height);
  };

  // SHARPEN - Edge enhancement for blurry barcodes
  const applySharpen = (imageData: ImageData): ImageData => {
    const data = new Uint8ClampedArray(imageData.data);
    const width = imageData.width;
    const height = imageData.height;
    const output = new Uint8ClampedArray(data);
    
    // Sharpen kernel
    const kernel = [
      0, -1, 0,
      -1, 5, -1,
      0, -1, 0
    ];
    
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        let r = 0, g = 0, b = 0;
        
        for (let ky = -1; ky <= 1; ky++) {
          for (let kx = -1; kx <= 1; kx++) {
            const idx = ((y + ky) * width + (x + kx)) * 4;
            const weight = kernel[(ky + 1) * 3 + (kx + 1)];
            r += data[idx] * weight;
            g += data[idx + 1] * weight;
            b += data[idx + 2] * weight;
          }
        }
        
        const outIdx = (y * width + x) * 4;
        output[outIdx] = Math.min(255, Math.max(0, r));
        output[outIdx + 1] = Math.min(255, Math.max(0, g));
        output[outIdx + 2] = Math.min(255, Math.max(0, b));
      }
    }
    
    return new ImageData(output, width, height);
  };

  // INVERT - For light barcodes on dark backgrounds
  const invertImage = (imageData: ImageData): ImageData => {
    const data = new Uint8ClampedArray(imageData.data);
    
    for (let i = 0; i < data.length; i += 4) {
      data[i] = 255 - data[i];       // Invert red
      data[i + 1] = 255 - data[i + 1]; // Invert green
      data[i + 2] = 255 - data[i + 2]; // Invert blue
    }
    
    return new ImageData(data, imageData.width, imageData.height);
  };

  // OCR scanning function for reading text directly
  const scanWithOCR = useCallback(async (imageData: ImageData) => {
    if (!ocrWorker) return null;
    
    try {
      // Convert ImageData to canvas for OCR
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      
      canvas.width = imageData.width;
      canvas.height = imageData.height;
      ctx.putImageData(imageData, 0, 0);
      
      // Use OCR to read text
      const result = await ocrWorker.recognize(canvas);
      const text = result.data.text;
      
      if (!text || text.trim().length === 0) return null;
      
      // Look for CRS pattern in the OCR text (more flexible pattern)
      const crsMatch = text.match(/CRS\d{2}[WB][TWB](?:36|40|60|72|144)\d{5}/);
      if (crsMatch) {
        return crsMatch[0];
      }
      
      // Also try a more flexible pattern for any CRS-like text
      const flexibleMatch = text.match(/CRS\d{2}[WB][TWB]\d{2,3}\d{5}/);
      if (flexibleMatch) {
        return flexibleMatch[0];
      }
      
      return null;
    } catch (error) {
      console.error('[BarcodeScanner] OCR error:', error);
      return null;
    }
  }, [ocrWorker]);

  // 🎯 QUAGGA DETECTION - Specialized 1D barcode scanner (Code 128, Code 39, etc.)
  const scanWithQuagga = useCallback(async (canvas: HTMLCanvasElement): Promise<string | null> => {
    return new Promise((resolve) => {
      try {
        console.log('[BarcodeScanner] 🎯 Starting Quagga analysis...');
        
        Quagga.decodeSingle({
          src: canvas.toDataURL('image/png'),
          numOfWorkers: 0,
          locate: true,
          decoder: {
            readers: [
              'code_128_reader',
              'code_39_reader',
              'code_39_vin_reader',
              'ean_reader',
              'ean_8_reader',
              'code_93_reader',
              'codabar_reader',
              'upc_reader',
              'upc_e_reader',
              'i2of5_reader'
            ],
            multiple: false
          },
          locator: {
            patchSize: 'medium',
            halfSample: false
          }
        }, (result) => {
          if (result && result.codeResult) {
            console.log('[BarcodeScanner] ✅ Quagga detected:', result.codeResult.code);
            resolve(result.codeResult.code || null);
          } else {
            console.log('[BarcodeScanner] Quagga found nothing');
            resolve(null);
          }
        });
      } catch (error) {
        console.error('[BarcodeScanner] Quagga error:', error);
        resolve(null);
      }
    });
  }, []);


  // 🌐 NATIVE BARCODE DETECTOR - Browser's built-in API (if available)
  const scanWithNativeDetector = useCallback(async (imageSource: HTMLCanvasElement | HTMLImageElement): Promise<string | null> => {
    try {
      if ('BarcodeDetector' in window) {
        console.log('[BarcodeScanner] 🌐 Trying native BarcodeDetector...');
        const barcodeDetector = new (window as any).BarcodeDetector({
          formats: [
            'code_128',
            'code_39',
            'code_93',
            'codabar',
            'ean_13',
            'ean_8',
            'itf',
            'upc_a',
            'upc_e',
            'qr_code',
            'data_matrix',
            'pdf417'
          ]
        });
        
        const barcodes = await barcodeDetector.detect(imageSource);
        if (barcodes && barcodes.length > 0) {
          console.log('[BarcodeScanner] ✅ Native detector found:', barcodes[0].rawValue);
          return barcodes[0].rawValue;
        }
        console.log('[BarcodeScanner] Native detector found nothing');
      } else {
        console.log('[BarcodeScanner] Native BarcodeDetector not available in this browser');
      }
      return null;
    } catch (error) {
      console.error('[BarcodeScanner] Native detector error:', error);
      return null;
    }
  }, []);


  // 📸 SNAPSHOT MODE - Capture and analyze a single high-quality frame
  const captureAndAnalyze = useCallback(async () => {
    if (!videoRef.current || !canvasRef.current) return;
    
    const video = videoRef.current;
    const canvas = canvasRef.current;
    
    if (video.readyState !== video.HAVE_ENOUGH_DATA) {
      setErrorMessage('Camera not ready. Please wait...');
      return;
    }
    
    setIsAnalyzing(true);
    setScanStatus('scanning');
    audioFeedbackService.playScan();
    
    const context = canvas.getContext('2d');
    if (!context) return;
    
    // Capture high-quality snapshot
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    
    console.log('[BarcodeScanner] 📸 Snapshot captured, analyzing with AI...');
    console.log('[BarcodeScanner] Canvas dimensions:', canvas.width, 'x', canvas.height);
    
    // Save the captured image for user inspection
    const imageUrl = canvas.toDataURL('image/png');
    setCapturedImageUrl(imageUrl);
    console.log('[BarcodeScanner] 📷 Captured image saved for inspection');
    
    const fullImageData = context.getImageData(0, 0, canvas.width, canvas.height);
    console.log('[BarcodeScanner] ImageData extracted:', fullImageData.width, 'x', fullImageData.height, 'bytes:', fullImageData.data.length);
    
    // SIMPLIFIED DETECTION - Only use Quagga (best for Code 128, won't crash tablet)
    console.log('[BarcodeScanner] 🎯 Trying Quagga (Code 128 specialist)...');
    const quaggaResult = await scanWithQuagga(canvas);
    if (quaggaResult) {
      console.log('[BarcodeScanner] ✅ Quagga SUCCESS:', quaggaResult);
      setIsAnalyzing(false);
      processDetectedBarcode(quaggaResult);
      return;
    }
    
    // Try OCR if enabled
    if (useOCR && ocrWorker) {
      console.log('[BarcodeScanner] 🤖 Trying OCR...');
      const ocrResult = await scanWithOCR(fullImageData);
      if (ocrResult) {
        console.log('[BarcodeScanner] ✅ OCR SUCCESS:', ocrResult);
        setIsAnalyzing(false);
        processDetectedBarcode(ocrResult);
        return;
      }
    }
    
    // Try Native BarcodeDetector (lightweight)
    if ('BarcodeDetector' in window) {
      console.log('[BarcodeScanner] 🌐 Trying Native BarcodeDetector...');
      const nativeResult = await scanWithNativeDetector(canvas);
      if (nativeResult) {
        console.log('[BarcodeScanner] ✅ Native detector SUCCESS:', nativeResult);
        setIsAnalyzing(false);
        processDetectedBarcode(nativeResult);
        return;
      }
    }
    
    // No barcode found
    console.log('[BarcodeScanner] ❌ No barcode detected');
    setIsAnalyzing(false);
    setScanStatus('error');
    setErrorMessage('⚠️ Camera scanning is not reliable for this barcode type. Please use USB Scanner mode (recommended) or Manual Entry.');
    audioFeedbackService.playError();
    
    setTimeout(() => {
      setScanStatus('idle');
      setErrorMessage('');
    }, 3000);
  }, [useOCR, ocrWorker, scanWithQuagga, scanWithNativeDetector, scanWithOCR]);

  // Enhanced scan function that tries both barcode detection and OCR
  const scanVideoFrameEnhanced = useCallback(async () => {
    if (!videoRef.current || !canvasRef.current) return;
    
    const video = videoRef.current;
    const canvas = canvasRef.current;
    
    if (video.readyState !== video.HAVE_ENOUGH_DATA) return;
    
    const context = canvas.getContext('2d');
    if (!context) return;
    
    // Set canvas size to match video
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    
    // Draw current frame
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    
    // Increment scan attempts
    setScanAttempts(prev => {
      const newAttempts = prev + 1;
      // Log every 20th attempt to show scanning is working
      if (newAttempts % 20 === 0) {
        console.log(`[BarcodeScanner] 🔍 Scanning... attempt ${newAttempts} (OCR: ${useOCR}, Reader: ${readerRef.current ? 'Ready' : 'Not Ready'})`);
      }
      return newAttempts;
    });
    
    // Get full frame for scanning
    const fullImageData = context.getImageData(0, 0, canvas.width, canvas.height);
    
    // Try OCR first if enabled
    if (useOCR && ocrWorker) {
      const ocrResult = await scanWithOCR(fullImageData);
      if (ocrResult) {
        console.log('[BarcodeScanner] ✅ OCR detected:', ocrResult);
        // Stop scanning
        if (scanningIntervalRef.current) {
          clearInterval(scanningIntervalRef.current);
          scanningIntervalRef.current = null;
        }
        
        processDetectedBarcode(ocrResult);
        return;
      }
    }
    
    // 🚀 ULTRA-AGGRESSIVE BARCODE DETECTION - Try EVERYTHING!
    if (readerRef.current) {
      // Define 12 scan regions covering every part of the frame
      const regions = [
        { data: fullImageData, name: 'full' },
        { data: context.getImageData(Math.floor(canvas.width * 0.1), Math.floor(canvas.height * 0.1), Math.floor(canvas.width * 0.8), Math.floor(canvas.height * 0.8)), name: 'center-80' },
        { data: context.getImageData(Math.floor(canvas.width * 0.2), Math.floor(canvas.height * 0.2), Math.floor(canvas.width * 0.6), Math.floor(canvas.height * 0.6)), name: 'center-60' },
        { data: context.getImageData(Math.floor(canvas.width * 0.3), Math.floor(canvas.height * 0.3), Math.floor(canvas.width * 0.4), Math.floor(canvas.height * 0.4)), name: 'center-40' },
        { data: context.getImageData(0, Math.floor(canvas.height * 0.25), canvas.width, Math.floor(canvas.height * 0.5)), name: 'h-middle' },
        { data: context.getImageData(0, Math.floor(canvas.height * 0.1), canvas.width, Math.floor(canvas.height * 0.3)), name: 'h-top' },
        { data: context.getImageData(0, Math.floor(canvas.height * 0.6), canvas.width, Math.floor(canvas.height * 0.3)), name: 'h-bottom' },
        { data: context.getImageData(Math.floor(canvas.width * 0.25), 0, Math.floor(canvas.width * 0.5), canvas.height), name: 'v-middle' },
        { data: context.getImageData(0, 0, Math.floor(canvas.width * 0.5), Math.floor(canvas.height * 0.5)), name: 'top-left' },
        { data: context.getImageData(Math.floor(canvas.width * 0.5), 0, Math.floor(canvas.width * 0.5), Math.floor(canvas.height * 0.5)), name: 'top-right' },
        { data: context.getImageData(0, Math.floor(canvas.height * 0.5), Math.floor(canvas.width * 0.5), Math.floor(canvas.height * 0.5)), name: 'bottom-left' },
        { data: context.getImageData(Math.floor(canvas.width * 0.5), Math.floor(canvas.height * 0.5), Math.floor(canvas.width * 0.5), Math.floor(canvas.height * 0.5)), name: 'bottom-right' }
      ];
      
      // Try 5 different image processing techniques on each region
      const techniques = [
        { fn: (d: ImageData) => d, name: 'raw' },
        { fn: preprocessImage, name: 'preprocess' },
        { fn: applyHighContrast, name: 'high-contrast' },
        { fn: applySharpen, name: 'sharpen' },
        { fn: invertImage, name: 'invert' }
      ];
      
      // Try every combination: 12 regions × 5 techniques = 60 attempts per frame!
      for (const region of regions) {
        for (const technique of techniques) {
          try {
            const processed = technique.fn(region.data);
            const luminanceSource = new RGBLuminanceSource(processed.data, processed.width, processed.height);
            const binaryBitmap = new BinaryBitmap(new HybridBinarizer(luminanceSource));
            const result = readerRef.current.decode(binaryBitmap);
            
            if (result) {
              const detectedCode = result.getText().trim();
              console.log(`[BarcodeScanner] ✅ DETECTED in ${region.name} (${technique.name}):`, detectedCode);
              
              if (scanningIntervalRef.current) {
                clearInterval(scanningIntervalRef.current);
                scanningIntervalRef.current = null;
              }
              
              processDetectedBarcode(detectedCode);
              return;
            }
          } catch (err) {
            // Silent fail - continue to next technique/region
          }
        }
      }
    }
  }, [useOCR, ocrWorker, scanWithOCR]); // Removed scanAttempts from dependencies

  // Start camera preview and continuous scanning
  const startCamera = useCallback(async () => {
    try {
      console.log('[BarcodeScanner] Starting camera...');
      
      // Check if camera API is available
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        const protocol = window.location.protocol;
        if (protocol === 'http:' && window.location.hostname !== 'localhost') {
          throw new Error('⚠️ Camera requires HTTPS\n\nUse Manual or USB Scanner mode instead.');
        }
        throw new Error('Camera API not supported on this browser.');
      }

      // Initialize ZXing reader
      const hints = new Map();
      hints.set(DecodeHintType.POSSIBLE_FORMATS, [
        BarcodeFormat.CODE_128,
        BarcodeFormat.CODE_39,
        BarcodeFormat.CODE_93,
        BarcodeFormat.EAN_13,
        BarcodeFormat.EAN_8,
        BarcodeFormat.UPC_A,
        BarcodeFormat.UPC_E,
        BarcodeFormat.QR_CODE,
        BarcodeFormat.DATA_MATRIX,
        BarcodeFormat.CODABAR,
        BarcodeFormat.ITF,
      ]);
      hints.set(DecodeHintType.TRY_HARDER, true);
      
      const reader = new MultiFormatReader();
      reader.setHints(hints);
      readerRef.current = reader;

      // Request camera access with MAXIMUM quality settings
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'environment', // Use rear camera
          width: { ideal: 3840, min: 1280 }, // Try 4K, minimum HD
          height: { ideal: 2160, min: 720 },
          frameRate: { ideal: 60, min: 30 },
          aspectRatio: { ideal: 16/9 }
        }
      });

      streamRef.current = stream;
      
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        setIsCameraActive(true);
        setIsScanning(false); // Don't auto-start scanning in snapshot mode
        setErrorMessage('');
        setScanAttempts(0);
        
        // Only start continuous scanning if in continuous mode
        if (captureMode === 'continuous') {
          setIsScanning(true);
          audioFeedbackService.playScan();
          const scanInterval = useOCR ? 1000 : 50; // 1 FPS for OCR, 20 FPS for barcode
          scanningIntervalRef.current = window.setInterval(scanVideoFrameEnhanced, scanInterval);
          console.log('[BarcodeScanner] Continuous scanning started');
        } else {
          console.log('[BarcodeScanner] Snapshot mode - camera ready, waiting for capture button');
        }
      }
    } catch (error: any) {
      console.error('[BarcodeScanner] Camera error:', error);
      
      // Provide helpful error messages
      if (error.name === 'NotAllowedError') {
        setErrorMessage('📷 Camera Blocked\n\nSafari: Settings → Safari → Camera → Allow\nChrome: Settings → Site Settings → Camera → Allow\n\nAfter changing, reload the page.');
      } else if (error.name === 'NotFoundError') {
        setErrorMessage('No camera detected on this device.');
      } else {
        setErrorMessage(`Camera error: ${error.message || 'Unknown error'}`);
      }
      
      audioFeedbackService.playError();
      setIsScanning(false);
      setIsCameraActive(false);
    }
  }, [scanVideoFrameEnhanced, useOCR, captureMode]);

  // Stop camera
  const stopCamera = useCallback(() => {
    // Stop continuous scanning
    if (scanningIntervalRef.current) {
      clearInterval(scanningIntervalRef.current);
      scanningIntervalRef.current = null;
    }
    
    // Stop camera stream
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    
    setIsCameraActive(false);
    setIsScanning(false);
    setScanStatus('idle');
    setScanAttempts(0);
  }, []);

  // Process detected barcode - accepts ANY barcode/text detected
  const processDetectedBarcode = (detectedCode: string) => {
    console.log('[BarcodeScanner] Detected:', detectedCode);
    
    // Accept ANY barcode/text - let the backend validate it
    setScanStatus('success');
    setLastScannedCode(detectedCode);
    audioFeedbackService.playSuccess();
    
    // Pass the detected code to the parent component
    // Backend will validate and show error if invalid
    setTimeout(() => {
      onScanSuccess(detectedCode);
      stopCamera();
    }, 500);
  };

  // Handle manual barcode entry - accepts ANY input
  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedBarcode = manualBarcode.trim();
    
    if (!trimmedBarcode) {
      setErrorMessage('Please enter a barcode');
      return;
    }
    
    // Accept ANY input - let backend validate
    audioFeedbackService.playSuccess();
    onManualEntry(trimmedBarcode);
    setManualBarcode('');
    setErrorMessage('');
  };

  // Handle USB scanner input - accepts ANY input
  const handleUsbInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const scannedBarcode = e.target.value.trim();
    
    if (scannedBarcode) {
      // Accept ANY input - let backend validate
      audioFeedbackService.playSuccess();
      onScanSuccess(scannedBarcode);
      e.target.value = '';
    }
  };

  // Focus USB input when mode changes
  useEffect(() => {
    if (scanMode === 'usb' && usbInputRef.current) {
      usbInputRef.current.focus();
    }
  }, [scanMode]);

  return (
    <div className={`barcode-scanner ${className}`}>
      {/* Mode Selection */}
      <div className="mb-4 flex gap-2">
        <button
          onClick={() => setScanMode('camera')}
          className={`flex-1 px-4 py-2 rounded-lg font-medium transition-colors ${
            scanMode === 'camera'
              ? 'bg-blue-600 text-white'
              : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
          }`}
        >
          <CameraIcon className="h-5 w-5 inline mr-2" />
          Camera
        </button>
        <button
          onClick={() => setScanMode('manual')}
          className={`flex-1 px-4 py-2 rounded-lg font-medium transition-colors ${
            scanMode === 'manual'
              ? 'bg-blue-600 text-white'
              : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
          }`}
        >
          Manual
        </button>
        <button
          onClick={() => setScanMode('usb')}
          className={`flex-1 px-4 py-2 rounded-lg font-medium transition-colors ${
            scanMode === 'usb'
              ? 'bg-blue-600 text-white'
              : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
          }`}
        >
          USB Scanner
        </button>
      </div>

          {/* OCR Toggle (only show in camera mode) */}
      {scanMode === 'camera' && (
        <div className="mb-4">
          <label className="flex items-center space-x-3 cursor-pointer">
            <input
              type="checkbox"
              checked={useOCR}
              onChange={(e) => setUseOCR(e.target.checked)}
              className="w-4 h-4 text-blue-600 bg-gray-100 border-gray-300 rounded focus:ring-blue-500"
            />
            <span className="text-sm font-medium text-gray-700">
              Use OCR Text Recognition (for reading printed serial numbers)
            </span>
          </label>
          <p className="text-xs text-gray-500 mt-1 ml-7">
            {useOCR 
              ? "📖 OCR Mode: Will read printed text like 'CRS25WT72M21920' directly from the camera"
              : "🔍 Barcode Mode: Will scan traditional barcode patterns"
            }
          </p>
          
          {/* Status indicator */}
          <div className="mt-2 ml-7">
            <span className="text-xs text-gray-600">
              OCR Worker: {ocrWorker ? '✅ Ready' : '⏳ Loading...'} | 
              Scanning: {isScanning ? '🔄 Active' : '⏸️ Stopped'} | 
              Attempts: {scanAttempts}
            </span>
          </div>
        </div>
      )}

      {/* Camera Mode */}
      {scanMode === 'camera' && (
        <div className="space-y-4">
          {/* Camera Preview */}
          <div className="relative bg-black rounded-lg overflow-hidden" style={{ aspectRatio: '4/3' }}>
            <video
              ref={videoRef}
              className="w-full h-full object-cover"
              playsInline
              muted
            />
            <canvas ref={canvasRef} className="hidden" />
            
            {/* Scan overlay */}
            {isCameraActive && (
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="w-64 h-64 border-4 border-white/50 rounded-lg relative">
                  <div className="absolute top-0 left-0 w-8 h-8 border-t-4 border-l-4 border-blue-500"></div>
                  <div className="absolute top-0 right-0 w-8 h-8 border-t-4 border-r-4 border-blue-500"></div>
                  <div className="absolute bottom-0 left-0 w-8 h-8 border-b-4 border-l-4 border-blue-500"></div>
                  <div className="absolute bottom-0 right-0 w-8 h-8 border-b-4 border-r-4 border-blue-500"></div>
                  
                  <div className="absolute inset-0 flex items-center justify-center">
                    <p className="text-white text-sm bg-black/50 px-3 py-1 rounded">
                      Position barcode in frame
                    </p>
              </div>
                </div>
              </div>
            )}

            {/* Status overlay */}
            {scanStatus === 'scanning' && (
              <div className="absolute inset-0 bg-blue-500/20 flex items-center justify-center">
                <p className="text-white text-lg font-bold bg-black/70 px-4 py-2 rounded">
                  Analyzing...
                </p>
              </div>
            )}
            
            {scanStatus === 'success' && lastScannedCode && (
              <div className="absolute inset-0 bg-green-500/20 flex items-center justify-center">
                <div className="text-center bg-black/70 px-6 py-4 rounded">
                  <p className="text-white text-lg font-bold mb-2">✓ Success!</p>
                  <p className="text-white text-sm font-mono">{lastScannedCode}</p>
                </div>
              </div>
            )}
          </div>

          {/* Camera Controls */}
          <div className="space-y-3">
            {!isCameraActive ? (
                  <button
                onClick={startCamera}
                className="w-full touch-button btn-primary"
                disabled={isScanning}
              >
                <CameraIcon className="h-5 w-5 mr-2" />
                    Start Scanning
                  </button>
                ) : (
              <>
                {/* Mode Toggle */}
                <div className="mb-4">
                  <label className="flex items-center space-x-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={captureMode === 'continuous'}
                      onChange={(e) => {
                        const newMode = e.target.checked ? 'continuous' : 'snapshot';
                        setCaptureMode(newMode);
                        // Restart camera with new mode
                        if (isCameraActive) {
                          stopCamera();
                          setTimeout(() => startCamera(), 100);
                        }
                      }}
                      className="w-4 h-4 text-blue-600 bg-gray-100 border-gray-300 rounded focus:ring-blue-500"
                    />
                    <span className="text-sm font-medium text-gray-700">
                      Continuous Scanning Mode
                    </span>
                  </label>
                  <p className="text-xs text-gray-500 mt-1 ml-7">
                    {captureMode === 'continuous' 
                      ? "🔄 Auto-scanning mode: Continuously scans for barcodes"
                      : "📸 Snapshot mode: Capture and analyze one frame at a time (recommended)"
                    }
                  </p>
                </div>

                {/* Snapshot Mode UI */}
                {captureMode === 'snapshot' && !isAnalyzing && (
                  <button
                    onClick={captureAndAnalyze}
                    disabled={!isCameraActive}
                    className="w-full touch-button bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 text-white font-bold py-4 px-6 rounded-lg flex items-center justify-center shadow-lg transform transition hover:scale-105 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none"
                  >
                    <CameraIcon className="h-8 w-8 mr-3" />
                    <span className="text-lg">📸 Capture & Analyze</span>
                  </button>
                )}

                {/* Analyzing Status */}
                {isAnalyzing && (
                  <div className="bg-blue-50 border-2 border-blue-400 rounded-lg p-4">
                    <div className="flex items-center space-x-3">
                      <div className="animate-spin h-6 w-6 border-3 border-blue-600 border-t-transparent rounded-full"></div>
                      <div>
                        <p className="text-sm font-bold text-blue-900">
                          🤖 AI Analysis in Progress...
                        </p>
                        <p className="text-xs text-blue-700 mt-1">
                          Analyzing image with 60 detection techniques
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {/* Show Captured Image for Inspection */}
                {capturedImageUrl && !isAnalyzing && (
                  <div className="mt-4 border-2 border-gray-300 rounded-lg p-4 bg-gray-50">
                    <div className="flex justify-between items-center mb-2">
                      <h3 className="text-sm font-bold text-gray-900">📷 Last Captured Frame</h3>
                      <div className="space-x-2">
                        <a
                          href={capturedImageUrl}
                          download="barcode-capture.png"
                          className="text-xs bg-blue-600 text-white px-3 py-1 rounded hover:bg-blue-700 inline-block"
                        >
                          💾 Download
                        </a>
                        <button
                          onClick={() => setCapturedImageUrl('')}
                          className="text-xs text-gray-600 hover:text-gray-800"
                        >
                          Clear
                        </button>
                      </div>
                    </div>
                    <img 
                      src={capturedImageUrl} 
                      alt="Captured frame" 
                      className="w-full rounded border border-gray-200"
                    />
                    <p className="text-xs text-gray-600 mt-2">
                      ⚠️ If the barcode looks blurry, too small, or poorly lit in this image, that's why detection failed.
                      <br/>Try: Better lighting, closer distance, hold steady, clean the barcode.
                    </p>
                  </div>
                )}

                {/* Continuous Scanning Status */}
                {captureMode === 'continuous' && isScanning && (
                  <div className="bg-blue-50 border-2 border-blue-400 rounded-lg p-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-2">
                        <div className="animate-pulse">
                          <div className="h-3 w-3 bg-blue-600 rounded-full"></div>
                        </div>
                        <p className="text-sm font-medium text-blue-900">
                          {useOCR ? '📖 OCR Reading...' : '🔍 Scanning...'} ({scanAttempts} attempts)
                        </p>
                      </div>
                    </div>
                    <p className="text-xs text-blue-700 mt-1">
                      Hold barcode steady in the center frame
                    </p>
                  </div>
                )}

                {/* Stop Camera Button */}
                <button
                  onClick={stopCamera}
                  className="w-full touch-button bg-red-600 hover:bg-red-700 text-white font-medium py-3 px-4 rounded-lg flex items-center justify-center mt-4"
                >
                  <XMarkIcon className="h-6 w-6 mr-2" />
                  Stop Camera
                </button>
              </>
            )}
          </div>

        </div>
      )}

      {/* Manual Entry Mode */}
      {scanMode === 'manual' && (
        <form onSubmit={handleManualSubmit} className="space-y-4">
          <div>
            <label htmlFor="manual-barcode" className="block text-sm font-medium text-gray-700 mb-2">
              Enter Barcode Manually
              </label>
              <input
              id="manual-barcode"
                type="text"
                value={manualBarcode}
              onChange={(e) => setManualBarcode(e.target.value.toUpperCase())}
              placeholder="CRSYYFBPP#####"
              className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-lg font-mono"
              autoComplete="off"
              />
            </div>
              <button 
            type="submit"
            className="w-full touch-button btn-primary"
              >
            <ArrowRightIcon className="h-5 w-5 mr-2" />
            Submit Barcode
              </button>
        </form>
      )}

      {/* USB Scanner Mode */}
      {scanMode === 'usb' && (
        <div className="space-y-4">
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
            <p className="text-sm text-blue-800 mb-2">
              <strong>USB Scanner Mode Active</strong>
            </p>
            <p className="text-xs text-blue-700">
              Scan a barcode with your USB scanner. The system is ready to receive input.
            </p>
          </div>
          <input
            ref={usbInputRef}
            type="text"
            onChange={handleUsbInput}
            placeholder="Waiting for USB scanner..."
            className="w-full px-4 py-3 border-2 border-blue-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-lg font-mono bg-blue-50"
            autoFocus
          />
        </div>
      )}

      {/* Error Message */}
      {errorMessage && (
        <div className="mt-4 bg-red-50 border border-red-200 rounded-lg p-4">
          <p className="text-sm text-red-800 whitespace-pre-line">{errorMessage}</p>
        </div>
      )}
    </div>
  );
}