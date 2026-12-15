const { describe, test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');

const { installFakes, state, resetStore, seedDefaults } = require('../helpers/memoryStore');

installFakes();
const app = require('../../src/app');

let server;
let baseUrl;

const futureDate = (days = 7) => new Date(Date.now() + days * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);

const tokenFor = (userId) => {
    const user = state.users.find(item => Number(item.id) === Number(userId));
    return jwt.sign(
        { id: user.id, email: user.email, roleId: user.roleId, isBlocked: false },
        process.env.JWT_SECRET,
        { expiresIn: '1h' }
    );
};

const request = async (method, path, { token, body } = {}) => {
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    if (body !== undefined) headers['Content-Type'] = 'application/json';

    const response = await fetch(`${baseUrl}${path}`, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined
    });

    const text = await response.text();
    return {
        status: response.status,
        body: text ? JSON.parse(text) : null
    };
};

before(async () => {
    await new Promise((resolve) => {
        server = app.listen(0, '127.0.0.1', resolve);
    });
    baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
    if (server) {
        await new Promise(resolve => server.close(resolve));
    }
});

beforeEach(() => {
    resetStore();
    seedDefaults();
});

describe('RegisterUserTests', () => {
    test('регистрирует нового пользователя через API', async () => {
        const response = await request('POST', '/api/auth/register', {
            body: {
                name: 'Новый игрок',
                email: 'new@test.by',
                phone: '+375 29 555-66-77',
                gameLevel: 'D3',
                password: 'password123'
            }
        });

        assert.equal(response.status, 201);
        assert.equal(response.body.success, true);
        assert.equal(response.body.user.email, 'new@test.by');
        assert.equal(response.body.user.gameLevel, 3);
        assert.equal(typeof response.body.token, 'string');

        const login = await request('POST', '/api/auth/login', {
            body: { email: 'new@test.by', password: 'password123' }
        });
        assert.equal(login.status, 200);
        assert.equal(login.body.user.email, 'new@test.by');
    });

    test('не регистрирует пользователя с существующим email', async () => {
        const response = await request('POST', '/api/auth/register', {
            body: {
                name: 'Дубликат',
                email: 'user@test.by',
                password: 'password123'
            }
        });

        assert.equal(response.status, 400);
        assert.match(response.body.message, /уже существует/);
    });
});

describe('LoginUserTests', () => {
    test('выполняет вход с корректными данными', async () => {
        const response = await request('POST', '/api/auth/login', {
            body: { email: 'user@test.by', password: 'password123' }
        });

        assert.equal(response.status, 200);
        assert.equal(response.body.user.name, 'Иван');
        assert.equal(response.body.user.hidden, undefined);
        assert.equal(typeof response.body.token, 'string');
    });

    test('отклоняет неверный пароль', async () => {
        const response = await request('POST', '/api/auth/login', {
            body: { email: 'user@test.by', password: 'wrong-password' }
        });

        assert.equal(response.status, 401);
        assert.match(response.body.message, /Неверный пароль/);
    });

    test('отклоняет вход заблокированного пользователя', async () => {
        state.users[1].isBlocked = true;
        state.users[1].dataValues.isBlocked = true;

        const response = await request('POST', '/api/auth/login', {
            body: { email: 'user@test.by', password: 'password123' }
        });

        assert.equal(response.status, 401);
        assert.match(response.body.message, /заблокированы/);
    });

    test('возвращает данные текущей учётной записи', async () => {
        const response = await request('GET', '/api/auth/me', { token: tokenFor(2) });

        assert.equal(response.status, 200);
        assert.equal(response.body.user.email, 'user@test.by');
        assert.equal(response.body.user.password, undefined);
        assert.equal(response.body.user.isAdmin, false);
    });
});

describe('UserProfileTests', () => {
    test('изменяет личные данные пользователя', async () => {
        const response = await request('PUT', '/api/users/profile', {
            token: tokenFor(2),
            body: {
                name: 'Иван Обновлённый',
                email: 'user@test.by',
                phone: '+375 29 123-45-67',
                gameLevel: 'D4',
                language: 'ru',
                theme: 'dark'
            }
        });

        assert.equal(response.status, 200);
        assert.equal(response.body.user.name, 'Иван Обновлённый');
        assert.equal(response.body.user.gameLevel, 'D4');
        assert.equal(state.users[1].name, 'Иван Обновлённый');
    });

    test('запрещает использовать email другого пользователя', async () => {
        const response = await request('PUT', '/api/users/profile', {
            token: tokenFor(2),
            body: {
                name: 'Иван',
                email: 'other@test.by',
                gameLevel: 'D2'
            }
        });

        assert.equal(response.status, 400);
        assert.match(response.body.message, /уже существует/);
    });
});

describe('ChangePasswordTests', () => {
    test('отклоняет неверный текущий пароль', async () => {
        const response = await request('PUT', '/api/users/change-password', {
            token: tokenFor(2),
            body: { currentPassword: 'wrong', newPassword: 'newPassword1' }
        });

        assert.equal(response.status, 400);
        assert.match(response.body.message, /Неверный текущий пароль/);
    });

    test('меняет пароль и разрешает вход с новым паролем', async () => {
        const response = await request('PUT', '/api/users/change-password', {
            token: tokenFor(2),
            body: { currentPassword: 'password123', newPassword: 'newPassword1' }
        });
        assert.equal(response.status, 200);

        const login = await request('POST', '/api/auth/login', {
            body: { email: 'user@test.by', password: 'newPassword1' }
        });
        assert.equal(login.status, 200);

        const oldLogin = await request('POST', '/api/auth/login', {
            body: { email: 'user@test.by', password: 'password123' }
        });
        assert.equal(oldLogin.status, 401);
    });
});

describe('DeleteAccountTests', () => {
    test('удаляет учётную запись текущего пользователя', async () => {
        const response = await request('DELETE', '/api/users/account', { token: tokenFor(2) });
        assert.equal(response.status, 200);
        assert.equal(state.users.some(user => Number(user.id) === 2), false);

        const login = await request('POST', '/api/auth/login', {
            body: { email: 'user@test.by', password: 'password123' }
        });
        assert.equal(login.status, 401);
    });
});

describe('AdvertListTests', () => {
    test('возвращает список актуальных объявлений', async () => {
        const response = await request('GET', '/api/adverts');

        assert.equal(response.status, 200);
        assert.equal(response.body.adverts.length, 1);
        assert.equal(response.body.adverts[0].address, 'улица Ленина 10, Минск');
        assert.equal(response.body.adverts[0].participantsCount, 0);
    });

    test('находит объявления по адресу', async () => {
        const found = await request('GET', '/api/adverts?address=Ленина');
        assert.equal(found.status, 200);
        assert.equal(found.body.adverts.length, 1);

        const empty = await request('GET', '/api/adverts?address=Несуществующая');
        assert.equal(empty.body.adverts.length, 0);
    });

    test('фильтрует объявления по уровню игры и стоимости', async () => {
        const matched = await request('GET', '/api/adverts?gameLevel=3&minPrice=5&maxPrice=20');
        assert.equal(matched.status, 200);
        assert.equal(matched.body.adverts.length, 1);

        const missed = await request('GET', '/api/adverts?gameLevel=4');
        assert.equal(missed.body.adverts.length, 0);
    });
});

describe('AdvertDetailsTests', () => {
    test('возвращает подробную информацию об объявлении', async () => {
        const response = await request('GET', '/api/adverts/1');

        assert.equal(response.status, 200);
        assert.equal(response.body.advert.address, 'улица Ленина 10, Минск');
        assert.equal(response.body.advert.gameLevel, 3);
        assert.equal(response.body.advert.cost, '10.00');
        assert.equal(response.body.advert.peopleCount, 6);
    });

    test('возвращает 404 для отсутствующего объявления', async () => {
        const response = await request('GET', '/api/adverts/999');
        assert.equal(response.status, 404);
        assert.equal(response.body.success, false);
    });
});

describe('AdvertMapTests', () => {
    test('возвращает координаты площадки для карты', async () => {
        const response = await request('POST', '/api/location/geocode', {
            body: { address: 'улица Ленина 10, Минск' }
        });

        assert.equal(response.status, 200);
        assert.deepEqual(response.body.coords, { lat: 53.902, lon: 27.561 });
    });

    test('отклоняет пустой адрес', async () => {
        const response = await request('POST', '/api/location/validate', {
            body: { address: '' }
        });

        assert.equal(response.status, 400);
        assert.equal(response.body.success, false);
    });
});

describe('CreateAdvertTests', () => {
    test('создаёт объявление через API', async () => {
        const response = await request('POST', '/api/adverts', {
            token: tokenFor(2),
            body: {
                address: 'улица Ванеева 5',
                date: futureDate(),
                startTime: '18:00',
                endTime: '20:00',
                gameLevel: 'D3',
                cost: 15,
                peopleCount: 8,
                description: 'Новая игра'
            }
        });

        assert.equal(response.status, 201);
        assert.equal(response.body.advert.address, 'улица Ванеева 5, Минск');
        assert.equal(response.body.advert.userId, 2);
        assert.equal(state.adverts.length, 2);
    });

    test('запрещает пересечение с существующим объявлением', async () => {
        const advert = state.adverts[0];
        const response = await request('POST', '/api/adverts', {
            token: tokenFor(2),
            body: {
                address: advert.address,
                date: advert.date,
                startTime: '18:00',
                endTime: '20:00',
                gameLevel: 'D3',
                cost: 15,
                peopleCount: 8
            }
        });

        assert.equal(response.status, 400);
        assert.match(response.body.message, /OVERLAPPING_ADVERT/);
    });

    test('отклоняет некорректные данные объявления', async () => {
        const response = await request('POST', '/api/adverts', {
            token: tokenFor(2),
            body: {
                address: 'улица Ванеева 5',
                date: futureDate(),
                startTime: '18:00',
                endTime: '18:30',
                gameLevel: 'D3',
                cost: 150,
                peopleCount: 1
            }
        });

        assert.equal(response.status, 400);
        assert.ok(Array.isArray(response.body.errors));
    });
});

describe('UpdateAdvertTests', () => {
    test('изменяет объявление его создателем', async () => {
        const advert = state.adverts[0];
        const response = await request('PUT', '/api/adverts/1', {
            token: tokenFor(3),
            body: {
                address: advert.address,
                date: advert.date,
                startTime: '18:00',
                endTime: '20:00',
                gameLevel: 'D3',
                cost: 20,
                peopleCount: 6,
                description: 'Обновлённая игра'
            }
        });

        assert.equal(response.status, 200);
        assert.equal(response.body.advert.cost, 20);
        assert.equal(state.adverts[0].cost, 20);
    });

    test('запрещает редактирование чужого объявления', async () => {
        const advert = state.adverts[0];
        const response = await request('PUT', '/api/adverts/1', {
            token: tokenFor(2),
            body: {
                address: advert.address,
                date: advert.date,
                startTime: '18:00',
                endTime: '20:00',
                gameLevel: 'D3',
                cost: 20,
                peopleCount: 6
            }
        });

        assert.equal(response.status, 400);
        assert.match(response.body.message, /Нет прав/);
    });
});

describe('DeleteAdvertTests', () => {
    test('удаляет объявление его создателем', async () => {
        const response = await request('DELETE', '/api/adverts/1', { token: tokenFor(3) });
        assert.equal(response.status, 200);

        const missing = await request('GET', '/api/adverts/1');
        assert.equal(missing.status, 404);
    });

    test('запрещает удаление чужого объявления', async () => {
        const response = await request('DELETE', '/api/adverts/1', { token: tokenFor(2) });
        assert.equal(response.status, 400);
        assert.match(response.body.message, /Нет прав/);
    });
});

describe('UserAdvertsTests', () => {
    test('возвращает объявления текущего пользователя', async () => {
        const response = await request('GET', '/api/adverts/my', { token: tokenFor(3) });

        assert.equal(response.status, 200);
        assert.equal(response.body.adverts.length, 1);
        assert.equal(response.body.adverts[0].id, 1);
    });

    test('возвращает объявления, на которые записан пользователь', async () => {
        state.participants.push({ id: 1, advertId: 1, userId: 2, joinedAt: new Date() });

        const response = await request('GET', '/api/adverts/participating', { token: tokenFor(2) });

        assert.equal(response.status, 200);
        assert.equal(response.body.adverts.length, 1);
        assert.equal(response.body.adverts[0].id, 1);
    });
});

describe('ParticipationTests', () => {
    test('записывает пользователя на игру и отписывает от неё', async () => {
        const join = await request('POST', '/api/adverts/1/subscribe', { token: tokenFor(2) });
        assert.equal(join.status, 200);
        assert.equal(state.participants.length, 1);

        const leave = await request('POST', '/api/adverts/1/unsubscribe', { token: tokenFor(2) });
        assert.equal(leave.status, 200);
        assert.equal(state.participants.length, 0);
    });

    test('не записывает пользователя при отсутствии свободных мест', async () => {
        state.adverts[0].peopleCount = 1;
        state.participants.push({ id: 1, advertId: 1, userId: 3, joinedAt: new Date() });

        const response = await request('POST', '/api/adverts/1/subscribe', { token: tokenFor(2) });
        assert.equal(response.status, 400);
        assert.match(response.body.message, /Нет свободных мест/);
    });

    test('подписывает и отписывает от листа ожидания', async () => {
        state.adverts[0].peopleCount = 1;
        state.participants.push({ id: 1, advertId: 1, userId: 3, joinedAt: new Date() });

        const subscribe = await request('POST', '/api/adverts/1/subscribe-waiting', { token: tokenFor(2) });
        assert.equal(subscribe.status, 200);
        assert.equal(state.subscribers.length, 1);

        const unsubscribe = await request('POST', '/api/adverts/1/unsubscribe-waiting', { token: tokenFor(2) });
        assert.equal(unsubscribe.status, 200);
        assert.equal(state.subscribers.length, 0);
    });
});

describe('ParticipantsTests', () => {
    test('возвращает участников создателю объявления', async () => {
        state.participants.push({ id: 1, advertId: 1, userId: 2, joinedAt: new Date() });

        const response = await request('GET', '/api/adverts/1/participants', { token: tokenFor(3) });

        assert.equal(response.status, 200);
        assert.equal(response.body.participants.length, 1);
        assert.equal(response.body.participants[0].name, 'Иван');
    });

    test('запрещает просмотр участников другому пользователю', async () => {
        const response = await request('GET', '/api/adverts/1/participants', { token: tokenFor(2) });
        assert.equal(response.status, 403);
    });
});

describe('NotificationTests', () => {
    test('возвращает список уведомлений пользователя', async () => {
        const response = await request('GET', '/api/notifications', { token: tokenFor(2) });

        assert.equal(response.status, 200);
        assert.equal(response.body.notifications.length, 3);
        assert.equal(response.body.notifications[0].IsRead, false);
    });

    test('помечает одно уведомление как прочитанное', async () => {
        const response = await request('PUT', '/api/notifications/1/read', { token: tokenFor(2) });
        assert.equal(response.status, 200);
        assert.equal(state.notifications.find(item => item.Id === 1).IsRead, true);
    });

    test('помечает все уведомления как прочитанные', async () => {
        const response = await request('PUT', '/api/notifications/read-all', { token: tokenFor(2) });
        assert.equal(response.status, 200);
        assert.equal(state.notifications.every(item => item.UserId !== 2 || item.IsRead), true);
    });

    test('удаляет одно уведомление', async () => {
        const response = await request('DELETE', '/api/notifications/1', { token: tokenFor(2) });
        assert.equal(response.status, 200);
        assert.equal(state.notifications.some(item => item.Id === 1), false);
    });

    test('удаляет все уведомления пользователя', async () => {
        const response = await request('DELETE', '/api/notifications', { token: tokenFor(2) });
        assert.equal(response.status, 200);
        assert.equal(state.notifications.filter(item => item.UserId === 2).length, 0);
    });
});

describe('TelegramTests', () => {
    test('формирует ссылку для привязки Telegram', async () => {
        const response = await request('POST', '/api/telegram/link', { token: tokenFor(2) });

        assert.equal(response.status, 200);
        assert.match(response.body.url, /^https:\/\/t\.me\//);

        const status = await request('GET', '/api/telegram/status', { token: tokenFor(2) });
        assert.equal(status.body.linked, true);
    });

    test('приостанавливает и включает уведомления Telegram', async () => {
        await request('POST', '/api/telegram/link', { token: tokenFor(2) });

        const paused = await request('PATCH', '/api/telegram/notifications', {
            token: tokenFor(2),
            body: { enabled: false }
        });
        assert.equal(paused.status, 200);
        assert.equal(paused.body.enabled, false);

        const status = await request('GET', '/api/telegram/status', { token: tokenFor(2) });
        assert.equal(status.body.paused, true);

        const resumed = await request('PATCH', '/api/telegram/notifications', {
            token: tokenFor(2),
            body: { enabled: true }
        });
        assert.equal(resumed.status, 200);
        assert.equal(resumed.body.enabled, true);
    });

    test('отвязывает Telegram от учётной записи', async () => {
        await request('POST', '/api/telegram/link', { token: tokenFor(2) });

        const response = await request('DELETE', '/api/telegram/link', { token: tokenFor(2) });
        assert.equal(response.status, 200);

        const status = await request('GET', '/api/telegram/status', { token: tokenFor(2) });
        assert.equal(status.body.linked, false);
    });
});

describe('AdminTests', () => {
    test('возвращает статистику приложения', async () => {
        const response = await request('GET', '/api/admin/statistics', { token: tokenFor(1) });

        assert.equal(response.status, 200);
        assert.equal(response.body.statistics.totalUsers, 2);
        assert.equal(response.body.statistics.blockedUsers, 0);
        assert.equal(response.body.statistics.mostPopularAddress, 'улица Ленина 10, Минск');
    });

    test('возвращает список пользователей', async () => {
        const response = await request('GET', '/api/admin/users', { token: tokenFor(1) });

        assert.equal(response.status, 200);
        assert.equal(response.body.users.length, 2);
        assert.equal(response.body.users.some(user => user.email === 'admin@test.by'), false);
        assert.equal(response.body.users[0].password, undefined);
    });

    test('выполняет поиск пользователей по email', async () => {
        const response = await request('GET', '/api/users?search=other', { token: tokenFor(1) });

        assert.equal(response.status, 200);
        assert.equal(response.body.users.length, 1);
        assert.equal(response.body.users[0].email, 'other@test.by');
    });

    test('блокирует и разблокирует пользователя', async () => {
        const block = await request('POST', '/api/admin/users/2/block', { token: tokenFor(1) });
        assert.equal(block.status, 200);
        assert.equal(state.users[1].isBlocked, true);

        const blockedLogin = await request('POST', '/api/auth/login', {
            body: { email: 'user@test.by', password: 'password123' }
        });
        assert.equal(blockedLogin.status, 401);

        const unblock = await request('POST', '/api/admin/users/2/unblock', { token: tokenFor(1) });
        assert.equal(unblock.status, 200);
        assert.equal(state.users[1].isBlocked, false);

        const login = await request('POST', '/api/auth/login', {
            body: { email: 'user@test.by', password: 'password123' }
        });
        assert.equal(login.status, 200);
    });

    test('отправляет уведомление пользователю', async () => {
        const response = await request('POST', '/api/admin/notifications/send', {
            token: tokenFor(1),
            body: { userId: 2, text: 'Привет от администратора' }
        });

        assert.equal(response.status, 200);
        const notification = state.notifications.find(item =>
            item.UserId === 2 && item.Text.includes('Привет от администратора'));
        assert.ok(notification);
        assert.equal(notification.NotificationType, 'admin');
    });

    test('возвращает создателя объявления', async () => {
        const response = await request('GET', '/api/users/3', { token: tokenFor(1) });

        assert.equal(response.status, 200);
        assert.equal(response.body.user.id, 3);
        assert.equal(response.body.user.email, 'other@test.by');
        assert.equal(response.body.user.phone, '+375 29 222-33-44');
    });
});
