import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, AtSign, Eye, EyeOff, LockKeyhole, Smile, UserRound } from 'lucide-react';
import { AuthShell } from '../components/AuthShell';
import { Spinner } from '../components/Spinner';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ApiError, getErrorMessage } from '../lib/api';
import {
  sanitizeNextPath,
  validateDisplayName,
  validateEmail,
  validatePassword,
  validateRegisterUsername,
} from '../lib/validation';

interface RegisterErrors {
  username?: string;
  email?: string;
  displayName?: string;
  password?: string;
  form?: string;
}

export function RegisterPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { register } = useAuth();
  const toast = useToast();

  const next = sanitizeNextPath(searchParams.get('next'));

  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<RegisterErrors>({});
  const [submitting, setSubmitting] = useState(false);

  const clearFieldError = (field: keyof RegisterErrors) => {
    setErrors((current) => (current[field] || current.form ? { ...current, [field]: undefined, form: undefined } : current));
  };

  const validateField = (field: keyof RegisterErrors) => {
    let error: string | null = null;
    if (field === 'username') {
      error = validateRegisterUsername(username);
    } else if (field === 'email') {
      error = validateEmail(email);
    } else if (field === 'displayName') {
      error = validateDisplayName(displayName, false);
    } else if (field === 'password') {
      error = validatePassword(password);
    }
    if (error) {
      setErrors((current) => ({ ...current, [field]: error }));
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) {
      return;
    }
    const nextErrors: RegisterErrors = {};
    const usernameError = validateRegisterUsername(username);
    const emailError = validateEmail(email);
    const displayNameError = validateDisplayName(displayName, false);
    const passwordError = validatePassword(password);
    if (usernameError) {
      nextErrors.username = usernameError;
    }
    if (emailError) {
      nextErrors.email = emailError;
    }
    if (displayNameError) {
      nextErrors.displayName = displayNameError;
    }
    if (passwordError) {
      nextErrors.password = passwordError;
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    setSubmitting(true);
    try {
      const normalizedUsername = username.trim().toLowerCase();
      await register({
        username: username.trim(),
        email: email.trim(),
        displayName: displayName.trim() || undefined,
        password,
      });
      const params = new URLSearchParams({ registered: '1', username: normalizedUsername });
      if (next !== '/chats') {
        params.set('next', next);
      }
      navigate(`/login?${params.toString()}`, { replace: true });
    } catch (error) {
      if (error instanceof ApiError) {
        const mapped: RegisterErrors = {};
        if (error.status === 409) {
          if (error.detail.toLowerCase().includes('email')) {
            mapped.email = 'Этот email уже используется';
          } else if (error.detail.toLowerCase().includes('ользовател')) {
            mapped.username = 'Это имя пользователя уже занято';
          } else {
            mapped.form = error.detail || 'Не удалось зарегистрироваться';
          }
          setErrors(mapped);
          if (mapped.form) {
            toast.error(mapped.form);
          }
        } else if (error.status === 400) {
          if (error.fieldErrors.username) {
            mapped.username = error.fieldErrors.username;
          }
          if (error.fieldErrors.email) {
            mapped.email = error.fieldErrors.email;
          }
          if (error.fieldErrors.displayName) {
            mapped.displayName = error.fieldErrors.displayName;
          }
          if (error.fieldErrors.password) {
            mapped.password = error.fieldErrors.password;
          }
          if (!mapped.username && !mapped.email && !mapped.displayName && !mapped.password) {
            mapped.form = error.errors[0] || error.detail || 'Проверьте введённые данные';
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
    <AuthShell title="Создайте аккаунт" subtitle="Пара шагов — и вы в TaskChat">
      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        {errors.form && (
          <div className="form-alert form-alert-error" role="alert">
            {errors.form}
          </div>
        )}

        <div className="form-field">
          <label className="field-label" htmlFor="register-username">
            Имя пользователя
          </label>
          <div className={`input-with-icon ${errors.username ? 'has-error' : ''}`}>
            <UserRound size={17} className="input-icon" aria-hidden />
            <input
              id="register-username"
              type="text"
              className="text-input"
              value={username}
              onChange={(event) => {
                setUsername(event.target.value);
                clearFieldError('username');
              }}
              onBlur={() => validateField('username')}
              placeholder="например, alice_99"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              disabled={submitting}
              aria-invalid={Boolean(errors.username)}
              aria-describedby={errors.username ? 'register-username-error' : 'register-username-hint'}
            />
          </div>
          {errors.username ? (
            <p className="field-error" id="register-username-error" role="alert">
              {errors.username}
            </p>
          ) : (
            <p className="field-hint" id="register-username-hint">
              3–32 символа: латинские буквы, цифры и _
            </p>
          )}
        </div>

        <div className="form-field">
          <label className="field-label" htmlFor="register-email">
            Email
          </label>
          <div className={`input-with-icon ${errors.email ? 'has-error' : ''}`}>
            <AtSign size={17} className="input-icon" aria-hidden />
            <input
              id="register-email"
              type="email"
              className="text-input"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                clearFieldError('email');
              }}
              onBlur={() => validateField('email')}
              placeholder="alice@example.com"
              autoComplete="email"
              disabled={submitting}
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? 'register-email-error' : undefined}
            />
          </div>
          {errors.email && (
            <p className="field-error" id="register-email-error" role="alert">
              {errors.email}
            </p>
          )}
        </div>

        <div className="form-field">
          <label className="field-label" htmlFor="register-display-name">
            Отображаемое имя <span className="field-optional">необязательно</span>
          </label>
          <div className={`input-with-icon ${errors.displayName ? 'has-error' : ''}`}>
            <Smile size={17} className="input-icon" aria-hidden />
            <input
              id="register-display-name"
              type="text"
              className="text-input"
              value={displayName}
              onChange={(event) => {
                setDisplayName(event.target.value);
                clearFieldError('displayName');
              }}
              onBlur={() => validateField('displayName')}
              placeholder="Как вас показывать другим"
              autoComplete="nickname"
              disabled={submitting}
              aria-invalid={Boolean(errors.displayName)}
              aria-describedby={errors.displayName ? 'register-display-name-error' : 'register-display-name-hint'}
            />
          </div>
          {errors.displayName ? (
            <p className="field-error" id="register-display-name-error" role="alert">
              {errors.displayName}
            </p>
          ) : (
            <p className="field-hint" id="register-display-name-hint">
              До 64 символов. Если оставить пустым, будет использовано имя пользователя.
            </p>
          )}
        </div>

        <div className="form-field">
          <label className="field-label" htmlFor="register-password">
            Пароль
          </label>
          <div className={`input-with-icon has-trailing ${errors.password ? 'has-error' : ''}`}>
            <LockKeyhole size={17} className="input-icon" aria-hidden />
            <input
              id="register-password"
              type={showPassword ? 'text' : 'password'}
              className="text-input"
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
                clearFieldError('password');
              }}
              onBlur={() => validateField('password')}
              placeholder="Минимум 8 символов"
              autoComplete="new-password"
              disabled={submitting}
              aria-invalid={Boolean(errors.password)}
              aria-describedby={errors.password ? 'register-password-error' : 'register-password-hint'}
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
          {errors.password ? (
            <p className="field-error" id="register-password-error" role="alert">
              {errors.password}
            </p>
          ) : (
            <p className="field-hint" id="register-password-hint">
              От 8 до 72 символов
            </p>
          )}
        </div>

        <button type="submit" className="btn btn-primary btn-block btn-lg" disabled={submitting}>
          {submitting ? <Spinner size={18} /> : <ArrowRight size={18} />}
          Зарегистрироваться
        </button>
      </form>

      <p className="auth-switch">
        Уже есть аккаунт?{' '}
        <Link to={`/login${next !== '/chats' ? `?next=${encodeURIComponent(next)}` : ''}`}>Войти</Link>
      </p>
    </AuthShell>
  );
}
