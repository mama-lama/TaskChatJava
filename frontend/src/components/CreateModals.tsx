import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Plus, UsersRound } from 'lucide-react';
import { Modal } from './Modal';
import { UserSearch } from './UserSearch';
import { Spinner } from './Spinner';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api, ApiError, getErrorMessage } from '../lib/api';
import {
  DESCRIPTION_MAX_LENGTH,
  TITLE_MAX_LENGTH,
  validateDescription,
  validateMaxUsers,
  validateTitle,
} from '../lib/validation';
import type { User } from '../types/api';

interface ModalBaseProps {
  open: boolean;
  onClose: () => void;
}

function applyServerFieldErrors(
  error: unknown,
  allowed: string[],
  setErrors: (updater: (current: Record<string, string>) => Record<string, string>) => void,
): boolean {
  if (!(error instanceof ApiError)) {
    return false;
  }
  let applied = false;
  for (const field of allowed) {
    const message = error.fieldErrors[field];
    if (message) {
      applied = true;
      setErrors((current) => ({ ...current, [field]: message }));
    }
  }
  return applied;
}

export function NewPrivateModal({ open, onClose }: ModalBaseProps) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setBusyId(null);
    }
  }, [open]);

  const handleSelect = async (selected: User) => {
    if (busyId) {
      return;
    }
    setBusyId(selected.id);
    try {
      const chat = await api.chats.createPrivate(selected.id);
      await queryClient.invalidateQueries({ queryKey: ['chats'] });
      onClose();
      navigate(`/chats/${chat.id}`);
      toast.success(`Чат с ${selected.displayName || selected.username} открыт`);
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Новый личный чат"
      subtitle="Найдите собеседника — если чат уже был, мы его откроем"
      size="md"
    >
      <UserSearch
        excludeIds={user ? [user.id] : []}
        onSelect={handleSelect}
        busyId={busyId}
        placeholder="Имя, @username…"
        autoFocus
        emptyText="Пока нет других пользователей — зарегистрируйте друга"
        listLabel="Пользователи для личного чата"
      />
    </Modal>
  );
}

export function NewGroupModal({ open, onClose }: ModalBaseProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [title, setTitle] = useState('');
  const [maxUsers, setMaxUsers] = useState('20');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setTitle('');
      setMaxUsers('20');
      setErrors({});
    }
  }, [open]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) {
      return;
    }
    const nextErrors: Record<string, string> = {};
    const titleError = validateTitle(title, 'Название группы');
    const maxError = validateMaxUsers(maxUsers);
    if (titleError) {
      nextErrors.title = titleError;
    }
    if (maxError) {
      nextErrors.maxUsers = maxError;
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    setSubmitting(true);
    try {
      const chat = await api.chats.createGroup(title.trim(), Number(maxUsers.trim()));
      await queryClient.invalidateQueries({ queryKey: ['chats'] });
      onClose();
      navigate(`/chats/${chat.id}`);
      toast.success('Группа создана');
    } catch (error) {
      const applied = applyServerFieldErrors(error, ['title', 'maxUsers'], setErrors);
      if (!applied) {
        toast.error(getErrorMessage(error));
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Новая группа" subtitle="Соберите близких по интересам" size="md">
      <form className="form-stack" onSubmit={handleSubmit} noValidate>
        <div className="form-field">
          <label className="field-label" htmlFor="group-title">
            Название группы
          </label>
          <input
            id="group-title"
            type="text"
            className={`text-input ${errors.title ? 'is-invalid' : ''}`}
            value={title}
            onChange={(event) => {
              setTitle(event.target.value);
              if (errors.title) {
                setErrors((current) => ({ ...current, title: '' }));
              }
            }}
            placeholder="Например, «Команда мечты»"
            maxLength={TITLE_MAX_LENGTH + 20}
            disabled={submitting}
            data-autofocus
            aria-invalid={Boolean(errors.title)}
          />
          {errors.title ? (
            <p className="field-error" role="alert">
              {errors.title}
            </p>
          ) : (
            <p className="field-hint">
              {title.trim().length}/{TITLE_MAX_LENGTH} символов
            </p>
          )}
        </div>

        <div className="form-field">
          <label className="field-label" htmlFor="group-max-users">
            Максимум участников
          </label>
          <input
            id="group-max-users"
            type="number"
            inputMode="numeric"
            min={1}
            max={500}
            className={`text-input ${errors.maxUsers ? 'is-invalid' : ''}`}
            value={maxUsers}
            onChange={(event) => {
              setMaxUsers(event.target.value);
              if (errors.maxUsers) {
                setErrors((current) => ({ ...current, maxUsers: '' }));
              }
            }}
            disabled={submitting}
            aria-invalid={Boolean(errors.maxUsers)}
          />
          {errors.maxUsers ? (
            <p className="field-error" role="alert">
              {errors.maxUsers}
            </p>
          ) : (
            <p className="field-hint">От 1 до 500 участников. Вы станете владельцем группы.</p>
          )}
        </div>

        <div className="form-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={submitting}>
            Отмена
          </button>
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? <Spinner size={16} /> : <UsersRound size={16} />}
            Создать группу
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function NewRoomModal({ open, onClose }: ModalBaseProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setTitle('');
      setDescription('');
      setErrors({});
    }
  }, [open]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) {
      return;
    }
    const nextErrors: Record<string, string> = {};
    const titleError = validateTitle(title, 'Название комнаты');
    const descriptionError = validateDescription(description);
    if (titleError) {
      nextErrors.title = titleError;
    }
    if (descriptionError) {
      nextErrors.description = descriptionError;
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    setSubmitting(true);
    try {
      const room = await api.rooms.create({
        title: title.trim(),
        description: description.trim() ? description.trim() : undefined,
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['chats'] }),
        queryClient.invalidateQueries({ queryKey: ['rooms'] }),
      ]);
      onClose();
      navigate(`/chats/${room.id}`);
      toast.success('Комната создана — добро пожаловать!');
    } catch (error) {
      const applied = applyServerFieldErrors(error, ['title', 'description'], setErrors);
      if (!applied) {
        toast.error(getErrorMessage(error));
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Новая комната"
      subtitle="Публичное пространство, куда может вступить любой"
      size="md"
    >
      <form className="form-stack" onSubmit={handleSubmit} noValidate>
        <div className="form-field">
          <label className="field-label" htmlFor="room-title">
            Название комнаты
          </label>
          <input
            id="room-title"
            type="text"
            className={`text-input ${errors.title ? 'is-invalid' : ''}`}
            value={title}
            onChange={(event) => {
              setTitle(event.target.value);
              if (errors.title) {
                setErrors((current) => ({ ...current, title: '' }));
              }
            }}
            placeholder="Например, «Книжный клуб»"
            maxLength={TITLE_MAX_LENGTH + 20}
            disabled={submitting}
            data-autofocus
            aria-invalid={Boolean(errors.title)}
          />
          {errors.title ? (
            <p className="field-error" role="alert">
              {errors.title}
            </p>
          ) : (
            <p className="field-hint">
              {title.trim().length}/{TITLE_MAX_LENGTH} символов
            </p>
          )}
        </div>

        <div className="form-field">
          <label className="field-label" htmlFor="room-description">
            Описание <span className="field-optional">необязательно</span>
          </label>
          <textarea
            id="room-description"
            className={`text-input text-area ${errors.description ? 'is-invalid' : ''}`}
            value={description}
            onChange={(event) => {
              setDescription(event.target.value);
              if (errors.description) {
                setErrors((current) => ({ ...current, description: '' }));
              }
            }}
            placeholder="О чём эта комната?"
            rows={3}
            maxLength={DESCRIPTION_MAX_LENGTH + 40}
            disabled={submitting}
            aria-invalid={Boolean(errors.description)}
          />
          {errors.description ? (
            <p className="field-error" role="alert">
              {errors.description}
            </p>
          ) : (
            <p className="field-hint">
              {description.trim().length}/{DESCRIPTION_MAX_LENGTH} символов
            </p>
          )}
        </div>

        <div className="form-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={submitting}>
            Отмена
          </button>
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? <Spinner size={16} /> : <Plus size={16} />}
            Создать комнату
          </button>
        </div>
      </form>
    </Modal>
  );
}
