'use client';

import { forwardRef } from 'react';
import PhoneInputLib from 'react-phone-number-input';
import { E164Number } from 'libphonenumber-js/core';
import 'react-phone-number-input/style.css';

interface PhoneInputProps {
  value?: string;
  onChange: (value: string | undefined) => void;
  onBlur?: () => void;
  error?: string;
  label?: string;
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  id?: string;
  className?: string;
}

const KENYA_MAX_DIGITS = 9;

const PhoneInput = forwardRef<HTMLInputElement, PhoneInputProps>(
  ({ 
    value, 
    onChange, 
    onBlur, 
    error, 
    label, 
    placeholder = '07XX XXX XXX', 
    disabled = false,
    required = false,
    id,
    className = '' 
  }, ref) => {
    const handleChange = (newValue: E164Number | undefined) => {
      onChange(newValue || undefined);
    };

    const displayError = error;
    const digits = value?.replace(/\D/g, '') || '';
    const localDigits = digits.startsWith('254') ? digits.slice(3) : digits.startsWith('0') ? digits.slice(1) : digits;
    const isValid = localDigits.length === KENYA_MAX_DIGITS;
    const showInvalid = value && !isValid && !displayError;

    return (
      <div className={`w-full ${className}`}>
        {label && (
          <label 
            htmlFor={id} 
            className="block text-sm font-medium text-slate-900 mb-1.5"
          >
            {label}
            {required && <span className="text-red-500 ml-1">*</span>}
          </label>
        )}
        
        <div className={`
          phone-input-wrapper
          ${displayError ? 'phone-input-error' : ''}
          ${disabled ? 'phone-input-disabled' : ''}
        `}>
          <PhoneInputLib
            ref={ref as any}
            id={id}
            international
            countryCallingCodeEditable={false}
            defaultCountry="KE"
            value={value as E164Number | undefined}
            onChange={handleChange}
            onBlur={onBlur}
            disabled={disabled}
            placeholder={placeholder}
            className="w-full"
          />
        </div>
        
        {displayError && (
          <p className="mt-1.5 text-xs text-red-500">{displayError}</p>
        )}
        {showInvalid && (
          <p className="mt-1.5 text-xs text-red-500">Requires 9 digits</p>
        )}
        {isValid && (
          <p className="mt-1.5 text-xs text-green-600">✓ Valid</p>
        )}
      </div>
    );
  }
);

PhoneInput.displayName = 'PhoneInput';

export { PhoneInput };
export default PhoneInput;
