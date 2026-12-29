import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { fetchLiveSheet, rowsToCsv } from '../api/sheets-live.js';
import { normalizeArabic } from '../api/meetings.js';
import { parseCSV } from '../src/data.js';

test('API rows survive the trip through the CSV parser', () => {
    const rows = [['a', 'b', 'c'], ['x, y', 'say "hi"'], ['line\nbreak', '', 'z']];
    assert.deepEqual(parseCSV(rowsToCsv(rows)), [['a', 'b', 'c'], ['x, y', 'say "hi"', ''], ['line break', '', 'z']]);
});

test('reads the month tab live, and yields to the published CSV when it cannot', async t => {
    const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
    const saved = { id: process.env.GOOGLE_SHEETS_SPREADSHEET_ID, account: process.env.FIREBASE_SERVICE_ACCOUNT_JSON };
    t.after(() => {
        for (const [name, value] of [['GOOGLE_SHEETS_SPREADSHEET_ID', saved.id], ['FIREBASE_SERVICE_ACCOUNT_JSON', saved.account]]) {
            if (value === undefined) delete process.env[name]; else process.env[name] = value;
        }
    });
    delete process.env.GOOGLE_SHEETS_SPREADSHEET_ID;
    assert.equal(await fetchLiveSheet('ديسمبر 2026', normalizeArabic), null);

    process.env.GOOGLE_SHEETS_SPREADSHEET_ID = 'test-spreadsheet-id-0123456789';
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON = JSON.stringify({ client_email: 'reader@example.test', private_key: privateKey });
    let shared = true;
    t.mock.method(globalThis, 'fetch', async url => {
        const target = String(url);
        if (target.includes('oauth2')) return Response.json({ access_token: 'token', expires_in: 3600 });
        if (!shared) return new Response('', { status: 403 });
        if (target.includes('fields=')) return Response.json({ sheets: [{ properties: { title: 'ديسمبر 2026', sheetId: 7 } }] });
        return Response.json({ values: [['one', 'two']] });
    });
    assert.deepEqual(await fetchLiveSheet('ديسمبر 2026', normalizeArabic), { csvText: 'one,two', gid: '7' });
    shared = false;
    assert.equal(await fetchLiveSheet('ديسمبر 2026', normalizeArabic), null);
});
