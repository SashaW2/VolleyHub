const { describe, test } = require('node:test');
const assert = require('node:assert/strict');

const adminController = require('../../src/controllers/adminController');
const userController = require('../../src/controllers/userController');
const userRepository = require('../../src/repositories/userRepository');
const advertRepository = require('../../src/repositories/advertRepository');
const notificationService = require('../../src/services/notificationService');
const telegramService = require('../../src/services/telegramService');
const { FakeUser, makeRes, stub } = require('../helpers/unit');

describe('AdminTests', () => {
    test('возвращает сводную статистику приложения', async (t) => {
        const now = new Date();
        t.after(stub(advertRepository, {
            findAll: async () => [
                { address: 'ул. Ленина 10, Минск', gameLevel: 3, cost: '10', createdDate: now },
                { address: 'ул. Ленина 10, Минск', gameLevel: 3, cost: '20', createdDate: now }
            ]
        }));
        t.after(stub(userRepository, {
            findAll: async () => [
                { roleId: 1, isBlocked: false },
                { roleId: 1, isBlocked: true },
                { roleId: 2, isBlocked: false }
            ]
        }));

        const res = makeRes();
        await adminController.getStatistics({}, res);

        assert.equal(res.statusCode, 200);
        assert.equal(res.body.statistics.mostPopularAddress, 'ул. Ленина 10, Минск');
        assert.equal(res.body.statistics.mostPopularLevel, 'D3');
        assert.equal(res.body.statistics.averageCost, '15.00 руб.');
        assert.equal(res.body.statistics.totalUsers, 2);
        assert.equal(res.body.statistics.blockedUsers, 1);
    });

    test('возвращает список пользователей без администраторов и паролей', async (t) => {
        t.after(stub(userRepository, {
            findAll: async () => [
                { roleId: 2, dataValues: { id: 1, email: 'admin@test.by', password: 'hash' } },
                { roleId: 1, dataValues: { id: 2, email: 'user@test.by', password: 'hash' } }
            ]
        }));

        const res = makeRes();
        await adminController.getAllUsers({}, res);

        assert.equal(res.statusCode, 200);
        assert.equal(res.body.users.length, 1);
        assert.equal(res.body.users[0].email, 'user@test.by');
        assert.equal(res.body.users[0].password, undefined);
    });

    test('выполняет поиск пользователей по email', async (t) => {
        let receivedFilters = null;
        t.after(stub(userRepository, {
            findAll: async (filters) => {
                receivedFilters = filters;
                return [new FakeUser({ id: 2, name: 'Пётр', email: 'petr@test.by', password: 'hash' })];
            }
        }));

        const res = makeRes();
        await userController.getAll({ query: { search: 'petr' } }, res);

        assert.deepEqual(receivedFilters, { search: 'petr' });
        assert.equal(res.body.users.length, 1);
        assert.equal(res.body.users[0].email, 'petr@test.by');
        assert.equal(res.body.users[0].password, undefined);
    });

    test('блокирует пользователя и скрывает его объявления', async (t) => {
        let blocked = null;
        let hidden = null;
        t.after(stub(userRepository, {
            findById: async () => ({ id: 3, roleId: 1, isBlocked: false }),
            update: async (id, data) => {
                blocked = { id, data };
                return { id, ...data };
            }
        }));
        t.after(stub(advertRepository, {
            findByUserId: async () => [],
            hideByUserId: async (id) => {
                hidden = id;
                return 1;
            }
        }));
        t.after(stub(telegramService, { unlinkUser: async () => 0 }));

        const res = makeRes();
        await adminController.blockUser({ params: { id: '3' } }, res);

        assert.equal(res.statusCode, 200);
        assert.deepEqual(blocked, { id: '3', data: { isBlocked: true } });
        assert.equal(hidden, '3');
    });

    test('запрещает блокировать администратора', async (t) => {
        t.after(stub(userRepository, {
            findById: async () => ({ id: 1, roleId: 2, isBlocked: false })
        }));

        const res = makeRes();
        await adminController.blockUser({ params: { id: '1' } }, res);

        assert.equal(res.statusCode, 403);
        assert.match(res.body.message, /Нельзя блокировать администратора/);
    });

    test('разблокирует пользователя и показывает его объявления', async (t) => {
        let unblocked = null;
        let shown = null;
        t.after(stub(userRepository, {
            findById: async () => ({ id: 3, roleId: 1, isBlocked: true }),
            update: async (id, data) => {
                unblocked = { id, data };
                return { id, ...data };
            }
        }));
        t.after(stub(advertRepository, {
            showByUserId: async (id) => {
                shown = id;
                return 1;
            }
        }));

        const res = makeRes();
        await adminController.unblockUser({ params: { id: '3' } }, res);

        assert.equal(res.statusCode, 200);
        assert.deepEqual(unblocked, { id: '3', data: { isBlocked: false } });
        assert.equal(shown, '3');
    });

    test('отправляет уведомление пользователю от администратора', async (t) => {
        let sent = null;
        t.after(stub(notificationService, {
            sendNotification: async (userId, text, type) => {
                sent = { userId, text, type };
                return { Id: 1 };
            }
        }));
        t.after(stub(userRepository, {
            findById: async () => null
        }));

        const res = makeRes();
        await adminController.sendNotification({ body: { userId: 5, text: 'Проверка' } }, res);

        assert.equal(res.statusCode, 200);
        assert.deepEqual(sent, { userId: 5, text: '[АДМИН] Проверка', type: 'admin' });
    });

    test('требует пользователя и текст уведомления', async (t) => {
        t.after(stub(notificationService, {
            sendNotification: async () => {
                throw new Error('не должен вызываться');
            }
        }));

        const res = makeRes();
        await adminController.sendNotification({ body: { userId: 5 } }, res);

        assert.equal(res.statusCode, 400);
    });
});
