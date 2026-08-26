import { useEffect } from 'react';

export function useKeyboard(handlers) {
  useEffect(() => {
    const onKey = (e) => {
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key === 's') { e.preventDefault(); handlers.save?.(); }
      if (mod && e.key === 'n') { e.preventDefault(); handlers.newNote?.(); }
      if (mod && e.key === 'k') { e.preventDefault(); handlers.search?.(); }
      if (mod && e.key === 'p') { e.preventDefault(); handlers.palette?.(); }
      if (e.key === 'Escape') handlers.escape?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handlers]);
}
