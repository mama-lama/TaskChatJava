import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MessageComposer } from './MessageComposer';

describe('MessageComposer', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('disables send for empty input and shows no error', async () => {
    const onSend = vi.fn();
    render(<MessageComposer onSend={onSend} onTyping={vi.fn()} disabled={false} banned={false} />);

    const button = screen.getByRole('button', { name: 'Отправить сообщение' });
    expect(button).toBeDisabled();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('sends on button click and clears the input', async () => {
    const user = userEvent.setup();
    const onSend = vi.fn();
    render(<MessageComposer onSend={onSend} onTyping={vi.fn()} disabled={false} banned={false} />);
    const textarea = screen.getByLabelText('Текст сообщения');

    await user.type(textarea, 'Привет, мир!');
    await user.click(screen.getByRole('button', { name: 'Отправить сообщение' }));

    expect(onSend).toHaveBeenCalledWith('Привет, мир!');
    expect(textarea).toHaveValue('');
  });

  it('sends on Enter but not on Shift+Enter', async () => {
    const user = userEvent.setup();
    const onSend = vi.fn();
    render(<MessageComposer onSend={onSend} onTyping={vi.fn()} disabled={false} banned={false} />);
    const textarea = screen.getByLabelText('Текст сообщения');

    await user.type(textarea, 'Строка 1{shift>}{enter}{/shift}Строка 2');
    expect(onSend).not.toHaveBeenCalled();
    expect(textarea).toHaveValue('Строка 1\nСтрока 2');

    await user.type(textarea, '{enter}');
    expect(onSend).toHaveBeenCalledTimes(1);
    expect(onSend).toHaveBeenCalledWith('Строка 1\nСтрока 2');
  });

  it('notifies about typing', async () => {
    const user = userEvent.setup();
    const onTyping = vi.fn();
    render(<MessageComposer onSend={vi.fn()} onTyping={onTyping} disabled={false} banned={false} />);

    await user.type(screen.getByLabelText('Текст сообщения'), 'abc');
    expect(onTyping).toHaveBeenCalled();
  });

  it('blocks sending when the message is too long and shows an error', async () => {
    const onSend = vi.fn();
    render(<MessageComposer onSend={onSend} onTyping={vi.fn()} disabled={false} banned={false} />);
    const textarea = screen.getByLabelText('Текст сообщения');
    const tooLong = 'а'.repeat(4001);

    // paste-like change for speed
    const { fireEvent } = await import('@testing-library/react');
    fireEvent.change(textarea, { target: { value: tooLong } });

    expect(screen.getByRole('alert')).toHaveTextContent('максимум 4000');
    expect(screen.getByRole('button', { name: 'Отправить сообщение' })).toBeDisabled();
    expect(screen.getByText('4001 / 4000')).toBeInTheDocument();
  });

  it('shows banned notice instead of the input', () => {
    render(<MessageComposer onSend={vi.fn()} onTyping={vi.fn()} disabled={false} banned />);
    expect(screen.getByRole('status')).toHaveTextContent('Вы забанены');
    expect(screen.queryByLabelText('Текст сообщения')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Эмодзи' })).not.toBeInTheDocument();
  });

  it('opens the emoji picker, inserts an emoji at the caret and keeps the picker open', async () => {
    const user = userEvent.setup();
    const onSend = vi.fn();
    render(<MessageComposer onSend={onSend} onTyping={vi.fn()} disabled={false} banned={false} />);

    const textarea = screen.getByLabelText('Текст сообщения') as HTMLTextAreaElement;
    await user.type(textarea, 'Привет мир');
    textarea.setSelectionRange(6, 6);

    const trigger = screen.getByRole('button', { name: 'Эмодзи' });
    await user.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');

    const dialog = await screen.findByRole('dialog', { name: 'Выбор эмодзи' });
    const smile = await within(dialog).findByRole(
      'button',
      { name: 'Grinning Face with Smiling Eyes' },
      { timeout: 5000 },
    );
    await user.click(smile);

    expect(textarea).toHaveValue('Привет😄 мир');
    await waitFor(() => expect(textarea).toHaveFocus());
    expect(textarea.selectionStart).toBe(8);
    expect(screen.getByRole('dialog', { name: 'Выбор эмодзи' })).toBeInTheDocument();
    expect(within(dialog).getByRole('tab', { name: 'Недавние' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Отправить сообщение' }));
    expect(onSend).toHaveBeenCalledWith('Привет😄 мир');
    expect(textarea).toHaveValue('');
  });

  it('searches emoji in Russian and closes with Escape returning focus to the trigger', async () => {
    const user = userEvent.setup();
    render(<MessageComposer onSend={vi.fn()} onTyping={vi.fn()} disabled={false} banned={false} />);

    const trigger = screen.getByRole('button', { name: 'Эмодзи' });
    await user.click(trigger);
    const dialog = await screen.findByRole('dialog', { name: 'Выбор эмодзи' });
    const search = within(dialog).getByLabelText('Поиск эмодзи');
    expect(search).toHaveFocus();

    await user.type(search, 'смех');
    const joy = await within(dialog).findByRole('button', { name: 'Face with Tears of Joy' }, { timeout: 5000 });
    expect(joy).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Pizza' })).not.toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Выбор эмодзи' })).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it('selects the first search result with Enter without submitting the message', async () => {
    const user = userEvent.setup();
    const onSend = vi.fn();
    render(<MessageComposer onSend={onSend} onTyping={vi.fn()} disabled={false} banned={false} />);

    await user.click(screen.getByRole('button', { name: 'Эмодзи' }));
    const dialog = await screen.findByRole('dialog', { name: 'Выбор эмодзи' });
    const search = within(dialog).getByLabelText('Поиск эмодзи');
    await user.type(search, 'pizza');
    await within(dialog).findByRole('button', { name: 'Pizza' }, { timeout: 5000 });

    await user.keyboard('{Enter}');
    expect(screen.getByLabelText('Текст сообщения')).toHaveValue('🍕');
    expect(onSend).not.toHaveBeenCalled();
  });
});
