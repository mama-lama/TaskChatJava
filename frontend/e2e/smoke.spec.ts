import { expect, test, type Page } from '@playwright/test';

const suffix = Date.now().toString(36).slice(-6);
const userA = {
  username: `alice_${suffix}`,
  email: `alice_${suffix}@example.com`,
  displayName: 'Алиса',
  password: 'password123',
};
const userB = {
  username: `bob_${suffix}`,
  email: `bob_${suffix}@example.com`,
  displayName: 'Боб',
  password: 'password123',
};
const groupTitle = `E2E группа ${suffix}`;

async function registerAndLogin(page: Page, user: typeof userA) {
  await page.goto('/register');
  await page.locator('#register-username').fill(user.username);
  await page.locator('#register-email').fill(user.email);
  await page.locator('#register-display-name').fill(user.displayName);
  await page.locator('#register-password').fill(user.password);
  await page.getByRole('button', { name: 'Зарегистрироваться' }).click();

  await expect(page).toHaveURL(/\/login\?registered=1/);
  await expect(page.getByText('Аккаунт создан! Теперь войдите в систему')).toBeVisible();
  await expect(page.locator('#login-username')).toHaveValue(user.username);
  await page.locator('#login-password').fill(user.password);
  await page.getByRole('button', { name: 'Войти' }).click();
  await expect(page).toHaveURL(/\/chats$/);
}

test('полный сценарий: группа, сообщения в реальном времени, профиль, темы, удаление', async ({ browser }) => {
  const contextA = await browser.newContext();
  const contextB = await browser.newContext();
  const pageA = await contextA.newPage();
  const pageB = await contextB.newPage();

  // 1. Регистрация и вход первого пользователя
  await registerAndLogin(pageA, userA);
  await expect(pageA.getByRole('heading', { name: 'Добро пожаловать в TaskChat!' })).toBeVisible();

  // 2. Создание группы
  await pageA.getByRole('button', { name: 'Создать чат или комнату' }).click();
  await pageA.getByRole('menuitem', { name: /Новая группа/ }).click();
  await pageA.locator('#group-title').fill(groupTitle);
  await pageA.locator('#group-max-users').fill('10');
  await pageA.getByRole('button', { name: 'Создать группу' }).click();

  await expect(pageA).toHaveURL(/\/chats\/\d+$/);
  await expect(pageA.getByText('Группа создана')).toBeVisible();
  await expect(pageA.locator('.chat-header-title')).toHaveText(groupTitle);

  // 3. Отправка сообщения (оптимистично + WS)
  const composerA = pageA.getByLabel('Текст сообщения');
  await composerA.fill('Привет из E2E!');
  await composerA.press('Enter');
  await expect(pageA.locator('.message-text', { hasText: 'Привет из E2E!' })).toBeVisible();

  // 4. Второй пользователь регистрируется и входит
  await registerAndLogin(pageB, userB);
  await expect(pageB.locator('.chat-item', { hasText: groupTitle })).toHaveCount(0);

  // 5. Владелец добавляет второго пользователя в группу
  await pageA.getByRole('button', { name: /Настройки/ }).click();
  const infoDialog = pageA.getByRole('dialog');
  await expect(infoDialog.getByRole('heading', { name: 'Группа', exact: true })).toBeVisible();
  await infoDialog.getByRole('tab', { name: /Участники/ }).click();
  await infoDialog.getByRole('button', { name: 'Добавить' }).click();
  const addDialog = pageA.getByRole('dialog', { name: 'Добавить участника' });
  await addDialog.getByLabel('Поиск пользователей').fill(userB.username);
  await addDialog.getByRole('listitem').filter({ hasText: userB.username }).click();
  await expect(addDialog).toBeHidden();
  await expect(infoDialog.getByText(`@${userB.username}`)).toBeVisible();
  await pageA.keyboard.press('Escape');
  await expect(infoDialog).toBeHidden();

  // 6. У второго пользователя группа появляется в сайдбаре без перезагрузки
  const chatB = pageB.locator('.chat-item', { hasText: groupTitle });
  await expect(chatB).toBeVisible();
  await chatB.click();
  await expect(pageB).toHaveURL(/\/chats\/\d+$/);
  await expect(pageB.locator('.message-text', { hasText: 'Привет из E2E!' })).toBeVisible();

  // 7. Ответ второго пользователя приходит первому в реальном времени
  const composerB = pageB.getByLabel('Текст сообщения');
  await composerB.fill('Ответ от Боба');
  await pageB.getByRole('button', { name: 'Отправить сообщение' }).click();
  await expect(pageB.locator('.message-text', { hasText: 'Ответ от Боба' })).toBeVisible();
  await expect(pageA.locator('.message-text', { hasText: 'Ответ от Боба' })).toBeVisible();

  // 8. Профиль, смена displayName и розовая тема
  await pageA.getByTitle('Открыть профиль').click();
  const profileDialog = pageA.getByRole('dialog');
  await expect(profileDialog.getByRole('heading', { name: 'Профиль' })).toBeVisible();
  await profileDialog.getByRole('radio', { name: /Пикми/ }).click();
  await expect(pageA.locator('html')).toHaveAttribute('data-theme', 'pink');

  await profileDialog.locator('#profile-display-name').fill('Алиса Новая');
  await profileDialog.getByRole('button', { name: 'Сохранить' }).click();
  await expect(pageA.getByText('Отображаемое имя обновлено')).toBeVisible();
  await profileDialog.getByRole('button', { name: 'Готово' }).click();
  await expect(profileDialog).toBeHidden();
  await expect(pageA.locator('.profile-chip')).toContainText('Алиса Новая');

  // Тёмная тема тоже переключается
  await pageA.getByTitle('Открыть профиль').click();
  await pageA.getByRole('radio', { name: /Тёмная/ }).click();
  await expect(pageA.locator('html')).toHaveAttribute('data-theme', 'dark');
  await pageA.getByRole('dialog').getByRole('button', { name: 'Готово' }).click();

  // 9. Владелец переименовывает группу
  await pageA.getByRole('button', { name: /Настройки/ }).click();
  const settingsDialog = pageA.getByRole('dialog');
  await settingsDialog.locator('#chat-info-title').fill(`${groupTitle} 2`);
  await settingsDialog.getByRole('button', { name: 'Сохранить изменения' }).click();
  await expect(pageA.getByText('Изменения сохранены')).toBeVisible();
  await expect(pageA.locator('.chat-header-title')).toHaveText(`${groupTitle} 2`);
  await pageA.keyboard.press('Escape');

  // 10. Удаление группы: у обоих пользователей чат исчезает
  await pageA.getByRole('button', { name: /Настройки/ }).click();
  await pageA.getByRole('dialog').getByRole('tab', { name: 'Информация' }).click();
  await pageA.getByRole('dialog').getByRole('button', { name: /Удалить группу/ }).click();
  await pageA.getByRole('dialog').last().getByRole('button', { name: 'Удалить', exact: true }).click();
  await expect(pageA).toHaveURL(/\/chats$/);
  await expect(pageA.getByText('Чат удалён для всех участников')).toBeVisible();
  await expect(pageB).toHaveURL(/\/chats$/);
  await expect(pageB.getByText('Чат был удалён')).toBeVisible();
  await expect(pageB.locator('.chat-item', { hasText: groupTitle })).toHaveCount(0);

  await contextA.close();
  await contextB.close();
});

const userC = {
  username: `charlie_${suffix}`,
  email: `charlie_${suffix}@example.com`,
  displayName: 'Чарли',
  password: 'password123',
};
const userD = {
  username: `dasha_${suffix}`,
  email: `dasha_${suffix}@example.com`,
  displayName: 'Даша',
  password: 'password123',
};
const roomTitle = `E2E комната ${suffix}`;

test('личный чат, удаление вторым участником, комната, бан и выход', async ({ browser }) => {
  const contextC = await browser.newContext();
  const contextD = await browser.newContext();
  const pageC = await contextC.newPage();
  const pageD = await contextD.newPage();

  await registerAndLogin(pageC, userC);
  await registerAndLogin(pageD, userD);

  // C создаёт личный чат с D
  await pageC.getByRole('button', { name: 'Создать чат или комнату' }).click();
  await pageC.getByRole('menuitem', { name: /Личный чат/ }).click();
  const privateDialog = pageC.getByRole('dialog', { name: 'Новый личный чат' });
  await privateDialog.getByLabel('Поиск пользователей').fill(userD.username);
  await privateDialog.getByRole('listitem').filter({ hasText: userD.username }).click();
  await expect(pageC).toHaveURL(/\/chats\/\d+$/);
  await expect(pageC.locator('.chat-header-title')).toHaveText('Даша');

  await pageC.getByLabel('Текст сообщения').fill('Привет, Даша!');
  await pageC.getByRole('button', { name: 'Отправить сообщение' }).click();
  await expect(pageC.locator('.message-text', { hasText: 'Привет, Даша!' })).toBeVisible();

  // D получает чат в сайдбаре без перезагрузки и отвечает
  const chatForD = pageD.locator('.chat-item', { hasText: 'Чарли' });
  await expect(chatForD).toBeVisible();
  await chatForD.click();
  await expect(pageD.locator('.message-text', { hasText: 'Привет, Даша!' })).toBeVisible();
  await pageD.getByLabel('Текст сообщения').fill('Привет, Чарли!');
  await pageD.getByLabel('Текст сообщения').press('Enter');
  await expect(pageC.locator('.message-text', { hasText: 'Привет, Чарли!' })).toBeVisible();

  // D (не создатель) удаляет приватный чат — исчезает у обоих
  await pageD.getByRole('button', { name: /Информация/ }).click();
  const privateInfo = pageD.getByRole('dialog', { name: 'Личный чат' });
  await expect(privateInfo).toBeVisible();
  await expect(privateInfo.getByText('В сети')).toBeVisible();
  await privateInfo.getByRole('button', { name: /Удалить чат/ }).click();
  await pageD.getByRole('dialog', { name: 'Удалить личный чат?' }).getByRole('button', { name: 'Удалить' }).click();
  await expect(pageD).toHaveURL(/\/chats$/);
  await expect(pageD.getByText('Чат удалён у обоих участников')).toBeVisible();
  await expect(pageC).toHaveURL(/\/chats$/);
  await expect(pageC.getByText('Чат был удалён')).toBeVisible();
  await expect(pageC.locator('.chat-item', { hasText: 'Даша' })).toHaveCount(0);
  await expect(pageD.locator('.chat-item', { hasText: 'Чарли' })).toHaveCount(0);

  // C создаёт комнату
  await pageC.goto('/rooms');
  await pageC.getByRole('heading', { name: 'Каталог комнат' }).waitFor();
  await pageC.getByRole('button', { name: 'Создать комнату' }).first().click();
  const roomDialog = pageC.getByRole('dialog', { name: 'Новая комната' });
  await roomDialog.locator('#room-title').fill(roomTitle);
  await roomDialog.locator('#room-description').fill('Уютная комната для теста');
  await roomDialog.getByRole('button', { name: 'Создать комнату' }).click();
  await expect(pageC).toHaveURL(/\/chats\/\d+$/);
  await expect(pageC.locator('.chat-header-title')).toHaveText(roomTitle);
  await expect(pageC.getByText('Комната создана — добро пожаловать!')).toBeVisible();

  // D находит комнату в каталоге и вступает
  await pageD.goto('/rooms');
  const roomCard = pageD.locator('.room-card', { hasText: roomTitle });
  await expect(roomCard).toBeVisible();
  await expect(roomCard.getByText('Уютная комната для теста')).toBeVisible();
  await roomCard.getByRole('button', { name: 'Вступить в комнату' }).click();
  await expect(pageD).toHaveURL(/\/chats\/\d+$/);
  await expect(pageD.locator('.chat-header-title')).toHaveText(roomTitle);
  await expect(pageD.locator('.chat-section', { hasText: 'Мои комнаты' }).locator('.chat-item', { hasText: roomTitle })).toBeVisible();

  // C открывает комнату из каталога и пишет сообщение
  await pageC.goto('/rooms');
  const ownRoomCard = pageC.locator('.room-card', { hasText: roomTitle });
  await expect(ownRoomCard.getByText('Вы состоите')).toBeVisible();
  await ownRoomCard.getByRole('button', { name: 'Открыть комнату' }).click();
  await expect(pageC.locator('.chat-header-title')).toHaveText(roomTitle);
  await pageC.getByLabel('Текст сообщения').fill('Всем привет в комнате!');
  await pageC.getByLabel('Текст сообщения').press('Enter');
  await expect(pageD.locator('.message-text', { hasText: 'Всем привет в комнате!' })).toBeVisible();

  // Владелец меняет описание комнаты
  await pageC.getByRole('button', { name: /Настройки/ }).click();
  const settingsC = pageC.getByRole('dialog', { name: 'Комната' });
  await settingsC.locator('#chat-info-description').fill('Новое описание комнаты');
  await settingsC.getByRole('button', { name: 'Сохранить изменения' }).click();
  await expect(pageC.getByText('Изменения сохранены')).toBeVisible();

  // Владелец банит D — у D блокируется отправка
  await settingsC.getByRole('tab', { name: /Участники/ }).click();
  await settingsC.getByRole('button', { name: 'Забанить Даша' }).click();
  await pageC.getByRole('dialog', { name: 'Забанить участника?' }).getByRole('button', { name: 'Забанить' }).click();
  await expect(pageC.getByText('Бан выдан: Даша')).toBeVisible();
  await expect(settingsC.getByText('Забанен', { exact: true })).toBeVisible();
  await expect(pageD.getByText('Вы забанены в этом чате — отправка сообщений недоступна.')).toBeVisible();
  await expect(pageD.getByText('Вы забанены в этом чате и не можете отправлять сообщения. Читать переписку по-прежнему можно.')).toBeVisible();
  await expect(pageD.getByLabel('Текст сообщения')).toHaveCount(0);

  // Разбан возвращает возможность писать
  await settingsC.getByRole('button', { name: 'Разбанить' }).click();
  await expect(pageC.getByText('Бан снят: Даша')).toBeVisible();
  await expect(pageD.getByLabel('Текст сообщения')).toBeVisible();
  await pageC.keyboard.press('Escape');

  // D выходит из комнаты
  await pageD.getByRole('button', { name: /Настройки/ }).click();
  const infoD = pageD.getByRole('dialog', { name: 'Комната' });
  await expect(infoD.getByText('Новое описание комнаты')).toBeVisible();
  await infoD.getByRole('button', { name: /Выйти из комнаты/ }).click();
  await pageD.getByRole('dialog', { name: 'Выйти из комнаты?' }).getByRole('button', { name: 'Выйти' }).click();
  await expect(pageD).toHaveURL(/\/chats$/);
  await expect(pageD.getByText('Вы вышли из комнаты')).toBeVisible();
  await expect(pageD.locator('.chat-item', { hasText: roomTitle })).toHaveCount(0);

  // C удаляет комнату
  await pageC.getByRole('button', { name: /Настройки/ }).click();
  const settingsC2 = pageC.getByRole('dialog', { name: 'Комната' });
  await settingsC2.getByRole('button', { name: /Удалить комнату/ }).click();
  await pageC.getByRole('dialog', { name: 'Удалить чат?' }).getByRole('button', { name: 'Удалить' }).click();
  await expect(pageC).toHaveURL(/\/chats$/);
  await expect(pageC.getByText('Чат удалён для всех участников')).toBeVisible();

  await contextC.close();
  await contextD.close();
});
