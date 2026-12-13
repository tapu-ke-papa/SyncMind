import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach } from 'vitest';
import { setMockModeOverride } from '../services/apiClient';

beforeEach(() => {
  // Keep tests deterministic regardless of local .env VITE_USE_MOCK_API value.
  setMockModeOverride(false);
});

afterEach(() => {
  cleanup();
  window.sessionStorage.clear();
  window.localStorage.clear();
  document.documentElement.dataset.theme = 'dark';
  document.documentElement.style.colorScheme = 'dark';
  setMockModeOverride(false);
});
