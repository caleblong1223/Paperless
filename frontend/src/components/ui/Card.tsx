import React from 'react';

export type CardProps = React.HTMLAttributes<HTMLDivElement> & {
  children?: React.ReactNode;
};

export const cardVariants = {
  base: 'card'
} as const;

export const CardHeader: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({ children, className = '', ...rest }) => (
  <div {...rest} className={`card-header ${className}`.trim()}>{children}</div>
);
export const CardContent: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({ children, className = '', ...rest }) => (
  <div {...rest} className={`card-content ${className}`.trim()}>{children}</div>
);
export const CardFooter: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({ children, className = '', ...rest }) => (
  <div {...rest} className={`card-footer ${className}`.trim()}>{children}</div>
);

export const Card: React.FC<CardProps> = ({ children, className = '', ...rest }) => {
  return (
    <div {...rest} className={`card ${className}`.trim()}>
      {children}
    </div>
  );
};

export default Card;

