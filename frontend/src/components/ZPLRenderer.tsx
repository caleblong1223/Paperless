/**
 * Client-Side ZPL Renderer
 * Renders ZPL (Zebra Programming Language) code to an HTML5 canvas
 */

import { useEffect, useRef, useState } from 'react';
import JsBarcode from 'jsbarcode';

interface ZPLRendererProps {
  zpl: string;
  width?: number;
  height?: number;
  scale?: number;
  className?: string;
}

interface ZPLContext {
  x: number;
  y: number;
  fontSize: number;
  fontFamily: string;
  orientation: 'N' | 'R' | 'I' | 'B';
  labelWidth: number;
  labelHeight: number;
  dpi: number;
}

export default function ZPLRenderer({ 
  zpl, 
  width = 400, 
  height = 600,
  scale = 1,
  className = '' 
}: ZPLRendererProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [rendering, setRendering] = useState(false);

  useEffect(() => {
    if (!zpl || !canvasRef.current) return;

    setRendering(true);
    setError(null);

    try {
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Could not get canvas context');
      }

      // Parse ZPL and extract dimensions first
      const context: ZPLContext = {
        x: 0,
        y: 0,
        fontSize: 30,
        fontFamily: 'Arial',
        orientation: 'N',
        labelWidth: width,
        labelHeight: height,
        dpi: 203 // Default 203 DPI
      };

      // Extract label dimensions from ZPL
      const pwMatch = zpl.match(/\^PW(\d+)/);
      const llMatch = zpl.match(/\^LL(\d+)/);
      
      if (pwMatch && llMatch) {
        const widthDots = parseInt(pwMatch[1], 10);
        const heightDots = parseInt(llMatch[1], 10);
        // Convert dots to pixels at 203 DPI
        context.labelWidth = (widthDots / 203) * 96; // 96 DPI for screen
        context.labelHeight = (heightDots / 203) * 96;
      }

      // Set canvas dimensions
      canvas.width = context.labelWidth * scale;
      canvas.height = context.labelHeight * scale;
      ctx.scale(scale, scale);

      // Clear canvas with white background
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, context.labelWidth, context.labelHeight);

      // Render ZPL commands
      const renderResult = renderZPL(ctx, zpl, context);
      
      if (!renderResult.hasContent) {
        console.warn('ZPL renderer found no renderable content', {
          zplLength: zpl.length,
          hasText: renderResult.hasText,
          hasBarcode: renderResult.hasBarcode,
          hasGraphics: renderResult.hasGraphics,
          zplPreview: zpl.substring(0, 200)
        });
        // Draw a placeholder message
        ctx.fillStyle = '#666666';
        ctx.font = '14px Arial';
        ctx.fillText('ZPL contains graphics that cannot be rendered client-side', 10, context.labelHeight / 2 - 10);
        ctx.fillText('Use the Labelary viewer link below for full preview', 10, context.labelHeight / 2 + 10);
      } else {
        console.debug('ZPL rendered successfully', renderResult);
      }

    } catch (err: any) {
      console.error('ZPL rendering error:', err);
      setError(err.message || 'Failed to render ZPL');
    } finally {
      setRendering(false);
    }
  }, [zpl, width, height, scale]);

  return (
    <div className={`relative ${className}`}>
      {rendering && (
        <div className="absolute inset-0 flex items-center justify-center bg-gray-100 bg-opacity-75">
          <div className="text-sm text-gray-600">Rendering...</div>
        </div>
      )}
      {error && (
        <div className="absolute inset-0 flex items-center justify-center bg-red-50">
          <div className="text-sm text-red-600">{error}</div>
        </div>
      )}
      <canvas
        ref={canvasRef}
        className="border border-gray-300 bg-white"
        style={{ maxWidth: '100%', height: 'auto' }}
      />
    </div>
  );
}

function renderZPL(ctx: CanvasRenderingContext2D, zpl: string, context: ZPLContext): { hasContent: boolean; hasText: boolean; hasBarcode: boolean; hasGraphics: boolean } {
  // Split ZPL into lines and process commands
  const lines = zpl.split(/\r?\n/);
  
  let currentCommand: { type: string; params: any } | null = null;
  let hasText = false;
  let hasBarcode = false;
  let hasGraphics = false;
  let commandCount = 0;
  
  console.debug('ZPL Renderer: Starting to parse', { 
    totalLines: lines.length, 
    zplLength: zpl.length,
    firstLine: lines[0]?.substring(0, 50)
  });
  
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line || line.startsWith('^XZ')) break; // End of label

    // ^FO - Field Origin (set position)
    // Note: ^FO can be on the same line as other commands (e.g., ^FO0,0^GFA,...)
    const foMatch = line.match(/\^FO(\d+),(\d+)/);
    if (foMatch) {
      context.x = parseInt(foMatch[1], 10) / (context.dpi / 96); // Convert to screen pixels
      context.y = parseInt(foMatch[2], 10) / (context.dpi / 96);
      commandCount++;
      // Don't continue here - check for other commands on the same line (like ^GFA)
    }

    // ^A - Text (ASCII)
    const aMatch = line.match(/\^A([A-Z])(\d+),(\d+)/);
    if (aMatch) {
      const orientation = aMatch[1] as 'N' | 'R' | 'I' | 'B';
      const height = parseInt(aMatch[2], 10);
      const width = parseInt(aMatch[3], 10);
      
      context.orientation = orientation;
      context.fontSize = height / (context.dpi / 96);
      
      currentCommand = { type: 'text', params: { orientation, height, width } };
      continue;
    }

    // ^BY - Barcode parameters
    const byMatch = line.match(/\^BY(\d+),(\d+),(\d+)/);
    if (byMatch) {
      // Store barcode parameters for next barcode command
      continue;
    }

    // ^BC - Code 128 barcode
    const bcMatch = line.match(/\^BC([A-Z])(\d+),(\w+),(\d+),(\d+),(\w+),(\w+)/);
    if (bcMatch) {
      currentCommand = { type: 'barcode', params: { format: 'CODE128', orientation: bcMatch[1] } };
      continue;
    }

    // ^B3 - Code 39 barcode
    const b3Match = line.match(/\^B3([A-Z])(\d+),(\w+),(\d+),(\d+),(\w+)/);
    if (b3Match) {
      currentCommand = { type: 'barcode', params: { format: 'CODE39', orientation: b3Match[1] } };
      continue;
    }

    // ^FD - Field Data (text or barcode data)
    const fdMatch = line.match(/\^FD(.+?)(?:\^FS|$)/);
    if (fdMatch) {
      const data = fdMatch[1];
      
      if (currentCommand) {
        if (currentCommand.type === 'text') {
          renderText(ctx, data, context);
          hasText = true;
        } else if (currentCommand.type === 'barcode') {
          renderBarcode(ctx, data, context, currentCommand.params.format || 'CODE128');
          hasBarcode = true;
        }
        currentCommand = null;
      } else {
        // No previous command, try to render as text
        renderText(ctx, data, context);
        hasText = true;
      }
      continue;
    }

    // ^GFA - Graphics Field ASCII (compressed graphics)
    // Format: ^GFA,totalBytes,bytesPerRow,bytesPerRow,:compressionType:data
    // Note: Graphics rendering is complex and may fail - skip for now
    // ^GFA can appear after other commands on the same line (e.g., ^FO0,0^GFA,...)
    // The format is: ^GFA,195840,195840,00060,:Z64:data
    // Data may be on the same line or continue on next lines
    const gfaMatch = line.match(/\^GFA,(\d+),(\d+),(\d+),:([^:]+):(.*)/);
    if (gfaMatch) {
      // Extract graphics parameters
      const bytesPerRow = parseInt(gfaMatch[2], 10);
      const compressionType = gfaMatch[4] || 'Z64'; // Compression type (Z64, ASCII, etc.)
      let graphicsData = gfaMatch[5] || ''; // Data on same line (base64 encoded) - may be empty if data is on next line
      
      // Find the graphics data (usually continues on next lines until ^FS or next ^ command)
      for (let j = i + 1; j < lines.length && j < i + 200; j++) {
        const nextLine = lines[j].trim();
        if (nextLine.startsWith('^FS')) {
          // Remove ^FS if present
          const dataBefore = nextLine.substring(0, nextLine.indexOf('^FS'));
          if (dataBefore) graphicsData += dataBefore;
          break;
        } else if (nextLine.startsWith('^') && !nextLine.startsWith('^GFA')) {
          break;
        } else {
          graphicsData += nextLine;
        }
      }
      
      if (graphicsData) {
        // Skip graphics rendering for now - it's too complex and error-prone
        // The graphics data is base64 compressed and requires proper decoding
        console.debug('Skipping graphics rendering (complex format)', {
          bytesPerRow,
          compressionType,
          dataLength: graphicsData.length,
          labelWidth: context.labelWidth,
          labelHeight: context.labelHeight
        });
        hasGraphics = true; // Mark as found but not rendered
        // Draw a placeholder rectangle to indicate graphics area
        // Use the full label dimensions for graphics (canvas is already scaled)
        ctx.fillStyle = '#F0F0F0';
        ctx.fillRect(0, 0, context.labelWidth, context.labelHeight);
        
        // Draw a border to make it more visible
        ctx.strokeStyle = '#CCCCCC';
        ctx.lineWidth = 2;
        ctx.strokeRect(0, 0, context.labelWidth, context.labelHeight);
        
        // Draw placeholder message - ensure it's visible even on very tall labels
        // Use a fixed position near the top instead of center for better visibility
        const messageY = Math.min(100, context.labelHeight / 4); // Top quarter or 100px, whichever is smaller
        ctx.fillStyle = '#666666';
        ctx.font = 'bold 18px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText('Graphics-Based Label Detected', context.labelWidth / 2, messageY);
        ctx.font = '14px Arial';
        ctx.fillText('This label contains complex graphics (^GFA commands)', context.labelWidth / 2, messageY + 30);
        ctx.fillText('that cannot be rendered in the browser.', context.labelWidth / 2, messageY + 50);
        ctx.font = 'bold 12px Arial';
        ctx.fillStyle = '#0066CC';
        ctx.fillText('Please use the Labelary viewer link below', context.labelWidth / 2, messageY + 80);
        ctx.fillText('for a complete and accurate preview.', context.labelWidth / 2, messageY + 100);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
      }
      currentCommand = null;
      continue;
    }
    
    // If we have a pending command and this line doesn't start with ^, it might be data
    if (currentCommand && !line.startsWith('^')) {
      if (currentCommand.type === 'text') {
        renderText(ctx, line, context);
        hasText = true;
        currentCommand = null;
      } else if (currentCommand.type === 'barcode') {
        renderBarcode(ctx, line, context, currentCommand.params.format || 'CODE128');
        hasBarcode = true;
        currentCommand = null;
      }
    }
  }
  
  console.debug('ZPL Renderer: Finished parsing', {
    commandCount,
    hasText,
    hasBarcode,
    hasGraphics,
    hasContent: hasText || hasBarcode || hasGraphics
  });
  
  return {
    hasContent: hasText || hasBarcode || hasGraphics,
    hasText,
    hasBarcode,
    hasGraphics
  };
}

function renderText(ctx: CanvasRenderingContext2D, text: string, context: ZPLContext) {
  if (!text || text.trim().length === 0) {
    console.debug('Skipping empty text');
    return;
  }
  
  ctx.save();
  ctx.fillStyle = '#000000';
  ctx.font = `${Math.max(8, context.fontSize)}px ${context.fontFamily}`;
  
  console.debug('Rendering text', { text: text.substring(0, 50), x: context.x, y: context.y, fontSize: context.fontSize });
  
  // Handle orientation
  switch (context.orientation) {
    case 'R':
      ctx.translate(context.x, context.y);
      ctx.rotate(Math.PI / 2);
      ctx.fillText(text, 0, 0);
      break;
    case 'I':
      ctx.translate(context.x, context.y);
      ctx.rotate(Math.PI);
      ctx.fillText(text, 0, 0);
      break;
    case 'B':
      ctx.translate(context.x, context.y);
      ctx.rotate(-Math.PI / 2);
      ctx.fillText(text, 0, 0);
      break;
    default: // 'N'
      ctx.fillText(text, context.x, context.y + context.fontSize);
  }
  
  ctx.restore();
}

function renderBarcode(
  ctx: CanvasRenderingContext2D, 
  data: string, 
  context: ZPLContext,
  format: string = 'CODE128'
) {
  try {
    // Create a temporary canvas for the barcode
    const barcodeCanvas = document.createElement('canvas');
    JsBarcode(barcodeCanvas, data, {
      format: format,
      width: 2,
      height: 60,
      displayValue: true,
      fontSize: 12,
      margin: 0,
      background: '#ffffff',
      lineColor: '#000000'
    });

    // Draw the barcode onto the main canvas
    ctx.drawImage(barcodeCanvas, context.x, context.y);
  } catch (err) {
    console.error('Barcode rendering error:', err);
    // Fallback: draw text
    ctx.fillStyle = '#000000';
    ctx.font = '12px Arial';
    ctx.fillText(data, context.x, context.y + 12);
  }
}

// Graphics rendering function - currently unused but kept for future implementation
// eslint-disable-next-line @typescript-eslint/no-unused-vars
function renderGraphics(
  ctx: CanvasRenderingContext2D,
  graphicsData: string,
  bytesPerRow: number,
  context: ZPLContext,
  compressionType: string = 'Z64'
) {
  try {
    // ZPL graphics are compressed ASCII
    // Z64 = Base64 compression, ASCII = hex, etc.
    let decodedData: Uint8Array;
    
    // Remove any control characters and whitespace that might interfere
    const cleanGraphicsData = graphicsData.replace(/[\r\n\t\s]/g, '');
    
    if (compressionType === 'Z64' || compressionType.includes('64')) {
      // Base64 decode
      try {
        // Remove any non-base64 characters (keep only valid base64 chars)
        const base64Data = cleanGraphicsData.replace(/[^A-Za-z0-9+/=]/g, '');
        if (base64Data.length === 0) {
          console.warn('No base64 data found in graphics');
          return;
        }
        decodedData = Uint8Array.from(atob(base64Data), c => c.charCodeAt(0));
        console.debug('Decoded graphics:', { 
          originalLength: graphicsData.length, 
          base64Length: base64Data.length,
          decodedLength: decodedData.length,
          bytesPerRow 
        });
      } catch (e) {
        console.warn('Base64 decode failed, trying direct ASCII:', e);
        decodedData = new Uint8Array(cleanGraphicsData.length);
        for (let i = 0; i < cleanGraphicsData.length; i++) {
          decodedData[i] = cleanGraphicsData.charCodeAt(i);
        }
      }
    } else {
      // ASCII hex or direct
      decodedData = new Uint8Array(cleanGraphicsData.length);
      for (let i = 0; i < cleanGraphicsData.length; i++) {
        decodedData[i] = cleanGraphicsData.charCodeAt(i);
      }
    }
    
    if (!decodedData || decodedData.length === 0) {
      console.warn('No decoded graphics data');
      return;
    }
    
    const rows = Math.ceil(decodedData.length / bytesPerRow);
    const width = bytesPerRow * 8;
    const height = rows;
    
    // Initialize image data with white background
    const imageData = ctx.createImageData(width, height);
    const data = imageData.data;
    
    // Fill with white first
    for (let i = 0; i < data.length; i += 4) {
      data[i] = 255;     // R
      data[i + 1] = 255; // G
      data[i + 2] = 255; // B
      data[i + 3] = 255; // A
    }
    
    let dataIndex = 0;
    for (let i = 0; i < decodedData.length; i++) {
      const byte = decodedData[i];
      
      // Convert byte to 8 pixels (1 bit per pixel, MSB first)
      // In ZPL graphics, 1 = black, 0 = white
      for (let bit = 7; bit >= 0; bit--) {
        const isBlack = (byte >> bit) & 1;
        if (dataIndex < data.length) {
          if (isBlack) {
            // Set pixel to black
            data[dataIndex] = 0;     // R
            data[dataIndex + 1] = 0; // G
            data[dataIndex + 2] = 0; // B
            data[dataIndex + 3] = 255; // A
          }
          // If white, leave as is (already white from initialization)
          dataIndex += 4;
        }
      }
    }
    
    // Create temporary canvas for the image
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = width;
    tempCanvas.height = height;
    const tempCtx = tempCanvas.getContext('2d');
    if (tempCtx) {
      tempCtx.putImageData(imageData, 0, 0);
      // Scale to match DPI conversion
      const scale = 96 / context.dpi;
      ctx.drawImage(tempCanvas, context.x, context.y, width * scale, height * scale);
    }
  } catch (err) {
    console.error('Graphics rendering error:', err);
    // Draw a placeholder rectangle
    ctx.fillStyle = '#CCCCCC';
    ctx.fillRect(context.x, context.y, 100, 100);
    ctx.fillStyle = '#000000';
    ctx.font = '12px Arial';
    ctx.fillText('Graphics', context.x + 5, context.y + 50);
  }
}

