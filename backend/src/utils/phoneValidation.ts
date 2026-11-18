import { parsePhoneNumberWithError, ParseError, isValidPhoneNumber } from 'libphonenumber-js';
import { CountryCode } from 'libphonenumber-js/core';
import Joi from 'joi';

export interface PhoneValidationResult {
  valid: boolean;
  normalized: string | null;
  formatted: string | null;
  country: CountryCode | undefined;
  error?: string;
}

/**
 * Validate and normalize a Kenyan phone number
 * @param phone - Phone number in any format (0712..., 0112..., +254..., etc.)
 * @returns Validation result with normalized E.164 format
 */
export function validateKenyanPhone(phone: string): PhoneValidationResult {
  if (!phone || phone.trim() === '') {
    return {
      valid: false,
      normalized: null,
      formatted: null,
      country: undefined,
      error: 'Phone number is required',
    };
  }

  try {
    // Try parsing with Kenya as default country
    const phoneNumber = parsePhoneNumberWithError(phone, 'KE');

    if (!phoneNumber) {
      return {
        valid: false,
        normalized: null,
        formatted: null,
        country: undefined,
        error: 'Invalid phone number format',
      };
    }

    // Check if it's a valid Kenyan number
    const isValid = phoneNumber.isValid() && phoneNumber.country === 'KE';

    if (!isValid) {
      return {
        valid: false,
        normalized: null,
        formatted: null,
        country: phoneNumber.country,
        error: 'Invalid Kenyan phone number. Must be 07XX XXX XXX or 01XX XXX XXX format',
      };
    }

    return {
      valid: true,
      normalized: phoneNumber.format('E.164'), // +254712345678
      formatted: phoneNumber.formatInternational(), // +254 712 345 678
      country: phoneNumber.country,
    };
  } catch (error) {
    if (error instanceof ParseError) {
      return {
        valid: false,
        normalized: null,
        formatted: null,
        country: undefined,
        error: 'Invalid phone number format',
      };
    }

    return {
      valid: false,
      normalized: null,
      formatted: null,
      country: undefined,
      error: 'Phone number validation failed',
    };
  }
}

/**
 * Check if a phone number is valid without throwing
 * @param phone - Phone number to validate
 * @returns boolean
 */
export function isValidKenyanPhone(phone: string): boolean {
  if (!phone || phone.trim() === '') return false;
  
  // Quick check using isValidPhoneNumber
  try {
    return isValidPhoneNumber(phone, 'KE');
  } catch {
    return false;
  }
}

/**
 * Normalize phone number to E.164 format
 * @param phone - Phone number in any format
 * @returns Normalized phone number or null if invalid
 */
export function normalizePhone(phone: string): string | null {
  const result = validateKenyanPhone(phone);
  return result.normalized;
}

/**
 * Format phone number for display
 * @param phone - Phone number in any format
 * @returns Formatted phone number or null if invalid
 */
export function formatPhoneDisplay(phone: string): string | null {
  const result = validateKenyanPhone(phone);
  return result.formatted;
}

/**
 * Joi custom validator for Kenyan phone numbers
 * Handles both required and optional validation
 * Usage: Joi.string().custom(joiPhoneValidator) - required
 *        Joi.string().custom(joiPhoneValidator).optional() - optional
 */
export function joiPhoneValidator(value: string, helpers: Joi.CustomHelpers<string>): string | Joi.ErrorReport {
  if (!value || value.trim() === '') {
    return helpers.schema.$_getFlag('presence') === 'required' 
      ? helpers.error('string.phone', { message: 'Phone number is required' })
      : value;
  }
  
  const result = validateKenyanPhone(value);
  
  if (!result.valid) {
    return helpers.error('string.phone', { message: result.error });
  }
  
  return result.normalized as string;
}

// Joi error message customization
export const phoneValidationMessages: Record<string, string> = {
  'string.phone': 'Invalid Kenyan phone number format. Use 07XX XXX XXX or 01XX XXX XXX',
};
