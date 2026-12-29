import { toEnglishDigits } from './utils.js';

const TYPE = '(?:عن\\s*بعد|[اأ]ون\\s*لاين|online|remote|حضور[يى]|خارج[يى])';
const TYPE_ONLY = new RegExp(`^(?:${TYPE}|زيارة|مكتب|مقر)$`, 'i');
const EDGE_TYPE = new RegExp(`^${TYPE}[\\s\\-–—]+|[\\s\\-–—]+${TYPE}$`, 'gi');
const VAGUE_TITLE = /^(?:غير\s*محدد|اجتماع(?:\s*[اأإآ])?|عميل|تطبيق)$/i;
const PROTECTED_DASH = '\u0001';
const EDGE_PUNCTUATION = /^[\s\-–—:،.*]+|[\s\-–—:،.*]+$/g;
const PRIVATE_CLIENT = 'عميل خاص';

/**
 * Split the free-text project cell into client, description and ticket.
 * Meeting-type words are dropped only when they are a segment of their own (or
 * trail one), so names such as "مكتبة" and "مكتب هندسي" stay intact.
 */
export function getMeetingDisplay(meeting) {
    const project = toEnglishDigits(meeting?.project || '');
    const ticketNum = project.match(/AA\d+/i)?.[0]?.toUpperCase() || '';
    const parts = project
        .replace(/(\s*[-–—_]\s*)?AA\d+(\s*[-–—_]\s*)?/i, (_, before, after) => before || after ? ' - ' : ' ')
        // "أ- أحمد" and "د- سارة" are titles, not separators.
        .replace(/(^|\s)(\p{L})\s*[-–—]\s+(?=\p{L})/gu, `$1$2${PROTECTED_DASH} `)
        .split(/\s+[-–—]+\s*|[-–—]+\s+|[_|()[\]{}]+/)
        .map(part => part.replaceAll(PROTECTED_DASH, '-').replace(/\s+/g, ' ').replace(EDGE_PUNCTUATION, '')
            .replace(EDGE_TYPE, '').replace(EDGE_PUNCTUATION, ''))
        .filter(part => part && !TYPE_ONLY.test(part));

    // "(عميل خاص) بندر المقبل": the tag describes the client, it is not their name.
    if (parts[0] === PRIVATE_CLIENT && parts.length > 1) parts.push(parts.shift());

    const client = !parts[0] || VAGUE_TITLE.test(parts[0]) ? 'اجتماع عميل' : parts[0];
    return { client, projectDesc: parts.slice(1).join(' '), ticketNum };
}

/** Classify the "من خلال" cell. An unrecognised value is shown as written. */
export function getMeetingType(via) {
    const label = toEnglishDigits(via || '').trim();
    if (!label) return { kind: '', label: '' };
    if (/خارج[يى]|زيار[ةه]|عند العميل|مقر العميل/.test(label)) return { kind: 'external', label };
    if (/حضور[يى]|مكتب|مقر/.test(label)) return { kind: 'office', label };
    if (/بعد|[اأ]ون\s*لاين|remote|zoom|meet|online/i.test(label)) return { kind: 'online', label };
    return { kind: 'other', label };
}

export function formatMinutesAgo(minutes) {
    const value = Math.max(0, Math.floor(minutes));
    if (value < 1) return 'الآن';
    if (value === 1) return 'منذ دقيقة';
    if (value === 2) return 'منذ دقيقتين';
    if (value <= 10) return `منذ ${value} دقائق`;
    if (value < 60) return `منذ ${value} دقيقة`;
    const hours = Math.floor(value / 60);
    if (hours === 1) return 'منذ ساعة';
    if (hours === 2) return 'منذ ساعتين';
    return `منذ ${hours} ${hours <= 10 ? 'ساعات' : 'ساعة'}`;
}

export function getRelativeMeetingLabel(timing) {
    if (timing.state === 'running') {
        const elapsed = Math.floor(-timing.minutesUntil);
        return elapsed < 1 ? 'بدأ الآن' : `بدأ ${formatMinutesAgo(elapsed)}`;
    }
    if (timing.state !== 'upcoming') return '';
    const minutes = Math.max(1, Math.ceil(timing.minutesUntil));
    if (minutes === 1) return 'بعد دقيقة';
    if (minutes === 2) return 'بعد دقيقتين';
    if (minutes <= 10) return `بعد ${minutes} دقائق`;
    if (minutes < 60) return `بعد ${minutes} دقيقة`;
    const hours = Math.floor(minutes / 60);
    const remainder = minutes % 60;
    return remainder ? `بعد ${hours} س و${remainder} د` : hours === 1 ? 'بعد ساعة' : hours === 2 ? 'بعد ساعتين' : `بعد ${hours} ساعات`;
}

/** One slow Google response is routine; only data this old deserves a banner. */
export const SYNC_WARNING_AFTER_MS = 3 * 60 * 1000;

export function getSyncWarning(result, now = Date.now()) {
    if (!result || !(result.stale || result.error || result.fromCache)) return '';
    const updatedAt = Date.parse(result.lastSync || '');
    if (!result.meetings?.length && !Number.isFinite(updatedAt)) return 'تعذر تحميل الاجتماعات؛ تحقق من الاتصال وأعد التحديث.';
    if (!Number.isFinite(updatedAt)) return 'تعذر تحديث الاجتماعات؛ نعرض آخر نسخة محفوظة.';
    if (now - updatedAt < SYNC_WARNING_AFTER_MS) return '';
    return `البيانات غير محدثة؛ آخر تحديث ناجح ${formatMinutesAgo((now - updatedAt) / 60000)}.`;
}
