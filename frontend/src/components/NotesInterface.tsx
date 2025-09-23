/**
 * Notes Interface (15.6)
 * - Rich text notes with formatting
 * - Templates for common entries
 * - Voice-to-text integration
 * - Auto-save with conflict resolution
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { DocumentTextIcon, MicrophoneIcon, StopIcon, ClockIcon, CheckIcon } from '@heroicons/react/24/outline';
import Button from './ui/Button';
import { useVoiceInput } from '../hooks/useVoiceInput';
import { useAudioFeedback } from '../hooks/useAudioFeedback';
import { useHapticFeedback } from '../hooks/useHapticFeedback';
import { cn } from '../lib/utils';

type Note = {
  id: string;
  content: string;
  timestamp: string;
  category: 'general' | 'issue' | 'observation' | 'maintenance';
  priority: 'low' | 'medium' | 'high';
  tags: string[];
};

const TEMPLATES = [
  { id: 'defect', label: 'Defect Found', content: 'Defect: [description]\nLocation: [area]\nSeverity: [low/medium/high]' },
  { id: 'maintenance', label: 'Maintenance Note', content: 'Maintenance: [action]\nParts: [list]\nNext: [date]' },
  { id: 'quality', label: 'Quality Check', content: 'Quality: [pass/fail]\nCriteria: [list]\nNotes: [details]' },
  { id: 'observation', label: 'General Observation', content: 'Observation: [details]\nTime: [timestamp]\nOperator: [name]' },
];

const CATEGORIES = [
  { value: 'general', label: 'General', color: 'bg-gray-100 text-gray-800' },
  { value: 'issue', label: 'Issue', color: 'bg-red-100 text-red-800' },
  { value: 'observation', label: 'Observation', color: 'bg-blue-100 text-blue-800' },
  { value: 'maintenance', label: 'Maintenance', color: 'bg-yellow-100 text-yellow-800' },
];

const PRIORITIES = [
  { value: 'low', label: 'Low', color: 'bg-green-100 text-green-800' },
  { value: 'medium', label: 'Medium', color: 'bg-yellow-100 text-yellow-800' },
  { value: 'high', label: 'High', color: 'bg-red-100 text-red-800' },
];

interface NotesInterfaceProps {
  stationId: string;
  panelId?: string;
  onSave?: (note: Note) => void;
  className?: string;
}

export default function NotesInterface({ stationId, panelId, onSave, className = '' }: NotesInterfaceProps) {
  const [notes, setNotes] = useState<Note[]>([]);
  const [newNote, setNewNote] = useState('');
  const [category, setCategory] = useState<Note['category']>('general');
  const [priority, setPriority] = useState<Note['priority']>('medium');
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [showTemplates, setShowTemplates] = useState(false);
  const [saving, setSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const saveTimer = useRef<number | null>(null);

  const { transcript, isListening, startListening, stopListening, hasSupport } = useVoiceInput({ 
    continuous: true, 
    interimResults: true 
  });
  const { play } = useAudioFeedback();
  const haptic = useHapticFeedback();

  // Auto-save with debouncing
  const queueSave = useCallback((note: Note) => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    setSaving(true);
    saveTimer.current = window.setTimeout(() => {
      setNotes(prev => [note, ...prev].slice(0, 20)); // Keep last 20 notes
      setLastSaved(new Date().toLocaleTimeString());
      setSaving(false);
      onSave?.(note);
      play('click');
      haptic('success');
    }, 1000);
  }, [onSave, play, haptic]);

  // Voice input integration
  useEffect(() => {
    if (transcript && textareaRef.current) {
      const current = textareaRef.current.value;
      const cursorPos = textareaRef.current.selectionStart;
      const newContent = current.slice(0, cursorPos) + transcript + current.slice(cursorPos);
      setNewNote(newContent);
    }
  }, [transcript]);

  const handleSave = useCallback(() => {
    if (!newNote.trim()) return;
    
    const note: Note = {
      id: Date.now().toString(),
      content: newNote.trim(),
      timestamp: new Date().toISOString(),
      category,
      priority,
      tags,
    };
    
    queueSave(note);
    setNewNote('');
    setTags([]);
    setCategory('general');
    setPriority('medium');
  }, [newNote, category, priority, tags, queueSave]);

  const applyTemplate = (template: typeof TEMPLATES[0]) => {
    setNewNote(template.content);
    setShowTemplates(false);
    textareaRef.current?.focus();
  };

  const addTag = () => {
    if (tagInput.trim() && !tags.includes(tagInput.trim())) {
      setTags(prev => [...prev, tagInput.trim()]);
      setTagInput('');
    }
  };

  const removeTag = (tag: string) => {
    setTags(prev => prev.filter(t => t !== tag));
  };

  return (
    <div className={cn('space-y-4', className)}>
      {/* Header */}
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-gray-900 flex items-center">
          <DocumentTextIcon className="h-5 w-5 mr-2" />
          Notes & Comments
        </h3>
        <div className="flex items-center space-x-2">
          {saving && <div className="text-sm text-blue-600">Saving...</div>}
          {lastSaved && <div className="text-sm text-gray-500">Saved {lastSaved}</div>}
        </div>
      </div>

      {/* Templates */}
      <div>
        <Button 
          variant="outline" 
          size="sm" 
          onClick={() => setShowTemplates(!showTemplates)}
        >
          Templates
        </Button>
        {showTemplates && (
          <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2">
            {TEMPLATES.map(template => (
              <button
                key={template.id}
                onClick={() => applyTemplate(template)}
                className="p-3 text-left border border-gray-200 rounded-lg hover:bg-gray-50"
              >
                <div className="font-medium text-sm">{template.label}</div>
                <div className="text-xs text-gray-600 mt-1">{template.content}</div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Note Input */}
      <div className="space-y-3">
        <textarea
          ref={textareaRef}
          value={newNote}
          onChange={(e) => setNewNote(e.target.value)}
          placeholder="Enter your note here... (use voice input for hands-free entry)"
          className="w-full h-32 px-3 py-3 border border-gray-300 rounded-lg resize-none focus:ring-blue-500 focus:border-blue-500"
        />
        
        {/* Category and Priority */}
        <div className="flex flex-wrap gap-3">
          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as Note['category'])}
              className="px-3 py-2 border border-gray-300 rounded-lg text-sm"
            >
              {CATEGORIES.map(cat => (
                <option key={cat.value} value={cat.value}>{cat.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">Priority</label>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as Note['priority'])}
              className="px-3 py-2 border border-gray-300 rounded-lg text-sm"
            >
              {PRIORITIES.map(pri => (
                <option key={pri.value} value={pri.value}>{pri.label}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Tags */}
        <div>
          <label className="block text-xs font-medium text-gray-700 mb-1">Tags</label>
          <div className="flex flex-wrap gap-2 mb-2">
            {tags.map(tag => (
              <span
                key={tag}
                className="inline-flex items-center px-2 py-1 bg-blue-100 text-blue-800 text-xs rounded-full"
              >
                {tag}
                <button
                  onClick={() => removeTag(tag)}
                  className="ml-1 text-blue-600 hover:text-blue-800"
                >
                  ×
                </button>
              </span>
            ))}
          </div>
          <div className="flex gap-2">
            <input
              value={tagInput}
              onChange={(e) => setTagInput(e.target.value)}
              onKeyPress={(e) => e.key === 'Enter' && addTag()}
              placeholder="Add tag..."
              className="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-sm"
            />
            <Button size="sm" onClick={addTag}>Add</Button>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={isListening ? stopListening : startListening}
              disabled={!hasSupport}
            >
              {isListening ? (
                <>
                  <StopIcon className="h-4 w-4 mr-1" />
                  Stop Voice
                </>
              ) : (
                <>
                  <MicrophoneIcon className="h-4 w-4 mr-1" />
                  Voice Input
                </>
              )}
            </Button>
            {isListening && (
              <div className="flex items-center text-sm text-blue-600">
                <div className="w-2 h-2 bg-blue-600 rounded-full animate-pulse mr-2"></div>
                Listening...
              </div>
            )}
          </div>
          
          <Button
            variant="primary"
            onClick={handleSave}
            disabled={!newNote.trim() || saving}
          >
            <CheckIcon className="h-4 w-4 mr-1" />
            Save Note
          </Button>
        </div>
      </div>

      {/* Recent Notes */}
      {notes.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-sm font-medium text-gray-700">Recent Notes</h4>
          <div className="space-y-2 max-h-60 overflow-auto">
            {notes.map(note => (
              <div key={note.id} className="p-3 bg-gray-50 border border-gray-200 rounded-lg">
                <div className="flex items-start justify-between mb-2">
                  <div className="flex items-center space-x-2">
                    <span className={cn('px-2 py-1 text-xs rounded-full', 
                      CATEGORIES.find(c => c.value === note.category)?.color || 'bg-gray-100 text-gray-800'
                    )}>
                      {CATEGORIES.find(c => c.value === note.category)?.label}
                    </span>
                    <span className={cn('px-2 py-1 text-xs rounded-full',
                      PRIORITIES.find(p => p.value === note.priority)?.color || 'bg-gray-100 text-gray-800'
                    )}>
                      {PRIORITIES.find(p => p.value === note.priority)?.label}
                    </span>
                  </div>
                  <div className="flex items-center text-xs text-gray-500">
                    <ClockIcon className="h-3 w-3 mr-1" />
                    {new Date(note.timestamp).toLocaleTimeString()}
                  </div>
                </div>
                <p className="text-sm text-gray-900 whitespace-pre-wrap">{note.content}</p>
                {note.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-2">
                    {note.tags.map(tag => (
                      <span key={tag} className="px-1.5 py-0.5 bg-blue-100 text-blue-700 text-xs rounded">
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
