import { useEffect, useState, type FormEvent } from 'react';
import { LogOut, Mail, Palette, Save, UserRound } from 'lucide-react';
import { Modal } from './Modal';
import { Avatar } from './Avatar';
import { Spinner } from './Spinner';
import { ThemeSwitcher } from './ThemeSwitcher';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ApiError, getErrorMessage } from '../lib/api';
import { userDisplayName } from '../lib/format';
import { DISPLAY_NAME_MAX_LENGTH, validateDisplayName } from '../lib/validation';

export function ProfileModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user, updateProfile, logout } = useAuth();
  const toast = useToast();

  const [displayName, setDisplayName] = useState(user?.displayName ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    if (open && user) {
      setDisplayName(user.displayName);
      setError(null);
    }
  }, [open, user]);

  if (!user) {
    return null;
  }

  const trimmed = displayName.trim();
  const validationError = validateDisplayName(displayName, true);
  const changed = trimmed !== user.displayName;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) {
      return;
    }
    const validation = validateDisplayName(displayName, true);
    if (validation) {
      setError(validation);
      return;
    }
    if (!changed) {
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await updateProfile(trimmed);
      setDisplayName(trimmed);
      toast.success('Отображаемое имя обновлено');
    } catch (err) {
      if (err instanceof ApiError && err.fieldErrors.displayName) {
        setError(err.fieldErrors.displayName);
      } else {
        const message = getErrorMessage(err);
        setError(message);
        toast.error(message);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    if (loggingOut) {
      return;
    }
    setLoggingOut(true);
    try {
      await logout();
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Профиль" subtitle="Данные аккаунта и оформление" size="md">
      <div className="profile-hero">
        <Avatar name={userDisplayName(user)} seed={user.id} size="xl" />
        <div className="profile-hero-info">
          <div className="profile-hero-name">{userDisplayName(user)}</div>
          <div className="profile-hero-username">@{user.username}</div>
        </div>
      </div>

      <div className="profile-facts">
        <div className="profile-fact">
          <UserRound size={16} aria-hidden />
          <span className="profile-fact-label">Имя пользователя</span>
          <span className="profile-fact-value">@{user.username}</span>
        </div>
        <div className="profile-fact">
          <Mail size={16} aria-hidden />
          <span className="profile-fact-label">Email</span>
          <span className="profile-fact-value">{user.email}</span>
        </div>
      </div>

      <form className="profile-form" onSubmit={handleSubmit} noValidate>
        <label className="field-label" htmlFor="profile-display-name">
          Отображаемое имя
        </label>
        <div className={`input-row ${error ? 'has-error' : ''}`}>
          <input
            id="profile-display-name"
            type="text"
            className="text-input"
            value={displayName}
            onChange={(event) => {
              setDisplayName(event.target.value);
              if (error) {
                setError(null);
              }
            }}
            onBlur={() => {
              const validation = validateDisplayName(displayName, true);
              setError(validation);
            }}
            maxLength={DISPLAY_NAME_MAX_LENGTH + 20}
            disabled={saving}
            autoComplete="nickname"
            aria-invalid={Boolean(error)}
            aria-describedby={error ? 'profile-display-name-error' : 'profile-display-name-hint'}
          />
          <button
            type="submit"
            className="btn btn-primary"
            disabled={saving || Boolean(validationError) || !changed}
          >
            {saving ? <Spinner size={16} /> : <Save size={16} />}
            Сохранить
          </button>
        </div>
        {error ? (
          <p className="field-error" id="profile-display-name-error" role="alert">
            {error}
          </p>
        ) : (
          <p className="field-hint" id="profile-display-name-hint">
            {displayName.trim().length}/{DISPLAY_NAME_MAX_LENGTH} · Так вас видят другие пользователи
          </p>
        )}
      </form>

      <div className="profile-section">
        <div className="section-heading">
          <Palette size={17} aria-hidden />
          <span>Тема оформления</span>
        </div>
        <ThemeSwitcher />
      </div>

      <div className="profile-footer">
        <button type="button" className="btn btn-danger-soft" onClick={handleLogout} disabled={loggingOut}>
          {loggingOut ? <Spinner size={16} /> : <LogOut size={16} />}
          Выйти из аккаунта
        </button>
        <button type="button" className="btn btn-ghost" onClick={onClose}>
          Готово
        </button>
      </div>
    </Modal>
  );
}
