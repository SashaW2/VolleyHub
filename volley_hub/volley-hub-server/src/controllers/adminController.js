const userRepository = require('../repositories/userRepository');
const advertRepository = require('../repositories/advertRepository');
const notificationRepository = require('../repositories/notificationRepository');
const notificationService = require('../services/notificationService');
const telegramService = require('../services/telegramService');
const { notifyUsersChanged } = require('../utils/userEvents');
const sseHub = require('../utils/sseHub');

const formatAdvertDate = (value) => {
    if (!value) return '';
    if (value instanceof Date) {
        return value.toISOString().split('T')[0].split('-').reverse().join('.');
    }
    const [year, month, day] = String(value).split('T')[0].split('-');
    return year && month && day ? `${day}.${month}.${year}` : String(value);
};

const formatAdvertTime = (value) => {
    if (!value) return '';
    if (value instanceof Date) {
        const hours = String(value.getUTCHours()).padStart(2, '0');
        const minutes = String(value.getUTCMinutes()).padStart(2, '0');
        return `${hours}:${minutes}`;
    }
    const match = String(value).match(/(\d{2}):(\d{2})/);
    return match ? `${match[1]}:${match[2]}` : String(value);
};

const getUserLanguage = async (userId) => {
    if (!userId) return 'ru';
    try {
        const user = await userRepository.findById(userId);
        return user && String(user.language).toLowerCase() === 'en' ? 'en' : 'ru';
    } catch (error) {
        return 'ru';
    }
};

const buildBlockedAdvertMessage = (advert, lang) => {
    const details = lang === 'en'
        ? `Address: ${advert.address}\nDate: ${formatAdvertDate(advert.date)}\nTime: ${formatAdvertTime(advert.startTime)} - ${formatAdvertTime(advert.endTime)}`
        : `Адрес: ${advert.address}\nДата: ${formatAdvertDate(advert.date)}\nВремя: ${formatAdvertTime(advert.startTime)} - ${formatAdvertTime(advert.endTime)}`;
    if (lang === 'en') {
        return `The creator of the advert you signed up for or subscribed to was blocked. The advert is hidden.\n\n${details}\n\nYou were automatically unsubscribed from this advert.`;
    }
    return `Создатель объявления, на которое вы были записаны или подписаны, был заблокирован. Объявление скрыто.\n\n${details}\n\nВы автоматически отписаны от этого объявления.`;
};

const hideBlockedUserAdverts = async (userId) => {
    const adverts = await advertRepository.findByUserId(userId);

    for (const advert of adverts) {
        const participants = await advertRepository.getParticipants(advert.id);
        const subscribers = await advertRepository.getSubscribers(advert.id);

        const recipientIds = [...new Set(
            [...participants, ...subscribers]
                .map(item => item.UserId || item.userId)
                .filter(recipientId => recipientId && String(recipientId) !== String(userId))
        )];

        for (const recipientId of recipientIds) {
            const lang = await getUserLanguage(recipientId);
            const message = buildBlockedAdvertMessage(advert, lang);
            await notificationService.sendNotification(recipientId, message, 'system');
        }

        await advertRepository.clearParticipants(advert.id);
        await advertRepository.clearSubscribers(advert.id);
    }

    await advertRepository.hideByUserId(userId);
};

class AdminController {
    async getAllUsers(req, res) {
        try {
            const users = await userRepository.findAll();

            const usersWithoutPassword = users
                .filter(user => {
                    const isAdmin = user.roleId === 2 || user.role === 'admin' || user.isAdmin === true;
                    return !isAdmin;
                })
                .map(user => {
                    const { password, ...userWithoutPassword } = user.dataValues;
                    return userWithoutPassword;
                });

            res.json({ success: true, users: usersWithoutPassword });
        } catch (error) {
            console.error('Error in getAllUsers:', error);
            res.status(500).json({ success: false, message: error.message });
        }
    }

    async getStatistics(req, res) {
        try {
            const adverts = await advertRepository.findAll();
            const allUsers = await userRepository.findAll();

            const regularUsers = allUsers.filter(user => {
                const isAdmin = user.roleId === 2 || user.role === 'admin' || user.isAdmin === true;
                return !isAdmin;
            });

            const now = new Date();
            const lastMonth = new Date(now);
            lastMonth.setMonth(lastMonth.getMonth() - 1);

            const addressCount = {};
            adverts.forEach(a => { addressCount[a.address] = (addressCount[a.address] || 0) + 1; });
            const maxAddress = Math.max(...Object.values(addressCount), 0);
            const mostPopularAddress = Object.keys(addressCount).find(key => addressCount[key] === maxAddress) || 'Нет данных';

            const levelMap = { 1: 'D1', 2: 'D2', 3: 'D3', 4: 'D4', 5: 'D4+' };
            const levelCount = {};
            adverts.forEach(a => {
                const levelName = levelMap[a.gameLevel] || a.gameLevel;
                levelCount[levelName] = (levelCount[levelName] || 0) + 1;
            });
            const maxLevel = Math.max(...Object.values(levelCount), 0);
            const mostPopularLevel = Object.keys(levelCount).find(key => levelCount[key] === maxLevel) || 'Нет данных';

            const avgCost = adverts.length > 0 ? (adverts.reduce((sum, a) => sum + parseFloat(a.cost), 0) / adverts.length).toFixed(2) : '0';
            const adsLastMonth = adverts.filter(a => new Date(a.createdDate) > lastMonth).length;
            const blockedUsers = regularUsers.filter(u => u.isBlocked === true).length;

            res.json({
                success: true,
                statistics: {
                    mostPopularAddress,
                    mostPopularLevel,
                    averageCost: `${avgCost} руб.`,
                    adsLastMonth,
                    totalUsers: regularUsers.length,
                    blockedUsers
                }
            });
        } catch (error) {
            console.error('Error in getStatistics:', error);
            res.status(500).json({ success: false, message: error.message });
        }
    }

    async blockUser(req, res) {
        try {
            const { id } = req.params;
            const user = await userRepository.findById(id);

            if (!user) {
                return res.status(404).json({ success: false, message: 'Пользователь не найден' });
            }

            const isAdmin = user.roleId === 2 || user.role === 'admin' || user.isAdmin === true;
            if (isAdmin) {
                return res.status(403).json({ success: false, message: 'Нельзя блокировать администратора' });
            }

            await userRepository.update(id, { isBlocked: true });

            try {
                const targetLang = await getUserLanguage(id);
            await telegramService.unlinkUser(
                    id,
                    targetLang === 'en'
                        ? 'Your Volley Hub account was blocked by an administrator, so this Telegram has been unlinked. Notifications will no longer be sent.'
                        : 'Аккаунт Volley Hub был заблокирован администратором, поэтому этот Telegram отвязан от него. Уведомления больше не приходят.'
                );
            } catch (telegramError) {
                console.error('Telegram unlink on user block error:', telegramError.message);
            }

            await hideBlockedUserAdverts(id);
            notifyUsersChanged('user-blocked', id);
            sseHub.send(id, 'blocked', { message: 'Ваш аккаунт был заблокирован администратором' });
            res.json({ success: true, message: 'Пользователь заблокирован' });
        } catch (error) {
            console.error('Error in blockUser:', error);
            res.status(500).json({ success: false, message: error.message });
        }
    }

    async unblockUser(req, res) {
        try {
            const { id } = req.params;
            const user = await userRepository.findById(id);

            if (!user) {
                return res.status(404).json({ success: false, message: 'Пользователь не найден' });
            }

            const isAdmin = user.roleId === 2 || user.role === 'admin' || user.isAdmin === true;
            if (isAdmin) {
                return res.status(403).json({ success: false, message: 'Нельзя разблокировать администратора' });
            }

            await userRepository.update(id, { isBlocked: false });
            await advertRepository.showByUserId(id);
            notifyUsersChanged('user-unblocked', id);
            res.json({ success: true, message: 'Пользователь разблокирован' });
        } catch (error) {
            console.error('Error in unblockUser:', error);
            res.status(500).json({ success: false, message: error.message });
        }
    }

    async sendNotification(req, res) {
        try {
            const { userId, text } = req.body;

            if (!userId || !text) {
                return res.status(400).json({ success: false, message: 'Не указан пользователь или текст уведомления' });
            }
            if (text.length > 500) {
                return res.status(400).json({ success: false, message: 'Текст уведомления не должен превышать 500 символов' });
            }

            const targetUser = await userRepository.findById(userId);
            const prefix = targetUser && String(targetUser.language).toLowerCase() === 'en' ? '[ADMIN]' : '[АДМИН]';
            await notificationService.sendNotification(userId, `${prefix} ${text}`, 'admin');

            res.json({ success: true, message: 'Уведомление отправлено' });
        } catch (error) {
            console.error('Error in sendNotification:', error);
            res.status(500).json({ success: false, message: error.message });
        }
    }
}

module.exports = new AdminController();