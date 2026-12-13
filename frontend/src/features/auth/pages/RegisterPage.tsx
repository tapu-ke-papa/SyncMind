import { Eye, EyeOff } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ThemeToggle } from '../../../components/common/ThemeToggle';
import { Alert } from '../../../components/ui/Alert';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { Input } from '../../../components/ui/Input';
import { ROUTES } from '../../../constants/routes';
import { useAuth } from '../../../hooks/useAuth';
import { ApiError, getErrorMessage } from '../../../utils/errorParser';
import {
  validateEmail,
  validateRegisterPassword,
  validateUsername,
} from '../../../utils/validators';
import styles from './AuthLayout.module.css';

export function RegisterPage() {
  const navigate = useNavigate();
  const { register } = useAuth();

  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);

    const nextErrors: Record<string, string> = {};
    const usernameErr = validateUsername(username);
    const emailErr = validateEmail(email);
    const passwordErr = validateRegisterPassword(password);

    if (usernameErr) nextErrors.username = usernameErr;
    if (emailErr) nextErrors.email = emailErr;
    if (passwordErr) nextErrors.password = passwordErr;

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);

    try {
      const created = await register({
        username: username.trim(),
        email: email.trim().toLowerCase(),
        password,
      });
      navigate(ROUTES.login, {
        replace: true,
        state: { registeredEmail: created.email },
      });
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
          <h1 className={styles.title}>Create your account</h1>
          <p className={styles.subtitle}>
            Register to join or create a collaborative engineering workspace.
          </p>
        </div>

        {formError && <Alert variant="danger">{formError}</Alert>}

        <Card>
          <form className={styles.form} onSubmit={handleSubmit} noValidate>
            <Input
              label="Username"
              type="text"
              name="username"
              autoComplete="username"
              placeholder="developer_01"
              hint="3–50 characters: letters, numbers, underscore, dot, or hyphen."
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              error={fieldErrors.username}
              disabled={submitting}
              required
            />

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
              autoComplete="new-password"
              placeholder="At least 8 characters"
              hint="8–72 characters (maximum 72 UTF-8 bytes)."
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
              {submitting ? 'Creating account...' : 'Create account'}
            </Button>
          </form>
        </Card>

        <p className={styles.footer}>
          Already have an account?{' '}
          <Link to={ROUTES.login} className={styles.link}>
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
