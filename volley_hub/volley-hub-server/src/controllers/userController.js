const userRepository = require('../repositories/userRepository');
const authService = require('../services/authService');
const telegramService = require('../services/telegramService');
const { notifyUsersChanged } = require('../utils/userEvents');
const bcrypt = require('bcryptjs');

class UserController {
    async getAll(req, res) {
        try {
            const users = await userRepository.findAll(req.query);
            const usersWithoutPassword = users.map(user => {
                const { password, ...rest } = user.toJSON();
                return rest;
            });
            res.json({ success: true, users: usersWithoutPassword });
        } catch (error) {
            res.status(500).json({ success: false, message: error.message });
        }
    }

    async getById(req, res) {
        try {
            const user = await userRepository.findById(req.params.id);
            if (!user) {
                return res.status(404).json({ success: false, message: 'Пользователь не найден' });
            }
            const { password, ...userWithoutPassword } = user.toJSON();
            res.json({ success: true, user: userWithoutPassword });
        } catch (error) {
            res.status(500).json({ success: false, message: error.message });
        }
    }

    async updateProfile(req, res) {
        try {
            const { name, email, phone, gameLevel, language, theme } = req.body;

            if (email) {
                const existingUser = await userRepository.findByEmail(email);
                if (existingUser && existingUser.id !== req.user.id) {
                    return res.status(400).json({
                        success: false,
                        message: 'Пользователь с таким email уже существует'
                    });
                }
            }

            const updateData = {};
            if (name !== undefined) updateData.name = name;
            if (email !== undefined) updateData.email = email;
            if (phone !== undefined) updateData.phone = phone || null;
            if (gameLevel !== undefined) {
                let levelValue = gameLevel;
                const levelMap = {
                    'D1': 1, 'D2': 2, 'D3': 3, 'D4': 4, 'D4Plus': 5
                };
                if (typeof gameLevel === 'string' && levelMap[gameLevel]) {
                    levelValue = levelMap[gameLevel];
                }
                updateData.gameLevel = levelValue;
            }
            if (language !== undefined) updateData.language = language || 'ru';
            if (theme !== undefined) updateData.theme = theme || 'light';

            const updatedUser = await userRepository.update(req.user.id, updateData);

            if (!updatedUser) {
                return res.status(404).json({ success: false, message: 'Пользователь не найден' });
            }

            const { password, ...userWithoutPassword } = updatedUser.toJSON();

            const reverseLevelMap = { 1: 'D1', 2: 'D2', 3: 'D3', 4: 'D4', 5: 'D4Plus' };
            userWithoutPassword.gameLevel = reverseLevelMap[userWithoutPassword.gameLevel] || 'D2';

            notifyUsersChanged('user-updated', req.user.id);

            res.json({ success: true, user: userWithoutPassword });
        } catch (error) {
            res.status(400).json({ success: false, message: error.message });
        }
    }

    async changePassword(req, res) {
        try {
            const { currentPassword, newPassword } = req.body;
            const user = await userRepository.findById(req.user.id);

            const isValid = await user.comparePassword(currentPassword);
            if (!isValid) {
                return res.status(400).json({ success: false, message: 'Неверный текущий пароль' });
            }

            if (newPassword.length < 8) {
                return res.status(400).json({ success: false, message: 'Пароль должен содержать минимум 8 символов' });
            }
            if (newPassword.length > 100) {
                return res.status(400).json({ success: false, message: 'Пароль не должен превышать 100 символов' });
            }

            await userRepository.update(req.user.id, { password: newPassword });
            res.json({ success: true, message: 'Пароль успешно изменен' });
        } catch (error) {
            res.status(400).json({ success: false, message: error.message });
        }
    }

    async deleteAccount(req, res) {
        try {
            let userLang;
            try {
                userLang = (await userRepository.findById(req.user.id))?.language;
            } catch (lookupError) {
                userLang = undefined;
            }
            const isEn = String(userLang).toLowerCase() === 'en';

            try {
                await telegramService.unlinkUser(
                    req.user.id,
                    isEn
                        ? 'Your Volley Hub account was deleted, so this Telegram has been unlinked. Notifications will no longer be sent.'
                        : 'Аккаунт Volley Hub был удалён, поэтому этот Telegram отвязан от него. Уведомления больше не приходят.'
                );
            } catch (telegramError) {
                console.error('Telegram unlink on account delete error:', telegramError.message);
            }

            await userRepository.delete(req.user.id);
            notifyUsersChanged('user-deleted', req.user.id);
            res.json({ success: true, message: 'Аккаунт удален' });
        } catch (error) {
            res.status(500).json({ success: false, message: error.message });
        }
    }

}

module.exports = new UserController();