const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');

const authService = require('../../src/services/authService');
const authController = require('../../src/controllers/authController');
const userRepository = require('../../src/repositories/userRepository');
const { FakeUser, makeRes, stub } = require('../helpers/unit');

describe('RegisterUserTests', () => {
    test('регистрирует пользователя и возвращает токен', async (t) => {
        let createdData = null;
        t.after(stub(userRepository, {
            findByEmail: async () => null,
            create: async (data) => {
                createdData = data;
                return new FakeUser({ id: 11, ...data, password: 'hashed' });
            }
        }));

        const result = await authService.register({
            name: 'Иван',
            email: 'ivan@test.by',
            password: 'password123',
            gameLevel: 2
        });

        assert.equal(result.user.email, 'ivan@test.by');
        assert.equal(result.user.password, undefined);
        assert.equal(createdData.roleId, 1);
        assert.equal(typeof result.token, 'string');
        assert.ok(result.token.length > 20);
    });

    test('запрещает регистрацию с занятым email', async (t) => {
        t.after(stub(userRepository, {
            findByEmail: async () => new FakeUser({ id: 1, email: 'ivan@test.by' }),
            create: async () => {
                throw new Error('create не должен вызываться');
            }
        }));

        await assert.rejects(
            () => authService.register({ name: 'Иван', email: 'ivan@test.by', password: 'password123' }),
            /Пользователь с таким email уже существует/
        );
    });
});

describe('LoginUserTests', () => {
    const passwordHash = bcrypt.hashSync('password123', 4);

    test('выполняет вход и возвращает данные пользователя', async (t) => {
        t.after(stub(userRepository, {
            findByEmail: async () => new FakeUser({
                id: 5,
                name: 'Пётр',
                email: 'petr@test.by',
                phone: '+375 29 111-22-33',
                gameLevel: 3,
                roleId: 1,
                isBlocked: false,
                password: passwordHash
            })
        }));

        const result = await authService.login('petr@test.by', 'password123');
        assert.equal(result.user.id, 5);
        assert.equal(result.user.email, 'petr@test.by');
        assert.equal(result.user.password, undefined);
        assert.equal(typeof result.token, 'string');
    });

    test('отклоняет неверный пароль', async (t) => {
        t.after(stub(userRepository, {
            findByEmail: async () => new FakeUser({ id: 5, password: passwordHash, isBlocked: false })
        }));

        await assert.rejects(() => authService.login('petr@test.by', 'wrong'), /Неверный пароль/);
    });

    test('отклоняет вход заблокированного пользователя', async (t) => {
        t.after(stub(userRepository, {
            findByEmail: async () => new FakeUser({ id: 5, password: passwordHash, isBlocked: true })
        }));

        await assert.rejects(() => authService.login('petr@test.by', 'password123'), /заблокированы/);
    });

    test('возвращает учётную запись текущего пользователя', async (t) => {
        t.after(stub(userRepository, {
            findById: async () => new FakeUser({
                id: 5,
                name: 'Пётр',
                email: 'petr@test.by',
                phone: '+375 29 111-22-33',
                gameLevel: 3,
                roleId: 1,
                password: passwordHash
            })
        }));

        const res = makeRes();
        await authController.me({ user: { id: 5 } }, res);

        assert.equal(res.statusCode, 200);
        assert.equal(res.body.success, true);
        assert.equal(res.body.user.email, 'petr@test.by');
        assert.equal(res.body.user.password, undefined);
        assert.equal(res.body.user.isAdmin, false);
    });
});
