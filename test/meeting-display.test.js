import test from 'node:test';
import assert from 'node:assert/strict';
import { getRetryDelay, mapRowsToMeetings } from '../src/data.js';
import { getMeetingDisplay, getMeetingType, getRelativeMeetingLabel, getSyncWarning, formatMinutesAgo } from '../src/meeting-display.js';

const headers = ['', 'مختصر فكره المشروع', 'الفريق المسؤول', 'الساعة', 'من خلال', 'تأكيد الاجتماع', 'حالة الاجتماع', 'رابط التذكرة', 'رابط الاجتماع'];
const times = (...values) => mapRowsToMeetings([headers, ['2026/12/28'],
    ...values.map((time, index) => [String(index + 1), `مشروع ${index}`, 'أشرف', time, 'عن بعد', '', '', '', ''])]).map(meeting => meeting.time);

test('a bare hour that opens the day before an earlier row is a morning meeting', () => {
    assert.deepEqual(times('9:00', '10:30', '1:00'), ['09:00', '10:30', '13:00']);
    assert.deepEqual(times('8:00', '9:30', '11:00'), ['08:00', '09:30', '11:00']);
});

test('a bare hour stays in the evening when the sheet order does not prove otherwise', () => {
    assert.deepEqual(times('10:00', '5:00', '9:00'), ['10:00', '17:00', '21:00']);
    assert.deepEqual(times('9:00'), ['21:00']);
    assert.deepEqual(times('7:30', '8:00'), ['19:30', '20:00']);
    assert.deepEqual(times('4:00', '9:00', '5:00'), ['16:00', '21:00', '17:00']);
    assert.deepEqual(times('9:00 م', '10:00'), ['21:00', '10:00']);
});

test('client titles drop type words and stray dashes without breaking names', () => {
    const cases = [
        ['Ibrahim Khaled- إنشاء تطبيق - AA91813 - اونلاين', 'Ibrahim Khaled', 'إنشاء تطبيق'],
        ['مناقشه عرض -حضورى AA73528', 'مناقشه عرض', ''],
        ['اجتماع أ- أحمد الطيب - نظام ERP- AA91363', 'اجتماع أ- أحمد الطيب', 'نظام ERP'],
        ['ا/ جميل _ تسويق _AA88023 اون لاين', 'ا/ جميل', 'تسويق'],
        ['AA87662 (عميل خاص) بندر المقبل - اونلاين', 'بندر المقبل', 'عميل خاص'],
        ['AA89882-تسويق لتطبيق امانك-اونلاين', 'تسويق لتطبيق امانك', ''],
        ['تطبيق  للمدارس AA90013', 'تطبيق للمدارس', ''],
        ['مكتبة النور - AA1234', 'مكتبة النور', ''],
        ['', 'اجتماع عميل', '']
    ];
    for (const [project, client, projectDesc] of cases) {
        const display = getMeetingDisplay({ project });
        assert.deepEqual([display.client, display.projectDesc], [client, projectDesc], project);
    }
    assert.equal(getMeetingDisplay({ project: 'خالد - aa90297' }).ticketNum, 'AA90297');
});

test('meeting types cover spelling variants and keep external visits distinct', () => {
    for (const via of ['عن بعد', 'أونلاين', 'اون لاين', 'Zoom']) assert.equal(getMeetingType(via).kind, 'online', via);
    assert.equal(getMeetingType('حضورى').kind, 'office');
    assert.equal(getMeetingType('خارجي').kind, 'external');
    assert.equal(getMeetingType('').kind, '');
});

test('relative labels use Arabic number forms and whole minutes', () => {
    const upcoming = minutesUntil => getRelativeMeetingLabel({ state: 'upcoming', minutesUntil });
    assert.equal(upcoming(0.4), 'بعد دقيقة');
    assert.equal(upcoming(2), 'بعد دقيقتين');
    assert.equal(upcoming(5), 'بعد 5 دقائق');
    assert.equal(upcoming(15), 'بعد 15 دقيقة');
    assert.equal(upcoming(75), 'بعد 1 س و15 د');
    assert.equal(upcoming(120), 'بعد ساعتين');
    assert.equal(getRelativeMeetingLabel({ state: 'running', minutesUntil: -7.63 }), 'بدأ منذ 7 دقائق');
    assert.equal(getRelativeMeetingLabel({ state: 'done', minutesUntil: Infinity }), '');
    assert.equal(formatMinutesAgo(60), 'منذ ساعة');
});

test('a brief source failure stays quiet; old or missing data warns', () => {
    const now = Date.parse('2026-12-28T12:00:00Z');
    const failed = minutes => ({ meetings: [{}], error: 'timeout', stale: true, lastSync: new Date(now - minutes * 60000).toISOString() });
    assert.equal(getSyncWarning(failed(1), now), '');
    assert.match(getSyncWarning(failed(4), now), /منذ 4 دقائق/);
    assert.match(getSyncWarning({ meetings: [], error: 'timeout' }, now), /تعذر تحميل/);
    assert.equal(getSyncWarning({ meetings: [], error: null, lastSync: null }, now), '');
    assert.deepEqual([1, 2, 3, 9].map(getRetryDelay), [15000, 30000, 60000, 120000]);
});
