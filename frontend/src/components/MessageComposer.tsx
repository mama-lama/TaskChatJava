import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Ban, SendHorizontal, Smile } from 'lucide-react';
import { MESSAGE_MAX_LENGTH, validateMessage } from '../lib/validation';
import { EmojiPicker } from './EmojiPicker';

interface MessageComposerProps {
  onSend: (text: string) => void;
  onTyping: () => void;
  onStopTyping?: () => void;
  disabled: boolean;
  banned: boolean;
}

const MAX_TEXTAREA_HEIGHT = 144;

export function MessageComposer({ onSend, onTyping, onStopTyping, disabled, banned }: MessageComposerProps) {
  const [text, setText] = useState('');
  const [emojiOpen, setEmojiOpen] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const emojiButtonRef = useRef<HTMLButtonElement>(null);
  const wasTypingRef = useRef(false);
  const pendingCaretRef = useRef<number | null>(null);

  const lengthError = validateMessage(text);
  const canSend = !disabled && !banned && text.trim().length > 0 && !lengthError;
  const showCounter = text.length > 3500;

  useLayoutEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) {
      return;
    }
    textarea.style.height = 'auto';
    textarea.style.height = `${Math.min(textarea.scrollHeight, MAX_TEXTAREA_HEIGHT)}px`;
    if (pendingCaretRef.current !== null) {
      const caret = pendingCaretRef.current;
      pendingCaretRef.current = null;
      textarea.focus();
      textarea.setSelectionRange(caret, caret);
    }
  }, [text]);

  useEffect(() => {
    if (!emojiOpen || banned) {
      return;
    }
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target;
      if (target instanceof Element && target.closest('.emoji-picker, .composer-emoji-btn')) {
        return;
      }
      setEmojiOpen(false);
    };
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        setEmojiOpen(false);
        emojiButtonRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [emojiOpen, banned]);

  useEffect(() => {
    if (disabled) {
      setEmojiOpen(false);
    }
  }, [disabled]);

  const submit = () => {
    if (!canSend) {
      return;
    }
    onSend(text);
    setText('');
    if (wasTypingRef.current) {
      wasTypingRef.current = false;
      onStopTyping?.();
    }
    const textarea = textareaRef.current;
    if (textarea) {
      textarea.focus();
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    submit();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      if (event.nativeEvent.isComposing) {
        return;
      }
      event.preventDefault();
      submit();
    }
  };

  const handleChange = (value: string) => {
    setText(value);
    if (disabled || banned) {
      return;
    }
    if (value.trim()) {
      wasTypingRef.current = true;
      onTyping();
    } else if (wasTypingRef.current) {
      wasTypingRef.current = false;
      onStopTyping?.();
    }
  };

  const insertEmoji = (native: string) => {
    const textarea = textareaRef.current;
    const start = textarea ? textarea.selectionStart : text.length;
    const end = textarea ? textarea.selectionEnd : text.length;
    const next = text.slice(0, start) + native + text.slice(end);
    pendingCaretRef.current = start + native.length;
    handleChange(next);
  };

  if (banned) {
    return (
      <div className="composer composer-banned">
        <div className="composer-banned-note" role="status">
          <Ban size={18} />
          <span>Вы забанены в этом чате и не можете отправлять сообщения. Читать переписку по-прежнему можно.</span>
        </div>
      </div>
    );
  }

  return (
    <form className="composer" onSubmit={handleSubmit}>
      <div className={`composer-box ${lengthError ? 'has-error' : ''}`}>
        <textarea
          ref={textareaRef}
          className="composer-input"
          value={text}
          onChange={(event) => handleChange(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Напишите сообщение…"
          rows={1}
          disabled={disabled}
          aria-label="Текст сообщения"
          aria-invalid={Boolean(lengthError)}
          aria-describedby={lengthError ? 'composer-error' : 'composer-hint'}
        />
        <button
          ref={emojiButtonRef}
          type="button"
          className={`composer-emoji-btn ${emojiOpen ? 'is-active' : ''}`}
          onClick={() => setEmojiOpen((value) => !value)}
          disabled={disabled}
          aria-label="Эмодзи"
          aria-haspopup="dialog"
          aria-expanded={emojiOpen}
          title="Эмодзи"
        >
          <Smile size={20} />
        </button>
        <button
          type="submit"
          className="composer-send"
          disabled={!canSend}
          aria-label="Отправить сообщение"
          title="Отправить (Enter)"
        >
          <SendHorizontal size={20} />
        </button>
      </div>
      <div className="composer-footer">
        {lengthError ? (
          <span className="composer-error" id="composer-error" role="alert">
            {lengthError}
          </span>
        ) : (
          <span className="composer-hint" id="composer-hint">
            Enter — отправить, Shift+Enter — новая строка
          </span>
        )}
        {showCounter && (
          <span className={`composer-counter ${lengthError ? 'is-over' : text.length > MESSAGE_MAX_LENGTH * 0.95 ? 'is-near' : ''}`}>
            {text.length} / {MESSAGE_MAX_LENGTH}
          </span>
        )}
      </div>
      {emojiOpen && <EmojiPicker onSelect={insertEmoji} />}
    </form>
  );
}
