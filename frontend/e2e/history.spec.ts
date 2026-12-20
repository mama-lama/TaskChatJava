import { expect, test } from '@playwright/test';

const suffix = Date.now().toString(36).slice(-6);
const user = {
  username: `hist_${suffix}`,
  email: `hist_${suffix}@example.com`,
  displayName: 'Историк',
  password: 'password123',
};

test('история: подгрузка ранних сообщений, даты и группировка', async ({ page }) => {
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

  // Создаём группу через UI
  await page.getByRole('button', { name: 'Создать чат или комнату' }).click();
  await page.getByRole('menuitem', { name: /Новая группа/ }).click();
  await page.locator('#group-title').fill(`История ${suffix}`);
  await page.getByRole('button', { name: 'Создать группу' }).click();
  await expect(page).toHaveURL(/\/chats\/(\d+)$/);
  const chatId = Number(page.url().match(/\/chats\/(\d+)$/)![1]);

  // Отправляем 60 сообщений через REST API из контекста страницы
  const sent = await page.evaluate(async (id) => {
    const cookie = document.cookie
      .split('; ')
      .find((row) => row.startsWith('XSRF-TOKEN='))
      ?.split('=')[1];
    const token = decodeURIComponent(cookie ?? '');
    for (let index = 1; index <= 60; index += 1) {
      const response = await fetch(`/api/chats/${id}/messages`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-XSRF-TOKEN': token },
        body: JSON.stringify({ text: `Сообщение ${index}` }),
      });
      if (!response.ok) {
        return { ok: false, status: response.status, index };
      }
    }
    return { ok: true };
  }, chatId);
  expect(sent.ok).toBe(true);

  // Перезагружаем чат: подгружается последняя страница (50 сообщений)
  await page.reload();
  await expect(page.locator('.message-text', { hasText: /^Сообщение 60$/ })).toBeVisible();
  await expect(page.locator('.message-text', { hasText: /^Сообщение 1$/ })).toHaveCount(0);
  await expect(page.locator('.history-more-btn')).toBeVisible();
  await expect(page.locator('.date-separator').first()).toHaveText(/Сегодня|Вчера|\d/);

  // Группировка подряд идущих своих сообщений
  await expect(page.locator('.message-row.own.group-continue').first()).toBeVisible();

  // Прокрутка к началу автоматически подгружает более ранние сообщения,
  // сохраняя позицию читаемого сообщения на экране
  const beforeTop = await page.evaluate(() => {
    const scroller = document.querySelector('.messages-scroll') as HTMLElement;
    scroller.scrollTop = 0;
    const row = Array.from(document.querySelectorAll('.message-row')).find(
      (item) => item.querySelector('.message-text')?.textContent === 'Сообщение 11',
    ) as HTMLElement;
    return row.getBoundingClientRect().top;
  });

  await expect(page.locator('.message-text').filter({ hasText: /^Сообщение 1$/ })).toHaveCount(1);
  await expect(page.locator('.message-row')).toHaveCount(60);
  await expect(page.locator('.history-more-btn')).toHaveCount(0);

  const afterTop = await page
    .locator('.message-text')
    .filter({ hasText: /^Сообщение 11$/ })
    .evaluate((el) => (el.closest('.message-row') as HTMLElement).getBoundingClientRect().top);
  expect(Math.abs(afterTop - beforeTop)).toBeLessThan(60);
  const scrollAfter = await page.locator('.messages-scroll').evaluate((el) => el.scrollTop);
  expect(scrollAfter).toBeGreaterThan(100);

  // Все 60 сообщений присутствуют в DOM
  await expect(page.locator('.message-row')).toHaveCount(60);
});
