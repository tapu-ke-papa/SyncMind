import { RouterProvider } from 'react-router-dom';
import { ErrorBoundary } from '../components/common/ErrorBoundary';
import { AppProviders } from './providers';
import { router } from './router';

export function App() {
  return (
    <ErrorBoundary>
      <AppProviders>
        <RouterProvider router={router} />
      </AppProviders>
    </ErrorBoundary>
  );
}

export default App;
