const path = require('path');
const bcrypt = require('bcryptjs');

const state = {
    users: [],
    adverts: [],
    participants: [],
    subscribers: [],
    notifications: [],
    telegramLinks: []
};

class MemUser {
    constructor(data) {
        Object.assign(this, data);
        this.dataValues = { ...data };
    }

    toJSON() {
        const { password, ...rest } = this.dataValues;
        return { ...rest };
    }

    comparePassword(password) {
        return bcrypt.compare(password, this.password);
    }

    isAdmin() {
        return this.roleId === 2;
    }

    async update(data) {
        const next = { ...data };
        if (next.password) {
            next.password = bcrypt.hashSync(next.password, 4);
        }
        Object.assign(this, next);
        Object.assign(this.dataValues, next);
        return this;
    }
}

class MemAdvert {
    constructor(data) {
        Object.assign(this, data);
        this.dataValues = { ...data };
    }

    toJSON() {
        return { ...this.dataValues };
    }
}

const nextId = (items) => items.reduce((max, item) => {
    const id = Number(item.id ?? item.Id ?? 0);
    return id > max ? id : max;
}, 0) + 1;

const timeValue = (value) => String(value || '').slice(0, 5);

const userRepository = {
    async create(data) {
        if (state.users.some(user => user.email === data.email)) {
            throw new Error('Пользователь с таким email уже существует');
        }
        const user = new MemUser({
            id: nextId(state.users),
            language: 'ru',
            theme: 'light',
            isBlocked: false,
            roleId: 1,
            ...data
        });
        if (data.password) {
            user.password = bcrypt.hashSync(data.password, 4);
        }
        state.users.push(user);
        return user;
    },

    async findById(id) {
        return state.users.find(user => Number(user.id) === Number(id)) || null;
    },

    async findByEmail(email) {
        return state.users.find(user => String(user.email).toLowerCase() === String(email).toLowerCase()) || null;
    },

    async findAll(filters = {}) {
        let users = [...state.users];

        if (filters.gameLevel !== undefined) {
            const levelMap = { D1: 1, D2: 2, D3: 3, D4: 4, D4Plus: 5 };
            const level = levelMap[filters.gameLevel] || Number(filters.gameLevel);
            users = users.filter(user => Number(user.gameLevel) === level);
        }
        if (filters.isBlocked !== undefined) {
            users = users.filter(user => Boolean(user.isBlocked) === Boolean(filters.isBlocked));
        }
        if (filters.search) {
            const query = String(filters.search).toLowerCase();
            users = users.filter(user => [user.name, user.email, user.phone]
                .filter(Boolean)
                .some(value => String(value).toLowerCase().includes(query)));
        }
        return users;
    },

    async update(id, data) {
        const user = await this.findById(id);
        if (!user) return null;
        return await user.update(data);
    },

    async delete(id) {
        const index = state.users.findIndex(user => Number(user.id) === Number(id));
        if (index === -1) return false;

        state.notifications = state.notifications.filter(item => Number(item.UserId) !== Number(id));
        state.participants = state.participants.filter(item => Number(item.userId) !== Number(id));
        state.subscribers = state.subscribers.filter(item => Number(item.userId) !== Number(id));
        state.adverts = state.adverts.filter(item => Number(item.userId) !== Number(id));
        state.users.splice(index, 1);
        return true;
    }
};

const advertRepository = {
    async create(data) {
        const advert = new MemAdvert({
            id: nextId(state.adverts),
            isHidden: false,
            createdDate: new Date(),
            twoHourNotificationSent: false,
            ...data
        });
        state.adverts.push(advert);
        return advert;
    },

    async findById(id) {
        return state.adverts.find(advert => Number(advert.id) === Number(id)) || null;
    },

    async findAll(filters = {}) {
        let adverts = state.adverts.filter(advert => !advert.isHidden);

        if (filters.address) {
            adverts = adverts.filter(advert => String(advert.address).toLowerCase()
                .includes(String(filters.address).toLowerCase()));
        }
        if (filters.date) {
            adverts = adverts.filter(advert => String(advert.date) === String(filters.date));
        }
        if (filters.startTime) {
            adverts = adverts.filter(advert => timeValue(advert.startTime) >= timeValue(filters.startTime));
        }
        if (filters.endTime) {
            adverts = adverts.filter(advert => timeValue(advert.endTime) <= timeValue(filters.endTime));
        }
        if (Array.isArray(filters.gameLevel) && filters.gameLevel.length > 0) {
            adverts = adverts.filter(advert => filters.gameLevel.map(Number).includes(Number(advert.gameLevel)));
        }
        if (filters.minPrice !== undefined && filters.minPrice !== '') {
            adverts = adverts.filter(advert => Number(advert.cost) >= Number(filters.minPrice));
        }
        if (filters.maxPrice !== undefined && filters.maxPrice !== '') {
            adverts = adverts.filter(advert => Number(advert.cost) <= Number(filters.maxPrice));
        }

        return adverts.slice(0, 100);
    },

    async findByUserId(userId) {
        return state.adverts.filter(advert => Number(advert.userId) === Number(userId));
    },

    async hideByUserId(userId) {
        state.adverts
            .filter(advert => Number(advert.userId) === Number(userId))
            .forEach(advert => {
                advert.isHidden = true;
                advert.dataValues.isHidden = true;
            });
        return 1;
    },

    async showByUserId(userId) {
        state.adverts
            .filter(advert => Number(advert.userId) === Number(userId))
            .forEach(advert => {
                advert.isHidden = false;
                advert.dataValues.isHidden = false;
            });
        return 1;
    },

    async clearParticipants(advertId) {
        state.participants = state.participants.filter(item => Number(item.advertId) !== Number(advertId));
        return true;
    },

    async update(id, data) {
        const advert = await this.findById(id);
        if (!advert) return null;
        Object.assign(advert, data);
        Object.assign(advert.dataValues, data);
        return advert;
    },

    async delete(id) {
        const index = state.adverts.findIndex(advert => Number(advert.id) === Number(id));
        if (index === -1) return false;
        state.adverts.splice(index, 1);
        state.participants = state.participants.filter(item => Number(item.advertId) !== Number(id));
        state.subscribers = state.subscribers.filter(item => Number(item.advertId) !== Number(id));
        return true;
    },

    async checkOverlappingAdvert(address, date, startTime, endTime, excludeId = null) {
        return state.adverts.some(advert => (
            String(advert.address) === String(address) &&
            String(advert.date) === String(date) &&
            (excludeId === null || Number(advert.id) !== Number(excludeId)) &&
            timeValue(advert.startTime) < timeValue(endTime) &&
            timeValue(advert.endTime) > timeValue(startTime)
        ));
    },

    async addParticipant(advertId, userId) {
        const exists = state.participants.some(item =>
            Number(item.advertId) === Number(advertId) && Number(item.userId) === Number(userId));
        if (!exists) {
            state.participants.push({
                id: nextId(state.participants),
                advertId: Number(advertId),
                userId: Number(userId),
                joinedAt: new Date()
            });
        }
        return { advertId, userId };
    },

    async removeParticipant(advertId, userId) {
        state.participants = state.participants.filter(item => !(
            Number(item.advertId) === Number(advertId) && Number(item.userId) === Number(userId)));
        return 1;
    },

    async getParticipantsCount(advertId) {
        return state.participants.filter(item => Number(item.advertId) === Number(advertId)).length;
    },

    async isParticipant(advertId, userId) {
        return state.participants.some(item =>
            Number(item.advertId) === Number(advertId) && Number(item.userId) === Number(userId));
    },

    async getParticipants(advertId) {
        return state.participants
            .filter(item => Number(item.advertId) === Number(advertId))
            .map(item => ({ UserId: item.userId }));
    },

    async getParticipantsWithUsers(advertId) {
        return state.participants
            .filter(item => Number(item.advertId) === Number(advertId))
            .map(item => {
                const user = state.users.find(entry => Number(entry.id) === Number(item.userId));
                return {
                    id: item.userId,
                    name: user?.name || '',
                    email: user?.email || '',
                    joinedAt: item.joinedAt
                };
            });
    },

    async addSubscriber(advertId, userId) {
        const exists = state.subscribers.some(item =>
            Number(item.advertId) === Number(advertId) && Number(item.userId) === Number(userId));
        if (!exists) {
            state.subscribers.push({
                id: nextId(state.subscribers),
                advertId: Number(advertId),
                userId: Number(userId),
                subscribedAt: new Date()
            });
        }
        return { advertId, userId };
    },

    async removeSubscriber(advertId, userId) {
        state.subscribers = state.subscribers.filter(item => !(
            Number(item.advertId) === Number(advertId) && Number(item.userId) === Number(userId)));
        return 1;
    },

    async isSubscriber(advertId, userId) {
        return state.subscribers.some(item =>
            Number(item.advertId) === Number(advertId) && Number(item.userId) === Number(userId));
    },

    async getSubscribers(advertId) {
        return state.subscribers
            .filter(item => Number(item.advertId) === Number(advertId))
            .map(item => ({ UserId: item.userId }));
    },

    async clearSubscribers(advertId) {
        state.subscribers = state.subscribers.filter(item => Number(item.advertId) !== Number(advertId));
        return true;
    }
};

const notificationRepository = {
    async create(data) {
        const notification = {
            Id: nextId(state.notifications),
            UserId: Number(data.userId),
            Text: data.text,
            CreatedDate: data.createdDate || new Date(),
            IsRead: false,
            NotificationType: data.notificationType || 'system'
        };
        state.notifications.push(notification);
        return notification;
    },

    async createMany(items) {
        const result = [];
        for (const item of items) {
            result.push(await this.create(item));
        }
        return result;
    },

    async findByUserId(userId) {
        return state.notifications
            .filter(item => Number(item.UserId) === Number(userId))
            .sort((a, b) => {
                if (Boolean(a.IsRead) !== Boolean(b.IsRead)) return a.IsRead ? 1 : -1;
                return new Date(b.CreatedDate) - new Date(a.CreatedDate);
            });
    },

    async findById(id) {
        return state.notifications.find(item => Number(item.Id) === Number(id)) || null;
    },

    async markAsRead(id) {
        const notification = await this.findById(id);
        if (notification) notification.IsRead = true;
        return true;
    },

    async markAllAsRead(userId) {
        state.notifications
            .filter(item => Number(item.UserId) === Number(userId))
            .forEach(item => { item.IsRead = true; });
        return true;
    },

    async countUnread(userId) {
        return state.notifications.filter(item =>
            Number(item.UserId) === Number(userId) && !item.IsRead).length;
    },

    async deleteAllByUser(userId) {
        state.notifications = state.notifications.filter(item => Number(item.UserId) !== Number(userId));
        return true;
    },

    async delete(id) {
        state.notifications = state.notifications.filter(item => Number(item.Id) !== Number(id));
        return true;
    }
};

const telegramService = {
    async getLink(userId) {
        return state.telegramLinks.find(link => Number(link.userId) === Number(userId)) || null;
    },

    async createLinkUrl(userId) {
        let link = await this.getLink(userId);
        if (!link) {
            link = {
                id: nextId(state.telegramLinks),
                userId: Number(userId),
                chatId: `test-chat-${userId}`,
                username: 'volley_test_user',
                notificationsEnabled: true
            };
            state.telegramLinks.push(link);
        }
        return `https://t.me/volleyhub_test_bot?start=${link.id}`;
    },

    async setNotificationsEnabled(userId, enabled) {
        const link = await this.getLink(userId);
        if (!link) return null;
        link.notificationsEnabled = enabled;
        return link;
    },

    async unlinkUser(userId) {
        const index = state.telegramLinks.findIndex(link => Number(link.userId) === Number(userId));
        if (index === -1) return 0;
        state.telegramLinks.splice(index, 1);
        return 1;
    },

    async sendToUser() {
        return false;
    },

    async sendBulkToUsers() {
        return false;
    }
};

const locationService = {
    async validateAddress(address) {
        if (!address || String(address).trim() === '') {
            return { isValid: false, errorMessage: 'Введите адрес' };
        }
        const value = String(address).trim();
        return {
            isValid: true,
            normalizedAddress: value.includes('Минск') ? value : `${value}, Минск`
        };
    },

    async getAddressCoordinates(address) {
        if (String(address).includes('Ленина')) {
            return { lat: 53.902, lon: 27.561 };
        }
        return null;
    },

    async getNearestAdverts(adverts) {
        return {
            adverts: adverts.map((advert, index) => ({
                advert,
                coords: { lat: 53.902, lon: 27.561 },
                distance: index + 1
            })),
            userCoords: { lat: 53.902, lon: 27.561 },
            userAddress: 'Минск'
        };
    }
};

const mockModule = (relativePath, exports) => {
    const filename = require.resolve(path.resolve(__dirname, '../..', relativePath));
    require.cache[filename] = {
        id: filename,
        filename,
        loaded: true,
        exports
    };
};

function installFakes() {
    mockModule('src/repositories/userRepository.js', userRepository);
    mockModule('src/repositories/advertRepository.js', advertRepository);
    mockModule('src/repositories/notificationRepository.js', notificationRepository);
    mockModule('src/services/telegramService.js', telegramService);
    mockModule('src/services/locationService.js', locationService);
}

function resetStore() {
    for (const key of Object.keys(state)) {
        state[key].length = 0;
    }
}

function seedDefaults() {
    state.users.push(new MemUser({
        id: 1,
        name: 'Администратор',
        email: 'admin@test.by',
        phone: null,
        gameLevel: 2,
        password: bcrypt.hashSync('admin12345', 4),
        language: 'ru',
        theme: 'light',
        isBlocked: false,
        roleId: 2
    }));
    state.users.push(new MemUser({
        id: 2,
        name: 'Иван',
        email: 'user@test.by',
        phone: '+375 29 123-45-67',
        gameLevel: 3,
        password: bcrypt.hashSync('password123', 4),
        language: 'ru',
        theme: 'light',
        isBlocked: false,
        roleId: 1
    }));
    state.users.push(new MemUser({
        id: 3,
        name: 'Пётр',
        email: 'other@test.by',
        phone: '+375 29 222-33-44',
        gameLevel: 4,
        password: bcrypt.hashSync('password123', 4),
        language: 'ru',
        theme: 'light',
        isBlocked: false,
        roleId: 1
    }));

    const date = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    state.adverts.push(new MemAdvert({
        id: 1,
        address: 'улица Ленина 10, Минск',
        date,
        startTime: '18:00:00',
        endTime: '20:00:00',
        gameLevel: 3,
        cost: '10.00',
        peopleCount: 6,
        description: 'Волейбол',
        userId: 3,
        createdDate: new Date(),
        twoHourNotificationSent: false,
        isHidden: false
    }));

    state.notifications.push(
        { Id: 1, UserId: 2, Text: 'Первое уведомление', CreatedDate: new Date(), IsRead: false, NotificationType: 'system' },
        { Id: 2, UserId: 2, Text: 'Второе уведомление', CreatedDate: new Date(), IsRead: false, NotificationType: 'admin' },
        { Id: 3, UserId: 2, Text: 'Прочитанное уведомление', CreatedDate: new Date(), IsRead: true, NotificationType: 'system' }
    );
}

module.exports = {
    state,
    installFakes,
    resetStore,
    seedDefaults,
    MemUser,
    MemAdvert
};
