import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { Alert } from '../../../components/ui/Alert';
import { Button } from '../../../components/ui/Button';
import { Spinner } from '../../../components/ui/Spinner';
import { ROUTES } from '../../../constants/routes';
import { useAuth } from '../../../hooks/useAuth';

export function ProtectedRoute() {
  const { status, bootstrapError, retrySessionRestore, logout } = useAuth();
  const location = useLocation();

  if (status === 'initializing') {
    return (
      <div
        style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Spinner size="lg" label="Restoring session..." />
      </div>
    );
  }

  if (status === 'unauthenticated' && bootstrapError) {
    return (
      <div
        style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 'var(--space-6)',
        }}
      >
        <div style={{ maxWidth: 460, width: '100%', display: 'grid', gap: 'var(--space-4)' }}>
          <Alert variant="danger" title="Unable to verify session">
            {bootstrapError}
          </Alert>
          <div style={{ display: 'flex', gap: 'var(--space-3)' }}>
            <Button variant="primary" onClick={() => void retrySessionRestore()}>
              Retry Connection
            </Button>
            <Button variant="secondary" onClick={logout}>
              Back to Sign In
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (status !== 'authenticated') {
    return <Navigate to={ROUTES.login} replace state={{ from: location }} />;
  }

  return <Outlet />;
}
