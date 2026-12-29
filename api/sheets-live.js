/**
 * Reads the spreadsheet itself through the Google Sheets API. The "publish to web"
 * CSV lags behind edits by minutes; this does not. It needs the sheet shared with
 * the service account as a viewer and GOOGLE_SHEETS_SPREADSHEET_ID set.
 */
import { getServiceAccountAccessToken } from '../server/google-auth.js';

const SCOPE = 'https://www.googleapis.com/auth/spreadsheets.readonly';
const API = 'https://sheets.googleapis.com/v4/spreadsheets';
const DEADLINE_MS = 4000;
const tabs = new Map();

export function getSpreadsheetId() {
    const id = process.env.GOOGLE_SHEETS_SPREADSHEET_ID?.trim() || '';
    return /^[A-Za-z0-9_-]{20,}$/.test(id) ? id : '';
}

export function rowsToCsv(rows) {
    const width = rows.reduce((max, row) => Math.max(max, row.length), 0);
    const cell = value => {
        const text = String(value ?? '');
        return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
    };
    return rows.map(row => Array.from({ length: width }, (_, index) => cell(row[index])).join(',')).join('\r\n');
}

async function read(url, token, signal) {
    const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, signal });
    if (!response.ok) throw Object.assign(new Error(`Sheets API returned ${response.status}`), { status: response.status });
    return response.json();
}

async function readLive(spreadsheetId, sheetName, normalize, signal) {
    const token = await getServiceAccountAccessToken(SCOPE);
    const key = `${spreadsheetId}:${normalize(sheetName)}`;
    let tab = tabs.get(key);
    if (!tab) {
        const index = await read(`${API}/${spreadsheetId}?fields=sheets.properties(title,sheetId)`, token, signal);
        tab = index.sheets?.map(sheet => sheet.properties).find(sheet => normalize(sheet.title) === normalize(sheetName));
        if (!tab) throw new Error(`Sheets API found no tab named ${sheetName}`);
        tabs.set(key, tab);
    }
    const range = encodeURIComponent(`'${tab.title.replace(/'/g, "''")}'`);
    try {
        const data = await read(`${API}/${spreadsheetId}/values/${range}`, token, signal);
        if (!data.values?.length) throw new Error('Sheets API returned an empty tab');
        return { csvText: rowsToCsv(data.values), gid: String(tab.sheetId) };
    } catch (error) {
        tabs.delete(key);
        throw error;
    }
}

/** Resolves to null whenever the live read is off or fails, so callers use the published CSV. */
export async function fetchLiveSheet(sheetName, normalize) {
    const spreadsheetId = getSpreadsheetId();
    if (!spreadsheetId) return null;
    let timer;
    const controller = new AbortController();
    const deadline = new Promise((_, reject) => {
        timer = setTimeout(() => { controller.abort(); reject(new Error('Sheets API timed out')); }, DEADLINE_MS);
    });
    try {
        return await Promise.race([readLive(spreadsheetId, sheetName, normalize, controller.signal), deadline]);
    } catch (error) {
        console.warn('[meetings-api] live read failed; using the published CSV', { error: error.message });
        return null;
    } finally {
        clearTimeout(timer);
    }
}
