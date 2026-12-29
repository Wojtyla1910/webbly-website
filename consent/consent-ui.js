/*!
 * Webbly – Cookie Consent: user interface (banner + settings dialog).
 * Depends only on the public API of consent.js (window.CookieConsent).
 *
 * Any element with [data-cc-open] opens the settings (e.g. the footer link).
 */
(function (w, d) {
    'use strict';
    var CC = w.CookieConsent;
    if (!CC) { try { console.warn('[CookieConsent] consent.js must be loaded before consent-ui.js'); } catch (e) { } return; }
    if (CC._ui) return; // single instance
    CC._ui = true;

    var POLICY = CC.config.privacyPolicyUrl;

    var CATS = [
        {
            id: 'necessary', name: 'Niezbędne', locked: true,
            desc: 'Zapewniają prawidłowe działanie strony i zapamiętują Twoją decyzję dotyczącą plików cookies. Nie można ich wyłączyć.'
        },
        {
            id: 'functional', name: 'Funkcjonalne',
            desc: 'Pozwalają zapamiętać Twoje preferencje i ulepszyć działanie strony.'
        },
        {
            id: 'analytics', name: 'Analityczne',
            desc: 'Pomagają analizować ruch na stronie i tworzyć statystyki odwiedzin.'
        },
        {
            id: 'marketing', name: 'Marketingowe',
            desc: 'Służą do wyświetlania reklam, remarketingu i śledzenia skuteczności kampanii.'
        }
    ];

    // The only item actually stored by the site today (verified during implementation).
    var NECESSARY_ITEMS = [{
        name: CC.config.storageKey,
        provider: 'Webbly (ta strona)',
        type: 'localStorage',
        purpose: 'Zapamiętanie Twojej decyzji: wybrane kategorie, data i godzina zgody, data wygaśnięcia.',
        duration: CC.config.expiryDays + ' dni'
    }];

    function el(tag, attrs, html) {
        var n = d.createElement(tag);
        if (attrs) Object.keys(attrs).forEach(function (k) { n.setAttribute(k, attrs[k]); });
        if (html != null) n.innerHTML = html;
        return n;
    }
    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }
    function fmt(iso) {
        try {
            return new Date(iso).toLocaleString('pl-PL', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
        } catch (e) { return iso; }
    }

    var ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6z"/><path d="M9 12l2 2 4-4"/></svg>';

    /* ---------------- banner ---------------- */
    var banner = el('div', {
        'class': 'cc-banner', id: 'cc-banner', role: 'region',
        'aria-labelledby': 'cc-banner-title', 'aria-describedby': 'cc-banner-desc', hidden: ''
    },
        '<div class="cc-banner__in">' +
        '<div class="cc-banner__ico">' + ICON + '</div>' +
        '<div class="cc-banner__txt">' +
        '<p class="cc-title" id="cc-banner-title">Twoja prywatność ma znaczenie</p>' +
        '<p class="cc-desc" id="cc-banner-desc">Strona nie używa plików cookies analitycznych ani reklamowych. Zapamiętuje w przeglądarce Twój wybór ' +
        'dotyczący cookies, a formularz kontaktowy chroni usługa Cloudflare Turnstile. Opcjonalne kategorie są obecnie nieużywane. ' +
        '<a class="cc-a" href="' + esc(POLICY) + '">Polityka prywatności</a></p>' +
        '</div>' +
        '<div class="cc-actions">' +
        '<button type="button" class="cc-btn cc-btn--main" data-cc-action="accept">Akceptuję wszystkie</button>' +
        '<button type="button" class="cc-btn cc-btn--main" data-cc-action="reject">Odrzucam opcjonalne</button>' +
        '<button type="button" class="cc-btn cc-btn--ghost" data-cc-action="settings" aria-haspopup="dialog">Ustawienia</button>' +
        '</div>' +
        '</div>');

    /* ---------------- settings dialog ---------------- */
    var dlg = el('dialog', { 'class': 'cc-modal', id: 'cc-modal', 'aria-labelledby': 'cc-modal-title' });
    var supportsDialog = typeof dlg.showModal === 'function';

    function detailsHtml(cat) {
        var items;
        if (cat.id === 'necessary') {
            items = NECESSARY_ITEMS;
        } else {
            items = [];
            CC.services().filter(function (s) { return s.category === cat.id; }).forEach(function (s) {
                if (!s.cookies.length) {
                    items.push({ name: s.name, provider: s.provider, type: 'skrypt', purpose: s.purpose, duration: '—' });
                }
                s.cookies.forEach(function (c) {
                    items.push({ name: c.name, provider: s.provider || s.name, type: c.type || 'cookie', purpose: c.purpose || s.purpose, duration: c.duration });
                });
            });
        }
        if (!items.length) {
            return '<p class="cc-empty">Obecnie strona nie korzysta z żadnych narzędzi ani plików cookies w tej kategorii.</p>';
        }
        return '<ul class="cc-items">' + items.map(function (i) {
            return '<li><b>' + esc(i.name) + '</b>' +
                '<span><em>Dostawca:</em> ' + esc(i.provider || '—') + '</span>' +
                '<span><em>Rodzaj:</em> ' + esc(i.type || '—') + '</span>' +
                '<span><em>Cel:</em> ' + esc(i.purpose || '—') + '</span>' +
                '<span><em>Okres przechowywania:</em> ' + esc(i.duration || '—') + '</span></li>';
        }).join('') + '</ul>';
    }

    function renderDialog() {
        dlg.innerHTML =
            '<div class="cc-modal__box">' +
            '<div class="cc-modal__head">' +
            '<div class="cc-banner__ico">' + ICON + '</div>' +
            '<div><h2 class="cc-title" id="cc-modal-title">Ustawienia prywatności</h2>' +
            '<p class="cc-desc">Wybierz, na które kategorie plików cookies i podobnych technologii się zgadzasz. ' +
            'Opcjonalne kategorie są domyślnie wyłączone. Swoją decyzję możesz zmienić lub wycofać w każdej chwili, ' +
            'korzystając z linku „Ustawienia cookies” w stopce strony. ' +
            '<a class="cc-a" href="' + esc(POLICY) + '">Polityka prywatności</a></p></div>' +
            '<button type="button" class="cc-x" data-cc-action="close" aria-label="Zamknij ustawienia bez zapisywania">✕</button>' +
            '</div>' +
            '<div class="cc-modal__body">' +
            CATS.map(function (c) {
                var on = c.locked || CC.has(c.id);
                return '<div class="cc-cat">' +
                    '<div class="cc-cat__row">' +
                    '<label class="cc-cat__label" for="cc-t-' + c.id + '">' + esc(c.name) +
                    (c.locked ? ' <span class="cc-badge">Zawsze aktywne</span>' : '') + '</label>' +
                    '<span class="cc-switch">' +
                    '<input type="checkbox" role="switch" id="cc-t-' + c.id + '" data-cc-cat="' + c.id + '"' +
                    (on ? ' checked' : '') + (c.locked ? ' disabled' : '') +
                    ' aria-describedby="cc-d-' + c.id + '">' +
                    '<span class="cc-switch__track" aria-hidden="true"></span></span>' +
                    '</div>' +
                    '<p class="cc-cat__desc" id="cc-d-' + c.id + '">' + esc(c.desc) + '</p>' +
                    '<details class="cc-more"><summary>Szczegóły</summary>' + detailsHtml(c) + '</details>' +
                    '</div>';
            }).join('') +
            statusHtml() +
            '</div>' +
            '<div class="cc-modal__foot">' +
            '<button type="button" class="cc-btn cc-btn--main" data-cc-action="accept">Akceptuję wszystkie</button>' +
            '<button type="button" class="cc-btn cc-btn--main" data-cc-action="reject">Odrzucam opcjonalne</button>' +
            '<button type="button" class="cc-btn cc-btn--ghost" data-cc-action="save">Zapisz wybór</button>' +
            '</div>' +
            '</div>';
    }

    function statusHtml() {
        var c = CC.get();
        if (!c) return '<p class="cc-status">Nie podjęto jeszcze decyzji – opcjonalne pliki cookies są wyłączone.</p>';
        var on = CATS.filter(function (x) { return c.categories[x.id]; }).map(function (x) { return x.name.toLowerCase(); });
        return '<p class="cc-status">Zapisano: <b>' + esc(fmt(c.timestamp)) + '</b> · ważna do: <b>' + esc(fmt(c.expiresAt)) + '</b><br>' +
            'Aktywne kategorie: ' + esc(on.join(', ')) + '. ' +
            '<button type="button" class="cc-linkbtn" data-cc-action="withdraw">Wycofaj zgodę i usuń zapisaną decyzję</button></p>';
    }

    /* ---------------- behaviour ---------------- */
    var lastFocus = null;

    function showBanner() {
        d.documentElement.classList.add('cc-pending');
        banner.hidden = false;
        // next frame → CSS transition runs
        requestAnimationFrame(function () { requestAnimationFrame(function () { banner.classList.add('cc-in'); }); });
    }
    function hideBanner() {
        d.documentElement.classList.remove('cc-pending');
        banner.classList.remove('cc-in');
        var done = function () { if (!banner.classList.contains('cc-in')) banner.hidden = true; };
        banner.addEventListener('transitionend', done, { once: true });
        setTimeout(done, 400); // fallback (reduced motion / no transition)
    }
    function syncBanner() {
        if (CC.shouldShowBanner()) { if (banner.hidden) showBanner(); } else if (!banner.hidden) hideBanner();
    }

    function openSettings() {
        lastFocus = d.activeElement;
        renderDialog();
        d.documentElement.classList.add('cc-lock');
        if (supportsDialog) { if (!dlg.open) dlg.showModal(); } else { dlg.setAttribute('open', ''); }
        var first = dlg.querySelector('input:not([disabled])');
        if (first) first.focus();
    }
    function closeSettings() {
        if (supportsDialog) { if (dlg.open) dlg.close(); } else { dlg.removeAttribute('open'); onClosed(); }
    }
    function onClosed() {
        d.documentElement.classList.remove('cc-lock');
        // Closing without saving is NOT consent: the banner simply stays when there is no decision.
        syncBanner();
        var target = (lastFocus && d.contains(lastFocus) && lastFocus !== d.body) ? lastFocus
            : (!banner.hidden ? banner.querySelector('[data-cc-action="settings"]') : null);
        if (target && target.focus) target.focus({ preventScroll: true });
    }

    function readToggles() {
        var out = {};
        Array.prototype.forEach.call(dlg.querySelectorAll('input[data-cc-cat]'), function (i) {
            if (!i.disabled) out[i.getAttribute('data-cc-cat')] = i.checked;
        });
        return out;
    }

    function act(action) {
        switch (action) {
            case 'accept': CC.acceptAll(); closeSettings(); break;
            case 'reject': CC.rejectOptional(); closeSettings(); break;
            case 'save': CC.save(readToggles(), 'custom'); closeSettings(); break;
            case 'settings': openSettings(); break;
            case 'close': closeSettings(); break;
            case 'withdraw': CC.reset(); closeSettings(); break;
        }
    }

    banner.addEventListener('click', function (e) {
        var b = e.target.closest('[data-cc-action]');
        if (b) act(b.getAttribute('data-cc-action'));
    });
    dlg.addEventListener('click', function (e) {
        if (e.target === dlg) { closeSettings(); return; } // backdrop click
        var b = e.target.closest('[data-cc-action]');
        if (b) act(b.getAttribute('data-cc-action'));
    });
    dlg.addEventListener('close', onClosed);

    // Delegated: any [data-cc-open] element, present now or added later.
    d.addEventListener('click', function (e) {
        var t = e.target.closest && e.target.closest('[data-cc-open]');
        if (!t) return;
        e.preventDefault();
        openSettings();
    });

    CC.openSettings = openSettings;
    CC.onChange(function () {
        syncBanner();
        if (dlg.open) renderDialog();
    });

    function mount() {
        d.body.insertBefore(banner, d.body.firstChild); // early in tab order for keyboard users
        d.body.appendChild(dlg);
        syncBanner();
    }
    if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', mount, { once: true }); else mount();
})(window, document);
