const ERROR_KEYS = {
    'Пользователь не найден': 'errUserNotFound',
    'Нельзя блокировать администратора': 'errCannotBlockAdmin',
    'Нельзя разблокировать администратора': 'errCannotUnblockAdmin',
    'Не указан пользователь или текст уведомления': 'errNotificationDataRequired',
    'Слишком много запросов, попробуйте позже': 'errTooManyRequests',
    'Маршрут не найден': 'errRouteNotFound',
    'Вы были заблокированы': 'errAccountBlocked',
    'Неверный пароль': 'errInvalidPassword',
    'Пользователь с таким email уже существует': 'emailExists',
    'Email и пароль обязательны': 'errEmailPasswordRequired',
    'Требуется авторизация': 'errAuthRequired',
    'Недействительный токен': 'errInvalidToken',
    'Доступ запрещен. Требуются права администратора': 'errAdminRequired',
    'Неверный текущий пароль': 'errWrongCurrentPassword',
    'Пароль должен содержать минимум 8 символов': 'errPasswordTooShort',
    'Telegram-бот не настроен': 'errTelegramNotConfigured',
    'Не удалось определить имя Telegram-бота': 'errTelegramNameError',
    'Поле enabled должно быть true или false': 'errTelegramEnabledInvalid',
    'Telegram не привязан к аккаунту': 'errTelegramNotLinked',
    'Объявление не найдено': 'errAdvertNotFound',
    'Нет прав для редактирования': 'errNoEditRights',
    'Нет прав для удаления': 'errNoDeleteRights',
    'Нет свободных мест': 'noSeats',
    'Вы уже записаны на это событие': 'errAlreadyParticipating',
    'Нельзя записаться на начавшееся или прошедшее событие': 'subscribeAfterStart',
    'Вы не записаны на это событие': 'errNotParticipating',
    'Отписка невозможна менее чем за час до начала': 'unsubscribeNotAllowed',
    'Есть свободные места, вы можете записаться напрямую': 'errSeatsAvailable',
    'Вы уже подписаны на уведомления об этом объявлении': 'errAlreadySubscribed',
    'Вы уже участвуете в этом объявлении': 'errAlreadyParticipatingAdvert',
    'Вы не подписаны на уведомления об этом объявлении': 'errNotSubscribed',
    'Уведомление не найдено': 'errNotificationNotFound',
    'Нет прав': 'errNoRights',
    'Уровень игры обязателен': 'errGameLevelRequired',
    'Дата обязательна': 'dateRequired',
    'Время начала обязательно': 'startTimeRequired',
    'Время окончания обязательно': 'endTimeRequired',
    'Адрес обязателен': 'addressRequired',
    'Дата не может быть в прошлом': 'datePast',
    'Время начала должно быть не раньше чем через 3 часа от текущего момента': 'timeTooSoon',
    'Продолжительность должна быть 1-3 часа': 'errDurationRange',
    'Стоимость должна быть больше 0 и меньше 100': 'errCostRange',
    'Количество участников должно быть от 2 до 50': 'errPeopleRange',
    'Имя должно содержать от 1 до 100 символов': 'errNameLength',
    'Некорректный формат email': 'errInvalidEmailFormat',
    'Телефон должен быть в формате: +375 29 123-45-67': 'errPhoneFormat',
    'Телефон обязателен и должен быть в формате: +375 29 123-45-67': 'errPhoneRequiredFormat',
    'Нельзя заблокировать администратора': 'errCannotBlockAdmin',
    'Email не должен превышать 100 символов': 'emailMaxLength',
    'Пароль не должен превышать 100 символов': 'passwordMaxLength',
    'Адрес не должен превышать 255 символов': 'addressMaxLength',
    'Описание не должно превышать 1000 символов': 'descriptionMaxLength',
    'Текст уведомления не должен превышать 500 символов': 'notificationMaxLength',
    'Некорректный уровень игры': 'errInvalidGameLevel',
    'Координаты не найдены': 'errCoordsNotFound',
    'Некорректный формат адреса. Пример: ул. Ленина 10, Минск': 'addressInvalid',
    'Введите адрес. Пример: ул. Ленина 10, Минск': 'errAddressEmpty',
    'Адрес не найден. Проверьте правильность ввода. Пример: ул. Ленина 10, Минск': 'errAddressNotFound',
    'Не удалось проверить адрес': 'errAddressCheckError',
    'Внутренняя ошибка сервера': 'errInternalServer',
    'Ошибка валидации': 'errValidation',
    'Ошибка подключения к серверу': 'errConnectionError',
    'Ошибка регистрации': 'errRegisterFailed',
    'Ошибка отправки': 'errSendFailed',
    'Ошибка': 'errGenericError',
    'Ошибка удаления': 'errDeleteFailed',
    'Ошибка загрузки объявлений': 'loadingError',
    'Ошибка загрузки объявления': 'loadError',
    'Ошибка загрузки участников': 'participantsListError',
    'Ошибка создания объявления': 'errCreateAdvert',
    'Ошибка обновления объявления': 'errUpdateAdvert',
    'Ошибка удаления объявления': 'errDeleteAdvert',
    'Ошибка записи': 'errSubscribe',
    'Ошибка отписки': 'errUnsubscribe',
    'Ошибка подписки на уведомления': 'errSubscribeWaiting',
    'Ошибка отписки от уведомлений': 'errUnsubscribeWaiting',
    'Ошибка загрузки пользователей': 'errLoadUsersError',
    'Ошибка загрузки пользователя': 'errLoadUserError',
    'Ошибка блокировки': 'errBlockError',
    'Ошибка разблокировки': 'errUnblockError',
    'Ошибка обновления профиля': 'updateError',
    'Ошибка смены пароля': 'errChangePasswordError',
    'Ошибка удаления аккаунта': 'errDeleteAccountError',
    'Ошибка загрузки уведомлений': 'errLoadNotificationsError',
    'Ошибка загрузки статистики': 'errLoadStatsError',
    'Ошибка загрузки статуса Telegram': 'errTelegramStatusError',
    'Ошибка привязки Telegram': 'errTelegramLinkFailed',
    'Ошибка настройки уведомлений Telegram': 'errTelegramSettingsError',
    'Ошибка отвязки Telegram': 'errTelegramUnlinkFailed',
    'Не удалось изменить статус пользователя': 'errUserStatusFailed',
    'Неверный email или пароль': 'invalidCredentials',
    'Нельзя записаться на прошедшее событие': 'subscribeAfterStart'
};

export const translateErrorMessage = (message, t) => {
    if (!message || typeof message !== 'string') return message;
    if (typeof t !== 'function') return message;

    const key = ERROR_KEYS[message];
    if (key) return t(key);

    const editTooLate = message.match(/^Нельзя изменять дату и время объявления менее чем за 3 часа до начала\. До начала осталось (\d+) ч (\d+) мин$/);
    if (editTooLate) {
        return t('errEditTooLate')
            .replace('{hours}', editTooLate[1])
            .replace('{minutes}', editTooLate[2]);
    }

    const peopleLess = message.match(/^Новое максимальное количество участников \((\d+)\) не может быть меньше текущего количества записанных \((\d+)\)$/);
    if (peopleLess) {
        return t('errPeopleLessThanCurrentFull')
            .replace('{newValue}', peopleLess[1])
            .replace('{currentValue}', peopleLess[2]);
    }

    if (message.toLowerCase().includes('адрес') && message.toLowerCase().includes('формат')) {
        return t('addressInvalid');
    }

    return message;
};
