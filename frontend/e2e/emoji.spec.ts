import { expect, test } from '@playwright/test';

const suffix = Date.now().toString(36).slice(-6);
const user = {
  username: `emoji_${suffix}`,
  email: `emoji_${suffix}@example.com`,
  displayName: 'Эмодзи Тест',
  password: 'password123',
};

test('эмодзи: выбор из панели, поиск, отправка и сохранение', async ({ page }) => {
  await page.goto('/register');
  await page.locator('#register-username').fill(user.username);
  await page.locator('#register-email').fill(user.email);
  await page.locator('#register-display-name').fill(user.displayName);
  await page.locator('#register-password').fill(user.password);
  await page.getByRole('button', { name: 'Зарегистрироваться' }).click();
  await expect(page).toHaveURL(/\/login\?registered=1/);
  await page.locator('#login-password').fill(user.password);
  await page.getByRole('button', { name: 'Войти' }).click();
  await expect(page).toHaveURL(/\/chats$/);

  await page.getByRole('button', { name: 'Создать чат или комнату' }).click();
  await page.getByRole('menuitem', { name: /Новая группа/ }).click();
  await page.locator('#group-title').fill(`Эмодзи ${suffix}`);
  await page.getByRole('button', { name: 'Создать группу' }).click();
  await expect(page).toHaveURL(/\/chats\/\d+$/);

  const composer = page.getByLabel('Текст сообщения');
  await composer.fill('Привет, ');
  const trigger = page.getByRole('button', { name: 'Эмодзи', exact: true });
  await trigger.click();

  const picker = page.getByRole('dialog', { name: 'Выбор эмодзи' });
  await expect(picker).toBeVisible();
  const search = picker.getByLabel('Поиск эмодзи');
  await search.fill('pizza');
  await picker.getByRole('button', { name: 'Pizza', exact: true }).click();
  await expect(composer).toHaveValue('Привет, 🍕');

  await search.fill('сердце');
  await picker.getByRole('button', { name: 'Red Heart', exact: true }).click();
  await expect(composer).toHaveValue('Привет, 🍕❤️');

  await page.keyboard.press('Escape');
  await expect(picker).toBeHidden();
  await expect(trigger).toBeFocused();

  await composer.press('Enter');
  const row = page.locator('.message-row', { hasText: 'Привет, 🍕❤️' });
  await expect(row).toBeVisible();
  await expect(row.locator('.message-text')).toHaveText('Привет, 🍕❤️');

  await page.reload();
  await expect(page.locator('.message-text', { hasText: 'Привет, 🍕❤️' })).toBeVisible();
});
