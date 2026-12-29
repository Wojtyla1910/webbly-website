/*!
 * Webbly – colour theme (dark / light).
 *
 * Load synchronously in <head>, before the page is painted, so the wrong theme is never visible.
 *  - a theme chosen with the button is kept in localStorage and always wins,
 *  - without a choice the site follows the operating system (also when it changes while the page is open),
 *  - dark is the fallback.
 * Any element with [data-theme-toggle] switches the theme. The colours live in theme.css.
 */
(function (w, d) {
    'use strict';
    var KEY = 'webbly_theme', root = d.documentElement;
    var BAR = { dark: '#040612', light: '#F5F7FD' }; // browser toolbar, same as --bg
    var NEXT = { dark: 'Włącz jasny motyw', light: 'Włącz ciemny motyw' };
    var system = w.matchMedia ? w.matchMedia('(prefers-color-scheme: light)') : null;

    function valid(v) { return v === 'dark' || v === 'light' ? v : null; }
    function read() { try { return valid(w.localStorage.getItem(KEY)); } catch (e) { return null; } }
    function save(v) { try { w.localStorage.setItem(KEY, v); } catch (e) { /* storage blocked: the choice lasts for this page view */ } }

    var chosen = read();
    function wanted() { return chosen || (system && system.matches ? 'light' : 'dark'); }

    function labels() {
        var text = NEXT[root.getAttribute('data-theme')];
        Array.prototype.forEach.call(d.querySelectorAll('[data-theme-toggle]'), function (b) {
            b.setAttribute('aria-label', text);
            b.title = text;
        });
    }
    function apply(theme) {
        root.setAttribute('data-theme', theme);
        var meta = d.querySelector('meta[name="theme-color"]');
        if (meta) meta.content = BAR[theme];
        labels();
        // for embedded widgets with their own colours (Turnstile in the contact form)
        if (typeof w.CustomEvent === 'function') d.dispatchEvent(new w.CustomEvent('webbly:theme', { detail: theme }));
    }

    /** Apply wanted() on an open page: a short cross-fade where supported, otherwise at once. Never reloads. */
    function change() {
        if (wanted() === root.getAttribute('data-theme')) return;
        var run = function () {
            root.classList.add('theme-switching'); // colour transitions of single elements off
            apply(wanted()); // read here: the cross-fade starts a moment later, and the visitor may have clicked again
            setTimeout(function () { root.classList.remove('theme-switching'); }, 80);
        };
        var still = w.matchMedia && w.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (!d.startViewTransition || still || d.visibilityState !== 'visible') { run(); return; }
        var t = d.startViewTransition(run);
        if (t.ready) t.ready.catch(function () { /* skipped, e.g. by a second quick click – the theme is still applied */ });
    }

    apply(wanted());
    if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', labels, { once: true });

    d.addEventListener('click', function (e) {
        if (!e.target.closest || !e.target.closest('[data-theme-toggle]')) return;
        chosen = wanted() === 'dark' ? 'light' : 'dark';
        save(chosen);
        change();
    });
    if (system && system.addEventListener) system.addEventListener('change', change);
    // the choice made in another tab, or before returning with the Back button
    w.addEventListener('storage', function (e) { if (e.key === KEY || e.key === null) { chosen = read(); change(); } });
    w.addEventListener('pageshow', function (e) { if (e.persisted) { chosen = read() || chosen; change(); } });
})(window, document);
