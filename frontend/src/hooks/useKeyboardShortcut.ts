import { useEffect } from 'react';

interface ShortcutOptions {
  key: string;
  metaOrCtrl?: boolean;
  enabled?: boolean;
  onTrigger: () => void;
}

export function useKeyboardShortcut({
  key,
  metaOrCtrl = false,
  enabled = true,
  onTrigger,
}: ShortcutOptions): void {
  useEffect(() => {
    if (!enabled) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (metaOrCtrl && !(event.metaKey || event.ctrlKey)) {
        return;
      }
      if (event.key.toLowerCase() !== key.toLowerCase()) {
        return;
      }
      event.preventDefault();
      onTrigger();
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [key, metaOrCtrl, enabled, onTrigger]);
}
