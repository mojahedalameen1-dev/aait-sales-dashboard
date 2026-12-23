import test from 'node:test';
import assert from 'node:assert/strict';
import { mapRowsToMeetings, isCancelled, isDone } from '../src/data.js';
import { getConfirmationBadge } from '../src/meeting-layout.js';

const headers = ['', 'مختصر فكره المشروع', 'الفريق المسؤول', 'الساعة', 'من خلال',
    'تأكيد الاجتماع', 'حالة الاجتماع', 'رابط التذكرة', 'رابط الاجتماع'];
const record = ['1', 'المشروع', 'أشرف', '3:00', 'عن بعد', 'غير مؤكد', '',
    'https://e.aait.sa/odoo/crm/123', 'https://meet.google.com/abc-defg-hij'];
function parse(row, header = headers) {
    return mapRowsToMeetings([header, ['2026/12/23'], row])[0];
}

test('published Arabic headers distinguish outcome, confirmation, ticket and room', () => {
    const meeting = parse(record);
    assert.equal(meeting.date, '2026/12/23');
    assert.equal(meeting.confirmation, 'غير مؤكد');
    assert.equal(meeting.status, '');
    assert.equal(meeting.ticketUrl, record[7]);
    assert.equal(meeting.meetUrl, record[8]);
    assert.equal(meeting.clientStatus, '');
    assert.equal(isCancelled(meeting), false);
    for (const outcome of ['تم', 'لم يتم', 'ملغي']) {
        const updated = parse(record.with(5, 'مؤكد').with(6, outcome));
        assert.equal(updated.id, meeting.id);
        assert.equal(isCancelled(updated), outcome !== 'تم');
        assert.equal(isDone(updated), outcome === 'تم');
    }
});

test('inserting and moving columns does not change identities or mix client and meeting states', () => {
    const order = [0, 2, 5, 8, 3, 7, 6, 4, 1];
    const result = parse([...order.map(i => record[i]), 'مهتم'], [...order.map(i => headers[i]), 'حالة العميل']);
    assert.deepEqual(result, { ...parse(record), clientStatus: 'مهتم' });
    const old = parse(record.toSpliced(5, 1), headers.toSpliced(5, 1));
    assert.deepEqual(old, { ...parse(record), confirmation: '' });
});

test('legacy sheets with blank D keep the original time, outcome and links', () => {
    const old = parse(record.toSpliced(5, 1).toSpliced(3, 0, ''), Array(9).fill(''));
    assert.deepEqual(old, { ...parse(record), confirmation: '' });
});

test('follow-up glow only applies in the final 15 minutes before start', () => {
    for (const value of ['لم يرد', 'غير مؤكد', 'مؤكد', 'بانتظار التأكيد', '']) {
        const badge = (minutesUntil, state = 'upcoming') => getConfirmationBadge(value, { state, minutesUntil });
        assert.equal(badge(15.01).attention, false);
        assert.equal(badge(15).attention, ['لم يرد', 'غير مؤكد'].includes(value));
        assert.equal(badge(1).label, value || 'غير محدد');
        assert.equal(badge(0, 'running').attention, false);
        assert.equal(badge(0, 'done'), null);
        assert.equal(badge(0, 'cancelled'), null);
    }
});
