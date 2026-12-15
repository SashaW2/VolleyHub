const app = require('./src/app');
const sequelize = require('./src/config/database');
const cron = require('node-cron');
const advertService = require('./src/services/advertService');
const advertRepository = require('./src/repositories/advertRepository');
const notificationService = require('./src/services/notificationService');
const telegramService = require('./src/services/telegramService');
require('dotenv').config();

const PORT = 5000;

const startServer = async () => {
    try {
        await sequelize.authenticate();
        await sequelize.sync({ alter: false });

        await sequelize.query(`
            IF COL_LENGTH('Adverts', 'IsHidden') IS NULL
            BEGIN
                ALTER TABLE Adverts ADD IsHidden BIT NOT NULL DEFAULT 0;
            END
        `);

        await telegramService.init();

        process.on('SIGINT', () => {
            telegramService.stopPolling();
            process.exit(0);
        });

        app.listen(PORT, () => {
            console.log(`Server running on port ${PORT}`);
        });

        cron.schedule('* * * * *', async () => {
            try {
                const now = new Date();
                const allAdverts = await advertService.getAllAdverts({});

                if (!allAdverts) return;

                const parseTime = (value) => {
                    if (value instanceof Date) {
                        return { hours: value.getUTCHours(), minutes: value.getUTCMinutes() };
                    }
                    if (typeof value === 'string') {
                        const match = value.match(/(\d{1,2}):(\d{2})/);
                        if (match) {
                            return { hours: parseInt(match[1], 10), minutes: parseInt(match[2], 10) };
                        }
                    }
                    return null;
                };

                for (const advert of allAdverts) {
                    if (advert.twoHourNotificationSent) continue;

                    const startTime = parseTime(advert.startTime);
                    if (!startTime) continue;

                    const { hours, minutes } = startTime;
                    const displayTime = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;

                    const dateStrRaw = advert.date instanceof Date
                        ? advert.date.toISOString().split('T')[0]
                        : String(advert.date).split('T')[0];
                    const [year, month, day] = dateStrRaw.split('-').map(Number);
                    if (!year || !month || !day) continue;

                    const eventDateTime = new Date(year, month - 1, day, hours, minutes, 0, 0);
                    if (isNaN(eventDateTime.getTime())) continue;

                    const endTime = parseTime(advert.endTime);
                    const endHours = endTime ? endTime.hours : hours;
                    const endMinutes = endTime ? endTime.minutes : minutes;

                    const twoHoursBefore = new Date(eventDateTime.getTime() - 2 * 60 * 60 * 1000);

                    if (now >= twoHoursBefore && now < eventDateTime) {
                        const participantsRaw = await advertRepository.getParticipants(advert.id);
                        const participantIds = participantsRaw
                            .map(p => p.UserId || p.userId)
                            .filter(id => id);

                        if (participantIds.length > 0) {
                            const timeLeft = eventDateTime - now;
                            const totalMinutes = Math.floor(timeLeft / (60 * 1000));
                            const h = Math.floor(totalMinutes / 60);
                            const m = totalMinutes % 60;
                            const timeInfo = h > 0 ? `${h} час. ${m} мин.` : `${m} мин.`;

                            const dateStr = dateStrRaw.split('-').reverse().join('.');
                            const endTimeStr = `${String(endHours).padStart(2, '0')}:${String(endMinutes).padStart(2, '0')}`;

                            let notificationText = `Игра начнётся через ${timeInfo}!\nАдрес: ${advert.address}\nДата: ${dateStr}\nВремя: ${displayTime} - ${endTimeStr}`;

                            if (participantIds.length < advert.peopleCount) {
                                notificationText += `\nУчастников: ${participantIds.length}/${advert.peopleCount}\nВы можете отписаться в течение следующего часа`;
                            }

                            await notificationService.sendBulkNotification(
                                participantIds,
                                notificationText,
                                'reminder'
                            );

                            await advertRepository.update(advert.id, { twoHourNotificationSent: true });
                        }
                    }
                }
            } catch (error) {
                console.error('Cron job error:', error);
            }
        });

    } catch (error) {
        console.error('Unable to start server:', error.message);
        process.exit(1);
    }
};

startServer();