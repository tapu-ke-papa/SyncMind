import { Navigate, Outlet } from 'react-router-dom';
import { Spinner } from '../../../components/ui/Spinner';
import { ROUTES } from '../../../constants/routes';
import { useAuth } from '../../../hooks/useAuth';

export function PublicOnlyRoute() {
  const { status } = useAuth();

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
        <Spinner size="lg" label="Checking session..." />
      </div>
    );
  }

  if (status === 'authenticated') {
    return <Navigate to={ROUTES.overview} replace />;
  }

  return <Outlet />;
}
