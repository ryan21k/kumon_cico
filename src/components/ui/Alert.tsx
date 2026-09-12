import React from 'react';
import { AlertCircle, CheckCircle, Info, AlertTriangle } from 'lucide-react';

type AlertVariant = 'error' | 'success' | 'info' | 'warning';

interface AlertProps {
  variant?: AlertVariant;
  title?: string;
  children: React.ReactNode;
  className?: string;
}

const config: Record<AlertVariant, { bg: string; border: string; icon: React.ReactNode; text: string }> = {
  error: { bg: 'bg-red-50', border: 'border-red-300', icon: <AlertCircle size={16} className="text-red-500" />, text: 'text-red-800' },
  success: { bg: 'bg-green-50', border: 'border-green-300', icon: <CheckCircle size={16} className="text-green-500" />, text: 'text-green-800' },
  info: { bg: 'bg-blue-50', border: 'border-blue-300', icon: <Info size={16} className="text-blue-500" />, text: 'text-blue-800' },
  warning: { bg: 'bg-yellow-50', border: 'border-yellow-300', icon: <AlertTriangle size={16} className="text-yellow-500" />, text: 'text-yellow-800' },
};

export function Alert({ variant = 'info', title, children, className = '' }: AlertProps) {
  const c = config[variant];
  return (
    <div className={`flex gap-3 p-4 rounded-md border ${c.bg} ${c.border} ${className}`} role="alert">
      <div className="mt-0.5 shrink-0">{c.icon}</div>
      <div className={`text-sm ${c.text}`}>
        {title && <p className="font-semibold mb-0.5">{title}</p>}
        <div>{children}</div>
      </div>
    </div>
  );
}
