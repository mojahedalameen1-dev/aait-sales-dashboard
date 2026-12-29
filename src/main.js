import '@fontsource/ibm-plex-sans-arabic/300.css';
import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/700.css';
import './style.css';
import './sidebar.css';
import './meeting-cards.css';
import './engineer-identity.css';
import { getProjectType } from './project-types.js';
import { renderProjectArt } from './project-art.js';
import './call-announcement.css';
import { createPrayerCard, populatePrayerCities } from './prayer-card.js';
import { createPrayerAlerts } from './prayer-alerts.js';
import { getPrayerSpeechText } from './prayer-audio-assets.js';
import { validateIqamaProfile } from './prayer-iqama.js';
import { createCallReceiver } from './call-receiver.js';
import { getPrayerCity } from './prayer-times.js';
import { createDhikrSlider } from './adhkar.js';
import {
    createIcons,
    AlertCircle,
    Bell,
    CalendarCheck2,
    CheckCircle2,
    CircleHelp,
    Hourglass,
    PhoneMissed,
    Clock,
    ChevronLeft,
    ChevronRight,
    CloudOff,
    Info,
    LoaderCircle,
    Leaf,
    MapPin,
    Maximize2,
    Minimize2,
    Moon,
    MoonStar,
    Pause,
    Play,
    RefreshCw,
    Settings,
    Sun,
    Video
} from 'lucide';
import { 
    startAutoSync, 
    fetchMeetings, 
    getSettings, 
    updateSettings, 
    formatTime12h, 
    isDone, 
    isCancelled,
    formatTodayDate,
    getCurrentTimeParts,
    getMeetingTimingState
} from './data.js';
import { 
    startNotificationLoop, 
    unlockAudio,
    setAudioStateListener,
    AUDIO_STATE,
    playTestAlert,
    getNextAudioReminder,
    updateReminderMeetings,
    resumeAudioPlayback,
    suspendAudioPlayback,
    reportAudioDiagnostic,
    playPrayerAnnouncement,
    showToast
} from './notifications.js';
import { 
    escapeHTML, 
    formatMeetingCount,
    getEngineerShortName,
    isSafeMeetingUrl,
    toEnglishDigits
} from './utils.js';
import { APP_TIME_ZONE, getEngineerColor, getEngineerTheme, getEngineerProfile } from './config.js';
import { chooseMeetingGridLayout, getMeetingLayoutMode, getConfirmationBadge } from './meeting-layout.js';
import { getMeetingDisplay, getMeetingType, getRelativeMeetingLabel, getSyncWarning } from './meeting-display.js';

// ========================================
// 🌐 State & Constants
// ========================================

let activeMeetings = [];
let activeSyncResult = null;
// BUG-03 tracker
let clockIntervalId = null;
let dynamicUpdateIntervalId = null;
let screenWakeLock = null;
let wakeLockPending = false;
let lastTimingStateSnapshot = '';
let lastGridSignature = null;
let prayerCard = null;
let prayerAlerts = null;
let callReceiver = null;
let prayerAlertStatusTimeout = null;
let dhikrSlider = null;
let currentAudioState = AUDIO_STATE.LOCKED;
let callFeedMode = 'connecting';
const IQAMA_PRAYER_KEYS = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
let meetingGridResizeObserver = null;
let meetingGridResizeFrame = 0;
let meetingDetailsDialog = null;

function getLayoutPreviewMeetings() {
    if (!import.meta.env.DEV) return null;
    const params = new URLSearchParams(window.location.search);
    const count = Number(params.get('layoutPreview'));
    // layoutStart=20 previews upcoming cards when checking the design late in the day.
    const startHour = Math.min(23, Math.max(0, Number(params.get('layoutStart') ?? 8) || 0));
    if (![9, 12, 20, 25, 35, 50].includes(count)) return null;

    const clients = ['البلدية الشرقية', 'عبد العزيز للتطبيقات', 'أسامة غرم الله', 'شركة المدى', 'مركز المعرفة', 'مجموعة النور', 'نقل وتركي', 'مؤسسة البناء', 'مبيعات الخليج', 'أكاديمية المستقبل'];
    const projects = ['تطوير النظام', 'تحسين تجربة العميل', 'أتمتة إجراءات العمل', 'تطبيق إدارة الطلبات', 'تحديث المنصة الرقمية', 'ربط أنظمة التشغيل', 'لوحة متابعة الأداء', 'تجهيز عرض الخدمات'];
    const teams = ['شادي', 'أشرف', 'مجاهد', 'حسام'];
    const today = formatTodayDate();

    return Array.from({ length: count }, (_, index) => {
        const ticket = `AA${837500 + index}`;
        const hour = startHour + Math.floor(index * Math.min(10, 23 - startHour) / Math.max(1, count - 1));
        const minute = index % 2 ? '30' : '00';
        return {
            id: `layout-preview-${index + 1}`,
            date: today,
            time: `${String(hour).padStart(2, '0')}:${minute}`,
            project: `${clients[index % clients.length]} - ${projects[(index * 3) % projects.length]} ${index + 1} - ${ticket}`,
            team: teams[index % teams.length],
            via: index % 4 === 0 ? 'حضوري' : 'عن بعد',
            status: index % 11 === 0 ? 'تم' : index % 17 === 0 ? 'ملغي' : '',
            confirmation: ['مؤكد', 'بانتظار التأكيد', 'غير مؤكد', 'لم يرد', ''][index % 5],
            ticketUrl: `https://e.aait.sa/web#id=${837500 + index}&model=crm.lead&view_type=form`,
            meetUrl: index % 4 === 0 ? '' : `https://meet.google.com/aaa-bbbb-${String(index + 1).padStart(3, '0')}`,
            clientStatus: index % 3 === 0 ? 'مهتم' : 'قيد المتابعة'
        };
    });
}

function refreshIcons(root = document) {
    createIcons({
        root,
        icons: {
            AlertCircle,
            Bell,
            CalendarCheck2,
            CheckCircle2,
            CircleHelp,
            Hourglass,
            PhoneMissed,
            Clock,
            ChevronLeft,
            ChevronRight,
            CloudOff,
            Info,
            LoaderCircle,
            Leaf,
            MapPin,
            Maximize2,
            Minimize2,
            Moon,
            MoonStar,
            Pause,
            Play,
            RefreshCw,
            Settings,
            Sun,
            Video
        }
    });
    root.querySelectorAll('svg[data-lucide]').forEach(icon => icon.removeAttribute('data-lucide'));
}

// ========================================
// ⏰ Utilities
// ========================================

const safeDisplayText = value => escapeHTML(toEnglishDigits(value));

// ⚠️ NOTE: Engineer name matching is also handled in utils.js → getEngineerShortName()
// If you add or rename an engineer, update BOTH functions.
function getDeveloperGradient(team) {
    const color = getEngineerColor(team);
    return `linear-gradient(135deg, ${color}, color-mix(in srgb, ${color} 68%, #08111f))`;
}

/** A crest beside the engineer's name, where one was asked for. */
function renderEmblems(team) {
    const emblems = getEngineerProfile(team)?.emblems || [];
    return emblems.length
        ? `<span class="id-emblems" aria-hidden="true">${emblems.map(name => `<span class="id-emblem is-${name}"></span>`).join('')}</span>`
        : '';
}

function getMeetingProgress(timing) {
    if (timing.state === 'running') {
        return Math.min(100, Math.max(4, (Math.abs(timing.minutesUntil) / timing.duration) * 100));
    }
    if (timing.state === 'upcoming' && timing.minutesUntil <= 60) {
        return Math.min(100, Math.max(0, ((60 - timing.minutesUntil) / 60) * 100));
    }
    return 0;
}

// ========================================
// 🎨 Rendering Logic
// ========================================

/**
 * Safely get or update text content of an element by ID
 */
function setSafeText(id, text) {
    const el = document.getElementById(id);
    if (el) el.textContent = toEnglishDigits(text);
}

/** Counts are written directly: a cast tab can be throttled before an animation ends. */
function setStat(id, value, hideWhenZero = false) {
    setSafeText(id, String(value));
    const tile = document.getElementById(id)?.closest('.stat-card');
    if (!tile) return;
    tile.classList.toggle('is-zero', value === 0);
    if (hideWhenZero) tile.hidden = value === 0;
}

function updateDaySummary(meetings) {
    const summary = document.getElementById('day-summary');
    if (!summary) return;
    const hour = getCurrentTimeParts(new Date()).hours;
    const greeting = hour < 12 ? 'صباح الخير' : hour < 18 ? 'مساء الخير' : 'مساء النور';
    summary.textContent = meetings.length
        ? `${greeting}، عندك ${formatMeetingCount(meetings.length)} اليوم`
        : `${greeting}، جدولك هادئ اليوم`;
}

function updatePressureSummary(meetings) {
    const summary = document.getElementById('pressure-summary');
    const text = summary?.querySelector('span');
    if (!summary || !text) return;

    const active = meetings
        .map(meeting => ({ meeting, timing: getMeetingTimingState(meeting) }))
        .filter(item => ['upcoming', 'running'].includes(item.timing.state));
    const engineerMeetings = new Map();

    for (const item of active) {
        const profile = getEngineerProfile(item.meeting.team);
        const key = profile?.id || String(item.meeting.team || '').trim().toLocaleLowerCase();
        if (!key) continue;
        const group = engineerMeetings.get(key) || [];
        group.push(item);
        engineerMeetings.set(key, group);
    }

    let peak = { count: 1, startMinutes: 0 };
    for (const items of engineerMeetings.values()) {
        const events = items.flatMap(item => [
            { minute: item.timing.startMinutes, delta: 1 },
            { minute: item.timing.endMinutes, delta: -1 }
        ]).sort((a, b) => a.minute - b.minute || a.delta - b.delta);
        let count = 0;
        for (const event of events) {
            count += event.delta;
            if (count > peak.count) peak = { count, startMinutes: event.minute };
        }
    }

    const hasPressure = peak.count > 1;
    summary.classList.toggle('has-pressure', hasPressure);
    text.textContent = hasPressure
        ? `تعارض محتمل: ${peak.count} اجتماعات للمهندس نفسه قرب ${formatTime12h(`${String(Math.floor(peak.startMinutes / 60)).padStart(2, '0')}:${String(peak.startMinutes % 60).padStart(2, '0')}`)}`
        : 'لا توجد اجتماعات متداخلة للمهندس نفسه';
}

function applyMeetingGridLayout(grid, count) {
    const mode = getMeetingLayoutMode(count);
    grid.classList.remove('layout-normal', 'layout-compact', 'layout-ultra', 'has-many-meetings');
    grid.classList.add(`layout-${mode}`);

    const styles = getComputedStyle(grid);
    const width = Math.max(0, grid.clientWidth - parseFloat(styles.paddingLeft) - parseFloat(styles.paddingRight));
    const height = Math.max(0, grid.clientHeight - parseFloat(styles.paddingTop) - parseFloat(styles.paddingBottom));
    const layout = chooseMeetingGridLayout({ count, width, height, mode });

    grid.style.setProperty('--meeting-columns', String(layout.columns));
    grid.style.setProperty('--meeting-rows', String(layout.rows));
    grid.dataset.layoutMode = layout.mode;
    grid.dataset.layoutColumns = String(layout.columns);
    grid.dataset.layoutRows = String(layout.rows);
    grid.dataset.layoutCardWidth = String(Math.round(layout.cardWidth));
    grid.dataset.layoutCardHeight = String(Math.round(layout.cardHeight));
    grid.dataset.layoutFits = String(layout.fits);
    fitCardText(grid);
    return layout;
}

/** Shrink only the cards whose title or description needs more lines than the card holds. */
function fitCardText(grid) {
    if (grid.classList.contains('layout-ultra')) return;
    const cards = [...grid.querySelectorAll('.meeting-card')];
    for (const card of cards) card.classList.remove('is-tight');
    // Read every card before writing, so the browser lays the grid out only once.
    const tight = cards.filter(card => {
        const details = card.querySelector('.mc-details');
        const title = card.querySelector('.mc-client');
        // The slack ignores Arabic descenders; a hidden third line is far taller.
        return (details && details.scrollHeight > details.clientHeight + 1)
            || (title && title.scrollHeight > title.clientHeight * 1.25);
    });
    for (const card of tight) card.classList.add('is-tight');
}

function scheduleMeetingGridLayout() {
    if (meetingGridResizeFrame) cancelAnimationFrame(meetingGridResizeFrame);
    meetingGridResizeFrame = requestAnimationFrame(() => {
        meetingGridResizeFrame = 0;
        const grid = document.getElementById('meetings-grid');
        if (grid) applyMeetingGridLayout(grid, grid.querySelectorAll('.meeting-card').length);
    });
}

function setupMeetingGridResponsiveLayout(grid) {
    meetingGridResizeObserver?.disconnect();
    if ('ResizeObserver' in window) {
        meetingGridResizeObserver = new ResizeObserver(scheduleMeetingGridLayout);
        meetingGridResizeObserver.observe(grid);
        const mainContent = document.querySelector('.main-content');
        if (mainContent) meetingGridResizeObserver.observe(mainContent);
    }
    window.addEventListener('resize', scheduleMeetingGridLayout, { passive: true });
    document.addEventListener('fullscreenchange', scheduleMeetingGridLayout);
    document.fonts?.ready?.then(scheduleMeetingGridLayout);

    grid.addEventListener('click', event => {
        const card = event.target.closest('.meeting-card.is-ultra-card');
        if (!card || !grid.contains(card)) return;
        openMeetingDetails(activeMeetings.find(meeting => String(meeting.id) === card.dataset.meetingId));
    });
    grid.addEventListener('keydown', event => {
        const card = event.target.closest('.meeting-card.is-ultra-card');
        if (!card || event.target !== card || !['Enter', ' '].includes(event.key)) return;
        event.preventDefault();
        openMeetingDetails(activeMeetings.find(meeting => String(meeting.id) === card.dataset.meetingId));
    });
}

function openMeetingDetails(meeting) {
    if (!meeting) return;
    if (!meetingDetailsDialog) {
        meetingDetailsDialog = document.createElement('dialog');
        meetingDetailsDialog.className = 'meeting-details-dialog';
        meetingDetailsDialog.setAttribute('aria-labelledby', 'meeting-details-title');
        meetingDetailsDialog.innerHTML = `
            <div class="meeting-details-panel">
              <header class="meeting-details-heading">
                <div><span>تفاصيل الاجتماع</span><h2 id="meeting-details-title"></h2></div>
                <button class="meeting-details-close" type="button" aria-label="إغلاق التفاصيل">×</button>
              </header>
              <dl class="meeting-details-list">
                <div><dt>المسؤول</dt><dd data-meeting-field="team"></dd></div>
                <div><dt>الوقت</dt><dd data-meeting-field="time"></dd></div>
                <div><dt>الطريقة</dt><dd data-meeting-field="via"></dd></div>
                <div><dt>الحالة</dt><dd data-meeting-field="status"></dd></div>
                <div><dt>تأكيد الاجتماع</dt><dd data-meeting-field="confirmation"></dd></div>
                <div><dt>حالة العميل</dt><dd data-meeting-field="clientStatus"></dd></div>
              </dl>
              <div class="meeting-details-actions"></div>
            </div>`;
        meetingDetailsDialog.querySelector('.meeting-details-close').addEventListener('click', () => meetingDetailsDialog.close());
        meetingDetailsDialog.addEventListener('click', event => {
            if (event.target === meetingDetailsDialog) meetingDetailsDialog.close();
        });
        document.body.appendChild(meetingDetailsDialog);
    }

    const projectTitle = meeting.project || 'اجتماع عميل';
    meetingDetailsDialog.querySelector('#meeting-details-title').textContent = projectTitle;
    meetingDetailsDialog.querySelector('[data-meeting-field="team"]').textContent = meeting.team || 'غير محدد';
    meetingDetailsDialog.querySelector('[data-meeting-field="time"]').textContent = formatTime12h(meeting.time);
    meetingDetailsDialog.querySelector('[data-meeting-field="via"]').textContent = meeting.via || 'غير محدد';
    meetingDetailsDialog.querySelector('[data-meeting-field="status"]').textContent = meeting.status || 'قادم';
    const confirmationField = meetingDetailsDialog.querySelector('[data-meeting-field="confirmation"]');
    const badge = getConfirmationBadge(meeting.confirmation, getMeetingTimingState(meeting));
    confirmationField.parentElement.hidden = !badge;
    confirmationField.textContent = badge?.label || '';
    meetingDetailsDialog.querySelector('[data-meeting-field="clientStatus"]').textContent = meeting.clientStatus || 'غير محدد';

    const actions = meetingDetailsDialog.querySelector('.meeting-details-actions');
    actions.replaceChildren();
    for (const link of [
        { label: 'فتح التذكرة', url: meeting.ticketUrl },
        { label: 'دخول الاجتماع', url: meeting.meetUrl }
    ]) {
        if (!isSafeMeetingUrl(link.url)) continue;
        const anchor = document.createElement('a');
        anchor.href = link.url;
        anchor.target = '_blank';
        anchor.rel = 'noopener noreferrer';
        anchor.textContent = link.label;
        actions.appendChild(anchor);
    }

    meetingDetailsDialog.showModal();
}

const isStartingSoon = timing => timing.state === 'upcoming' && timing.minutesUntil <= 10;
const getJoinLabel = timing => timing.state === 'running' ? 'ادخل الآن' : isStartingSoon(timing) ? 'دخول' : 'الرابط';

/** Refresh the minute-level text in place so cards never show a stale countdown. */
function updateCardTimes() {
    const cards = document.querySelectorAll('#meetings-grid .meeting-card:not(.completed):not(.cancelled)');
    if (!cards.length) return;
    const byId = new Map(activeMeetings.map(meeting => [String(meeting.id), meeting]));
    for (const card of cards) {
        const meeting = byId.get(card.dataset.meetingId);
        if (!meeting) continue;
        const timing = getMeetingTimingState(meeting);
        const relative = card.querySelector('.mc-relative');
        const label = getRelativeMeetingLabel(timing);
        if (relative && label && relative.textContent !== label) relative.textContent = label;
        const bar = card.querySelector('.mc-progress span');
        const width = `${getMeetingProgress(timing).toFixed(1)}%`;
        if (bar && bar.style.width !== width) bar.style.width = width;
    }
}

function cardStateKey(meeting, timing = getMeetingTimingState(meeting)) {
    const attention = getConfirmationBadge(meeting.confirmation, timing)?.attention;
    return `${meeting.id}:${timing.state}:${attention ? 'follow-up' : ''}:${isStartingSoon(timing) ? 'soon' : ''}`;
}

function renderUI(meetings) {
    const grid = document.getElementById('meetings-grid');
    if (!grid) {
        console.error('Missing #meetings-grid');
        return;
    }

    const today = formatTodayDate();
    const todayMeetings = meetings.filter(m => m.date === today);

    // Update Stats (Arabic Grammar)
    const meetingStates = todayMeetings.map(meeting => ({ meeting, timing: getMeetingTimingState(meeting) }));
    lastTimingStateSnapshot = meetingStates.map(item => cardStateKey(item.meeting, item.timing)).join('|');

    const countState = state => meetingStates.filter(item => item.timing.state === state).length;
    const done = todayMeetings.filter(meeting => isDone(meeting)).length;
    const missed = todayMeetings.filter(meeting => !isDone(meeting) && isCancelled(meeting)).length;
    const counted = done + missed + countState('running') + countState('upcoming');
    setStat('stat-urgent', countState('running'));
    setStat('stat-pending', countState('upcoming'));
    setStat('stat-done', done);
    setStat('stat-missed', missed);
    // Past meetings with no recorded outcome; shown only when there is something to chase.
    setStat('stat-overdue', todayMeetings.length - counted, true);
    setStat('stat-total', todayMeetings.length);
    updateDaySummary(todayMeetings);
    updatePressureSummary(todayMeetings);

    // Sorting: Pending First, then Done, then Cancelled
    const sorted = [...todayMeetings].sort((a, b) => {
        const aDone = isDone(a) || isCancelled(a);
        const bDone = isDone(b) || isCancelled(b);
        if (aDone && !bDone) return 1;
        if (!aDone && bDone) return -1;
        return (a.time || '').localeCompare(b.time || '');
    });
    const layoutMode = getMeetingLayoutMode(sorted.length);
    grid.classList.remove('layout-normal', 'layout-compact', 'layout-ultra', 'has-many-meetings');
    grid.classList.add(`layout-${layoutMode}`);
    applyMeetingGridLayout(grid, sorted.length);

    const gridSignature = JSON.stringify({
        // Sync health has its own banner; it only changes the grid when the grid is empty.
        empty: sorted.length ? '' : [getSyncWarning(activeSyncResult), activeSyncResult?.sheetName, today].join('|'),
        meetings: sorted.map(meeting => [
            meeting.id, meeting.date, meeting.time, meeting.project, meeting.team, meeting.via,
            meeting.status, meeting.ticketUrl, meeting.meetUrl, meeting.clientStatus,
            meeting.confirmation, cardStateKey(meeting)
        ])
    });
    if (gridSignature === lastGridSignature) {
        updateDynamicState();
        return;
    }
    lastGridSignature = gridSignature;

    if (sorted.length === 0) {
        renderEmptyState(grid);
        refreshIcons();
        updateDynamicState();
        return;
    }

    grid.innerHTML = sorted.map(m => {
        const done = isDone(m);
        const cancelled = isCancelled(m);
        const timing = getMeetingTimingState(m);
        const timingState = timing.state;
        const badge = getConfirmationBadge(m.confirmation, timing);
        const confirmationMarkup = badge ? `
            <div class="mc-confirmation tone-${badge.tone}${badge.attention ? ' needs-follow-up' : ''}" title="تأكيد الاجتماع: ${badge.label}">
                <i data-lucide="${badge.icon}" aria-hidden="true"></i><span>${badge.label}</span>
            </div>` : '';
        const engineerTheme = getEngineerTheme(m.team);
        const hasIdentity = engineerTheme !== 'default';
        const { client, projectDesc, ticketNum } = getMeetingDisplay(m);
        
        const { label: meetingType, kind: meetingKind } = getMeetingType(m.via);
        const isOnline = meetingKind === 'online';
        const isActive = !done && !cancelled;
        const hasSafeMeetingUrl = isActive && isOnline && isSafeMeetingUrl(m.meetUrl);
        const hasSafeTicketUrl = isSafeMeetingUrl(m.ticketUrl);
        const engineerLabel = getEngineerShortName(m.team);
        const isUltraLayout = layoutMode === 'ultra';
        const ultraTitle = [client, projectDesc].filter(Boolean).join(' — ') || client;
        const startsSoon = isStartingSoon(timing);
        const normalizedStatus = String(m.status || '')
            .replace(/[أإآ]/g, 'ا')
            .replace(/ؤ/g, 'و')
            .replace(/ئ/g, 'ي')
            .replace(/[\u064B-\u065F\u0670]/g, '')
            .trim()
            .toLowerCase();
        const cancelledStatusMeta = /^لم\s*(?:يتم|تتم)$/.test(normalizedStatus)
            ? { label: 'لم يتم', className: 'is-not-done', icon: 'info' }
            : /موجل|موجلة|تاجيل|postponed/.test(normalizedStatus)
                ? { label: 'مؤجل', className: 'is-cancelled', icon: 'info' }
                : { label: 'ملغي', className: 'is-cancelled', icon: 'info' };
        const outcomeMeta = done
            ? { label: 'تم', className: 'is-complete', symbol: '✓', ariaLabel: 'اجتماع مكتمل، تم' }
            : cancelled && cancelledStatusMeta.label !== 'مؤجل'
                ? {
                    label: cancelledStatusMeta.label,
                    className: 'is-not-complete',
                    symbol: '×',
                    ariaLabel: cancelledStatusMeta.label === 'لم يتم' ? 'الاجتماع لم يتم' : 'الاجتماع ملغي'
                }
                : null;
        const statusMeta = done
            ? { label: 'منتهي', className: 'is-done', icon: 'check-circle-2' }
            : cancelled
                ? cancelledStatusMeta
                : timingState === 'running'
                    ? { label: 'جارٍ الآن', className: 'is-running', icon: 'loader-circle' }
                    : timingState === 'overdue'
                        ? { label: 'يحتاج متابعة', className: 'is-overdue', icon: 'alert-circle' }
                        : startsSoon
                            ? { label: 'يبدأ قريباً', className: 'is-soon', icon: 'alert-circle' }
                            : { label: 'قادم', className: 'is-upcoming', icon: 'clock' };
        const relativeLabel = getRelativeMeetingLabel(timing);
        const progress = getMeetingProgress(timing);
        const joinLabel = getJoinLabel(timing);
        // In-person meetings carry their type badge below; only a missing link needs a warning here.
        const noLinkLabel = !isActive ? '' : !meetingType ? 'الطريقة غير محددة' : isOnline ? 'لا يوجد رابط' : '';

        return `
            <article class="meeting-card ${done ? 'completed' : ''} ${cancelled ? 'cancelled' : ''} ${isUltraLayout ? 'is-ultra-card' : ''}
                 ${timingState === 'running' ? 'current' : ''} ${timingState === 'overdue' ? 'overdue' : ''} ${startsSoon ? 'starts-soon' : ''}
                 ${hasIdentity ? `theme-${engineerTheme}` : ''}"
                 ${hasIdentity ? '' : `style="background: ${getDeveloperGradient(m.team)}"`} data-meeting-id="${escapeHTML(String(m.id))}"
                 ${isUltraLayout ? `role="button" tabindex="0" aria-haspopup="dialog" aria-label="عرض تفاصيل الاجتماع: ${safeDisplayText(ultraTitle)}${badge ? '، ' + badge.label : ''}"` : 'tabindex="-1"'}>
              <div class="mc-art" data-project-type="${getProjectType(m.project)}" aria-hidden="true">${renderProjectArt(getProjectType(m.project))}</div>
              ${engineerTheme === 'shady' ? '<div class="mc-crest" aria-hidden="true"></div>' : ''}
              <header class="mc-header">
              ${outcomeMeta
                ? `<div class="mc-outcome-badge ${outcomeMeta.className}" title="${safeDisplayText(outcomeMeta.ariaLabel)}" aria-label="${safeDisplayText(outcomeMeta.ariaLabel)}"><span class="mc-outcome-symbol" aria-hidden="true">${outcomeMeta.symbol}</span><span>${safeDisplayText(outcomeMeta.label)}</span></div>`
                : !isUltraLayout && confirmationMarkup
                ? confirmationMarkup
                : isUltraLayout || timingState !== 'running'
                ? `<div class="mc-status ${statusMeta.className}" title="${safeDisplayText(statusMeta.label)}" aria-label="الحالة: ${safeDisplayText(statusMeta.label)}"><i data-lucide="${statusMeta.icon}"></i><span>${statusMeta.label}</span></div>`
                : ''}

              ${hasSafeMeetingUrl ? `
                ${isUltraLayout
                    ? `<span class="mc-quick-join" aria-hidden="true"><i data-lucide="video"></i></span>`
                    : `<a href="${escapeHTML(m.meetUrl)}" target="_blank" rel="noopener noreferrer" class="mc-quick-join" aria-label="الانضمام إلى اجتماع ${escapeHTML(client)}"><i data-lucide="video"></i><span>${joinLabel}</span></a>`}
              ` : noLinkLabel ? `<div class="mc-location-state missing-link">${noLinkLabel}</div>` : ''}
              </header>

              <div class="card-content">
                <div class="mc-details">
                  ${isUltraLayout ? confirmationMarkup : ''}
                  ${isUltraLayout ? `<div class="mc-ultra-title" dir="auto" title="${safeDisplayText(ultraTitle)}">${safeDisplayText(ultraTitle)}</div>` : ''}
                  <div class="mc-client" dir="auto" title="${safeDisplayText(client)}">${safeDisplayText(client)}</div>
                  <div class="mc-engineer" title="مع ${safeDisplayText(engineerLabel)}">${renderEmblems(m.team)}<span class="mc-engineer-prefix">مع </span><span class="mc-engineer-name">${safeDisplayText(engineerLabel)}</span></div>
                  ${projectDesc ? `<div class="mc-project-desc" dir="auto" title="${safeDisplayText(projectDesc)}">${safeDisplayText(projectDesc)}</div>` : ''}
                  <div class="mc-meta">
                    ${meetingType ? `<div class="mc-type-badge type-${meetingKind}" title="${safeDisplayText(meetingType)}">${safeDisplayText(meetingType)}</div>` : ''}
                    ${ticketNum ? (isUltraLayout
                        ? `<span class="mc-ticket-pill">${ticketNum}</span>`
                        : hasSafeTicketUrl
                        ? `<a class="mc-ticket-pill is-link" href="${escapeHTML(m.ticketUrl)}" target="_blank" rel="noopener noreferrer" aria-label="فتح التذكرة ${ticketNum}">${ticketNum}</a>`
                        : `<div class="mc-ticket-pill">${ticketNum}</div>`) : ''}
                  </div>
                </div>

                <footer class="mc-footer">
                  ${relativeLabel ? `<div class="mc-relative">${relativeLabel}</div>` : ''}
                  <div class="mc-time">
                    <i data-lucide="clock"></i>
                    <span class="en-nums">${formatTime12h(m.time)}</span>
                  </div>
                </footer>
              </div>

              <div class="mc-progress" aria-hidden="true"><span style="width:${progress.toFixed(1)}%"></span></div>

            </article>
        `;
    }).join('');

    refreshIcons();
    fitCardText(grid);
    updateDynamicState();
}

function updateLiveMeetingState() {
    const today = formatTodayDate();
    const snapshot = activeMeetings
        .filter(meeting => meeting.date === today)
        .map(meeting => cardStateKey(meeting))
        .join('|');

    if (snapshot !== lastTimingStateSnapshot) {
        renderUI(activeMeetings);
        return;
    }
    updateDynamicState();
}

function renderEmptyState(grid) {
    const hasError = Boolean(getSyncWarning(activeSyncResult));
    const hasCache = Boolean(activeSyncResult?.hasCache);
    const title = hasError
        ? 'تعذر تحديث اجتماعات اليوم'
        : 'لا توجد اجتماعات مسجلة اليوم';
    const message = hasError
        ? (hasCache ? 'نعرض آخر نسخة محفوظة، وسيُعاد المحاولة تلقائيًا.' : 'تحقق من نشر تبويب الشهر أو الاتصال بمصدر البيانات.')
        : `تمت مراجعة تبويب ${activeSyncResult?.sheetName || 'الشهر الحالي'} ولا توجد اجتماعات لهذا اليوم.`;

    grid.innerHTML = `
        <div class="empty-state ${hasError ? 'has-error' : ''}">
            <i data-lucide="${hasError ? 'cloud-off' : 'calendar-check-2'}"></i>
            <h2>${title}</h2>
            <p>${escapeHTML(message)}</p>
            ${hasError ? '<button class="btn-prime" id="empty-retry-btn" type="button">إعادة المحاولة</button>' : ''}
        </div>
    `;
    document.getElementById('empty-retry-btn')?.addEventListener('click', window.manualRefresh);
}

// ========================================
// ⏰ Clock & Countdown
// ========================================

function startClock() {
    if (clockIntervalId) clearInterval(clockIntervalId);
    const tick = () => {
        const now = new Date();
        prayerCard?.tick(now);
        prayerAlerts?.tick(now);
        const timeParts = getCurrentTimeParts(now);
        let h = timeParts.hours;
        const m = String(timeParts.minutes).padStart(2, '0');
        const suffix = h < 12 ? 'ص' : 'م';
        h = h % 12 || 12;

        setSafeText('live-clock', `${h}:${m} ${suffix}`);

        const dateStr = new Intl.DateTimeFormat('ar-SA-u-ca-gregory-nu-latn', {
            timeZone: APP_TIME_ZONE,
            weekday: 'long',
            day: 'numeric',
            month: 'long',
            year: 'numeric'
        }).format(now);
        setSafeText('live-date', dateStr);
        if (timeParts.seconds % 30 === 0) updateSyncAge();
    };
    tick();
    clockIntervalId = setInterval(tick, 1000);
}

function updateCountdown(meeting) {
    const timer = document.getElementById('countdown-timer');
    const label = document.querySelector('.countdown-label');
    const countdownContainer = document.querySelector('.next-meeting-countdown');
    const details = document.getElementById('countdown-meeting');

    if (!timer || !label || !countdownContainer) return;
    timer.hidden = !meeting;
    if (details) details.hidden = !meeting;

    const theme = meeting ? getEngineerTheme(meeting.team) : 'default';
    if (countdownContainer.dataset.theme !== theme) {
        countdownContainer.classList.remove(`theme-${countdownContainer.dataset.theme}`);
        countdownContainer.dataset.theme = theme;
        if (theme !== 'default') countdownContainer.classList.add(`theme-${theme}`);
        const emblems = document.getElementById('countdown-emblems');
        if (emblems) emblems.innerHTML = meeting ? renderEmblems(meeting.team) : '';
    }

    if (!meeting) {
        label.textContent = !activeSyncResult ? 'جاري تحميل الاجتماعات' : activeMeetings.some(item => item.date === formatTodayDate())
            ? 'انتهت اجتماعات اليوم' : 'لا اجتماعات اليوم';
        countdownContainer.classList.remove('urgent');
        return;
    }

    setSafeText('countdown-client', getMeetingDisplay(meeting).client);
    setSafeText('countdown-engineer', [getEngineerShortName(meeting.team), formatTime12h(meeting.time)].filter(Boolean).join(' · '));

    const timing = getMeetingTimingState(meeting);
    const diff = timing.minutesUntil * 60000;

    // Urgency handling (< 5 mins)
    if (diff > 0 && diff < 5 * 60000) {
        countdownContainer.classList.add('urgent');
    } else {
        countdownContainer.classList.remove('urgent');
    }

    if (timing.state === 'running') {
        label.textContent = 'المتبقي للاجتماع الجاري';
        timer.textContent = formatDuration(Math.max(0, timing.duration * 60 + timing.minutesUntil * 60));
    } else {
        label.textContent = timing.minutesUntil <= 5 ? 'يبدأ الاجتماع قريباً' : 'الاجتماع التالي';
        timer.textContent = formatDuration(diff / 1000);
    }

    // Automated Aurora Intensity & Position
    const intensity = (diff > 0 && diff < 5 * 60000) ? 0.25 : 0.12;
    const pos = (diff > 0 && diff < 5 * 60000) ? '50% 10%' : '50% 30%';
    document.documentElement.style.setProperty('--aurora-intensity', intensity);
    document.documentElement.style.setProperty('--aurora-pos', pos);
}

function updateDynamicState() {
    updateVoiceReminderStatus();
    updateCardTimes();
    if (!activeMeetings || !activeMeetings.length) {
        updateCountdown(null);
        markNextCard(null);
        return;
    }

    const today = formatTodayDate();
    const filtered = activeMeetings.filter(m => m.date === today && !isCancelled(m));
    
    const pending = filtered
        .filter(m => !isDone(m))
        .map(m => ({ m, timing: getMeetingTimingState(m) }))
        .filter(item => ['running', 'upcoming'].includes(item.timing.state));

    // Keep the next countdown visible even while another meeting is running.
    const upcoming = pending
        .filter(item => item.timing.state === 'upcoming')
        .sort((a, b) => a.timing.minutesUntil - b.timing.minutesUntil);
    const running = pending
        .filter(item => item.timing.state === 'running')
        .sort((a, b) => b.timing.startMinutes - a.timing.startMinutes);

    const match = upcoming[0] || running[0] || null;
    const current = match?.m || null;

    // Aurora Color Mapping
    const auroraColor = current ? getEngineerColor(current.team) : '#2962FF';
    document.documentElement.style.setProperty('--aurora-color', `${auroraColor}22`);

    updateCountdown(current);
    markNextCard(current);
}

/** Ring the card the countdown is about, so it stands out from across the room. */
function markNextCard(meeting) {
    for (const card of document.querySelectorAll('#meetings-grid .meeting-card')) {
        card.classList.toggle('is-next', Boolean(meeting) && card.dataset.meetingId === String(meeting.id));
    }
}

function formatDuration(seconds) {
    const safeSeconds = Math.max(0, Math.floor(seconds));
    const hours = Math.floor(safeSeconds / 3600);
    const minutes = Math.floor((safeSeconds % 3600) / 60);
    const secs = safeSeconds % 60;
    return hours > 0
        ? `${hours}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
        : `${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function updateVoiceReminderStatus() {
    const container = document.getElementById('voice-reminder-status');
    const text = container?.querySelector('span');
    if (!container || !text) return;

    const reminder = getNextAudioReminder(activeMeetings, formatTodayDate());
    const needsAttention = callFeedMode === 'offline' || (reminder.state !== 'muted' && currentAudioState !== AUDIO_STATE.ENABLED);
    container.classList.toggle('is-muted', reminder.state === 'muted');
    container.classList.toggle('is-due', reminder.state === 'scheduled' && reminder.secondsUntil === 0);
    container.classList.toggle('needs-attention', needsAttention);

    let status;
    if (reminder.state !== 'muted' && currentAudioState === AUDIO_STATE.LOCKED) {
        status = 'اضغط داخل صفحة العرض للسماح بالصوت';
    } else if (reminder.state === 'muted') {
        status = 'النداء الصوتي متوقف';
    } else if (currentAudioState === AUDIO_STATE.FAILED) {
        status = 'تعذّر تشغيل الصوت مؤقتًا';
    } else if (reminder.state === 'scheduled') {
        const alertLabel = 'تذكير الاجتماع';
        status = reminder.secondsUntil === 0
            ? `${alertLabel} مستحق الآن`
            : `${alertLabel} بعد ${formatDuration(reminder.secondsUntil)}`;
    } else {
        status = 'لا يوجد نداء صوتي متبقٍ اليوم';
    }
    if (callFeedMode === 'offline') status = 'اتصال النداءات الإدارية منقطع؛ جارٍ إعادة الاتصال'
        + (reminder.state !== 'muted' && currentAudioState !== AUDIO_STATE.ENABLED ? ` · ${status}` : '');
    if (text.textContent !== status) text.textContent = status;
}

// ========================================
// 🔘 UI Handlers
// ========================================

function updateSyncStatus(result, isLoading = false) {
    const container = document.getElementById('sync-warning');
    if (!container) return;
    if (isLoading) return; // Keep a real failure visible while retrying.
    updateSyncAge(result);
}

function updateSyncAge(result = activeSyncResult) {
    const container = document.getElementById('sync-warning');
    const text = container?.querySelector('span');
    if (!text) return;
    const warning = getSyncWarning(result);
    container.hidden = !warning;
    if (text.textContent !== warning) text.textContent = warning;
}

function setModalBackgroundInert(modal, inert) {
    for (const element of document.body.children) {
        if (element === modal) continue;
        if (inert) {
            if (!element.hasAttribute('data-modal-inert-previous')) {
                element.setAttribute('data-modal-inert-previous', String(element.inert));
            }
            element.inert = true;
        } else if (element.hasAttribute('data-modal-inert-previous')) {
            element.inert = element.getAttribute('data-modal-inert-previous') === 'true';
            element.removeAttribute('data-modal-inert-previous');
        }
    }
}

function trapDialogFocus(event, dialog) {
    if (event.key !== 'Tab') return;
    const focusable = [...dialog.querySelectorAll('button, input, select, a[href], [tabindex]:not([tabindex="-1"])')]
        .filter(element => !element.disabled && !element.hidden && element.getAttribute('aria-hidden') !== 'true');
    if (!focusable.length) {
        event.preventDefault();
        dialog.querySelector('[tabindex="-1"]')?.focus();
        return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
    } else if (!event.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
    }
}

const controlFeedback = new WeakMap();

function setControlFeedback(button, message, kind = 'success') {
    if (!button) return;
    const previous = controlFeedback.get(button);
    if (previous) clearTimeout(previous.timer);
    const original = previous?.original ?? button.dataset.tooltip;
    button.dataset.tooltip = message;
    button.title = message;
    button.classList.toggle('is-success', kind === 'success');
    button.classList.toggle('is-error', kind === 'error');
    const timer = setTimeout(() => {
        controlFeedback.delete(button);
        button.dataset.tooltip = original;
        button.title = original;
        button.classList.remove('is-success', 'is-error');
    }, 1800);
    controlFeedback.set(button, { original, timer });
}

window.manualRefresh = async () => {
    if (window._isManualRefreshing) return;
    window._isManualRefreshing = true;

    const btn = document.getElementById('refresh-now-btn');
    if (btn) {
        btn.disabled = true;
        btn.setAttribute('aria-busy', 'true');
    }
    updateSyncStatus(activeSyncResult, true);

    try {
        const result = await fetchMeetings();
        activeSyncResult = result;
        activeMeetings = result.meetings;
        updateReminderMeetings(activeMeetings);
        updateSyncStatus(result);
        renderUI(activeMeetings);
    } catch (error) {
        activeSyncResult = {
            ...(activeSyncResult || {}),
            meetings: activeMeetings,
            stale: true,
            error: error?.message || 'تعذر تحديث البيانات'
        };
        updateSyncStatus(activeSyncResult);
    } finally {
        window._isManualRefreshing = false;
        if (btn) {
            btn.disabled = false;
            btn.removeAttribute('aria-busy');
            const failed = Boolean(activeSyncResult?.error || activeSyncResult?.stale);
            setControlFeedback(btn, failed ? 'لم يكتمل التحديث' : 'تم التحديث', failed ? 'error' : 'success');
        }
    }
};

function applyTheme(isLight) {
    document.body.classList.toggle('light-mode', isLight);
    const button = document.getElementById('theme-toggle-btn');
    if (!button) return;
    button.innerHTML = `<i data-lucide="${isLight ? 'sun' : 'moon'}"></i>`;
    refreshIcons(button);
}

window.toggleTheme = () => {
    const isLight = !document.body.classList.contains('light-mode');
    localStorage.setItem('theme', isLight ? 'light' : 'dark');
    applyTheme(isLight);
};

function getRiyadhCalendarDate(date = new Date()) {
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Riyadh', year: 'numeric', month: '2-digit', day: '2-digit'
    }).formatToParts(date);
    const values = Object.fromEntries(parts.filter(part => part.type !== 'literal').map(part => [part.type, part.value]));
    return `${values.year}-${values.month}-${values.day}`;
}

function readIqamaProfileSettings(name) {
    const intervals = Object.fromEntries(IQAMA_PRAYER_KEYS.map(key => {
        const raw = document.getElementById(`iqama-${name}-${key}`)?.value ?? '';
        const value = raw.trim() === '' ? null : Number(raw);
        return [key, Number.isInteger(value) ? value : null];
    }));
    return {
        city: document.getElementById('prayer-city-select')?.value || 'riyadh',
        enabled: Boolean(document.getElementById(`iqama-${name}-enabled`)?.checked),
        confirmed: Boolean(document.getElementById(`iqama-${name}-confirmed`)?.checked),
        source: document.getElementById(`iqama-${name}-source`)?.value.trim() || '',
        verifiedAt: document.getElementById(`iqama-${name}-verified`)?.value || '',
        intervals,
        ...(name === 'ramadan' ? {
            startDate: document.getElementById('iqama-ramadan-start')?.value || '',
            endDate: document.getElementById('iqama-ramadan-end')?.value || ''
        } : {})
    };
}

function hydrateIqamaSettings(settings = {}) {
    for (const name of ['regular', 'ramadan']) {
        const profile = settings[name] || {};
        const enabled = document.getElementById(`iqama-${name}-enabled`);
        const confirmed = document.getElementById(`iqama-${name}-confirmed`);
        if (enabled) enabled.checked = profile.enabled === true;
        if (confirmed) confirmed.checked = profile.confirmed === true;
        const source = document.getElementById(`iqama-${name}-source`);
        const verified = document.getElementById(`iqama-${name}-verified`);
        if (source) source.value = profile.source || '';
        if (verified) verified.value = profile.verifiedAt || '';
        for (const key of IQAMA_PRAYER_KEYS) {
            const input = document.getElementById(`iqama-${name}-${key}`);
            if (input) input.value = profile.intervals?.[key] ?? '';
        }
        if (name === 'ramadan') {
            const start = document.getElementById('iqama-ramadan-start');
            const end = document.getElementById('iqama-ramadan-end');
            if (start) start.value = profile.startDate || '';
            if (end) end.value = profile.endDate || '';
        }
    }
}

function collectIqamaSettings() {
    const settings = { ...getSettings().prayerIqama, regular: readIqamaProfileSettings('regular'), ramadan: readIqamaProfileSettings('ramadan') };
    const error = document.getElementById('iqama-config-error');
    const messages = {
        confirmation_required: 'فعّل التذكير بعد تأكيد مدد الإقامة ومصدرها فقط.',
        source_required: 'اكتب مصدرًا واضحًا للتحقق، مثل اسم المسجد أو مرجع التعميم.',
        verification_date_invalid: 'أدخل تاريخ تحقق صحيحًا وحديثًا (خلال آخر 366 يومًا).',
        intervals_invalid: 'أدخل مدة صحيحة من 1 إلى 120 دقيقة لكل صلاة.',
        ramadan_range_invalid: 'تحقق من تاريخي بداية ونهاية رمضان؛ المدة لا تتجاوز 37 يومًا.'
    };
    for (const name of ['regular', 'ramadan']) {
        if (!settings[name].enabled) continue;
        const validation = validateIqamaProfile(settings[name], name, getRiyadhCalendarDate());
        if (!validation.valid) {
            if (error) { error.textContent = messages[validation.reason] || 'راجع إعدادات الإقامة قبل الحفظ.'; error.hidden = false; }
            return null;
        }
    }
    if (error) { error.hidden = true; error.textContent = ''; }
    return settings;
}

function showPrayerAlertStatus(message, durationMs = 10000, eventId = '') {
    const status = document.getElementById('prayer-alert-status');
    if (!status) return;
    status.textContent = message;
    status.hidden = !message;
    if (eventId) status.dataset.eventId = eventId;
    if (prayerAlertStatusTimeout) clearTimeout(prayerAlertStatusTimeout);
    if (message) prayerAlertStatusTimeout = setTimeout(() => {
        status.hidden = true;
        status.textContent = '';
        status.dataset.eventId = '';
        prayerAlertStatusTimeout = null;
    }, durationMs);
}

async function playPrayerAlert(prayer) {
    const label = prayer.kind === 'iqama' ? `إقامة صلاة ${prayer.label}` : `أذان صلاة ${prayer.label}`;
    const result = await playPrayerAnnouncement(() => callReceiver?.loadPrayerAudio(prayer), {
        id: 'prayer:' + prayer.id,
        expiresAt: prayer.expiresAt,
        isRelevant: () => prayerCard?.getSnapshot()?.city === prayer.cityId,
        onDeferred: ({ waitingFor }) => {
            if (waitingFor) showPrayerAlertStatus(`تأخر ${label} قليلًا لحين انتهاء الصوت الحالي.`, 10000, prayer.id);
            else if (currentAudioState === AUDIO_STATE.LOCKED) {
                showPrayerAlertStatus(`حان ${label}؛ اضغط داخل صفحة العرض للسماح بالصوت.`, 10000, prayer.id);
            }
        },
        onStarted: ({ repetition, total }) => showPrayerAlertStatus(`يُشغّل الآن تذكير ${label} · ${repetition} من ${total}.`, 10000, prayer.id)
    });
    if (result.alreadyCompleted) return result;
    if (!result.started) showPrayerAlertStatus(`ظهر تذكير ${label} على الشاشة، لكن تعذر تشغيل الصوت.`, 10000, prayer.id);
    else {
        showPrayerAlertStatus(result.completedRepetitions === 2 ? `اكتمل تذكير ${label} مرتين.` : `لم يكتمل تكرار تذكير ${label}.`, 5000, prayer.id);
    }
    return result;
}

let settingsReturnFocus = null;
window.toggleSettings = () => {
    const modal = document.getElementById('settings-modal');
    if (!modal) return;

    const isOpen = !modal.classList.contains('active');
    if (isOpen) {
        settingsReturnFocus = document.activeElement;
        modal.inert = false;
        setModalBackgroundInert(modal, true);
        modal.classList.add('active');
        modal.setAttribute('aria-hidden', 'false');
        queueMicrotask(() => document.getElementById('sheet-key-input')?.focus());
    } else {
        setModalBackgroundInert(modal, false);
        settingsReturnFocus?.focus?.();
        modal.classList.remove('active');
        modal.setAttribute('aria-hidden', 'true');
        modal.inert = true;
        settingsReturnFocus = null;
    }
    const settings = getSettings();
    const input = document.getElementById('sheet-key-input');
    if (input) input.value = settings.sheetId || '';
    const citySelect = document.getElementById('prayer-city-select');
    if (citySelect) citySelect.value = getPrayerCity(settings.prayerCity)?.id || 'riyadh';
    hydrateIqamaSettings(settings.prayerIqama || {});
};

async function requestScreenWakeLock() {
    if (!('wakeLock' in navigator) || document.visibilityState !== 'visible' || screenWakeLock || wakeLockPending) return;
    wakeLockPending = true;
    try {
        screenWakeLock = await navigator.wakeLock.request('screen');
        screenWakeLock.addEventListener('release', () => { screenWakeLock = null; });
    } catch (error) {
        console.info('[Display] Wake lock unavailable:', error.message);
    } finally {
        wakeLockPending = false;
    }
}

async function toggleDisplayMode() {
    try {
        if (!document.fullscreenElement) {
            await document.documentElement.requestFullscreen();
            document.body.classList.add('display-mode');
        } else {
            await document.exitFullscreen();
        }
    } catch (error) {
        console.warn('[Display] Fullscreen request failed:', error);
        setControlFeedback(document.getElementById('display-mode-btn'), 'تعذر تشغيل شاشة العرض', 'error');
    }
}

/** Hide the pointer and quiet the controls once nobody is touching the wall display. */
function setupIdleChrome(delayMs = 5000) {
    let timer = null;
    const wake = () => {
        document.body.classList.remove('is-idle');
        clearTimeout(timer);
        timer = setTimeout(() => document.body.classList.add('is-idle'), delayMs);
    };
    for (const type of ['pointermove', 'pointerdown', 'keydown']) document.addEventListener(type, wake, { passive: true });
    wake();
}

function syncDisplayModeButton() {
    const active = Boolean(document.fullscreenElement);
    document.body.classList.toggle('display-mode', active);
    const button = document.getElementById('display-mode-btn');
    if (!button) return;
    const label = active ? 'إنهاء العرض' : 'شاشة العرض';
    button.dataset.tooltip = active ? 'إنهاء العرض' : 'شاشة العرض';
    button.title = label;
    button.setAttribute('aria-label', active ? 'إنهاء وضع شاشة العرض' : 'تشغيل وضع شاشة العرض');
    button.innerHTML = `<i data-lucide="${active ? 'minimize-2' : 'maximize-2'}"></i>`;
    refreshIcons();
}

window.saveSettings = () => {
    const input = document.getElementById('sheet-key-input');
    if (!input) return;

    const errorMessage = document.getElementById('sheet-key-error');
    
    const val = input.value.trim();
    if (val === '' || /^2PACX-[A-Za-z0-9_-]+$/.test(val)) {
        input.removeAttribute('aria-invalid');
        if (errorMessage) {
            errorMessage.hidden = true;
            errorMessage.textContent = '';
        }
        const city = document.getElementById('prayer-city-select')?.value || 'riyadh';
        const prayerCity = getPrayerCity(city)?.id || 'riyadh';
        const prayerIqama = collectIqamaSettings();
        if (!prayerIqama) return;
        updateSettings({ sheetId: val, prayerCity, prayerIqama });
        prayerCard?.setCity(prayerCity);
        window.toggleSettings();
        window.manualRefresh();
    } else {
        input.setAttribute('aria-invalid', 'true');
        if (errorMessage) {
            errorMessage.textContent = 'المعرّف غير صحيح. استخدم رابط نشر Google Sheets الذي يبدأ بـ 2PACX-.';
            errorMessage.hidden = false;
        }
        input.focus();
    }
};

// ========================================
// 🚀 Initialization
// ========================================

async function initApp() {
    let stopMeetingNotifications;
    if (document.wasDiscarded) reportAudioDiagnostic('page_reloaded_after_discard');
    const meetingsGrid = document.getElementById('meetings-grid');
    if (meetingsGrid) setupMeetingGridResponsiveLayout(meetingsGrid);
    const layoutPreviewMeetings = getLayoutPreviewMeetings();

    const settings = getSettings();
    populatePrayerCities(document.getElementById('prayer-city-select'), settings.prayerCity);
    prayerCard = createPrayerCard(document.getElementById('prayer-card'), {
        city: settings.prayerCity,
        getIqamaSettings: () => getSettings().prayerIqama
    });
    callReceiver = createCallReceiver({ onConnectionChange: (_, mode) => {
        callFeedMode = mode;
        updateVoiceReminderStatus();
    } });
    prayerAlerts = createPrayerAlerts({
        getSnapshot: () => prayerCard.getSnapshot(),
        // All tabs can discover due events; the shared playback owner alone can play them.
        locks: null,
        getIqamaSettings: () => getSettings().prayerIqama,
        onAlert: prayer => {
            const phrase = getPrayerSpeechText(prayer.key, prayer.kind);
            showPrayerAlertStatus(`${phrase} · ${prayer.city}`, 10000, prayer.id);
            return playPrayerAlert(prayer);
        }
    });
    dhikrSlider = createDhikrSlider(document.getElementById('dhikr-card'));
    startClock();

    document.getElementById('refresh-now-btn')?.addEventListener('click', window.manualRefresh);
    document.getElementById('theme-toggle-btn')?.addEventListener('click', window.toggleTheme);
    document.getElementById('settings-toggle-btn')?.addEventListener('click', window.toggleSettings);
    document.getElementById('display-mode-btn')?.addEventListener('click', toggleDisplayMode);
    document.getElementById('save-settings-btn')?.addEventListener('click', window.saveSettings);
    document.getElementById('cancel-settings-btn')?.addEventListener('click', window.toggleSettings);
    document.getElementById('prayer-city-button')?.addEventListener('click', () => {
        window.toggleSettings();
        queueMicrotask(() => document.getElementById('prayer-city-select')?.focus());
    });
    document.getElementById('prayer-city-select')?.addEventListener('change', event => {
        for (const name of ['regular', 'ramadan']) {
            const savedCity = getSettings().prayerIqama?.[name]?.city || 'riyadh';
            if (savedCity !== event.target.value) document.getElementById(`iqama-${name}-confirmed`).checked = false;
        }
    });

    // Theme sync
    applyTheme(localStorage.getItem('theme') === 'light');

    // Audio State UI Handling
    const activation = document.getElementById('audio-activation');
    function renderAudioPrompt() {
        const visible = getSettings().soundEnabled && currentAudioState !== AUDIO_STATE.ENABLED;
        activation.hidden = !visible;
        activation.querySelector('strong').textContent = currentAudioState === AUDIO_STATE.FAILED
            ? 'تعذّر تشغيل صوت التنبيهات' : 'صوت التنبيهات متوقف';
        activation.querySelector('span').textContent = currentAudioState === AUDIO_STATE.FAILED
            ? 'اضغط هنا لإعادة المحاولة' : 'اضغط هنا لتفعيل الصوت';
    }
    const checkAudio = (initial = false) => {
        if (!getSettings().soundEnabled) return renderAudioPrompt();
        const check = initial ? unlockAudio() : unlockAudio({ recheck: true });
        void check.then(renderAudioPrompt);
    };
    activation.addEventListener('click', event => {
        if (!event.isTrusted) return;
        void unlockAudio({ userGesture: true }).then(ok => {
            renderAudioPrompt();
            if (!ok && !activation.hidden) activation.querySelector('span').textContent = 'تعذّر التفعيل. تحقق من إذن الصوت ثم اضغط للمحاولة';
        });
    });
    const resumeAudioFromGesture = event => {
        if (activation.contains(event.target)) return;
        if (!event.isTrusted || !getSettings().soundEnabled || currentAudioState === AUDIO_STATE.ENABLED) return;
        void unlockAudio({ userGesture: navigator.userActivation?.isActive !== false });
    };
    const resumeAudioFromKey = event => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        resumeAudioFromGesture(event);
    };
    document.addEventListener('pointerdown', resumeAudioFromGesture, { passive: true });
    // Touch and other input types may only grant activation at click time.
    document.addEventListener('click', resumeAudioFromGesture, { passive: true });
    document.addEventListener('keydown', resumeAudioFromKey);

    const sheetKeyInput = document.getElementById('sheet-key-input');
    sheetKeyInput?.addEventListener('input', () => {
        sheetKeyInput.removeAttribute('aria-invalid');
        const message = document.getElementById('sheet-key-error');
        if (message) {
            message.hidden = true;
            message.textContent = '';
        }
    });

    setAudioStateListener((state) => {
        currentAudioState = state;
        renderAudioPrompt();
        updateVoiceReminderStatus();
        if (state === AUDIO_STATE.ENABLED) {
            prayerAlerts?.tick(new Date());
        }
    });
    if (settings.soundEnabled) checkAudio(true);

    if (layoutPreviewMeetings) {
        activeMeetings = layoutPreviewMeetings;
        activeSyncResult = { meetings: layoutPreviewMeetings, stale: false, error: null, sheetName: 'بيانات العرض التجريبية' };
        updateSyncStatus(activeSyncResult);
        renderUI(activeMeetings);
    } else {
        stopMeetingNotifications = startNotificationLoop(
            () => activeMeetings,
            formatTodayDate,
            () => {} // onTick
        );

        // Start Auto-Sync (10s interval is handled inside data.js)
        startAutoSync((result) => {
            activeSyncResult = result;
            activeMeetings = result.meetings;
            updateReminderMeetings(activeMeetings);
            updateSyncStatus(result);
            renderUI(activeMeetings);
        });
    }

    if (dynamicUpdateIntervalId) clearInterval(dynamicUpdateIntervalId);
    dynamicUpdateIntervalId = setInterval(updateLiveMeetingState, 1000);

    document.getElementById('test-sound-btn')?.addEventListener('click', async event => {
        const button = event.currentTarget;
        if (button.disabled) return;
        const report = text => {
            const status = document.getElementById('test-sound-status');
            status.hidden = false;
            status.textContent = text;
        };
        button.disabled = true;
        button.setAttribute('aria-busy', 'true');
        report('جارٍ تهيئة الصوت…');
        try {
            updateSettings({ soundEnabled: true });
            if (!await unlockAudio({ userGesture: event.isTrusted })) {
                report('المتصفح ما سمح بتشغيل الصوت. جرّب الزر من تبويب العرض نفسه.');
                return;
            }
            await playTestAlert(
                success => report(success ? 'اكتمل الاختبار في المتصفح. تأكد أن الصوت مسموع من التلفزيون.'
                    : 'لم يكتمل اختبار الصوت. راجع حالة التبويب والطابور ثم جرّب مرة ثانية.'), {
                    onStarted: ({ repetition, total }) => report(`تشغيل الاختبار · ${repetition} من ${total}`),
                    onDeferred: ({ waitingFor }) => report(waitingFor ? 'الاختبار ينتظر انتهاء التنبيهات الحالية.'
                        : 'بانتظار مسؤولية الصوت في هذا التبويب. تأكد ما فيه تبويب لوحة ثاني ماسك الصوت.')
                }
            );
        } catch {
            report('تعذر تهيئة صوت الاختبار.');
        } finally {
            button.disabled = false;
            button.removeAttribute('aria-busy');
        }
    });

    document.getElementById('authorize-display-btn')?.addEventListener('click', async event => {
        const button = event.currentTarget;
        if (button.disabled || !window.confirm('هل تريد اعتماد هذا المتصفح بدل شاشة العرض السابقة؟')) return;
        const status = document.getElementById('authorize-display-status');
        status.hidden = false;
        status.textContent = 'جارٍ التحقق من صلاحية المدير العام…';
        button.disabled = true;
        try {
            await callReceiver.authorizeDisplay();
            status.textContent = 'تم اعتماد هذا المتصفح لتأكيد وصول النداءات.';
        } catch (error) {
            status.textContent = error?.status === 401 ? 'سجّل الدخول كمدير عام في مركز التحكم على نفس المتصفح ثم أعد المحاولة.'
                : error?.status === 403 ? 'اعتماد شاشة العرض متاح للمدير العام فقط.' : 'تعذر اعتماد شاشة العرض الآن.';
        } finally { button.disabled = false; }
    });

    document.addEventListener('keydown', event => {
        const modal = document.getElementById('settings-modal');
        if (modal?.classList.contains('active')) {
            if (event.key === 'Escape') {
                window.toggleSettings();
                return;
            }
            trapDialogFocus(event, modal);
            return;
        }
        if (!modal?.classList.contains('active')) {
            if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement
                || event.target instanceof HTMLSelectElement || event.target?.isContentEditable
                || event.target?.closest?.('button, a, [role="button"]')) return;
            if (event.key.toLowerCase() === 'r') {
                event.preventDefault();
                window.manualRefresh();
            }
            return;
        }
    });

    document.getElementById('settings-modal')?.addEventListener('click', event => {
        if (event.target.id === 'settings-modal') window.toggleSettings();
    });

    document.addEventListener('fullscreenchange', syncDisplayModeButton);
    // A cast tab or an F11 window needs the screen awake just as much as our own button does.
    void requestScreenWakeLock();
    setupIdleChrome();
    let frozen = false;
    function recheckAlerts({ resume = false, recovery = false } = {}) {
        if (frozen && !resume) return;
        if (resume) {
            frozen = false;
            reportAudioDiagnostic('lifecycle_resumed', { discarded: document.wasDiscarded === true });
            callReceiver?.resume();
        }
        const now = new Date();
        prayerCard?.tick(now);
        prayerAlerts?.resume(now);
        resumeAudioPlayback({ recovery: resume || recovery });
        if (resume) checkAudio();
    }
    function freezeAlerts() {
        frozen = true;
        suspendAudioPlayback();
        callReceiver?.suspend();
    }
    document.addEventListener('freeze', freezeAlerts);
    document.addEventListener('resume', () => recheckAlerts({ resume: true }));
    window.addEventListener('pageshow', event => { if (event.persisted) recheckAlerts({ resume: true }); });
    window.addEventListener('online', () => {
        if (!frozen) callReceiver?.resume();
        recheckAlerts({ recovery: true });
    });
    document.addEventListener('visibilitychange', () => {
        reportAudioDiagnostic('visibility_changed');
        if (!frozen && document.visibilityState === 'visible') {
            void callReceiver?.checkSession();
            checkAudio();
        }
        void requestScreenWakeLock();
        recheckAlerts();
    });

    window.addEventListener('pagehide', event => {
        freezeAlerts();
        if (event.persisted) return;
        stopMeetingNotifications?.();
        prayerCard?.destroy();
        prayerAlerts?.destroy();
        callReceiver?.destroy();
        if (prayerAlertStatusTimeout) clearTimeout(prayerAlertStatusTimeout);
        dhikrSlider?.destroy();
        clearInterval(clockIntervalId);
        clearInterval(dynamicUpdateIntervalId);
    });

    refreshIcons();
}

document.addEventListener('DOMContentLoaded', initApp);

