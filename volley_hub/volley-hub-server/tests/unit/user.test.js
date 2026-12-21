const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');

const userController = require('../../src/controllers/userController');
const userRepository = require('../../src/repositories/userRepository');
const telegramService = require('../../src/services/telegramService');
const { FakeUser, makeRes, stub } = require('../helpers/unit');

describe('UpdateUserTests', () => {
    test('сохраняет изменённые данные профиля', async (t) => {
        let saved = null;
        t.after(stub(userRepository, {
            findByEmail: async () => null,
            update: async (id, data) => {
                saved = { id, data };
                return new FakeUser({
                    id,
                    name: data.name,
                    email: data.email,
                    phone: data.phone,
                    gameLevel: data.gameLevel,
                    language: data.language,
                    theme: data.theme,
                    roleId: 1
                });
            }
        }));

        const res = makeRes();
        await userController.updateProfile({
            user: { id: 7 },
            body: {
                name: 'Новое имя',
                email: 'new@test.by',
                phone: '+375 29 222-33-44',
                gameLevel: 'D3',
                language: 'ru',
                theme: 'dark'
            }
        }, res);

        assert.equal(res.statusCode, 200);
        assert.equal(saved.id, 7);
        assert.equal(saved.data.gameLevel, 3);
        assert.equal(res.body.user.name, 'Новое имя');
        assert.equal(res.body.user.gameLevel, 'D3');
        assert.equal(res.body.user.password, undefined);
    });

    test('запрещает сменить email на занятый', async (t) => {
        t.after(stub(userRepository, {
            findByEmail: async () => new FakeUser({ id: 99, email: 'busy@test.by' })
        }));

        const res = makeRes();
        await userController.updateProfile({
            user: { id: 7 },
            body: { name: 'Имя', email: 'busy@test.by', gameLevel: 2 }
        }, res);

        assert.equal(res.statusCode, 400);
        assert.match(res.body.message, /уже существует/);
    });

    test('возвращает 404, если пользователь не найден', async (t) => {
        t.after(stub(userRepository, {
            findByEmail: async () => null,
            update: async () => null
        }));

        const res = makeRes();
        await userController.updateProfile({
            user: { id: 404 },
            body: { name: 'Имя', email: 'none@test.by', gameLevel: 2 }
        }, res);

        assert.equal(res.statusCode, 404);
    });
});

describe('ChangePasswordTests', () => {
    const passwordHash = bcrypt.hashSync('oldPassword', 4);

    test('отклоняет неверный текущий пароль', async (t) => {
        t.after(stub(userRepository, {
            findById: async () => new FakeUser({ id: 7, password: passwordHash })
        }));

        const res = makeRes();
        await userController.changePassword({
            user: { id: 7 },
            body: { currentPassword: 'wrong', newPassword: 'newPassword1' }
        }, res);

        assert.equal(res.statusCode, 400);
        assert.match(res.body.message, /Неверный текущий пароль/);
    });

    test('отклоняет слишком короткий новый пароль', async (t) => {
        t.after(stub(userRepository, {
            findById: async () => new FakeUser({ id: 7, password: passwordHash })
        }));

        const res = makeRes();
        await userController.changePassword({
            user: { id: 7 },
            body: { currentPassword: 'oldPassword', newPassword: 'short' }
        }, res);

        assert.equal(res.statusCode, 400);
        assert.match(res.body.message, /минимум 8 символов/);
    });

    test('меняет пароль при корректных данных', async (t) => {
        let updatedPassword = null;
        t.after(stub(userRepository, {
            findById: async () => new FakeUser({ id: 7, password: passwordHash }),
            update: async (id, data) => {
                updatedPassword = data.password;
                return new FakeUser({ id });
            }
        }));

        const res = makeRes();
        await userController.changePassword({
            user: { id: 7 },
            body: { currentPassword: 'oldPassword', newPassword: 'newPassword1' }
        }, res);

        assert.equal(res.statusCode, 200);
        assert.equal(updatedPassword, 'newPassword1');
        assert.match(res.body.message, /Пароль успешно изменен/);
    });
});

describe('DeleteUserTests', () => {
    test('удаляет учётную запись и отвязывает Telegram', async (t) => {
        let deletedId = null;
        let unlinkedId = null;
        t.after(stub(userRepository, {
            delete: async (id) => {
                deletedId = id;
                return true;
            },
            findById: async () => null
        }));
        t.after(stub(telegramService, {
            unlinkUser: async (id) => {
                unlinkedId = id;
                return 1;
            }
        }));

        const res = makeRes();
        await userController.deleteAccount({ user: { id: 8 } }, res);

        assert.equal(res.statusCode, 200);
        assert.equal(deletedId, 8);
        assert.equal(unlinkedId, 8);
    });

    test('удаляет учётную запись даже при ошибке Telegram', async (t) => {
        let deleted = false;
        t.after(stub(userRepository, {
            delete: async () => {
                deleted = true;
                return true;
            }
        }));
        t.after(stub(telegramService, {
            unlinkUser: async () => {
                throw new Error('Telegram недоступен');
            }
        }));

        const res = makeRes();
        await userController.deleteAccount({ user: { id: 9 } }, res);

        assert.equal(res.statusCode, 200);
        assert.equal(deleted, true);
    });
});

describe('GetUserTests', () => {
    test('возвращает создателя объявления по идентификатору', async (t) => {
        t.after(stub(userRepository, {
            findById: async () => new FakeUser({
                id: 12,
                name: 'Создатель',
                email: 'creator@test.by',
                phone: '+375 29 333-44-55',
                gameLevel: 4,
                roleId: 1,
                password: 'hash'
            })
        }));

        const res = makeRes();
        await userController.getById({ params: { id: '12' } }, res);

        assert.equal(res.statusCode, 200);
        assert.equal(res.body.user.id, 12);
        assert.equal(res.body.user.email, 'creator@test.by');
        assert.equal(res.body.user.gameLevel, 4);
        assert.equal(res.body.user.password, undefined);
    });

    test('возвращает 404 для отсутствующего пользователя', async (t) => {
        t.after(stub(userRepository, { findById: async () => null }));

        const res = makeRes();
        await userController.getById({ params: { id: '404' } }, res);

        assert.equal(res.statusCode, 404);
    });
});
