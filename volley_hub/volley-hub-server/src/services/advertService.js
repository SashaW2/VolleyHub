const advertRepository = require('../repositories/advertRepository');
const userRepository = require('../repositories/userRepository');
const notificationService = require('./notificationService');
const locationService = require('./locationService');
const sseHub = require('../utils/sseHub');

const getUserLanguage = async (userId) => {
    if (!userId) return 'ru';
    try {
        const user = await userRepository.findById(userId);
        return user && String(user.language).toLowerCase() === 'en' ? 'en' : 'ru';
    } catch (error) {
        return 'ru';
    }
};

const formatChangeDate = (value, lang) => {
    if (!value) return '';
    const date = new Date(value);
    if (isNaN(date.getTime())) return String(value);
    return date.toLocaleDateString(lang === 'en' ? 'en-GB' : 'ru-RU');
};

const formatAdvertChange = (change, lang) => {
    switch (change.type) {
        case 'address':
            return lang === 'en'
                ? `Address: "${change.old}" -> "${change.new}"`
                : `Адрес: "${change.old}" -> "${change.new}"`;
        case 'date':
            return lang === 'en'
                ? `Date: ${formatChangeDate(change.old, lang)} -> ${formatChangeDate(change.new, lang)}`
                : `Дата: ${formatChangeDate(change.old, lang)} -> ${formatChangeDate(change.new, lang)}`;
        case 'startTime':
            return lang === 'en'
                ? `Start time: ${change.old} -> ${change.new}`
                : `Время начала: ${change.old} -> ${change.new}`;
        case 'endTime':
            return lang === 'en'
                ? `End time: ${change.old} -> ${change.new}`
                : `Время окончания: ${change.old} -> ${change.new}`;
        case 'cost':
            return lang === 'en'
                ? `Cost: ${change.old} BYN -> ${change.new} BYN`
                : `Стоимость: ${change.old} BYN -> ${change.new} BYN`;
        case 'peopleCount':
            return lang === 'en'
                ? `Participants: ${change.old} -> ${change.new}`
                : `Количество участников: ${change.old} -> ${change.new}`;
        case 'gameLevel':
            return lang === 'en'
                ? `Game level: ${change.old} -> ${change.new}`
                : `Уровень игры: ${change.old} -> ${change.new}`;
        case 'description':
            return lang === 'en' ? 'Description: changed' : 'Описание: изменено';
        default:
            return '';
    }
};

const buildUpdateNotificationMessage = (lang, isAdmin, advert) => {
    const lines = [];
    if (lang === 'en') {
        lines.push(isAdmin ? '[Administrator]\n\nYour advert was edited' : 'The advert was edited');
    } else {
        lines.push(isAdmin ? '[Администратор]\n\nВаше объявление было отредактировано' : 'Объявление было отредактировано');
    }
    return lines;
};

const buildAdvertDetails = (advert, lang) => {
    if (lang === 'en') {
        return `Address: ${advert.address}\nDate: ${formatAdvertDate(advert.date)}\nTime: ${formatAdvertTime(advert.startTime)} - ${formatAdvertTime(advert.endTime)}`;
    }
    return `Адрес: ${advert.address}\nДата: ${formatAdvertDate(advert.date)}\nВремя: ${formatAdvertTime(advert.startTime)} - ${formatAdvertTime(advert.endTime)}`;
};

const buildDeletedNotificationMessage = (lang, mode, advert) => {
    let header = '';
    if (lang === 'en') {
        if (mode === 'admin-owner') header = '[Administrator]\n\nYour advert was deleted';
        else if (mode === 'admin-other') header = 'The advert was deleted';
        else header = 'The advert was deleted by its creator';
    } else {
        if (mode === 'admin-owner') header = '[Администратор]\n\nВаше объявление было удалено';
        else if (mode === 'admin-other') header = 'Объявление было удалено';
        else header = 'Объявление было удалено его создателем';
    }
    return `${header}\n\n${buildAdvertDetails(advert, lang)}`;
};

const buildSpotFreedNotificationMessage = (lang, advert, availableSpots = null) => {
    if (lang === 'en') {
        const header = availableSpots !== null
            ? `New spots available in the advert: ${availableSpots}!`
            : 'A spot became available in the advert!';
        return `${header}\n\n${buildAdvertDetails(advert, lang)}\n\nSign up now!`;
    }
    const header = availableSpots !== null
        ? `В объявлении освободилось ${availableSpots} мест!`
        : 'Освободилось место в объявлении!';
    return `${header}\n\n${buildAdvertDetails(advert, lang)}\n\nУспейте записаться!`;
};

const buildBlockedCreatorNotificationMessage = (lang, advert) => {
    if (lang === 'en') {
        return `The creator of the advert you signed up for or subscribed to was blocked. The advert is hidden.\n\n${buildAdvertDetails(advert, lang)}\n\nYou were automatically unsubscribed from this advert.`;
    }
    return `Создатель объявления, на которое вы были записаны или подписаны, был заблокирован. Объявление скрыто.\n\n${buildAdvertDetails(advert, lang)}\n\nВы автоматически отписаны от этого объявления.`;
};


const ADVERTS_CHANNEL = 'adverts';

const notifyAdvertsChanged = (action, advertId, actorId = null) => {
    sseHub.broadcast(ADVERTS_CHANNEL, 'adverts', { action, advertId, actorId });
};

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

const getAdvertStartDateTime = (advert) => {
    if (!advert || !advert.date || !advert.startTime) return null;

    let dateStr;
    if (advert.date instanceof Date) {
        dateStr = advert.date.toISOString().split('T')[0];
    } else {
        dateStr = String(advert.date).split('T')[0];
    }

    let hours = 0, minutes = 0;
    const rawTime = advert.startTime;

    if (rawTime instanceof Date) {
        hours = rawTime.getUTCHours();
        minutes = rawTime.getUTCMinutes();
    } else if (typeof rawTime === 'string') {
        const match = rawTime.match(/(\d{1,2}):(\d{2})/);
        if (!match) return null;
        hours = parseInt(match[1], 10);
        minutes = parseInt(match[2], 10);
    } else {
        return null;
    }

    const [year, month, day] = dateStr.split('-').map(Number);
    const eventDateTime = new Date(year, month - 1, day, hours, minutes, 0, 0);

    return isNaN(eventDateTime.getTime()) ? null : eventDateTime;
};

const sortAdvertsByStartDateTime = (adverts) => {
    const now = new Date();
    const withStart = adverts.map(advert => ({
        advert,
        start: getAdvertStartDateTime(advert)
    }));

    withStart.sort((a, b) => {
        const aPast = a.start ? a.start < now : true;
        const bPast = b.start ? b.start < now : true;

        if (aPast !== bPast) return aPast ? 1 : -1;

        if (!a.start && !b.start) return 0;
        if (!a.start) return 1;
        if (!b.start) return -1;

        const diff = a.start - b.start;
        return aPast ? -diff : diff;
    });

    return withStart.map(item => item.advert);
};

const isActualAdvert = (advert) => {
    if (!advert || !advert.date || !advert.startTime) return false;

    const now = new Date();
    const todayStr = now.toISOString().split('T')[0];

    let advertDateStr = advert.date;
    if (advertDateStr instanceof Date) {
        advertDateStr = advertDateStr.toISOString().split('T')[0];
    } else {
        advertDateStr = String(advertDateStr).split('T')[0];
    }

    if (advertDateStr < todayStr) return false;
    if (advertDateStr > todayStr) return true;

    let startTimeStr = advert.startTime;

    if (startTimeStr instanceof Date || (typeof startTimeStr === 'object' && startTimeStr.toISOString)) {
        const isoString = startTimeStr.toISOString();
        const timePart = isoString.split('T')[1];
        if (timePart) {
            startTimeStr = timePart.substring(0, 5);
        }
    } else if (typeof startTimeStr === 'string') {
        if (startTimeStr.includes('T')) {
            const timePart = startTimeStr.split('T')[1];
            if (timePart) {
                startTimeStr = timePart.substring(0, 5);
            }
        } else if (startTimeStr.includes(':')) {
            startTimeStr = startTimeStr.substring(0, 5);
        }
    } else {
        startTimeStr = String(startTimeStr);
    }

    let hours = 0, minutes = 0;
    if (startTimeStr && startTimeStr.includes(':')) {
        const parts = startTimeStr.split(':');
        hours = parseInt(parts[0], 10);
        minutes = parseInt(parts[1], 10);
    }

    const eventMinutes = hours * 60 + minutes;
    const nowMinutes = now.getHours() * 60 + now.getMinutes();

    return eventMinutes > nowMinutes;
};

class AdvertService {
    async createAdvert(advertData) {
        const { address, date, startTime, endTime } = advertData;

        const isOverlapping = await advertRepository.checkOverlappingAdvert(address, date, startTime, endTime);
        if (isOverlapping) {
            const error = new Error('OVERLAPPING_ADVERT');
            error.code = 'OVERLAPPING_ADVERT';
            throw error;
        }

        const data = { ...advertData };
        const advert = await advertRepository.create(data);

        notifyAdvertsChanged('created', advert?.id ?? advert?.Id ?? null, advertData.userId ?? null);

        return advert;
    }

    async getAdvertById(id) {
        const advert = await advertRepository.findById(id);
        if (advert && advert.isHidden) {
            return null;
        }
        if (advert) {
            const participantsCount = await advertRepository.getParticipantsCount(id);
            advert.dataValues.participantsCount = participantsCount;
            advert.participantsCount = participantsCount;

            const isSubscribed = await advertRepository.isSubscriber(id, advert.userId);
            advert.dataValues.isSubscribed = isSubscribed;
            advert.isSubscribed = isSubscribed;
        }
        return advert;
    }

    async getAllAdverts(filters = {}, currentUser = null, userAddress = null) {
        try {
            const cleanFilters = {};
            if (filters.address) cleanFilters.address = filters.address;
            if (filters.date) cleanFilters.date = filters.date;
            if (filters.startTime) cleanFilters.startTime = filters.startTime;
            if (filters.endTime) cleanFilters.endTime = filters.endTime;
            if (filters.gameLevel && Array.isArray(filters.gameLevel)) cleanFilters.gameLevel = filters.gameLevel;
            if (filters.minPrice) cleanFilters.minPrice = filters.minPrice;
            if (filters.maxPrice) cleanFilters.maxPrice = filters.maxPrice;

            let adverts = await advertRepository.findAll(cleanFilters);

            if (!adverts) return [];

            adverts = adverts.filter(isActualAdvert);

            for (let i = 0; i < adverts.length; i++) {
                const participantsCount = await advertRepository.getParticipantsCount(adverts[i].id);
                adverts[i].dataValues.participantsCount = participantsCount;
                adverts[i].participantsCount = participantsCount;

                if (currentUser && currentUser.id) {
                    const isParticipating = await advertRepository.isParticipant(adverts[i].id, currentUser.id);
                    adverts[i].dataValues.isParticipating = isParticipating;
                    adverts[i].isParticipating = isParticipating;

                    const isSubscribed = await advertRepository.isSubscriber(adverts[i].id, currentUser.id);
                    adverts[i].dataValues.isSubscribed = isSubscribed;
                    adverts[i].isSubscribed = isSubscribed;
                } else {
                    adverts[i].dataValues.isParticipating = false;
                    adverts[i].isParticipating = false;
                    adverts[i].dataValues.isSubscribed = false;
                    adverts[i].isSubscribed = false;
                }
            }

            if (filters.useNearestLocations && userAddress) {
                const result = await locationService.getNearestAdverts(adverts, userAddress);

                adverts = result.adverts.map(item => {
                    const plain = item.advert.toJSON ? item.advert.toJSON() : { ...item.advert };
                    return {
                        ...plain,
                        _coords: item.coords,
                        _distance: item.distance
                    };
                });

                adverts._userCoords = result.userCoords;
                adverts._userAddress = result.userAddress;
            }

            return adverts || [];
        } catch (error) {
            console.error('Service getAllAdverts error:', error);
            throw error;
        }
    }

    async getMyAdverts(userId) {
        const adverts = await advertRepository.findByUserId(userId);
        for (let i = 0; i < adverts.length; i++) {
            const participantsCount = await advertRepository.getParticipantsCount(adverts[i].id);
            adverts[i].dataValues.participantsCount = participantsCount;
            adverts[i].participantsCount = participantsCount;

            const isParticipating = await advertRepository.isParticipant(adverts[i].id, userId);
            adverts[i].dataValues.isParticipating = isParticipating;
            adverts[i].isParticipating = isParticipating;

            const isSubscribed = await advertRepository.isSubscriber(adverts[i].id, userId);
            adverts[i].dataValues.isSubscribed = isSubscribed;
            adverts[i].isSubscribed = isSubscribed;
        }

        return sortAdvertsByStartDateTime(adverts);
    }

    async getParticipatingAdverts(userId) {
        const allAdverts = await advertRepository.findAll();
        const result = [];
        for (let i = 0; i < allAdverts.length; i++) {
            const isPart = await advertRepository.isParticipant(allAdverts[i].id, userId);
            if (isPart) {
                const participantsCount = await advertRepository.getParticipantsCount(allAdverts[i].id);
                allAdverts[i].dataValues.participantsCount = participantsCount;
                allAdverts[i].participantsCount = participantsCount;
                allAdverts[i].dataValues.isParticipating = true;
                allAdverts[i].isParticipating = true;
                result.push(allAdverts[i]);
            }
        }
        return sortAdvertsByStartDateTime(result.filter(isActualAdvert));
    }

    async updateAdvert(id, advertData, currentUser) {
        const advert = await advertRepository.findById(id);
        if (!advert) {
            throw new Error('Объявление не найдено');
        }

        const isChangingDateTime = advertData.date !== undefined || advertData.startTime !== undefined;

        if (isChangingDateTime) {
            const newDate = advertData.date || advert.date;
            const newStartTime = advertData.startTime || advert.startTime;

            let startTimeStr = newStartTime;
            if (typeof startTimeStr !== 'string') {
                startTimeStr = String(startTimeStr);
            }

            const eventDateTime = new Date(newDate);
            const [hours, minutes] = startTimeStr.split(':');
            eventDateTime.setHours(parseInt(hours, 10), parseInt(minutes, 10));

            const now = new Date();
            now.setSeconds(0, 0);
            const timeLeftMs = eventDateTime - now;
            const threeHoursMs = 3 * 60 * 60 * 1000;

            if (timeLeftMs <= 0) {
                throw new Error('Время начала должно быть не раньше чем через 3 часа от текущего момента');
            }
            if (timeLeftMs < threeHoursMs) {
                const hoursLeft = Math.floor(timeLeftMs / (60 * 60 * 1000));
                const minutesLeft = Math.floor((timeLeftMs % (60 * 60 * 1000)) / (60 * 1000));
                throw new Error(`Нельзя изменять дату и время объявления менее чем за 3 часа до начала. До начала осталось ${hoursLeft} ч ${minutesLeft} мин`);
            }
        }

        const isAdmin = currentUser.role === 'admin' || currentUser.isAdmin === true || currentUser.roleId === 2;

        if (!isAdmin && advert.userId !== currentUser.id) {
            throw new Error('Нет прав для редактирования');
        }

        const address = advertData.address !== undefined ? advertData.address : advert.address;
        const date = advertData.date !== undefined ? advertData.date : advert.date;
        const startTime = advertData.startTime !== undefined ? advertData.startTime : advert.startTime;
        const endTime = advertData.endTime !== undefined ? advertData.endTime : advert.endTime;

        const isOverlapping = await advertRepository.checkOverlappingAdvert(address, date, startTime, endTime, id);
        if (isOverlapping) {
            const error = new Error('OVERLAPPING_ADVERT');
            error.code = 'OVERLAPPING_ADVERT';
            throw error;
        }

        const currentParticipantsCount = await advertRepository.getParticipantsCount(id);

        if (advertData.peopleCount !== undefined && advertData.peopleCount < currentParticipantsCount) {
            throw new Error(`Новое максимальное количество участников (${advertData.peopleCount}) не может быть меньше текущего количества записанных (${currentParticipantsCount})`);
        }

        const changes = [];

        const getTimeFromDB = (timeValue) => {
            if (!timeValue) return null;
            const timeStr = String(timeValue);
            if (timeValue instanceof Date) {
                const hours = timeValue.getUTCHours().toString().padStart(2, '0');
                const minutes = timeValue.getUTCMinutes().toString().padStart(2, '0');
                return `${hours}:${minutes}`;
            }
            const match = timeStr.match(/(\d{2}):(\d{2})/);
            if (match) return `${match[1]}:${match[2]}`;
            return null;
        };

        const getTimeFromRequest = (timeValue) => {
            if (!timeValue) return null;
            const timeStr = String(timeValue);
            const match = timeStr.match(/(\d{2}):(\d{2})/);
            if (match) return `${match[1]}:${match[2]}`;
            return null;
        };

        const currentAddress = advert.address;
        const currentDate = advert.date;
        const currentStartTime = getTimeFromDB(advert.startTime);
        const currentEndTime = getTimeFromDB(advert.endTime);
        const currentCost = parseFloat(advert.cost);
        const currentPeopleCount = parseInt(advert.peopleCount);
        const currentGameLevel = advert.gameLevel;
        const currentDescription = advert.description;

        const newAddress = advertData.address;
        const newDate = advertData.date;
        const newStartTime = advertData.startTime ? getTimeFromRequest(advertData.startTime) : null;
        const newEndTime = advertData.endTime ? getTimeFromRequest(advertData.endTime) : null;
        const newCost = advertData.cost !== undefined ? parseFloat(advertData.cost) : undefined;
        const newPeopleCount = advertData.peopleCount !== undefined ? parseInt(advertData.peopleCount) : undefined;
        const newGameLevel = advertData.gameLevel;
        const newDescription = advertData.description;

        if (newAddress !== undefined && currentAddress !== newAddress) {
            changes.push({ type: 'address', old: currentAddress, new: newAddress });
        }
        if (newDate !== undefined && currentDate !== newDate) {
            const oldDateFormatted = new Date(currentDate).toLocaleDateString('ru-RU');
            const newDateFormatted = new Date(newDate).toLocaleDateString('ru-RU');
            if (oldDateFormatted !== newDateFormatted) {
                changes.push({ type: 'date', old: currentDate, new: newDate });
            }
        }
        if (newStartTime !== null && currentStartTime !== null && currentStartTime !== newStartTime) {
            changes.push({ type: 'startTime', old: currentStartTime, new: newStartTime });
        }
        if (newEndTime !== null && currentEndTime !== null && currentEndTime !== newEndTime) {
            changes.push({ type: 'endTime', old: currentEndTime, new: newEndTime });
        }
        if (newCost !== undefined && currentCost !== newCost) {
            changes.push({ type: 'cost', old: currentCost, new: newCost });
        }
        if (newPeopleCount !== undefined && currentPeopleCount !== newPeopleCount) {
            changes.push({ type: 'peopleCount', old: currentPeopleCount, new: newPeopleCount });
        }
        if (newGameLevel !== undefined && currentGameLevel !== newGameLevel) {
            const levelMap = { 1: 'D1', 2: 'D2', 3: 'D3', 4: 'D4', 5: 'D4+' };
            const oldL = levelMap[currentGameLevel] || currentGameLevel;
            const newL = levelMap[newGameLevel] || newGameLevel;
            changes.push({ type: 'gameLevel', old: oldL, new: newL });
        }
        if (newDescription !== undefined && currentDescription !== newDescription) {
            changes.push({ type: 'description' });
        }

        const updatedAdvert = await advertRepository.update(id, advertData);

        if (newPeopleCount !== undefined && newPeopleCount > currentPeopleCount) {
            const subscribers = await advertRepository.getSubscribers(id);

            if (subscribers && subscribers.length > 0) {
                const availableSpots = newPeopleCount - currentParticipantsCount;

                for (const subscriber of subscribers) {
                    const userId = subscriber.UserId || subscriber.userId;
                    if (userId) {
                        const lang = await getUserLanguage(userId);
                        const message = buildSpotFreedNotificationMessage(lang, advert, availableSpots);
                        await notificationService.sendNotification(userId, message, 'system');
                    }
                }

                await advertRepository.clearSubscribers(id);
            }
        }

        notifyAdvertsChanged('updated', id, currentUser?.id ?? null);

        if (changes.length > 0) {
            const participants = await advertRepository.getParticipants(id);
            const participantsList = participants.map(p => p.UserId || p.userId).filter(uid => uid);

            const subscribers = await advertRepository.getSubscribers(id);
            const subscribersList = subscribers.map(s => s.UserId || s.userId).filter(uid => uid);

            let allUsers = [...new Set([...participantsList, ...subscribersList, advert.userId])];
            allUsers = allUsers.filter(uid => uid !== currentUser.id);

            for (const userId of allUsers) {
                const lang = await getUserLanguage(userId);
                const changesList = changes
                    .map((change, i) => `${i + 1}. ${formatAdvertChange(change, lang)}`)
                    .join('\n');
                const header = buildUpdateNotificationMessage(lang, isAdmin && userId === advert.userId)[0];
                const changesLabel = lang === 'en' ? 'Changes' : 'Изменения';
                const footer = lang === 'en'
                    ? 'Please check the current data in the app.'
                    : 'Пожалуйста, проверьте актуальные данные в приложении.';
                const message = `${header}\n\n${buildAdvertDetails(advert, lang)}\n\n${changesLabel}:\n${changesList}\n\n${footer}`;

                await notificationService.sendNotification(userId, message, 'system');
            }
        }

        return updatedAdvert;
    }

    async deleteAdvert(id, currentUser, isAdmin = false) {
        const advert = await advertRepository.findById(id);
        if (!advert) {
            throw new Error('Объявление не найдено');
        }

        const isAdminUser = currentUser.role === 'admin' || currentUser.isAdmin === true || currentUser.roleId === 2;

        if (!isAdminUser && advert.userId !== currentUser.id) {
            throw new Error('Нет прав для удаления');
        }

        const getStartDateTime = () => {
            if (!advert.date || !advert.startTime) return null;

            let hours = 0, minutes = 0;
            const rawTime = advert.startTime;

            if (rawTime instanceof Date) {
                hours = rawTime.getUTCHours();
                minutes = rawTime.getUTCMinutes();
            } else if (typeof rawTime === 'string') {
                const parts = rawTime.split(':');
                hours = parseInt(parts[0], 10) || 0;
                minutes = parseInt(parts[1], 10) || 0;
            } else {
                return null;
            }

            const dateStr = advert.date instanceof Date
                ? advert.date.toISOString().split('T')[0]
                : String(advert.date).split('T')[0];

            const [year, month, day] = dateStr.split('-').map(Number);
            const eventDateTime = new Date(year, month - 1, day, hours, minutes, 0, 0);

            if (isNaN(eventDateTime.getTime())) return null;
            return eventDateTime;
        };

        const eventDateTime = getStartDateTime();
        const isPastEvent = eventDateTime !== null && eventDateTime < new Date();

        if (isPastEvent) {
            const deleted = await advertRepository.delete(id);
            notifyAdvertsChanged('deleted', id, currentUser?.id ?? null);
            return deleted;
        }

        const participants = await advertRepository.getParticipants(id);
        const participantsList = participants.map(p => p.UserId).filter(id => id);

        const subscribers = await advertRepository.getSubscribers(id);
        const subscribersList = subscribers.map(s => s.UserId || s.userId).filter(id => id);

        let allUsers = [...new Set([...participantsList, ...subscribersList, advert.userId])];

        if (!isAdminUser && currentUser.id === advert.userId) {
            allUsers = allUsers.filter(uid => uid !== currentUser.id);
        }

        for (const userId of allUsers) {
            let mode = '';

            if (isAdminUser && advert.userId !== currentUser.id) {
                mode = userId === advert.userId ? 'admin-owner' : 'admin-other';
            } else {
                if (userId === advert.userId) {
                    continue;
                }
                mode = 'creator';
            }

            const lang = await getUserLanguage(userId);
            const message = buildDeletedNotificationMessage(lang, mode, advert);

            await notificationService.sendNotification(userId, message, 'system');
        }

        const deleted = await advertRepository.delete(id);
        notifyAdvertsChanged('deleted', id, currentUser?.id ?? null);
        return deleted;
    }

    async subscribeToAdvert(advertId, userId) {
        const advert = await advertRepository.findById(advertId);
        if (!advert) {
            throw new Error('Объявление не найдено');
        }

        const participantsCount = await advertRepository.getParticipantsCount(advertId);
        if (participantsCount >= advert.peopleCount) {
            throw new Error('Нет свободных мест');
        }

        const alreadyParticipant = await advertRepository.isParticipant(advertId, userId);
        if (alreadyParticipant) {
            throw new Error('Вы уже записаны на это событие');
        }

        const eventDateTime = getAdvertStartDateTime(advert);

        if (!eventDateTime || eventDateTime <= new Date()) {
            throw new Error('Нельзя записаться на начавшееся или прошедшее событие');
        }

        await advertRepository.addParticipant(advertId, userId);
        await advertRepository.removeSubscriber(advertId, userId);

        notifyAdvertsChanged('participated', advertId, userId);

        return { success: true };
    }

    async unsubscribeFromAdvert(advertId, userId) {
        const advert = await advertRepository.findById(advertId);
        if (!advert) {
            throw new Error('Объявление не найдено');
        }

        const isParticipant = await advertRepository.isParticipant(advertId, userId);
        if (!isParticipant) {
            throw new Error('Вы не записаны на это событие');
        }

        let startTimeStr = advert.startTime;
        if (typeof startTimeStr !== 'string') {
            startTimeStr = String(startTimeStr);
        }

        const eventDateTime = new Date(advert.date);
        const [hours, minutes] = startTimeStr.split(':');
        eventDateTime.setHours(parseInt(hours), parseInt(minutes));

        const nowForUnsub = new Date();
        nowForUnsub.setSeconds(0, 0);
        const timeLeft = eventDateTime - nowForUnsub;
        if (timeLeft < 60 * 60 * 1000) {
            throw new Error('Отписка невозможна менее чем за час до начала');
        }

        await advertRepository.removeParticipant(advertId, userId);

        notifyAdvertsChanged('left', advertId, userId);

        const participantsCount = await advertRepository.getParticipantsCount(advertId);
        if (participantsCount < advert.peopleCount) {
            await this.checkAndNotifySubscribers(advertId);
        }

        return { success: true };
    }

    async subscribeToWaitingList(advertId, userId) {
        const advert = await advertRepository.findById(advertId);
        if (!advert) {
            throw new Error('Объявление не найдено');
        }

        const participantsCount = await advertRepository.getParticipantsCount(advertId);
        if (participantsCount < advert.peopleCount) {
            throw new Error('Есть свободные места, вы можете записаться напрямую');
        }

        const alreadySubscribed = await advertRepository.isSubscriber(advertId, userId);
        if (alreadySubscribed) {
            throw new Error('Вы уже подписаны на уведомления об этом объявлении');
        }

        const alreadyParticipant = await advertRepository.isParticipant(advertId, userId);
        if (alreadyParticipant) {
            throw new Error('Вы уже участвуете в этом объявлении');
        }

        const eventDateTime = getAdvertStartDateTime(advert);
        if (!eventDateTime || eventDateTime <= new Date()) {
            throw new Error('Нельзя записаться на начавшееся или прошедшее событие');
        }

        await advertRepository.addSubscriber(advertId, userId);
        notifyAdvertsChanged('subscribed', advertId, userId);
        return { success: true };
    }

    async unsubscribeFromWaitingList(advertId, userId) {
        const isSubscribed = await advertRepository.isSubscriber(advertId, userId);
        if (!isSubscribed) {
            throw new Error('Вы не подписаны на уведомления об этом объявлении');
        }

        await advertRepository.removeSubscriber(advertId, userId);
        notifyAdvertsChanged('unsubscribed', advertId, userId);
        return { success: true };
    }

    async isSubscribedToWaiting(advertId, userId) {
        return await advertRepository.isSubscriber(advertId, userId);
    }

    async checkAndNotifySubscribers(advertId) {
        const advert = await advertRepository.findById(advertId);
        if (!advert) return;

        const participantsCount = await advertRepository.getParticipantsCount(advertId);
        if (participantsCount < advert.peopleCount) {
            const subscribers = await advertRepository.getSubscribers(advertId);

            for (const subscriber of subscribers) {
                const userId = subscriber.UserId || subscriber.userId;
                if (userId) {
                    const lang = await getUserLanguage(userId);
                    const message = buildSpotFreedNotificationMessage(lang, advert);
                    await notificationService.sendNotification(userId, message, 'system');
                }
            }

            await advertRepository.clearSubscribers(advertId);
            notifyAdvertsChanged('subscriptions-cleared', advertId);
        }
    }

    async getParticipantsCount(advertId) {
        return await advertRepository.getParticipantsCount(advertId);
    }

    async getParticipantsWithUsers(advertId, currentUser) {
        const advert = await advertRepository.findById(advertId);
        if (!advert) {
            const error = new Error('Объявление не найдено');
            error.status = 404;
            throw error;
        }

        const isAdminUser = currentUser?.roleId === 2 || currentUser?.role === 'admin' || currentUser?.isAdmin === true;
        if (!isAdminUser && advert.userId !== currentUser?.id) {
            const error = new Error('Нет прав для просмотра участников');
            error.status = 403;
            throw error;
        }

        return await advertRepository.getParticipantsWithUsers(advertId);
    }

    async isParticipating(advertId, userId) {
        return await advertRepository.isParticipant(advertId, userId);
    }
}

module.exports = new AdvertService();