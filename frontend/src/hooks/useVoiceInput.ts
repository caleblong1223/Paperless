/**
 * useVoiceInput
 * Web Speech API wrapper for voice-to-text
 */

import { useCallback, useEffect, useRef, useState } from 'react';

type SpeechRecognitionType = typeof window extends any
  ? (window & { webkitSpeechRecognition?: any }).SpeechRecognition | any
  : any;

export interface VoiceInputOptions {
  lang?: string;
  continuous?: boolean;
  interimResults?: boolean;
}

export function useVoiceInput(options?: VoiceInputOptions) {
  const { lang = 'en-US', continuous = false, interimResults = false } = options || {};
  const [transcript, setTranscript] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recognitionRef = useRef<any>(null);

  const hasSupport = typeof window !== 'undefined' &&
    (('SpeechRecognition' in window) || ('webkitSpeechRecognition' in window));

  useEffect(() => {
    if (!hasSupport) {
      setError('Speech Recognition API is not supported in this browser.');
      return;
    }
    const SR: SpeechRecognitionType = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    recognitionRef.current = new SR();
    const recognition = recognitionRef.current;
    recognition.continuous = continuous;
    recognition.interimResults = interimResults;
    recognition.lang = lang;

    recognition.onstart = () => {
      setIsListening(true);
      setError(null);
      setTranscript('');
    };
    recognition.onresult = (event: any) => {
      let text = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        text += res[0].transcript;
      }
      setTranscript(prev => prev + text);
    };
    recognition.onerror = (e: any) => {
      setError(e?.error || 'Speech recognition error');
      setIsListening(false);
    };
    recognition.onend = () => setIsListening(false);

    return () => {
      try { recognition.stop(); } catch {}
    };
  }, [lang, continuous, interimResults, hasSupport]);

  const startListening = useCallback(() => {
    if (recognitionRef.current && !isListening) {
      setTranscript('');
      try { recognitionRef.current.start(); } catch {}
    }
  }, [isListening]);

  const stopListening = useCallback(() => {
    if (recognitionRef.current && isListening) {
      try { recognitionRef.current.stop(); } catch {}
    }
  }, [isListening]);

  return { transcript, isListening, startListening, stopListening, error, hasSupport };
}


