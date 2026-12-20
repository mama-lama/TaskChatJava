import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MessageComposer } from './MessageComposer';

describe('MessageComposer', () => {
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
  });
});
