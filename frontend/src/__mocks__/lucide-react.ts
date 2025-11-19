// Mock for lucide-react icons
import React from 'react';

// Create a generic icon component factory
const createIcon = (testId: string) => (props: any) => 
  React.createElement('svg', { 'data-testid': testId, ...props });

// Export all icons that might be used
export const Eye = createIcon('eye-icon');
export const Zap = createIcon('zap-icon');
export const CheckCircle = createIcon('check-circle-icon');
export const XCircle = createIcon('x-circle-icon');
export const AlertCircle = createIcon('alert-circle-icon');
export const AlertTriangle = createIcon('alert-triangle-icon');
export const Info = createIcon('info-icon');

