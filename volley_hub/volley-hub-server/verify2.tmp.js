function build(advert, now) {
    let hours, minutes, displayTime;
    const rawTime = advert.startTime;
    if (rawTime instanceof Date) { hours = rawTime.getHours(); minutes = rawTime.getMinutes(); }
    else if (typeof rawTime === 'string') { const p = rawTime.split(':'); hours = parseInt(p[0],10); minutes = parseInt(p[1],10); }
    else return null;
    displayTime = `${String(hours).padStart(2,'0')}:${String(minutes).padStart(2,'0')}`;
    const eventDateTime = new Date(advert.date); eventDateTime.setHours(hours, minutes, 0, 0);
    const endTimeMatch = String(advert.endTime).match(/(\d{1,2}):(\d{2})/);
    const endHours = endTimeMatch ? parseInt(endTimeMatch[1],10) : hours;
    const endMinutes = endTimeMatch ? parseInt(endTimeMatch[2],10) : minutes;
    const endTimeDateTime = new Date(advert.date); endTimeDateTime.setHours(endHours, endMinutes, 0, 0);
    if (endTimeDateTime <= eventDateTime) endTimeDateTime.setDate(endTimeDateTime.getDate() + 1);
    const twoHoursBefore = new Date(eventDateTime.getTime() - 2 * 3600000);
    if (now >= twoHoursBefore && now < eventDateTime) {
        const dateStr = String(advert.date).split('T')[0].split('-').reverse().join('.');
        const endTimeStr = endTimeDateTime > eventDateTime
            ? `${String(endHours).padStart(2,'0')}:${String(endMinutes).padStart(2,'0')}`
            : String(advert.endTime);
        return `Время: ${displayTime} - ${endTimeStr}`;
    }
    return '(no reminder)';
}
const cases = [
  ['now 17:00, game 18:00-20:00', { date:'2026-01-15', startTime:'18:00:00', endTime:'20:00:00' }, new Date(2026,0,15,17,0,0)],
  ['now 18:00, game 20:00-21:30', { date:'2026-01-15', startTime:'20:00:00', endTime:'21:30:00' }, new Date(2026,0,15,18,0,0)],
  ['now 22:00, game 22:00-00:00', { date:'2026-01-15', startTime:'22:00:00', endTime:'00:00:00' }, new Date(2026,0,15,22,0,0)],
  ['now 23:00, game 23:00-23:30', { date:'2026-01-15', startTime:'23:00:00', endTime:'23:30:00' }, new Date(2026,0,15,23,0,0)],
  ['now 17:00, Date-object start 18:00, end 20:00', { date:'2026-01-15', startTime:new Date(2026,0,15,18,0,0), endTime:'20:00:00' }, new Date(2026,0,15,17,0,0)],
  ['now 16:00, game 18:00-20:00 (window not open)', { date:'2026-01-15', startTime:'18:00:00', endTime:'20:00:00' }, new Date(2026,0,15,16,0,0)]
];
cases.forEach(([name, advert, now]) => console.log(name, '=>', build(advert, now)));
