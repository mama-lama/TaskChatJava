import { useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Ban, SendHorizontal } from 'lucide-react';
import { MESSAGE_MAX_LENGTH, validateMessage } from '../lib/validation';

interface MessageComposerProps {
  onSend: (text: string) => void;
  onTyping: () => void;
  onStopTyping?: () => void;
  disabled: boolean;
  banned: boolean;
}

const MAX_TEXTAREA_HEIGHT = 148;

export function MessageComposer({ onSend, onTyping, onStopTyping, disabled, banned }: MessageComposerProps) {
  const [text, setText] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const wasTypingRef = useRef(false);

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
  }, [text]);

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

  if (banned) {
    return (
      <div className="composer composer-banned">
        <div className="composer-banned-note" role="status">
          <Ban size={17} />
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
          type="submit"
          className="composer-send"
          disabled={!canSend}
          aria-label="Отправить сообщение"
          title="Отправить (Enter)"
        >
          <SendHorizontal size={19} />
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
    </form>
  );
}
