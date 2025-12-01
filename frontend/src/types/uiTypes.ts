/**
 * UI Types and Interfaces
 * Common TypeScript definitions for UI components
 */

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'outline' | 'ghost';
export type ButtonSize = 'sm' | 'md' | 'lg' | 'icon';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  isLoading?: boolean;
  icon?: React.ElementType;
  iconPosition?: 'left' | 'right';
}

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  helperText?: string;
  leftIcon?: React.ElementType;
  rightIcon?: React.ElementType;
}

export interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

export interface StatusIndicatorProps {
  status: 'idle' | 'busy' | 'maintenance' | 'offline' | 'error' | 'OPEN' | 'COMPLETE' | 'PROCESSING' | 'success' | 'warning' | 'info' | 'danger' | 'pending' | 'inProgress';
  size?: 'sm' | 'md' | 'lg';
  showLabel?: boolean;
  className?: string;
  text?: string; // Optional text to display instead of status label
  showIcon?: boolean;
}

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'elevated' | 'outlined' | 'filled';
  size?: 'sm' | 'md' | 'lg' | 'xl';
  interactive?: boolean;
  selected?: boolean;
}

export interface LoadingSpinnerProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  variant?: 'primary' | 'success' | 'error' | 'neutral';
  speed?: 'slow' | 'normal' | 'fast';
  showLabel?: boolean;
  label?: string;
  className?: string;
}

export interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}

export interface FilterProps {
  options: Array<{ value: string; label: string }>;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}
