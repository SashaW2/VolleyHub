const { describe, test } = require('node:test');
const assert = require('node:assert/strict');

const advertService = require('../../src/services/advertService');
const advertRepository = require('../../src/repositories/advertRepository');
const notificationService = require('../../src/services/notificationService');
const { makeAdvert, stub } = require('../helpers/unit');

const futureDate = (days = 7) => {
    const date = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
    return date.toISOString().slice(0, 10);
};

const futureAdvert = (overrides = {}) => makeAdvert({
    id: 1,
    address: 'ул. Ленина 10, Минск',
    date: futureDate(),
    startTime: '18:00:00',
    endTime: '20:00:00',
    gameLevel: 3,
    cost: '10.00',
    peopleCount: 8,
    description: 'Игра',
    userId: 2,
    isHidden: false,
    ...overrides
});

describe('AdvertListTests', () => {
    test('возвращает список актуальных объявлений с числом участников', async (t) => {
        t.after(stub(advertRepository, {
            findAll: async () => [futureAdvert()],
            getParticipantsCount: async () => 3
        }));

        const result = await advertService.getAllAdverts();
        assert.equal(result.length, 1);
        assert.equal(result[0].participantsCount, 3);
        assert.equal(result[0].dataValues.participantsCount, 3);
    });

    test('передаёт адрес в поиск объявлений', async (t) => {
        let receivedFilters = null;
        t.after(stub(advertRepository, {
            findAll: async (filters) => {
                receivedFilters = filters;
                return [];
            }
        }));

        const result = await advertService.getAllAdverts({ address: 'Ленина' });
        assert.deepEqual(receivedFilters, { address: 'Ленина' });
        assert.deepEqual(result, []);
    });

    test('фильтрует объявления по уровню игры и стоимости', async (t) => {
        let receivedFilters = null;
        t.after(stub(advertRepository, {
            findAll: async (filters) => {
                receivedFilters = filters;
                return [futureAdvert({ gameLevel: 4, cost: '15.00' })];
            },
            getParticipantsCount: async () => 1
        }));

        const result = await advertService.getAllAdverts({
            gameLevel: [4],
            minPrice: '5',
            maxPrice: '30'
        });

        assert.deepEqual(receivedFilters, { gameLevel: [4], minPrice: '5', maxPrice: '30' });
        assert.equal(result.length, 1);
        assert.equal(result[0].gameLevel, 4);
    });

    test('не возвращает прошедшие объявления', async (t) => {
        const pastDate = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
        t.after(stub(advertRepository, {
            findAll: async () => [futureAdvert({ date: pastDate })]
        }));

        const result = await advertService.getAllAdverts();
        assert.deepEqual(result, []);
    });
});

describe('AdvertDetailsTests', () => {
    test('возвращает подробную информацию об объявлении', async (t) => {
        t.after(stub(advertRepository, {
            findById: async () => futureAdvert(),
            getParticipantsCount: async () => 4,
            isSubscriber: async () => true
        }));

        const advert = await advertService.getAdvertById(1);
        assert.equal(advert.id, 1);
        assert.equal(advert.address, 'ул. Ленина 10, Минск');
        assert.equal(advert.participantsCount, 4);
        assert.equal(advert.isSubscribed, true);
    });

    test('не показывает скрытое объявление', async (t) => {
        t.after(stub(advertRepository, {
            findById: async () => futureAdvert({ isHidden: true })
        }));

        const advert = await advertService.getAdvertById(1);
        assert.equal(advert, null);
    });

    test('возвращает null для отсутствующего объявления', async (t) => {
        t.after(stub(advertRepository, { findById: async () => null }));

        const advert = await advertService.getAdvertById(999);
        assert.equal(advert, null);
    });
});

describe('CreateAdvertTests', () => {
    test('создаёт объявление о волейбольной игре', async (t) => {
        let created = null;
        t.after(stub(advertRepository, {
            checkOverlappingAdvert: async () => false,
            create: async (data) => {
                created = data;
                return futureAdvert({ ...data, id: 15 });
            }
        }));

        const data = {
            address: 'ул. Ленина 10, Минск',
            date: futureDate(),
            startTime: '18:00:00',
            endTime: '20:00:00',
            gameLevel: 3,
            cost: 10,
            peopleCount: 12,
            description: 'Новая игра',
            userId: 2
        };

        const advert = await advertService.createAdvert(data);
        assert.equal(created.userId, 2);
        assert.equal(created.peopleCount, 12);
        assert.equal(advert.id, 15);
    });

    test('запрещает создание объявления с пересечением по времени', async (t) => {
        t.after(stub(advertRepository, {
            checkOverlappingAdvert: async () => true,
            create: async () => {
                throw new Error('create не должен вызываться');
            }
        }));

        await assert.rejects(
            () => advertService.createAdvert({
                address: 'ул. Ленина 10, Минск',
                date: futureDate(),
                startTime: '18:00:00',
                endTime: '20:00:00',
                peopleCount: 8,
                userId: 2
            }),
            /OVERLAPPING_ADVERT/
        );
    });
});

describe('UpdateAdvertTests', () => {
    test('изменяет объявление его создателем', async (t) => {
        const advert = futureAdvert();
        let updatedData = null;
        t.after(stub(advertRepository, {
            findById: async () => advert,
            checkOverlappingAdvert: async () => false,
            getParticipantsCount: async () => 2,
            update: async (id, data) => {
                updatedData = data;
                return makeAdvert({ ...advert.dataValues, ...data });
            },
            getParticipants: async () => [],
            getSubscribers: async () => []
        }));

        const result = await advertService.updateAdvert(
            advert.id,
            { cost: 15, peopleCount: 6 },
            { id: 2, roleId: 1 }
        );

        assert.equal(updatedData.cost, 15);
        assert.equal(updatedData.peopleCount, 6);
        assert.equal(result.peopleCount, 6);
    });

    test('запрещает редактирование чужого объявления', async (t) => {
        t.after(stub(advertRepository, {
            findById: async () => futureAdvert()
        }));

        await assert.rejects(
            () => advertService.updateAdvert(1, { cost: 12 }, { id: 3, roleId: 1 }),
            /Нет прав для редактирования/
        );
    });

    test('возвращает ошибку для отсутствующего объявления', async (t) => {
        t.after(stub(advertRepository, { findById: async () => null }));

        await assert.rejects(
            () => advertService.updateAdvert(99, { cost: 12 }, { id: 2, roleId: 1 }),
            /Объявление не найдено/
        );
    });
});

describe('DeleteAdvertTests', () => {
    test('удаляет объявление его создателем', async (t) => {
        const advert = futureAdvert();
        let deletedId = null;
        t.after(stub(advertRepository, {
            findById: async () => advert,
            getParticipants: async () => [],
            getSubscribers: async () => [],
            delete: async (id) => {
                deletedId = id;
                return true;
            }
        }));

        const result = await advertService.deleteAdvert(advert.id, { id: 2, roleId: 1 });
        assert.equal(result, true);
        assert.equal(deletedId, advert.id);
    });

    test('запрещает удаление чужого объявления', async (t) => {
        t.after(stub(advertRepository, {
            findById: async () => futureAdvert()
        }));

        await assert.rejects(
            () => advertService.deleteAdvert(1, { id: 3, roleId: 1 }),
            /Нет прав для удаления/
        );
    });
});

describe('UserAdvertsTests', () => {
    test('возвращает объявления текущего пользователя', async (t) => {
        t.after(stub(advertRepository, {
            findByUserId: async () => [futureAdvert()],
            getParticipantsCount: async () => 2,
            isParticipant: async () => false,
            isSubscriber: async () => false
        }));

        const result = await advertService.getMyAdverts(2);
        assert.equal(result.length, 1);
        assert.equal(result[0].participantsCount, 2);
    });

    test('возвращает объявления, на которые записан пользователь', async (t) => {
        t.after(stub(advertRepository, {
            findAll: async () => [futureAdvert(), futureAdvert({ id: 2 })],
            isParticipant: async (advertId) => advertId === 2,
            getParticipantsCount: async () => 1
        }));

        const result = await advertService.getParticipatingAdverts(5);
        assert.equal(result.length, 1);
        assert.equal(result[0].id, 2);
        assert.equal(result[0].isParticipating, true);
    });
});

describe('ParticipationTests', () => {
    test('записывает пользователя на игру', async (t) => {
        let added = null;
        t.after(stub(advertRepository, {
            findById: async () => futureAdvert(),
            getParticipantsCount: async () => 2,
            isParticipant: async () => false,
            addParticipant: async (advertId, userId) => {
                added = { advertId, userId };
            },
            removeSubscriber: async () => 1
        }));

        const result = await advertService.subscribeToAdvert(1, 5);
        assert.equal(result.success, true);
        assert.deepEqual(added, { advertId: 1, userId: 5 });
    });

    test('не записывает пользователя при отсутствии мест', async (t) => {
        t.after(stub(advertRepository, {
            findById: async () => futureAdvert(),
            getParticipantsCount: async () => 8,
            isParticipant: async () => false
        }));

        await assert.rejects(() => advertService.subscribeToAdvert(1, 5), /Нет свободных мест/);
    });

    test('отписывает пользователя от игры', async (t) => {
        let removed = null;
        t.after(stub(advertRepository, {
            findById: async () => futureAdvert(),
            isParticipant: async () => true,
            removeParticipant: async (advertId, userId) => {
                removed = { advertId, userId };
            },
            getParticipantsCount: async () => 2,
            getSubscribers: async () => [],
            clearSubscribers: async () => true
        }));
        t.after(stub(notificationService, { sendNotification: async () => null }));

        const result = await advertService.unsubscribeFromAdvert(1, 5);
        assert.equal(result.success, true);
        assert.deepEqual(removed, { advertId: 1, userId: 5 });
    });

    test('запрещает отписку менее чем за час до игры', async (t) => {
        const soon = new Date(Date.now() + 10 * 60 * 1000);
        const date = `${soon.getFullYear()}-${String(soon.getMonth() + 1).padStart(2, '0')}-${String(soon.getDate()).padStart(2, '0')}`;
        const startTime = `${String(soon.getHours()).padStart(2, '0')}:${String(soon.getMinutes()).padStart(2, '0')}:00`;

        t.after(stub(advertRepository, {
            findById: async () => futureAdvert({ date, startTime }),
            isParticipant: async () => true
        }));

        await assert.rejects(
            () => advertService.unsubscribeFromAdvert(1, 5),
            /менее чем за час/
        );
    });

    test('подписывает на лист ожидания при заполненной игре', async (t) => {
        let subscribed = null;
        t.after(stub(advertRepository, {
            findById: async () => futureAdvert({ peopleCount: 4 }),
            getParticipantsCount: async () => 4,
            isSubscriber: async () => false,
            isParticipant: async () => false,
            addSubscriber: async (advertId, userId) => {
                subscribed = { advertId, userId };
            }
        }));

        const result = await advertService.subscribeToWaitingList(1, 5);
        assert.equal(result.success, true);
        assert.deepEqual(subscribed, { advertId: 1, userId: 5 });
    });

    test('отменяет подписку на лист ожидания', async (t) => {
        let removed = null;
        t.after(stub(advertRepository, {
            isSubscriber: async () => true,
            removeSubscriber: async (advertId, userId) => {
                removed = { advertId, userId };
            }
        }));

        const result = await advertService.unsubscribeFromWaitingList(1, 5);
        assert.equal(result.success, true);
        assert.deepEqual(removed, { advertId: 1, userId: 5 });
    });
});

describe('ParticipantsTests', () => {
    test('возвращает участников создателю объявления', async (t) => {
        t.after(stub(advertRepository, {
            findById: async () => futureAdvert(),
            getParticipantsWithUsers: async () => [
                { id: 5, name: 'Игрок', email: 'player@test.by' }
            ]
        }));

        const result = await advertService.getParticipantsWithUsers(1, { id: 2, roleId: 1 });
        assert.equal(result.length, 1);
        assert.equal(result[0].name, 'Игрок');
    });

    test('запрещает просмотр участников чужого объявления', async (t) => {
        t.after(stub(advertRepository, {
            findById: async () => futureAdvert()
        }));

        await assert.rejects(
            () => advertService.getParticipantsWithUsers(1, { id: 3, roleId: 1 }),
            (error) => error.status === 403
        );
    });

    test('возвращает 404 для отсутствующего объявления', async (t) => {
        t.after(stub(advertRepository, { findById: async () => null }));

        await assert.rejects(
            () => advertService.getParticipantsWithUsers(99, { id: 2, roleId: 1 }),
            (error) => error.status === 404
        );
    });
});
