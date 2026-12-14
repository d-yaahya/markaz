/** Shared hooks for components and apps. */
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { useMarkaz } from './provider.tsx';

export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ');
}

export function useDisclosure(initial = false) {
  const [open, setOpen] = useState(initial);
  return {
    open,
    onOpen: useCallback(() => {
      setOpen(true);
    }, []),
    onClose: useCallback(() => {
      setOpen(false);
    }, []),
    onToggle: useCallback(() => {
      setOpen((v) => !v);
    }, []),
  };
}

export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (notify) => {
      const mql = window.matchMedia(query);
      mql.addEventListener('change', notify);
      return () => {
        mql.removeEventListener('change', notify);
      };
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

export function useDebouncedValue<T>(value: T, ms = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => {
      setDebounced(value);
    }, ms);
    return () => {
      clearTimeout(t);
    };
  }, [value, ms]);
  return debounced;
}

export function useDirection(): 'rtl' | 'ltr' {
  return useMarkaz().dir;
}

export function useFormat() {
  return useMarkaz().format;
}
