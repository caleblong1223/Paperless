import React, { useState, useEffect, useRef, useCallback } from 'react';
import { QrCodeIcon, CameraIcon, XMarkIcon, ArrowRightIcon, PhotoIcon } from '@heroicons/react/24/outline';
import audioFeedbackService from '../services/audioFeedbackService';
import barcodeScanningService from '../services/barcodeScanningService';
import { barcodePerformanceService } from '../services/barcodePerformanceService';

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

type ScanMode = 'camera' | 'manual' | 'usb';

const SCAN_MODE_STORAGE_KEY = 'barcode_scan_mode_v1';

function getInitialScanMode(): ScanMode {
  try {
    const saved = localStorage.getItem(SCAN_MODE_STORAGE_KEY);
    if (saved === 'camera' || saved === 'manual' || saved === 'usb') return saved;
  } catch {}
  // Default for stations + pallet pack-out: USB scanner (keyboard wedge)
  return 'usb';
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
  const [scanMode, setScanMode] = useState<ScanMode>(() => getInitialScanMode());
  const usbInputRef = useRef<HTMLInputElement>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [maxRetries] = useState(3);
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [isProcessingImage, setIsProcessingImage] = useState(false);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  
  const videoContainerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const ocrWorkerRef = useRef<any>(null);

  const normalizeScannedBarcode = useCallback((value: string) => (
    String(value || '')
      .toUpperCase()
      .replace(/[\u0000-\u001F\u007F-\u009F]/g, '')
      .replace(/[^A-Z0-9]/g, '')
      .trim()
  ), []);

  // Initialize audio feedback service
  useEffect(() => {
    audioFeedbackService.initialize();

    return () => {
      audioFeedbackService.dispose();
      if (ocrWorkerRef.current) {
        ocrWorkerRef.current.terminate();
      }
    };
  }, []);

  // Persist scan mode preference (so stations keep USB by default, but users can override)
  useEffect(() => {
    try {
      localStorage.setItem(SCAN_MODE_STORAGE_KEY, scanMode);
    } catch {}
  }, [scanMode]);

  // Load OCR worker only when needed (photo/OCR path).
  const ensureOcrWorker = useCallback(async () => {
    if (ocrWorkerRef.current) return ocrWorkerRef.current;
    try {
      // Dynamically import to keep initial bundle smaller.
      const { createWorker } = await import('tesseract.js');
      const worker = await createWorker('eng');
      await worker.setParameters({
        tessedit_char_whitelist: '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ',
      });
      ocrWorkerRef.current = worker;
      console.log('[BarcodeScanner] OCR worker initialized (on-demand)');
      return worker;
    } catch (error) {
      console.error('[BarcodeScanner] Failed to initialize OCR:', error);
      throw error;
    }
  }, []);

  // Check camera availability and enumerate devices
  // Note: enumerateDevices() can be called without permission, but labels won't be available until permission is granted
  const enumerateCameras = useCallback(async (updateLabels = false) => {
    try {
      // First check if mediaDevices is available
      if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) {
        throw new Error('Camera API not supported in this browser');
      }

      // Check if we're on HTTPS (required for camera access, except localhost)
      const isSecure = window.location.protocol === 'https:' || 
                      window.location.hostname === 'localhost' || 
                      window.location.hostname === '127.0.0.1';
      
      if (!isSecure) {
        throw new Error('Camera requires HTTPS connection. Please use HTTPS or localhost.');
      }

      // Enumerate devices - works without permission, but labels may be empty until permission granted
      const devices = await navigator.mediaDevices.enumerateDevices();
      const videoDevices = devices
        .filter(device => device.kind === 'videoinput')
        .map(device => ({
          id: device.deviceId,
          label: device.label || (device.deviceId ? `Camera ${device.deviceId.substring(0, 8)}...` : 'Unknown Camera')
        }));

      // Only update if we have devices, or if we're updating labels after permission
      if (videoDevices.length > 0 || updateLabels) {
        setCameras(videoDevices);
        
        // Set selected camera if we don't have one yet
        if (videoDevices.length > 0 && !selectedCamera) {
          setSelectedCamera(videoDevices[0].id);
        }
      }
      
      return videoDevices;
    } catch (error: any) {
      console.error('Failed to enumerate cameras:', error);
      // Don't throw - just log, so we can still try to use camera
      return [];
    }
  }, [selectedCamera]);

  // Initialize cameras on mount (without permission, labels may be empty)
  useEffect(() => {
    const initializeCameras = async () => {
      try {
        console.log('[BarcodeScanner] Initializing cameras on mount...');
        
        // Check if mediaDevices is available
        if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) {
          console.warn('[BarcodeScanner] Camera API not available');
          setErrorMessage('Camera API not supported in this browser');
          return;
        }

        console.log('[BarcodeScanner] Enumerating devices...');
        // Enumerate devices - works without permission, but labels may be empty
        const devices = await navigator.mediaDevices.enumerateDevices();
        console.log('[BarcodeScanner] All devices:', devices);
        
        const videoDevices = devices
          .filter(device => device.kind === 'videoinput')
          .map(device => ({
            id: device.deviceId,
            label: device.label || (device.deviceId ? `Camera ${device.deviceId.substring(0, 8)}...` : 'Unknown Camera')
          }));

        console.log('[BarcodeScanner] Video devices found:', videoDevices.length, videoDevices);

        if (videoDevices.length > 0) {
          setCameras(videoDevices);
          // Prefer a camera with a valid deviceId, but fall back to first camera if none have valid IDs
          const cameraWithValidId = videoDevices.find(device => device.id && device.id.trim() !== '');
          const selectedCameraId = cameraWithValidId ? cameraWithValidId.id : videoDevices[0].id;
          setSelectedCamera(selectedCameraId);
          console.log('[BarcodeScanner] ✅ Cameras initialized, selected:', selectedCameraId);
        } else {
          console.warn('[BarcodeScanner] ⚠️ No cameras found. User will need to grant permission first.');
          setErrorMessage('No cameras detected. Click "Start Camera" to grant permission.');
        }
      } catch (error: any) {
        console.error('[BarcodeScanner] ❌ Failed to initialize cameras:', error);
        setErrorMessage(`Failed to detect cameras: ${error.message}`);
      }
    };

    initializeCameras();
  }, []); // Only run once on mount

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
      }
      setIsCameraActive(false);
    };
  }, []);

  // Auto-start camera if requested
  useEffect(() => {
    // Only auto-start when user is in camera mode
    if (scanMode === 'camera' && autoStart && selectedCamera && !isScanning && cameras.length > 0) {
      startScanning();
    }
  }, [autoStart, selectedCamera, isScanning, cameras.length, scanMode]);

  // Enhanced error handling - used for camera initialization errors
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
    } else {
      setErrorMessage(error.message || 'Camera error occurred');
      audioFeedbackService.playError();
    }
  }, [errorCount, maxErrors, onScanError]);

  // Start camera preview (for click-to-capture mode)
  const startScanning = useCallback(async () => {
    console.log('[BarcodeScanner] startScanning called', { 
      hasVideoRef: !!videoRef.current, 
      selectedCamera, 
      camerasCount: cameras.length 
    });

    if (!videoRef.current) {
      const errorMsg = 'Video element not available';
      console.error('[BarcodeScanner]', errorMsg);
      setErrorMessage(errorMsg);
      audioFeedbackService.playError();
      return;
    }

    try {
      setIsScanning(true);
      setScanStatus('scanning');
      setErrorMessage('');
      setIsCameraActive(false);
      setCapturedImage(null);
      
      // Play scan start sound
      audioFeedbackService.playScan();

      // Check if mediaDevices is available
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Camera API not supported in this browser. Please use a modern browser.');
      }

      // Check HTTPS requirement (except localhost)
      const isSecure = window.location.protocol === 'https:' || 
                      window.location.hostname === 'localhost' || 
                      window.location.hostname === '127.0.0.1';
      
      if (!isSecure) {
        throw new Error('Camera requires HTTPS connection. Please access this page via HTTPS or localhost.');
      }

      let cameraToUse = selectedCamera;
      
      // If no cameras enumerated yet, try to enumerate them first
      if (cameras.length === 0 || !selectedCamera) {
        console.log('[BarcodeScanner] No cameras in list or no selection, attempting to enumerate...');
        try {
          // First try to enumerate without permission
          const devices = await navigator.mediaDevices.enumerateDevices();
          const videoDevices = devices
            .filter(device => device.kind === 'videoinput')
            .map(device => ({
              id: device.deviceId,
              label: device.label || (device.deviceId ? `Camera ${device.deviceId.substring(0, 8)}...` : 'Unknown Camera')
            }));
          
          if (videoDevices.length > 0) {
            setCameras(videoDevices);
            // Prefer a camera with a valid deviceId, but fall back to first camera if none have valid IDs
            const cameraWithValidId = videoDevices.find(device => device.id && device.id.trim() !== '');
            const selectedCameraId = cameraWithValidId ? cameraWithValidId.id : videoDevices[0].id;
            cameraToUse = selectedCameraId;
            setSelectedCamera(selectedCameraId);
            console.log('[BarcodeScanner] ✅ Cameras enumerated:', videoDevices);
          }
        } catch (enumError) {
          console.warn('[BarcodeScanner] Enumeration failed, will request permission:', enumError);
        }
      }
      
      // If still no cameras, try requesting permission first to get device labels
      if (cameras.length === 0 || !cameraToUse) {
        try {
          console.log('[BarcodeScanner] Requesting temporary permission to enumerate cameras...');
          // Request permission with a basic constraint first
          const tempStream = await navigator.mediaDevices.getUserMedia({ 
            video: { facingMode: 'environment' } 
          });
          // Stop the temporary stream immediately
          tempStream.getTracks().forEach(track => track.stop());
          
          // Now enumerate devices with labels
          const devices = await navigator.mediaDevices.enumerateDevices();
          const videoDevices = devices
            .filter(device => device.kind === 'videoinput')
            .map(device => ({
              id: device.deviceId,
              label: device.label || (device.deviceId ? `Camera ${device.deviceId.substring(0, 8)}...` : 'Unknown Camera')
            }));
          
          if (videoDevices.length > 0) {
            setCameras(videoDevices);
            cameraToUse = videoDevices[0].id;
            setSelectedCamera(videoDevices[0].id);
            console.log('[BarcodeScanner] ✅ Cameras enumerated after permission:', videoDevices);
          }
        } catch (permError: any) {
          console.error('[BarcodeScanner] Camera permission denied:', permError);
          if (permError.name === 'NotAllowedError' || permError.name === 'PermissionDeniedError') {
            throw new Error('Camera permission denied. Please click "Allow" when prompted, or check your browser settings to allow camera access for this site.');
          }
          throw permError;
        }
      }

      // Request camera stream with selected camera or default
      // Only use deviceId constraint if we have a valid non-empty device ID
      const constraints: MediaStreamConstraints = {
        video: (cameraToUse && cameraToUse.trim() !== '') ? {
          deviceId: { exact: cameraToUse },
          width: { ideal: 1920 },
          height: { ideal: 1080 }
        } : {
          facingMode: 'environment',
          width: { ideal: 1920 },
          height: { ideal: 1080 }
        }
      };

      console.log('[BarcodeScanner] Requesting camera access with constraints:', constraints, 'cameraToUse:', cameraToUse);
      
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia(constraints);
      } catch (constraintError: any) {
        // If deviceId constraint fails, try with just facingMode
        if ((constraintError.name === 'OverconstrainedError' ||
             constraintError.name === 'NotFoundError' ||
             constraintError.name === 'InvalidStateError') &&
            cameraToUse && cameraToUse.trim() !== '') {
          console.warn('[BarcodeScanner] DeviceId constraint failed, trying with facingMode only:', constraintError.name);
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: 'environment' }
          });
        } else {
          console.warn('[BarcodeScanner] Camera access failed:', constraintError.name, constraintError.message);
          throw constraintError;
        }
      }
      streamRef.current = stream;
      
      // Update camera list with labels after permission granted
      const devices = await navigator.mediaDevices.enumerateDevices();
      const videoDevices = devices
        .filter(device => device.kind === 'videoinput')
        .map(device => ({
          id: device.deviceId,
          label: device.label || (device.deviceId ? `Camera ${device.deviceId.substring(0, 8)}...` : 'Unknown Camera')
        }));
      
      if (videoDevices.length > 0) {
        setCameras(videoDevices);
        const finalCameraId = cameraToUse || videoDevices[0].id;
        setSelectedCamera(finalCameraId);
        console.log('[BarcodeScanner] ✅ Updated camera list with labels:', videoDevices, 'Using:', finalCameraId);
      }
      
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        setIsCameraActive(true);
        setScanStatus('idle'); // Ready for capture
        console.log('[BarcodeScanner] Camera started successfully');
      }
    } catch (err: any) {
      console.error('Failed to start camera:', err);
      
      // Provide more specific error messages
      let errorMsg = err.message || 'Failed to start camera';
      
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        errorMsg = 'Camera permission denied. Please click "Allow" when prompted, or check your browser settings to allow camera access for this site.';
      } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
        errorMsg = 'No camera found on this device. Please connect a camera and try again.';
      } else if (err.name === 'NotReadableError' || err.name === 'TrackStartError') {
        errorMsg = 'Camera is already in use by another application. Please close other apps using the camera and try again.';
      } else if (err.name === 'OverconstrainedError' || err.name === 'ConstraintNotSatisfiedError') {
        errorMsg = 'Camera does not support the requested settings. Trying with default settings...';
        // Try again with simpler constraints
        try {
          const fallbackStream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: 'environment' }
          });
          streamRef.current = fallbackStream;
          if (videoRef.current) {
            videoRef.current.srcObject = fallbackStream;
            await videoRef.current.play();
            setIsCameraActive(true);
            setScanStatus('idle');
            return; // Success with fallback
          }
        } catch (fallbackErr: any) {
          errorMsg = 'Failed to access camera. Please check your camera permissions and try again.';
        }
      } else if (err.message.includes('HTTPS')) {
        errorMsg = err.message;
      }
      
      setErrorMessage(errorMsg);
      handleScanError(err);
      setIsCameraActive(false);
      setIsScanning(false);
    }
  }, [selectedCamera, handleScanError, cameras, enumerateCameras]);

  // Capture image from video and process with OCR
  const captureAndProcessImage = useCallback(async () => {
    if (!videoRef.current || !canvasRef.current || isProcessingImage) {
      return;
    }

    try {
      // Ensure OCR worker exists only when user invokes OCR flow.
      if (!ocrWorkerRef.current) {
        await ensureOcrWorker();
      }
      if (!ocrWorkerRef.current) return;

      setIsProcessingImage(true);
      setErrorMessage('');
      setScanStatus('scanning');
      
      const video = videoRef.current;
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');
      
      if (!ctx) {
        throw new Error('Could not get canvas context');
      }

      // Set canvas dimensions to match video
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;

      // Draw current video frame to canvas
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      // Convert canvas to image data URL for preview
      const imageDataUrl = canvas.toDataURL('image/jpeg', 0.9);
      setCapturedImage(imageDataUrl);

      // Process with OCR
      const scanStartTime = performance.now();
      const { data: { text, words } } = await ocrWorkerRef.current.recognize(canvas);
      
      console.log('[BarcodeScanner] OCR text extracted:', text);
      console.log('[BarcodeScanner] OCR words:', words?.slice(0, 10)); // First 10 words for debugging

      // Extract barcode from OCR text
      // Support formats like: CRS256BT144A00339, CRS25BT144A00224, CRSYYFBPP#####
      const barcodePatterns = [
        /CRS\d{2,3}[WB][TWB](?:36|40|60|72|144)[A-Z0-9]{4,6}/, // Standard format with 2-3 digit year
        /CRS\d{2,3}[WB][TWB]\d{2,3}[A-Z0-9]{4,6}/, // Flexible format with alphanumeric sequence
        /CRS\d{2,3}[WB][TWB](?:36|40|60|72|144)\d{4,6}/, // Numeric sequence only
        /CRS[A-Z0-9]{10,18}/, // General CRS pattern (alphanumeric, 10-18 chars after CRS)
      ];

      let extractedBarcode: string | null = null;
      for (const pattern of barcodePatterns) {
        const match = text.match(pattern);
        if (match) {
          extractedBarcode = match[0];
          console.log('[BarcodeScanner] Matched pattern:', pattern, '→', extractedBarcode);
          break;
        }
      }

      // If no pattern match, try to find any alphanumeric string that looks like a barcode
      if (!extractedBarcode) {
        console.log('[BarcodeScanner] No pattern match, trying fallback extraction...');
        // Look for lines that contain CRS followed by numbers/letters
        const lines = text.split('\n');
        for (const line of lines) {
          const cleaned = line.trim().replace(/\s+/g, '');
          if (cleaned.includes('CRS') && cleaned.length >= 10 && cleaned.length <= 20) {
            // Extract CRS and following alphanumeric characters (more flexible)
            const crsMatch = cleaned.match(/CRS[A-Z0-9]{7,17}/);
            if (crsMatch) {
              extractedBarcode = crsMatch[0];
              console.log('[BarcodeScanner] Fallback match found:', extractedBarcode);
              break;
            }
          }
        }
      }
      
      // Additional fallback: search entire text for CRS patterns (more flexible)
      if (!extractedBarcode) {
        // Try to find any CRS followed by alphanumeric characters
        const fullTextMatch = text.match(/CRS[A-Z0-9]{7,17}/);
        if (fullTextMatch) {
          extractedBarcode = fullTextMatch[0];
          console.log('[BarcodeScanner] Full text match found:', extractedBarcode);
        }
      }
      
      // Final fallback: if we see "CRS" in the text, try to extract it manually
      if (!extractedBarcode && text.includes('CRS')) {
        console.log('[BarcodeScanner] CRS found in text but no pattern match, trying manual extraction...');
        // Remove all non-alphanumeric characters and find CRS pattern
        const cleaned = text.replace(/[^A-Z0-9]/g, '');
        const manualMatch = cleaned.match(/CRS[A-Z0-9]{7,17}/);
        if (manualMatch) {
          extractedBarcode = manualMatch[0];
          console.log('[BarcodeScanner] Manual extraction found:', extractedBarcode);
        }
      }

      const processingTime = performance.now() - scanStartTime;

      if (extractedBarcode) {
        console.log('[BarcodeScanner] ✅ Barcode extracted:', extractedBarcode);
        setScanStatus('success');
        audioFeedbackService.playSuccess();
        
        // Record successful scan metrics
        barcodePerformanceService.recordScanMetrics({
          scanTime: processingTime,
          cameraInitTime: 0,
          barcodeDetectionTime: processingTime,
          validationTime: 0,
          totalProcessingTime: processingTime,
          scanMode: 'camera',
          success: true,
          timestamp: Date.now()
        });
        
        onScanSuccess(normalizeScannedBarcode(extractedBarcode));
        stopScanning();
      } else {
        console.warn('[BarcodeScanner] No barcode found in OCR text');
        setScanStatus('error');
        setErrorMessage('Could not find barcode in image. Please ensure the barcode is clearly visible and try again.');
        audioFeedbackService.playError();
        
        // Record failed scan metrics
        barcodePerformanceService.recordScanMetrics({
          scanTime: processingTime,
          cameraInitTime: 0,
          barcodeDetectionTime: processingTime,
          validationTime: 0,
          totalProcessingTime: processingTime,
          scanMode: 'camera',
          success: false,
          errorType: 'ocr_no_barcode_found',
          timestamp: Date.now()
        });
      }
    } catch (error: any) {
      console.error('[BarcodeScanner] Error processing image:', error);
      setScanStatus('error');
      setErrorMessage(error?.message || 'Failed to process image. Please try again.');
      audioFeedbackService.playError();
    } finally {
      setIsProcessingImage(false);
    }
  }, [isProcessingImage, onScanSuccess]);

  const stopScanning = useCallback(async () => {
    try {
      // Stop video stream
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
        streamRef.current = null;
      }
      
      // Clear video element
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
      
      setIsScanning(false);
      setScanStatus('idle');
      setIsCameraActive(false);
      setCapturedImage(null);
    } catch (error) {
      console.error('Failed to stop scanning:', error);
    }
  }, []);

  const resetErrorState = useCallback(() => {
    setErrorMessage('');
    setErrorCount(0);
    setRetryCount(0);
  }, []);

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
  }, [retryCount, maxRetries, startScanning]);

  // Handle manual/USB barcode submission
  const handleManualSubmit = () => {
    if (manualBarcode.trim()) {
      const startTime = performance.now();
      
      const normalizedBarcode = normalizeScannedBarcode(manualBarcode);
      const validation = barcodeScanningService.validateBarcodeFormat(normalizedBarcode);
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
        
        onManualEntry(normalizedBarcode);
        setManualBarcode('');
      } else {
        setErrorMessage(validation.error || 'Invalid barcode format. Expected: CRSYYFBPP[M]#####');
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

      {/* Video Container - Click to Capture Mode */}
      {scanMode === 'camera' && (
        <div className="card">
        <div className="text-center">
          <div 
            ref={videoContainerRef}
            className="mx-auto bg-gray-100 rounded-lg overflow-hidden mb-4 relative"
            style={{ width: '100%', maxWidth: '640px', aspectRatio: '16/9' }}
          >
            {/* Video element for camera preview */}
            <video
              ref={videoRef}
              className="w-full h-full object-cover"
              playsInline
              muted
              autoPlay
              style={{ display: isCameraActive ? 'block' : 'none' }}
            />
            
            {/* Captured image preview */}
            {capturedImage && (
              <img
                src={capturedImage}
                alt="Captured barcode"
                className="w-full h-full object-contain"
              />
            )}
            
            {/* Overlay messages */}
            {!isCameraActive && !capturedImage && (
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="text-center">
                  <CameraIcon className="h-16 w-16 text-gray-400 mx-auto mb-2" />
                  <p className="text-sm text-gray-500">Camera preview will appear here</p>
                </div>
              </div>
            )}
            
            {isScanning && !isCameraActive && !capturedImage && (
              <div className="absolute inset-0 bg-gray-900/60 rounded flex items-center justify-center">
                <div className="text-white text-center">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-white mx-auto mb-2"></div>
                  <p className="text-sm">Starting camera...</p>
                </div>
              </div>
            )}
            
            {isProcessingImage && (
              <div className="absolute inset-0 bg-gray-900/80 rounded flex items-center justify-center">
                <div className="text-white text-center">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-white mx-auto mb-2"></div>
                  <p className="text-sm">Processing image with OCR...</p>
                </div>
              </div>
            )}
          </div>
          
          {/* Hidden canvas for image processing */}
          <canvas ref={canvasRef} style={{ display: 'none' }} />
          
          <div className="space-y-3">
            <div className="flex items-center justify-center">
              <h3 className="text-lg font-medium text-gray-900">
                {isProcessingImage 
                  ? 'Processing Image...' 
                  : scanStatus === 'scanning' && isCameraActive
                  ? 'Click to Capture Barcode' 
                  : scanStatus === 'success'
                  ? 'Barcode Scanned Successfully!'
                  : scanStatus === 'error'
                  ? 'Scan Failed'
                  : 'Ready to Scan'}
              </h3>
            </div>
            
            {isCameraActive && !isProcessingImage && (
              <p className="text-gray-600">
                Position the barcode in the frame and click the capture button below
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

          <div className="mt-6 space-x-3 flex justify-center">
            {scanMode === 'camera' && (
              <>
                {!isScanning ? (
                  <button
                    onClick={startScanning}
                    className="touch-button btn-primary"
                    title={!selectedCamera ? 'Click to request camera permission' : 'Start camera'}
                  >
                    <CameraIcon className="h-5 w-5 mr-2" />
                    {!selectedCamera ? 'Request Camera Access' : 'Start Camera'}
                  </button>
                ) : (
                  <>
                    {!isProcessingImage && (
                      <button
                        onClick={captureAndProcessImage}
                        disabled={!isCameraActive}
                        className="touch-button btn-primary"
                      >
                        <PhotoIcon className="h-5 w-5 mr-2" />
                        Capture & Process
                      </button>
                    )}
                    <button
                      onClick={stopScanning}
                      className="touch-button btn-secondary"
                    >
                      <XMarkIcon className="h-5 w-5 mr-2" />
                      Stop Camera
                    </button>
                  </>
                )}
                
                {/* Retry button for errors */}
                {scanStatus === 'error' && retryCount < maxRetries && !isProcessingImage && (
                  <button
                    onClick={retryScanning}
                    className="touch-button btn-secondary"
                  >
                    <ArrowRightIcon className="h-5 w-5 mr-2" />
                    Retry ({retryCount}/{maxRetries})
                  </button>
                )}
                
                {/* Reset button */}
                {errorCount > 0 && !isProcessingImage && (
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
