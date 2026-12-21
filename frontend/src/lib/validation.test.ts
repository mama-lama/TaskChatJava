import { describe, expect, it } from 'vitest';
import {
  sanitizeNextPath,
  validateDescription,
  validateDisplayName,
  validateEmail,
  validateMaxUsers,
  validateMessage,
  validatePassword,
  validateRegisterUsername,
  validateTitle,
} from './validation';

describe('validation', () => {
  it('validates register username', () => {
    expect(validateRegisterUsername('alice_99')).toBeNull();
    expect(validateRegisterUsername('ab')).toContain('3–32');
    expect(validateRegisterUsername('имя')).not.toBeNull();
    expect(validateRegisterUsername('bad-name')).not.toBeNull();
  });

  it('validates email', () => {
    expect(validateEmail('alice@example.com')).toBeNull();
    expect(validateEmail('not-an-email')).toBe('Некорректный email');
    expect(validateEmail('')).toBe('Введите email');
  });

  it('validates password length', () => {
    expect(validatePassword('12345678')).toBeNull();
    expect(validatePassword('1234567')).toContain('8');
    expect(validatePassword('x'.repeat(73))).toContain('72');
  });

  it('validates display name', () => {
    expect(validateDisplayName('')).toContain('пустым');
    expect(validateDisplayName('', false)).toBeNull();
    expect(validateDisplayName('x'.repeat(65))).toContain('64');
  });

  it('validates titles, descriptions, max users and messages', () => {
    expect(validateTitle('Комната')).toBeNull();
    expect(validateTitle('   ')).toContain('пустым');
    expect(validateTitle('x'.repeat(101))).toContain('100');
    expect(validateDescription('x'.repeat(501))).toContain('500');
    expect(validateMaxUsers('20')).toBeNull();
    expect(validateMaxUsers('0')).not.toBeNull();
    expect(validateMaxUsers('501')).not.toBeNull();
    expect(validateMaxUsers('abc')).not.toBeNull();
    expect(validateMessage('x'.repeat(4000))).toBeNull();
    expect(validateMessage('x'.repeat(4001))).toContain('4000');
  });

  it('sanitizes next redirect path', () => {
    expect(sanitizeNextPath('/chats/5?x=1')).toBe('/chats/5?x=1');
    expect(sanitizeNextPath('https://evil.example')).toBe('/chats');
    expect(sanitizeNextPath('//evil.example')).toBe('/chats');
    expect(sanitizeNextPath('/login')).toBe('/chats');
    expect(sanitizeNextPath(null)).toBe('/chats');
  });
});
