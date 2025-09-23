/**
 * useAudioFeedback
 * Lightweight HTMLAudioElement based feedback with optional preload
 */

import { useCallback, useEffect, useRef, useState } from 'react';

export type AudioFeedbackType = 'success' | 'fail' | 'error' | 'click';

export function useAudioFeedback() {
  const [enabled, setEnabled] = useState(true);
  const soundsRef = useRef<Map<AudioFeedbackType, HTMLAudioElement>>(new Map());

  useEffect(() => {
    if (!enabled) {
      soundsRef.current.forEach(a => a.pause());
      soundsRef.current.clear();
      return;
    }
    const load = (type: AudioFeedbackType, src: string) => {
      const audio = new Audio(src);
      audio.preload = 'auto';
      soundsRef.current.set(type, audio);
    };
    load('success', '/sounds/success.mp3');
    load('fail', '/sounds/fail.mp3');
    load('error', '/sounds/error.mp3');
    load('click', '/sounds/click.mp3');
  }, [enabled]);

  const play = useCallback((type: AudioFeedbackType) => {
    if (!enabled) return;
    const audio = soundsRef.current.get(type);
    if (audio) {
      // Restart from beginning
      audio.currentTime = 0;
      audio.play().catch(() => {});
    }
  }, [enabled]);

  return { play, enabled, setEnabled };
}


