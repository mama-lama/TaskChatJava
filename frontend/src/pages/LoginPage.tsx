import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, Eye, EyeOff, LockKeyhole, UserRound } from 'lucide-react';
import { AuthShell } from '../components/AuthShell';
import { Spinner } from '../components/Spinner';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ApiError, getErrorMessage } from '../lib/api';
import { sanitizeNextPath, validateLoginUsername } from '../lib/validation';

export function LoginPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { login, status, sessionExpired, clearSessionExpired } = useAuth();
  const toast = useToast();

  const next = sanitizeNextPath(searchParams.get('next'));
  const registered = searchParams.get('registered') === '1';
  const expired = searchParams.get('expired') === '1';
  const prefillUsername = searchParams.get('username') ?? '';

  const [username, setUsername] = useState(prefillUsername);
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ username?: string; password?: string; form?: string }>({});
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const notifiedRef = useRef(false);

  useEffect(() => {
    if (notifiedRef.current) {
      return;
    }
    if (expired || sessionExpired) {
      notifiedRef.current = true;
      toast.toast('Сессия истекла. Войдите снова.', 'warning');
      clearSessionExpired();
    } else if (registered) {
      notifiedRef.current = true;
      toast.success('Аккаунт создан! Теперь войдите в систему');
    }
  }, [expired, registered, sessionExpired, clearSessionExpired, toast]);

  useEffect(() => {
    if (status === 'authenticated') {
      navigate(next, { replace: true });
    }
  }, [status, next, navigate]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) {
      return;
    }
    const nextErrors: typeof errors = {};
    const usernameError = validateLoginUsername(username);
    if (usernameError) {
      nextErrors.username = usernameError;
    }
    if (!password) {
      nextErrors.password = 'Введите пароль';
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    setSubmitting(true);
    try {
      const me = await login(username.trim(), password);
      toast.success(`С возвращением, ${me.displayName || me.username}!`);
      navigate(next, { replace: true });
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.status === 401) {
          setErrors({ form: 'Неверный логин или пароль. Проверьте данные и попробуйте снова.' });
        } else if (error.status === 400) {
          const mapped: typeof errors = {};
          if (error.fieldErrors.username) {
            mapped.username = error.fieldErrors.username;
          }
          if (error.fieldErrors.password) {
            mapped.password = error.fieldErrors.password;
          }
          if (!mapped.username && !mapped.password) {
            mapped.form = error.detail || 'Проверьте введённые данные';
          }
          setErrors(mapped);
        } else {
          const message = getErrorMessage(error);
          setErrors({ form: message });
          toast.error(message);
        }
      } else {
        const message = getErrorMessage(error);
        setErrors({ form: message });
        toast.error(message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell title="С возвращением!" subtitle="Войдите, чтобы продолжить общение">
      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        {errors.form && (
          <div className="form-alert form-alert-error" role="alert">
            {errors.form}
          </div>
        )}

        <div className="form-field">
          <label className="field-label" htmlFor="login-username">
            Имя пользователя
          </label>
          <div className={`input-with-icon ${errors.username ? 'has-error' : ''}`}>
            <UserRound size={17} className="input-icon" aria-hidden />
            <input
              id="login-username"
              type="text"
              className="text-input"
              value={username}
              onChange={(event) => {
                setUsername(event.target.value);
                if (errors.username || errors.form) {
                  setErrors((current) => ({ ...current, username: undefined, form: undefined }));
                }
              }}
              onBlur={() => {
                const error = validateLoginUsername(username);
                if (error) {
                  setErrors((current) => ({ ...current, username: error }));
                }
              }}
              placeholder="username"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              disabled={submitting}
              aria-invalid={Boolean(errors.username)}
              aria-describedby={errors.username ? 'login-username-error' : undefined}
            />
          </div>
          {errors.username && (
            <p className="field-error" id="login-username-error" role="alert">
              {errors.username}
            </p>
          )}
        </div>

        <div className="form-field">
          <label className="field-label" htmlFor="login-password">
            Пароль
          </label>
          <div className={`input-with-icon has-trailing ${errors.password ? 'has-error' : ''}`}>
            <LockKeyhole size={17} className="input-icon" aria-hidden />
            <input
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              className="text-input"
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
                if (errors.password || errors.form) {
                  setErrors((current) => ({ ...current, password: undefined, form: undefined }));
                }
              }}
              placeholder="Ваш пароль"
              autoComplete="current-password"
              disabled={submitting}
              aria-invalid={Boolean(errors.password)}
              aria-describedby={errors.password ? 'login-password-error' : undefined}
            />
            <button
              type="button"
              className="input-trailing-btn"
              onClick={() => setShowPassword((value) => !value)}
              aria-label={showPassword ? 'Скрыть пароль' : 'Показать пароль'}
              tabIndex={-1}
            >
              {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </div>
          {errors.password && (
            <p className="field-error" id="login-password-error" role="alert">
              {errors.password}
            </p>
          )}
        </div>

        <button type="submit" className="btn btn-primary btn-block btn-lg" disabled={submitting}>
          {submitting ? <Spinner size={18} /> : <ArrowRight size={18} />}
          Войти
        </button>
      </form>

      <p className="auth-switch">
        Ещё нет аккаунта?{' '}
        <Link to={`/register${next !== '/chats' ? `?next=${encodeURIComponent(next)}` : ''}`}>
          Зарегистрироваться
        </Link>
      </p>
    </AuthShell>
  );
}
