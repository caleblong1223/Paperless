import React from 'react';

export type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  fullWidth?: boolean;
};

export const buttonVariants = {
  primary: 'btn-primary',
  secondary: 'btn-secondary',
  ghost: 'btn-ghost'
} as const;

export const Button: React.FC<ButtonProps> = ({ variant = 'primary', size = 'md', className = '', children, fullWidth, ...rest }) => {
  const sizeClass = size === 'sm' ? 'px-3 py-1.5 text-sm' : size === 'lg' ? 'px-6 py-3 text-lg' : 'px-4 py-2';
  const variantClass = buttonVariants[variant] || buttonVariants.primary;
  const widthClass = fullWidth ? 'w-full' : '';
  return (
    <button {...rest} className={`${variantClass} ${sizeClass} ${widthClass} ${className}`.trim()}>
      {children}
    </button>
  );
};

export default Button;

