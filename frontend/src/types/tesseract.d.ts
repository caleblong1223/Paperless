declare module 'tesseract.js' {
  export interface Worker {
    recognize(image: HTMLCanvasElement | HTMLImageElement | ImageData): Promise<{
      data: {
        text: string;
        words: Array<{
          text: string;
          bbox: { x0: number; y0: number; x1: number; y1: number };
        }>;
      };
    }>;
    setParameters(params: {
      tessedit_char_whitelist?: string;
      [key: string]: any;
    }): Promise<void>;
    terminate(): Promise<void>;
  }

  export function createWorker(
    lang?: string,
    options?: {
      logger?: (m: any) => void;
    }
  ): Promise<Worker>;
}

