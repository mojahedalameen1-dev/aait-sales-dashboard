/** Project kinds, read from the sheet's free-text summary. The first match wins. */
const TYPES = [
    ['marketing', /تسويق|تسوبق|التتسويق|باقات/],
    ['ai', /ذكاء|[اأ]تمت|بوت|الرد ال[آا]لي/],
    ['systems', /[اأ]ودو|\berp\b|نظام|لوحة تحكم|سستم|محاسب|موارد|[اأ]رشف/i],
    ['delivery', /توصيل|[اأ]وبر|نقل|توريد|هنقر/],
    ['food', /مطعم|مطاعم|كافيه|وجبات|لحوم|ملحم|شطائر|ماركت/],
    ['realestate', /عقار|مرافق|شاليه|مزارع|محمي/],
    ['games', /لعب|[اأ]لعاب/],
    ['stores', /متجر|متاجر|[اإ]علانات|حراج/],
    ['maintenance', /صيان|منزلي|تشطيب|مغسل|فلاتر|مقاول/],
    ['cars', /سيار|ورشه|ورشة/],
    ['education', /تعليم|مدارس|مدرس|[اأ]كاديمي/],
    // "طبي" alone would also match inside "تطبيق".
    ['health', /(^|\s)(ال)?طبي(ة|ه)?(\s|$)|مرضى|صالون|مشاغل|تجميل|عياد/],
    ['travel', /حجز|حجوزات|سياح|رحلات|عمرة/],
    ['finance', /دفع|مالي|محفظ|خزن|العقد|قانوني|تعاقد/],
    ['social', /اجتماع[يى]|مجتمع|دعوي|[اأ]ذكار|عائل|[اأ]سرة|عنوسة|جمعي|شجرة/],
    ['website', /موقع/]
];

export function getProjectType(text = '') {
    const value = String(text);
    return TYPES.find(([, pattern]) => pattern.test(value))?.[0] || 'app';
}
