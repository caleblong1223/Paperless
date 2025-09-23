/**
 * Manual Entry Interface (15.6)
 * - Build on top of existing fields (self-contained for now)
 * - Voice input, validation, auto-save, basic history
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Button from './ui/Button';
import { cn } from '../lib/utils';
import { useVoiceInput } from '../hooks/useVoiceInput';
import { useAudioFeedback } from '../hooks/useAudioFeedback';
import { useHapticFeedback } from '../hooks/useHapticFeedback';

type Measurements = {
  wattage: string;
  vmp: string;
  imp: string;
  timestamp: string;
};

interface ManualEntryInterfaceProps {
  initial?: Partial<Measurements>;
  onChange?: (data: Measurements, valid: boolean) => void;
  className?: string;
}

export default function ManualEntryInterface({ initial, onChange, className = '' }: ManualEntryInterfaceProps) {
  const [data, setData] = useState<Measurements>({
    wattage: initial?.wattage ?? '',
    vmp: initial?.vmp ?? '',
    imp: initial?.imp ?? '',
    timestamp: initial?.timestamp ?? new Date().toISOString(),
  });
  const [errors, setErrors] = useState<Record<keyof Measurements, string>>({
    wattage: '', vmp: '', imp: '', timestamp: ''
  });
  const [history, setHistory] = useState<Measurements[]>([]);
  const [saving, setSaving] = useState(false);
  const saveTimer = useRef<number | null>(null);
  const { transcript, isListening, startListening, stopListening, hasSupport } = useVoiceInput({ continuous: true, interimResults: true });
  const { play } = useAudioFeedback();
  const haptic = useHapticFeedback();

  const validators = useMemo(() => ({
    wattage: (val: string) => {
      const num = Number(val);
      if (isNaN(num)) return 'Must be a number';
      if (num < 100 || num > 500) return 'Must be between 100 and 500';
      return '';
    },
    vmp: (val: string) => {
      const num = Number(val);
      if (isNaN(num)) return 'Must be a number';
      if (num < 10 || num > 60) return 'Must be between 10 and 60';
      return '';
    },
    imp: (val: string) => {
      const num = Number(val);
      if (isNaN(num)) return 'Must be a number';
      if (num < 0 || num > 20) return 'Must be between 0 and 20';
      return '';
    },
  }), []);

  const validate = useCallback((next: Measurements) => {
    const e: any = { wattage: '', vmp: '', imp: '', timestamp: '' };
    e.wattage = validators.wattage(next.wattage);
    e.vmp = validators.vmp(next.vmp);
    e.imp = validators.imp(next.imp);
    setErrors(e);
    return !e.wattage && !e.vmp && !e.imp;
  }, [validators]);

  const update = (patch: Partial<Measurements>) => {
    const next = { ...data, ...patch } as Measurements;
    setData(next);
    const ok = validate(next);
    onChange?.(next, ok);
    queueSave(next);
  };

  const queueSave = (payload: Measurements) => {
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    setSaving(true);
    saveTimer.current = window.setTimeout(() => {
      setHistory(h => [{ ...payload }, ...h].slice(0, 5));
      setSaving(false);
      play('click');
    }, 600);
  };

  // Voice capture appends numbers detected into focused field (simplified)
  const [activeField, setActiveField] = useState<keyof Measurements | null>('wattage');
  useEffect(() => {
    if (!isListening || !activeField) return;
    const numbers = (transcript.match(/\d+(?:\.\d+)?/g) || []).join('');
    if (numbers) update({ [activeField]: numbers } as Partial<Measurements>);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transcript]);

  return (
    <div className={cn('space-y-4', className)}>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Wattage</label>
          <input
            value={data.wattage}
            onFocus={() => setActiveField('wattage')}
            onChange={e => update({ wattage: e.target.value })}
            className={cn('w-full px-3 py-3 border rounded-lg', errors.wattage ? 'border-red-300' : 'border-gray-300')}
            placeholder="e.g., 320"
            inputMode="decimal"
          />
          {errors.wattage && <p className="mt-1 text-xs text-red-600">{errors.wattage}</p>}
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Vmp (V)</label>
          <input
            value={data.vmp}
            onFocus={() => setActiveField('vmp')}
            onChange={e => update({ vmp: e.target.value })}
            className={cn('w-full px-3 py-3 border rounded-lg', errors.vmp ? 'border-red-300' : 'border-gray-300')}
            placeholder="e.g., 38.2"
            inputMode="decimal"
          />
          {errors.vmp && <p className="mt-1 text-xs text-red-600">{errors.vmp}</p>}
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Imp (A)</label>
          <input
            value={data.imp}
            onFocus={() => setActiveField('imp')}
            onChange={e => update({ imp: e.target.value })}
            className={cn('w-full px-3 py-3 border rounded-lg', errors.imp ? 'border-red-300' : 'border-gray-300')}
            placeholder="e.g., 8.4"
            inputMode="decimal"
          />
          {errors.imp && <p className="mt-1 text-xs text-red-600">{errors.imp}</p>}
        </div>
      </div>

      <div className="flex items-center space-x-2">
        <Button variant="secondary" onClick={() => (isListening ? stopListening() : startListening())}>
          {isListening ? 'Stop Voice' : (hasSupport ? 'Start Voice' : 'Voice N/A')}
        </Button>
        <div className={cn('text-sm', saving ? 'text-blue-600' : 'text-gray-500')}>
          {saving ? 'Saving...' : 'Auto-saved'}
        </div>
      </div>

      {history.length > 0 && (
        <div className="p-3 bg-gray-50 border border-gray-200 rounded-lg">
          <div className="text-sm font-medium text-gray-700 mb-2">Recent Entries</div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs text-gray-600">
            {history.map((h, idx) => (
              <div key={idx} className="p-2 bg-white rounded border border-gray-200">
                <div><span className="font-medium">W:</span> {h.wattage} | <span className="font-medium">V:</span> {h.vmp} | <span className="font-medium">I:</span> {h.imp}</div>
                <div className="text-[11px] text-gray-500">{new Date(h.timestamp).toLocaleString()}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}


