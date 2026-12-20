import { expect, test, type Page } from '@playwright/test';

const suffix = Date.now().toString(36).slice(-6);

async function registerAndLogin(page: Page, username: string) {
  await page.goto('/register');
  await page.locator('#register-username').fill(username);
  await page.locator('#register-email').fill(`${username}@example.com`);
  await page.locator('#register-display-name').fill('Тестер');
  await page.locator('#register-password').fill('password123');
  await page.getByRole('button', { name: 'Зарегистрироваться' }).click();
  await expect(page).toHaveURL(/\/login\?registered=1/);
  await page.locator('#login-password').fill('password123');
  await page.getByRole('button', { name: 'Войти' }).click();
  await expect(page).toHaveURL(/\/chats$/);
}

async function createGroup(page: Page, title: string) {
  await page.getByRole('button', { name: 'Создать чат или комнату' }).click();
  await page.getByRole('menuitem', { name: /Новая группа/ }).click();
  await page.locator('#group-title').fill(title);
  await page.getByRole('button', { name: 'Создать группу' }).click();
  await expect(page).toHaveURL(/\/chats\/\d+$/);
}

test('истечение сессии: 401 ведёт на логин с возвратом в чат', async ({ page, context }) => {
  const username = `sess_${suffix}`;
  const groupTitle = `Сессия ${suffix}`;
  await registerAndLogin(page, username);
  await createGroup(page, groupTitle);
  const chatUrl = page.url();

  // Перезагружаемся на /chats, затем «теряем» cookie сессии
  await page.goto('/chats');
  await expect(page.locator('.chat-item', { hasText: groupTitle })).toBeVisible();
  await context.clearCookies();

  // Клик по чату вызывает защищённый запрос -> 401 -> редирект на логин
  await page.locator('.chat-item', { hasText: groupTitle }).click();
  await expect(page).toHaveURL(/\/login\?next=.*expired=1/);
  await expect(page.getByText('Сессия истекла. Войдите снова.')).toBeVisible();

  // Логин заново (CSRF-cookie получается заново автоматически) и возврат в тот же чат
  await page.locator('#login-username').fill(username);
  await page.locator('#login-password').fill('password123');
  await page.getByRole('button', { name: 'Войти' }).click();
  await expect(page).toHaveURL(chatUrl);
  await expect(page.locator('.chat-header-title')).toHaveText(groupTitle);
});

test('оптимистичная отправка: ошибка сети и повтор', async ({ page }) => {
  const username = `opt_${suffix}`;
  await registerAndLogin(page, username);
  await createGroup(page, `Оптимизм ${suffix}`);

  await page.route('**/api/chats/*/messages', async (route) => {
    if (route.request().method() === 'POST') {
      await route.abort('failed');
    } else {
      await route.continue();
    }
  });

  const composer = page.getByLabel('Текст сообщения');
  await composer.fill('Сообщение, которое надо повторить');
  await composer.press('Enter');

  await expect(page.locator('.message-row.is-failed')).toBeVisible();
  await expect(page.locator('.message-failed-row')).toContainText('Не отправлено');
  await expect(page.locator('.message-text', { hasText: 'Сообщение, которое надо повторить' })).toBeVisible();
  await expect(composer).toHaveValue('');

  await page.unroute('**/api/chats/*/messages');
  await page.getByRole('button', { name: 'Повторить' }).click();

  await expect(page.locator('.message-failed-row')).toHaveCount(0);
  await expect(page.locator('.message-row.is-failed')).toHaveCount(0);
  const row = page.locator('.message-row', { hasText: 'Сообщение, которое надо повторить' });
  await expect(row).toBeVisible();
  await expect(row).not.toHaveClass(/is-pending|is-failed/);
  // После успешной отправки сообщение сохраняется на сервере
  await page.reload();
  await expect(page.locator('.message-text', { hasText: 'Сообщение, которое надо повторить' })).toBeVisible();
});
