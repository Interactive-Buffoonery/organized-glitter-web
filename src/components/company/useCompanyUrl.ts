import { useState, type ChangeEvent } from 'react';

export function useCompanyUrl(initialUrl = '') {
  const [companyUrl, setCompanyUrl] = useState(initialUrl);
  const [urlError, setUrlError] = useState('');
  const validateUrl = (url: string) => {
    try {
      new URL(url);
      setUrlError('');
      return true;
    } catch {
      setUrlError('Please enter a valid URL (e.g., https://example.com)');
      return false;
    }
  };

  const handleUrlChange = (e: ChangeEvent<HTMLInputElement>) => {
    const url = e.target.value;
    setCompanyUrl(url);
    if (url) validateUrl(url);
    else setUrlError('');
  };

  const resetUrl = () => {
    setCompanyUrl('');
    setUrlError('');
  };
  return { companyUrl, urlError, validateUrl, handleUrlChange, resetUrl };
}
