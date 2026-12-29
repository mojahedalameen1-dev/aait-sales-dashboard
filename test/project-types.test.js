import test from 'node:test';
import assert from 'node:assert/strict';
import { getProjectType } from '../src/project-types.js';

test('reads the project kind from the sheet summary', () => {
    const cases = {
        'تسويق لمتجر كاميرات': 'marketing',
        'نظام أتمتة وإدارة': 'ai',
        'نظام اودو': 'systems',
        'ERP System': 'systems',
        'تطبيق توصيل طلبات': 'delivery',
        'تطبيق لمطعم سحابي': 'food',
        'تطبيق عقاري': 'realestate',
        'تطوير لعبة': 'games',
        'متجر الكتروني': 'stores',
        'تطبيق صيانه': 'maintenance',
        'تطبيق فحص السيارات': 'cars',
        'تطبيق للمدارس': 'education',
        'تطبيق وسيط بين المراكز الطبية والمرضى': 'health',
        'منصة لحجز الرحلات': 'travel',
        'موقع دفع الكتروني': 'finance',
        'تطبيق أذكار': 'social',
        'موقع تعريفي': 'website'
    };
    for (const [text, type] of Object.entries(cases)) assert.equal(getProjectType(text), type, text);
});

test('a bare application stays unspecified', () => {
    for (const text of ['تطبيق', 'اجتماع - تطبيق غير موضح الفكرة', '']) assert.equal(getProjectType(text), 'app', text);
});
