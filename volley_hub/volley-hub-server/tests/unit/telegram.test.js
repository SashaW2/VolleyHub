const { describe, test } = require('node:test');
const assert = require('node:assert/strict');

const telegramService = require('../../src/services/telegramService');
const TelegramLink = require('../../src/models/TelegramLink');
const { stub } = require('../helpers/unit');

describe('TelegramTests', () => {
    test('формирует ссылку для привязки Telegram', async (t) => {
        const originalToken = telegramService.token;
        const originalUsername = telegramService.botUsername;
        telegramService.token = 'test-token';
        telegramService.botUsername = 'volleyhub_test_bot';
        t.after(() => {
            telegramService.token = originalToken;
            telegramService.botUsername = originalUsername;
            telegramService.pendingLinks.clear();
        });

        const url = await telegramService.createLinkUrl(3);
        assert.match(url, /^https:\/\/t\.me\/volleyhub_test_bot\?start=/);

        const token = url.split('start=')[1];
        assert.equal(telegramService.consumePendingToken(token), 3);
        assert.equal(telegramService.consumePendingToken(token), null);
    });

    test('приостанавливает доставку уведомлений в Telegram', async (t) => {
        const link = {
            userId: 3,
            chatId: '123',
            username: 'player',
            notificationsEnabled: true,
            async update(data) {
                Object.assign(this, data);
                return this;
            }
        };
        t.after(stub(TelegramLink, { findOne: async () => link }));
        t.after(stub(telegramService, { sendToChat: async () => true }));

        const updated = await telegramService.setNotificationsEnabled(3, false);
        assert.equal(updated.notificationsEnabled, false);
    });

    test('включает доставку уведомлений в Telegram', async (t) => {
        const link = {
            userId: 3,
            chatId: '123',
            username: 'player',
            notificationsEnabled: false,
            async update(data) {
                Object.assign(this, data);
                return this;
            }
        };
        t.after(stub(TelegramLink, { findOne: async () => link }));
        t.after(stub(telegramService, { sendToChat: async () => true }));

        const updated = await telegramService.setNotificationsEnabled(3, true);
        assert.equal(updated.notificationsEnabled, true);
    });

    test('возвращает null, если Telegram не привязан', async (t) => {
        t.after(stub(TelegramLink, { findOne: async () => null }));

        const result = await telegramService.setNotificationsEnabled(3, true);
        assert.equal(result, null);
    });

    test('отвязывает Telegram от учётной записи', async (t) => {
        let destroyed = null;
        t.after(stub(TelegramLink, {
            findOne: async () => ({ userId: 3, chatId: '123' }),
            destroy: async (options) => {
                destroyed = options;
                return 1;
            }
        }));
        t.after(stub(telegramService, { sendToChat: async () => true }));

        const removed = await telegramService.unlinkUser(3);
        assert.equal(removed, 1);
        assert.deepEqual(destroyed, { where: { userId: 3 } });
    });
});
