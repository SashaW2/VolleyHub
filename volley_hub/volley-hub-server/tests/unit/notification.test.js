const { describe, test } = require('node:test');
const assert = require('node:assert/strict');

const notificationService = require('../../src/services/notificationService');
const notificationRepository = require('../../src/repositories/notificationRepository');
const telegramService = require('../../src/services/telegramService');
const { stub } = require('../helpers/unit');

describe('NotificationTests', () => {
    test('возвращает уведомления текущего пользователя', async (t) => {
        t.after(stub(notificationRepository, {
            findByUserId: async () => [
                { Id: 1, UserId: 4, Text: 'Первое', IsRead: false },
                { Id: 2, UserId: 4, Text: 'Второе', IsRead: true }
            ]
        }));

        const result = await notificationService.getUserNotifications(4);
        assert.equal(result.length, 2);
        assert.equal(result[0].Text, 'Первое');
    });

    test('помечает одно уведомление как прочитанное', async (t) => {
        let readId = null;
        t.after(stub(notificationRepository, {
            findById: async () => ({ Id: 4, UserId: 4 }),
            markAsRead: async (id) => {
                readId = id;
                return true;
            }
        }));

        await notificationService.markAsRead(4, 4);
        assert.equal(readId, 4);
    });

    test('запрещает менять чужое уведомление', async (t) => {
        t.after(stub(notificationRepository, {
            findById: async () => ({ Id: 4, UserId: 7 })
        }));

        await assert.rejects(() => notificationService.markAsRead(4, 4), /Нет прав/);
    });

    test('помечает все уведомления как прочитанные', async (t) => {
        let userId = null;
        t.after(stub(notificationRepository, {
            markAllAsRead: async (id) => {
                userId = id;
                return true;
            }
        }));

        await notificationService.markAllAsRead(4);
        assert.equal(userId, 4);
    });

    test('удаляет одно уведомление пользователя', async (t) => {
        let deletedId = null;
        t.after(stub(notificationRepository, {
            findById: async () => ({ Id: 4, UserId: 6 }),
            delete: async (id) => {
                deletedId = id;
                return true;
            }
        }));

        await notificationService.deleteNotification(4, 6);
        assert.equal(deletedId, 4);
    });

    test('удаляет все уведомления пользователя', async (t) => {
        let userId = null;
        t.after(stub(notificationRepository, {
            deleteAllByUser: async (id) => {
                userId = id;
                return true;
            }
        }));

        await notificationService.deleteAllNotifications(6);
        assert.equal(userId, 6);
    });

    test('возвращает количество непрочитанных уведомлений', async (t) => {
        t.after(stub(notificationRepository, { countUnread: async () => 3 }));

        const count = await notificationService.getUnreadCount(6);
        assert.equal(count, 3);
    });

    test('создаёт уведомление и отправляет его в Telegram', async (t) => {
        let sentTo = null;
        t.after(stub(notificationRepository, {
            create: async (data) => ({ Id: 10, ...data, UserId: data.userId })
        }));
        t.after(stub(telegramService, {
            sendToUser: async (userId) => {
                sentTo = userId;
                return true;
            }
        }));

        const notification = await notificationService.sendNotification(6, 'Текст', 'admin');
        assert.equal(notification.Id, 10);
        assert.equal(sentTo, 6);
    });
});
