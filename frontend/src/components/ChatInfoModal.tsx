import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Ban,
  Crown,
  Hash,
  Info,
  LogOut,
  Save,
  ShieldCheck,
  Trash2,
  UserMinus,
  UserPlus,
  UserRound,
  UsersRound,
  X,
} from 'lucide-react';
import { Modal } from './Modal';
import { Avatar } from './Avatar';
import { ConfirmDialog } from './ConfirmDialog';
import { Spinner } from './Spinner';
import { UserSearch } from './UserSearch';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useWs } from '../context/WsContext';
import { api, ApiError, getErrorMessage } from '../lib/api';
import {
  chatDisplayTitle,
  formatFullDate,
  participantsLabel,
  userDisplayName,
} from '../lib/format';
import { removeChatFromList } from '../lib/chatCache';
import {
  DESCRIPTION_MAX_LENGTH,
  TITLE_MAX_LENGTH,
  validateDescription,
  validateTitle,
} from '../lib/validation';
import type { ChatDetails, ChatMember, ChatSummary, User } from '../types/api';

type Tab = 'info' | 'members' | 'bans';

type ConfirmState =
  | { kind: 'delete' }
  | { kind: 'leave' }
  | { kind: 'remove'; user: ChatMember }
  | { kind: 'ban'; user: ChatMember }
  | { kind: 'unban'; user: User };

interface ChatInfoModalProps {
  chatId: number;
  open: boolean;
  onClose: () => void;
  onlineIds: Set<string>;
}

function chatTypeLabel(type: ChatDetails['type']): string {
  if (type === 'GROUP') {
    return 'Группа';
  }
  if (type === 'ROOM') {
    return 'Комната';
  }
  return 'Личный чат';
}

export function ChatInfoModal({ chatId, open, onClose, onlineIds }: ChatInfoModalProps) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { expectOwnRemoval, cancelOwnRemoval } = useWs();

  const [tab, setTab] = useState<Tab>('info');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [savingInfo, setSavingInfo] = useState(false);
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [addMemberOpen, setAddMemberOpen] = useState(false);
  const [addingUserId, setAddingUserId] = useState<string | null>(null);

  const titleTouchedRef = useRef(false);
  const descTouchedRef = useRef(false);

  const detailsQuery = useQuery({
    queryKey: ['chat', chatId],
    queryFn: ({ signal }) => api.chats.get(chatId, signal),
    enabled: open,
  });
  const details = detailsQuery.data;

  const isPrivate = details?.type === 'PRIVATE';
  const isOwner = Boolean(details?.owner);
  const canManage = Boolean(details && !isPrivate && isOwner);

  const bansQuery = useQuery({
    queryKey: ['bans', chatId],
    queryFn: ({ signal }) => api.chats.bans(chatId, signal),
    enabled: open && canManage,
    retry: false,
  });

  useEffect(() => {
    if (open) {
      setTab('info');
      setConfirm(null);
      setAddMemberOpen(false);
      setFieldErrors({});
      titleTouchedRef.current = false;
      descTouchedRef.current = false;
    }
  }, [open, chatId]);

  useEffect(() => {
    if (!open || !details) {
      return;
    }
    if (!titleTouchedRef.current) {
      setTitle(details.title ?? '');
    }
    if (!descTouchedRef.current) {
      setDescription(details.description ?? '');
    }
  }, [open, details]);

  const members = details?.members ?? [];

  const currentTitleError = useMemo(() => {
    if (!details || details.type === 'PRIVATE') {
      return null;
    }
    return validateTitle(title, details.type === 'GROUP' ? 'Название группы' : 'Название комнаты');
  }, [details, title]);

  const currentDescriptionError = useMemo(() => {
    if (!details || details.type !== 'ROOM') {
      return null;
    }
    return validateDescription(description);
  }, [details, description]);

  const dirty =
    !!details &&
    ((details.title ?? '') !== title.trim() ||
      (details.type === 'ROOM' && (details.description ?? '') !== description.trim()));

  const handleSaveInfo = async (event: FormEvent) => {
    event.preventDefault();
    if (!details || savingInfo) {
      return;
    }
    const errors: Record<string, string> = {};
    if (details.type !== 'PRIVATE') {
      const titleError = validateTitle(title, details.type === 'GROUP' ? 'Название группы' : 'Название комнаты');
      if (titleError) {
        errors.title = titleError;
      }
    }
    if (details.type === 'ROOM') {
      const descError = validateDescription(description);
      if (descError) {
        errors.description = descError;
      }
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }

    const payload: { title?: string; description?: string } = {};
    if (details.type !== 'PRIVATE' && (details.title ?? '') !== title.trim()) {
      payload.title = title.trim();
    }
    if (details.type === 'ROOM' && (details.description ?? '') !== description.trim()) {
      payload.description = description.trim();
    }
    if (Object.keys(payload).length === 0) {
      return;
    }

    setSavingInfo(true);
    try {
      const updated = await api.chats.update(chatId, payload);
      queryClient.setQueryData(['chat', chatId], updated);
      titleTouchedRef.current = false;
      descTouchedRef.current = false;
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['chats'] }),
        queryClient.invalidateQueries({ queryKey: ['rooms'] }),
      ]);
      toast.success('Изменения сохранены');
    } catch (error) {
      if (error instanceof ApiError) {
        const next: Record<string, string> = {};
        if (error.fieldErrors.title) {
          next.title = error.fieldErrors.title;
        }
        if (error.fieldErrors.description) {
          next.description = error.fieldErrors.description;
        }
        if (Object.keys(next).length > 0) {
          setFieldErrors(next);
        } else {
          toast.error(getErrorMessage(error));
        }
      } else {
        toast.error(getErrorMessage(error));
      }
    } finally {
      setSavingInfo(false);
    }
  };

  const cleanupRemovedChat = () => {
    queryClient.setQueryData<ChatSummary[]>(['chats'], (prev) => removeChatFromList(prev, chatId));
    queryClient.removeQueries({ queryKey: ['chat', chatId] });
    queryClient.removeQueries({ queryKey: ['bans', chatId] });
    void queryClient.invalidateQueries({ queryKey: ['rooms'] });
  };

  const runSimpleAction = async (key: string, action: () => Promise<void>, successMessage: string) => {
    if (busyKey) {
      return;
    }
    setBusyKey(key);
    try {
      await action();
      toast.success(successMessage);
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setBusyKey(null);
    }
  };

  const handleConfirm = async () => {
    if (!confirm || !details) {
      return;
    }
    if (confirm.kind === 'delete') {
      expectOwnRemoval(chatId);
      try {
        await api.chats.remove(chatId);
        cleanupRemovedChat();
        setConfirm(null);
        onClose();
        navigate('/chats', { replace: true });
        toast.success(
          details.type === 'PRIVATE' ? 'Чат удалён у обоих участников' : 'Чат удалён для всех участников',
        );
      } catch (error) {
        cancelOwnRemoval(chatId);
        setConfirm(null);
        toast.error(getErrorMessage(error));
      }
      return;
    }
    if (confirm.kind === 'leave') {
      expectOwnRemoval(chatId);
      try {
        await api.chats.leave(chatId);
        cleanupRemovedChat();
        setConfirm(null);
        onClose();
        navigate('/chats', { replace: true });
        toast.success(details.type === 'ROOM' ? 'Вы вышли из комнаты' : 'Вы вышли из чата');
      } catch (error) {
        cancelOwnRemoval(chatId);
        setConfirm(null);
        toast.error(getErrorMessage(error));
      }
      return;
    }
    if (confirm.kind === 'remove') {
      const target = confirm.user;
      setBusyKey(`remove-${target.userId}`);
      try {
        await api.chats.removeMember(chatId, target.userId);
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['chat', chatId] }),
          queryClient.invalidateQueries({ queryKey: ['bans', chatId] }),
          queryClient.invalidateQueries({ queryKey: ['chats'] }),
        ]);
        setConfirm(null);
        toast.success(`${userDisplayName(target)} больше не в чате`);
      } catch (error) {
        setConfirm(null);
        toast.error(getErrorMessage(error));
      } finally {
        setBusyKey(null);
      }
      return;
    }
    if (confirm.kind === 'ban') {
      const target = confirm.user;
      setBusyKey(`ban-${target.userId}`);
      try {
        await api.chats.ban(chatId, target.userId);
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['chat', chatId] }),
          queryClient.invalidateQueries({ queryKey: ['bans', chatId] }),
          queryClient.invalidateQueries({ queryKey: ['chats'] }),
        ]);
        setConfirm(null);
        toast.success(`Бан выдан: ${userDisplayName(target)}`);
      } catch (error) {
        setConfirm(null);
        toast.error(getErrorMessage(error));
      } finally {
        setBusyKey(null);
      }
      return;
    }
    if (confirm.kind === 'unban') {
      const target = confirm.user;
      setBusyKey(`unban-${target.id}`);
      try {
        await api.chats.unban(chatId, target.id);
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['chat', chatId] }),
          queryClient.invalidateQueries({ queryKey: ['bans', chatId] }),
          queryClient.invalidateQueries({ queryKey: ['chats'] }),
        ]);
        setConfirm(null);
        toast.success(`Бан снят: ${userDisplayName(target)}`);
      } catch (error) {
        setConfirm(null);
        toast.error(getErrorMessage(error));
      } finally {
        setBusyKey(null);
      }
    }
  };

  const handleUnbanDirect = (target: User) => {
    void runSimpleAction(
      `unban-${target.id}`,
      async () => {
        await api.chats.unban(chatId, target.id);
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['chat', chatId] }),
          queryClient.invalidateQueries({ queryKey: ['bans', chatId] }),
          queryClient.invalidateQueries({ queryKey: ['chats'] }),
        ]);
      },
      `Бан снят: ${userDisplayName(target)}`,
    );
  };

  const handleAddMember = async (selected: User) => {
    if (addingUserId) {
      return;
    }
    setAddingUserId(selected.id);
    try {
      const updated = await api.chats.addMember(chatId, selected.id);
      queryClient.setQueryData(['chat', chatId], updated);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['bans', chatId] }),
        queryClient.invalidateQueries({ queryKey: ['chats'] }),
      ]);
      setAddMemberOpen(false);
      toast.success(`${userDisplayName(selected)} теперь в чате`);
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setAddingUserId(null);
    }
  };

  const confirmConfig = useMemo(() => {
    if (!confirm || !details) {
      return null;
    }
    if (confirm.kind === 'delete') {
      return {
        title: details.type === 'PRIVATE' ? 'Удалить личный чат?' : 'Удалить чат?',
        message:
          details.type === 'PRIVATE'
            ? 'Чат и вся переписка будут удалены у обоих участников. Восстановить сообщения не получится.'
            : details.type === 'ROOM'
              ? `Комната «${chatDisplayTitle({ type: 'ROOM', title: details.title, peer: null })}» и вся её переписка будут удалены для всех участников.`
              : `Группа «${details.title ?? ''}» и вся её переписка будут удалены для всех участников.`,
        confirmLabel: 'Удалить',
        danger: true,
      };
    }
    if (confirm.kind === 'leave') {
      return {
        title: details.type === 'ROOM' ? 'Выйти из комнаты?' : 'Выйти из чата?',
        message: 'Вы перестанете видеть новые сообщения. Вернуться можно будет через каталог комнат или по приглашению владельца.',
        confirmLabel: 'Выйти',
        danger: true,
      };
    }
    if (confirm.kind === 'remove') {
      return {
        title: 'Удалить участника?',
        message: `${userDisplayName(confirm.user)} (@${confirm.user.username}) больше не будет состоять в этом чате.`,
        confirmLabel: 'Удалить из чата',
        danger: true,
      };
    }
    if (confirm.kind === 'ban') {
      return {
        title: 'Забанить участника?',
        message: `${userDisplayName(confirm.user)} (@${confirm.user.username}) останется в чате, но не сможет отправлять сообщения, пока вы не разбаните его.`,
        confirmLabel: 'Забанить',
        danger: true,
      };
    }
    return {
      title: 'Разбанить участника?',
      message: `${userDisplayName(confirm.user)} снова сможет отправлять сообщения в этот чат.`,
      confirmLabel: 'Разбанить',
      danger: false,
    };
  }, [confirm, details]);

  const modalTitle = details ? chatTypeLabel(details.type) : 'Чат';

  const renderInfoTab = () => {
    if (!details) {
      return null;
    }
    const canEdit = details.type !== 'PRIVATE' && details.owner;
    return (
      <div className="chat-info-grid">
        <div className="chat-info-hero">
          {details.type === 'ROOM' ? (
            <Avatar
              name={chatDisplayTitle(details)}
              seed={`room-${details.id}`}
              size="xl"
              variant="room"
              icon={<Hash size={26} strokeWidth={2.3} />}
            />
          ) : details.type === 'GROUP' ? (
            <Avatar
              name={chatDisplayTitle(details)}
              seed={`group-${details.id}`}
              size="xl"
              variant="group"
              icon={<UsersRound size={26} strokeWidth={2.2} />}
            />
          ) : (
            <Avatar name={userDisplayName(details.peer)} seed={details.peer?.id} size="xl" />
          )}
          <div className="chat-info-hero-text">
            <h3>{chatDisplayTitle(details)}</h3>
            {details.type === 'PRIVATE' ? (
              <>
                <span className="chat-info-username">@{details.peer?.username}</span>
                <span className={`presence-pill ${details.peer && onlineIds.has(details.peer.id) ? 'is-online' : ''}`}>
                  <span className="presence-dot" />
                  {details.peer && onlineIds.has(details.peer.id) ? 'В сети' : 'Не в сети'}
                </span>
              </>
            ) : (
              <div className="chat-info-badges">
                <span className="badge badge-accent">{chatTypeLabel(details.type)}</span>
                {details.owner && (
                  <span className="badge badge-gold">
                    <Crown size={12} />
                    Вы владелец
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        {canEdit ? (
          <form className="form-stack chat-info-form" onSubmit={handleSaveInfo} noValidate>
            <div className="form-field">
              <label className="field-label" htmlFor="chat-info-title">
                Название {details.type === 'GROUP' ? 'группы' : 'комнаты'}
              </label>
              <input
                id="chat-info-title"
                type="text"
                className={`text-input ${fieldErrors.title ? 'is-invalid' : ''}`}
                value={title}
                onChange={(event) => {
                  titleTouchedRef.current = true;
                  setTitle(event.target.value);
                  if (fieldErrors.title) {
                    setFieldErrors((current) => ({ ...current, title: '' }));
                  }
                }}
                maxLength={TITLE_MAX_LENGTH + 20}
                disabled={savingInfo}
                aria-invalid={Boolean(fieldErrors.title || currentTitleError)}
              />
              {fieldErrors.title || currentTitleError ? (
                <p className="field-error" role="alert">
                  {fieldErrors.title || currentTitleError}
                </p>
              ) : (
                <p className="field-hint">
                  {title.trim().length}/{TITLE_MAX_LENGTH}
                </p>
              )}
            </div>
            {details.type === 'ROOM' && (
              <div className="form-field">
                <label className="field-label" htmlFor="chat-info-description">
                  Описание комнаты <span className="field-optional">необязательно</span>
                </label>
                <textarea
                  id="chat-info-description"
                  className={`text-input text-area ${fieldErrors.description ? 'is-invalid' : ''}`}
                  value={description}
                  onChange={(event) => {
                    descTouchedRef.current = true;
                    setDescription(event.target.value);
                    if (fieldErrors.description) {
                      setFieldErrors((current) => ({ ...current, description: '' }));
                    }
                  }}
                  rows={3}
                  maxLength={DESCRIPTION_MAX_LENGTH + 40}
                  disabled={savingInfo}
                  aria-invalid={Boolean(fieldErrors.description || currentDescriptionError)}
                />
                {fieldErrors.description || currentDescriptionError ? (
                  <p className="field-error" role="alert">
                    {fieldErrors.description || currentDescriptionError}
                  </p>
                ) : (
                  <p className="field-hint">
                    {description.trim().length}/{DESCRIPTION_MAX_LENGTH}
                  </p>
                )}
              </div>
            )}
            <div className="chat-info-save-row">
              <button
                type="submit"
                className="btn btn-primary btn-sm"
                disabled={savingInfo || !dirty || Boolean(currentTitleError) || Boolean(currentDescriptionError)}
              >
                {savingInfo ? <Spinner size={15} /> : <Save size={15} />}
                Сохранить изменения
              </button>
              {dirty && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  disabled={savingInfo}
                  onClick={() => {
                    titleTouchedRef.current = false;
                    descTouchedRef.current = false;
                    setTitle(details.title ?? '');
                    setDescription(details.description ?? '');
                    setFieldErrors({});
                  }}
                >
                  Отменить
                </button>
              )}
            </div>
          </form>
        ) : (
          details.type === 'ROOM' && (
            <div className="chat-info-readonly">
              <div className="chat-info-description-label">Описание</div>
              <p>{details.description?.trim() || 'Описание пока не добавлено'}</p>
            </div>
          )
        )}

        <div className="chat-info-facts">
          <div className="info-fact">
            <span className="info-fact-label">Тип</span>
            <span className="info-fact-value">{chatTypeLabel(details.type)}</span>
          </div>
          <div className="info-fact">
            <span className="info-fact-label">Участники</span>
            <span className="info-fact-value">
              {details.type === 'GROUP' && details.maxUsers
                ? `${details.members.length} из ${details.maxUsers}`
                : participantsLabel(details.members.length)}
            </span>
          </div>
          <div className="info-fact">
            <span className="info-fact-label">Создан</span>
            <span className="info-fact-value">{formatFullDate(details.createdAt)}</span>
          </div>
          {details.type !== 'PRIVATE' && (
            <div className="info-fact">
              <span className="info-fact-label">Ваша роль</span>
              <span className="info-fact-value">
                {details.owner ? 'Владелец' : details.banned ? 'Забанены' : 'Участник'}
              </span>
            </div>
          )}
        </div>

        <div className="danger-zone">
          <div className="danger-zone-title">Опасная зона</div>
          {details.type === 'PRIVATE' ? (
            <button type="button" className="danger-action" onClick={() => setConfirm({ kind: 'delete' })}>
              <span className="danger-action-icon">
                <Trash2 size={18} />
              </span>
              <span className="danger-action-text">
                <strong>Удалить чат</strong>
                <small>Чат и вся переписка исчезнут у обоих участников</small>
              </span>
            </button>
          ) : details.owner ? (
            <button type="button" className="danger-action" onClick={() => setConfirm({ kind: 'delete' })}>
              <span className="danger-action-icon">
                <Trash2 size={18} />
              </span>
              <span className="danger-action-text">
                <strong>{details.type === 'ROOM' ? 'Удалить комнату' : 'Удалить группу'}</strong>
                <small>Будет удалено для всех участников безвозвратно</small>
              </span>
            </button>
          ) : (
            <button type="button" className="danger-action" onClick={() => setConfirm({ kind: 'leave' })}>
              <span className="danger-action-icon">
                <LogOut size={18} />
              </span>
              <span className="danger-action-text">
                <strong>{details.type === 'ROOM' ? 'Выйти из комнаты' : 'Выйти из группы'}</strong>
                <small>Вы перестанете получать сообщения этого чата</small>
              </span>
            </button>
          )}
        </div>
      </div>
    );
  };

  const renderMembersTab = () => {
    if (!details) {
      return null;
    }
    const isGroup = details.type === 'GROUP';
    return (
      <div className="members-tab">
        <div className="members-tab-head">
          <div>
            <div className="members-tab-title">
              {isGroup && details.maxUsers
                ? `Участники · ${details.members.length} из ${details.maxUsers}`
                : `Участники · ${details.members.length}`}
            </div>
            <div className="members-tab-hint">Зелёная точка — пользователь сейчас в сети</div>
          </div>
          {canManage && (
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setAddMemberOpen(true)}>
              <UserPlus size={15} />
              Добавить
            </button>
          )}
        </div>
        <div className="member-list">
          {members.map((member) => {
            const isMe = member.userId === user?.id;
            const isMemberOwner = member.role === 'OWNER';
            const online = onlineIds.has(member.userId);
            return (
              <div key={member.userId} className={`member-row ${member.banned ? 'is-banned' : ''}`}>
                <Avatar name={userDisplayName(member)} seed={member.userId} size="sm" online={online} />
                <div className="member-info">
                  <div className="member-name-line">
                    <span className="member-name">{userDisplayName(member)}</span>
                    {isMe && <span className="tag tag-soft">Вы</span>}
                    {isMemberOwner && (
                      <span className="tag tag-gold">
                        <Crown size={11} />
                        Владелец
                      </span>
                    )}
                    {member.banned && (
                      <span className="tag tag-danger">
                        <Ban size={11} />
                        Забанен
                      </span>
                    )}
                  </div>
                  <span className="member-username">@{member.username}</span>
                </div>
                {canManage && !isMemberOwner && !isMe && (
                  <div className="member-actions">
                    {member.banned ? (
                      <button
                        type="button"
                        className="btn btn-ghost btn-xs"
                        disabled={busyKey !== null}
                        onClick={() =>
                          handleUnbanDirect({
                            id: member.userId,
                            username: member.username,
                            displayName: member.displayName,
                          })
                        }
                      >
                        {busyKey === `unban-${member.userId}` ? <Spinner size={13} /> : <ShieldCheck size={14} />}
                        Разбанить
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="icon-btn icon-btn-sm icon-btn-warn"
                          title="Забанить"
                          aria-label={`Забанить ${userDisplayName(member)}`}
                          disabled={busyKey !== null}
                          onClick={() => setConfirm({ kind: 'ban', user: member })}
                        >
                          <Ban size={16} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn icon-btn-sm icon-btn-danger"
                          title="Удалить из чата"
                          aria-label={`Удалить ${userDisplayName(member)} из чата`}
                          disabled={busyKey !== null}
                          onClick={() => setConfirm({ kind: 'remove', user: member })}
                        >
                          <UserMinus size={16} />
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const renderBansTab = () => {
    if (!canManage) {
      return null;
    }
    if (bansQuery.isPending) {
      return (
        <div className="bans-state">
          <Spinner size={20} />
          <span>Загружаем список…</span>
        </div>
      );
    }
    if (bansQuery.isError) {
      return (
        <div className="bans-state bans-state-error">
          <p>{getErrorMessage(bansQuery.error)}</p>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => void bansQuery.refetch()}>
            Повторить
          </button>
        </div>
      );
    }
    const banned = bansQuery.data ?? [];
    if (banned.length === 0) {
      return (
        <div className="bans-state bans-state-empty">
          <div className="empty-illustration">
            <ShieldCheck size={24} />
          </div>
          <strong>Забаненных нет</strong>
          <span>Все участники могут спокойно общаться</span>
        </div>
      );
    }
    return (
      <div className="member-list">
        {banned.map((bannedUser) => (
          <div key={bannedUser.id} className="member-row is-banned">
            <Avatar name={userDisplayName(bannedUser)} seed={bannedUser.id} size="sm" />
            <div className="member-info">
              <div className="member-name-line">
                <span className="member-name">{userDisplayName(bannedUser)}</span>
                <span className="tag tag-danger">
                  <Ban size={11} />
                  Забанен
                </span>
              </div>
              <span className="member-username">@{bannedUser.username}</span>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-xs"
              disabled={busyKey !== null}
              onClick={() => handleUnbanDirect(bannedUser)}
            >
              {busyKey === `unban-${bannedUser.id}` ? <Spinner size={13} /> : <ShieldCheck size={14} />}
              Разбанить
            </button>
          </div>
        ))}
      </div>
    );
  };

  const memberIds = members.map((member) => member.userId);
  const tabs: { id: Tab; label: string; icon: typeof Info; badge?: number }[] =
    details && details.type !== 'PRIVATE'
      ? [
          { id: 'info', label: 'Информация', icon: Info },
          { id: 'members', label: 'Участники', icon: UserRound, badge: members.length },
          ...(canManage ? [{ id: 'bans' as Tab, label: 'Забаненные', icon: Ban, badge: bansQuery.data?.length }] : []),
        ]
      : [];

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title={modalTitle}
        subtitle={
          details
            ? details.type === 'PRIVATE'
              ? 'Личная переписка'
              : details.owner
                ? 'Вы можете управлять этим чатом'
                : 'Информация о чате'
            : undefined
        }
        size="lg"
      >
        {detailsQuery.isPending && (
          <div className="chat-info-state">
            <Spinner size={22} />
            <span>Загружаем информацию…</span>
          </div>
        )}

        {detailsQuery.isError && (
          <div className="chat-info-state chat-info-error">
            <p>{getErrorMessage(detailsQuery.error)}</p>
            <div className="form-actions">
              <button type="button" className="btn btn-ghost" onClick={onClose}>
                Закрыть
              </button>
              <button type="button" className="btn btn-primary" onClick={() => void detailsQuery.refetch()}>
                Повторить
              </button>
            </div>
          </div>
        )}

        {details && (
          <>
            {tabs.length > 0 && (
              <div className="tabs" role="tablist" aria-label="Разделы информации о чате">
                {tabs.map((item) => {
                  const Icon = item.icon;
                  const active = tab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      className={`tab-button ${active ? 'is-active' : ''}`}
                      onClick={() => setTab(item.id)}
                    >
                      <Icon size={15} />
                      {item.label}
                      {typeof item.badge === 'number' && <span className="tab-badge">{item.badge}</span>}
                    </button>
                  );
                })}
              </div>
            )}
            {details.banned && (
              <div className="info-notice info-notice-warn">
                <Ban size={16} />
                Вы забанены в этом чате: читать сообщения можно, а отправлять — нет.
              </div>
            )}
            {tab === 'info' && renderInfoTab()}
            {tab === 'members' && renderMembersTab()}
            {tab === 'bans' && renderBansTab()}
          </>
        )}
      </Modal>

      {confirmConfig && (
        <ConfirmDialog
          open={Boolean(confirm)}
          title={confirmConfig.title}
          message={confirmConfig.message}
          confirmLabel={confirmConfig.confirmLabel}
          danger={confirmConfig.danger}
          onConfirm={handleConfirm}
          onCancel={() => setConfirm(null)}
        />
      )}

      {canManage && (
        <Modal
          open={addMemberOpen}
          onClose={() => setAddMemberOpen(false)}
          title="Добавить участника"
          subtitle="Найдите пользователя, которого хотите позвать в чат"
          size="md"
        >
          <UserSearch
            excludeIds={memberIds}
            onSelect={handleAddMember}
            busyId={addingUserId}
            autoFocus
            emptyText="Все пользователи уже в чате"
            listLabel="Пользователи для добавления в чат"
          />
          <div className="modal-inline-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setAddMemberOpen(false)}>
              <X size={15} />
              Закрыть
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
