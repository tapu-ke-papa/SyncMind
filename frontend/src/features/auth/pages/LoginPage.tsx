import { Eye, EyeOff } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { MockModeBanner } from '../../../components/common/MockModeBanner';
import { ThemeToggle } from '../../../components/common/ThemeToggle';
import { Alert } from '../../../components/ui/Alert';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { Input } from '../../../components/ui/Input';
import { ROUTES } from '../../../constants/routes';
import { useAuth } from '../../../hooks/useAuth';
import { ApiError, getErrorMessage } from '../../../utils/errorParser';
import { validateEmail, validateLoginPassword } from '../../../utils/validators';
import styles from './AuthLayout.module.css';

interface LoginLocationState {
  from?: { pathname?: string };
  registeredEmail?: string;
}

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { login, sessionNotice, clearSessionNotice } = useAuth();

  const locationState = (location.state as LoginLocationState | null) ?? null;

  const [email, setEmail] = useState(locationState?.registeredEmail ?? '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    clearSessionNotice();
    setFormError(null);

    const nextErrors: Record<string, string> = {};
    const emailErr = validateEmail(email);
    const passwordErr = validateLoginPassword(password);
    if (emailErr) nextErrors.email = emailErr;
    if (passwordErr) nextErrors.password = passwordErr;

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      await login({ email: email.trim().toLowerCase(), password });
      const destination = locationState?.from?.pathname || ROUTES.overview;
      navigate(destination, { replace: true });
    } catch (error) {
      if (error instanceof ApiError && Object.keys(error.fieldErrors).length > 0) {
        setFieldErrors(error.fieldErrors);
      }
      setFormError(getErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className={styles.page}>
      <div className={styles.panel}>
        <div className={styles.brandHeader}>
          <div className={styles.brandBar}>
            <div className={styles.brandRow}>
              <span className={styles.brandMark} aria-hidden="true">
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                  <rect x="2" y="2" width="5" height="5" rx="1" fill="currentColor" />
                  <rect x="9" y="2" width="5" height="5" rx="1" stroke="currentColor" strokeWidth="1.5" />
                  <rect x="2" y="9" width="5" height="5" rx="1" stroke="currentColor" strokeWidth="1.5" />
                  <rect x="9" y="9" width="5" height="5" rx="1" fill="currentColor" />
                </svg>
              </span>
              <span>SyncMind</span>
            </div>
            <ThemeToggle />
          </div>
          <h1 className={styles.title}>Sign in to your workspace</h1>
          <p className={styles.subtitle}>
            Authenticate with your SyncMind team account.
          </p>
        </div>

        <MockModeBanner rounded />

        {locationState?.registeredEmail && !formError && (
          <Alert variant="success">
            Account created for {locationState.registeredEmail}. Sign in to continue.
          </Alert>
        )}

        {sessionNotice && !formError && (
          <Alert variant="warning">{sessionNotice}</Alert>
        )}

        {formError && <Alert variant="danger">{formError}</Alert>}

        <Card>
          <form className={styles.form} onSubmit={handleSubmit} noValidate>
            <Input
              label="Email"
              type="email"
              name="email"
              autoComplete="email"
              placeholder="developer@example.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              error={fieldErrors.email}
              disabled={submitting}
              required
            />

            <Input
              label="Password"
              type={showPassword ? 'text' : 'password'}
              name="password"
              autoComplete="current-password"
              placeholder="Enter your password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              error={fieldErrors.password}
              disabled={submitting}
              required
              rightAddon={
                <button
                  type="button"
                  className={styles.visibilityBtn}
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                >
                  {showPassword ? (
                    <EyeOff size={16} aria-hidden="true" />
                  ) : (
                    <Eye size={16} aria-hidden="true" />
                  )}
                </button>
              }
            />

            <Button type="submit" variant="primary" size="lg" fullWidth loading={submitting}>
              {submitting ? 'Signing in...' : 'Sign in'}
            </Button>
          </form>
        </Card>

        <p className={styles.footer}>
          New to SyncMind?{' '}
          <Link to={ROUTES.register} className={styles.link}>
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}
