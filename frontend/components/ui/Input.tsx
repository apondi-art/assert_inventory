'use client';

import { InputHTMLAttributes, forwardRef } from 'react';

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  error?: string;
}

const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ className = '', error, type = 'text', ...props }, ref) => (
    <div className="w-full">
      <input
        type={type}
        className={`flex h-9 w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-main/40 focus-visible:border-main disabled:cursor-not-allowed disabled:opacity-50 ${
          error ? 'border-red-400 focus-visible:ring-red-200' : 'border-slate-200 hover:border-slate-300'
        } ${className}`}
        ref={ref}
        {...props}
      />
      {error && <p className="mt-1.5 text-xs text-red-500">{error}</p>}
    </div>
  )
);

Input.displayName = 'Input';
export { Input };
