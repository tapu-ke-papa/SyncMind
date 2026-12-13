import { useContext } from 'react';
import { ToastContext, type ToastContextValue } from '../context/toastContextValue';

const NOOP_TOAST: ToastContextValue = {
  toasts: [],
  showToast: () => {},
  dismissToast: () => {},
};

export function useToast(): ToastContextValue {
  return useContext(ToastContext) ?? NOOP_TOAST;
}
