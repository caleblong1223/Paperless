/**
 * Filter Component
 * Dropdown filter with touch-optimized interface
 */

import React, { useState, useRef, useEffect } from 'react';
import { ChevronDownIcon, CheckIcon } from '@heroicons/react/24/outline';
import { FilterProps } from '../../types/uiTypes';
import { cn } from '../../lib/utils';

export default function Filter({ 
  options, 
  value, 
  onChange, 
  placeholder = 'Filter...', 
  className = '' 
}: FilterProps) {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const selectedOption = options.find(option => option.value === value);

  return (
    <div className={cn("relative", className)} ref={dropdownRef}>
      <button
        type="button"
        className="flex items-center justify-between w-full px-4 py-3 text-lg bg-white border border-gray-300 rounded-lg shadow-sm hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all duration-200"
        onClick={() => setIsOpen(!isOpen)}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
      >
        <span>{selectedOption ? selectedOption.label : placeholder}</span>
        <ChevronDownIcon className={cn("h-5 w-5 text-gray-400 transition-transform", isOpen && "rotate-180")} />
      </button>
      
      {isOpen && (
        <ul
          className="absolute z-10 w-full bg-white shadow-lg rounded-md py-1 mt-1 ring-1 ring-black ring-opacity-5 focus:outline-none max-h-60 overflow-auto"
          tabIndex={-1}
          role="listbox"
        >
          {options.map((option) => (
            <li
              key={option.value}
              className={cn(
                "text-gray-900 relative cursor-default select-none py-2 pl-3 pr-9 text-lg",
                option.value === value ? "bg-blue-50" : "hover:bg-gray-100"
              )}
              id={`listbox-option-${option.value}`}
              role="option"
              aria-selected={option.value === value}
              onClick={() => {
                onChange(option.value);
                setIsOpen(false);
              }}
            >
              <span className={cn("block truncate", option.value === value && "font-semibold")}>
                {option.label}
              </span>
              {option.value === value && (
                <span className="absolute inset-y-0 right-0 flex items-center pr-4 text-blue-600">
                  <CheckIcon className="h-5 w-5" aria-hidden="true" />
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
