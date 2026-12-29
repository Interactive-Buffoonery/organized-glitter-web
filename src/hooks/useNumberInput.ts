import { useCallback } from 'react';

/**
 * Hook for handling number inputs that automatically strips commas from user input
 * Supports both typing and pasting of comma-formatted numbers (e.g., "22,555" → 22555)
 */
export const useNumberInput = (onChange: (value: number | null) => void) => {
  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const cleanValue = e.target.value.replace(/,/g, '').trim();
      const numValue = cleanValue ? Number(cleanValue) : null;
      if (numValue === null || Number.isFinite(numValue)) {
        onChange(numValue);
      }
    },
    [onChange]
  );

  const handlePaste = useCallback(
    (e: React.ClipboardEvent<HTMLInputElement>) => {
      e.preventDefault();
      const pastedText = e.clipboardData.getData('text').replace(/,/g, '').trim();
      const numValue = pastedText ? Number(pastedText) : null;
      if (numValue === null || Number.isFinite(numValue)) {
        onChange(numValue);
      }
    },
    [onChange]
  );

  return {
    onChange: handleChange,
    onPaste: handlePaste,
  };
};
