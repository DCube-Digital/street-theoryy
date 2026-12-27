import { useEffect } from 'react';

export function useDocumentTitle(pageTitle) {
  useEffect(() => {
    const nextTitle = pageTitle
      ? `${pageTitle} | STREET.THEORYY`
      : "STREET.THEORYY | Contemporary Men's Apparel";
    document.title = nextTitle;
  }, [pageTitle]);
}
