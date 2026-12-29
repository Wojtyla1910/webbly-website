/*!
 * Webbly – Cookie Consent: core logic (no UI).
 *
 * Responsibilities:
 *  - store / read / expire the visitor's consent decision (localStorage),
 *  - gate optional scripts until their category is granted,
 *  - keep a registry of optional services (for later integrations),
 *  - notify listeners about consent changes.
 *
 * Load this file synchronously in <head>, BEFORE any gated script tags.
 * The UI lives in consent-ui.js and talks to this module only through window.CookieConsent.
 *
 * Gating an external script (it will NOT run until consent for its category exists):
 *   <script type="text/plain" data-cc-category="analytics" data-cc-src="https://example.com/x.js" async></script>
 * Gating an inline script:
 *   <script type="text/plain" data-cc-category="marketing"> ... </script>
 * Or from JS: CookieConsent.register({ id, name, provider, category, cookies, load(), revoke() })
 */
(function (w, d) {
    'use strict';
    if (w.CookieConsent) return; // never initialise twice (e.g. script included twice)

    /* ---------- configuration (override with window.COOKIE_CONSENT_CONFIG before this file) ---------- */
    var CONFIG = Object.assign({
        storageKey: 'webbly_cookie_consent',
        // Bump when categories/services change materially – every stored decision becomes invalid
        // and the banner is shown again.
        revision: 1,
        // How long a decision stays valid. After that the visitor is asked again.
        expiryDays: 180,
        privacyPolicyUrl: '/polityka-prywatnosci#cookies',
        // Show the banner even when no optional service is registered (current state of the site).
        showWhenNoOptionalServices: true
    }, w.COOKIE_CONSENT_CONFIG || {});

    var CATEGORIES = ['necessary', 'functional', 'analytics', 'marketing'];
    var OPTIONAL = CATEGORIES.slice(1);
    var SCHEMA = 1;
    var DAY = 864e5;

    /* ---------- storage (localStorage, with in-memory fallback if blocked) ---------- */
    var memory = null;
    var store = {
        get: function () {
            try { return w.localStorage.getItem(CONFIG.storageKey); } catch (e) { return memory; }
        },
        set: function (v) {
            memory = v;
            try { w.localStorage.setItem(CONFIG.storageKey, v); return true; } catch (e) { return false; }
        },
        remove: function () {
            memory = null;
            try { w.localStorage.removeItem(CONFIG.storageKey); } catch (e) { /* ignore */ }
        }
    };

    function warn(msg, err) { try { console.warn('[CookieConsent] ' + msg, err || ''); } catch (e) { /* ignore */ } }

    /** Parse + validate a stored record. Returns null if missing, malformed, outdated or expired. */
    function parse(raw) {
        if (!raw) return null;
        var r;
        try { r = JSON.parse(raw); } catch (e) { return null; }
        if (!r || r.schema !== SCHEMA || r.revision !== CONFIG.revision || typeof r.categories !== 'object') return null;
        var exp = Date.parse(r.expiresAt);
        if (!exp || exp <= Date.now()) return null;
        var cats = { necessary: true };
        OPTIONAL.forEach(function (c) { cats[c] = r.categories[c] === true; });
        return {
            schema: SCHEMA,
            revision: r.revision,
            timestamp: r.timestamp,
            expiresAt: r.expiresAt,
            method: r.method,
            categories: cats
        };
    }

    var state = parse(store.get());
    // Remove invalid / expired leftovers so nothing stale stays on the device.
    if (!state && store.get()) store.remove();

    /* ---------- listeners ---------- */
    var listeners = [];
    function emit(prev) {
        var detail = { consent: api.get(), previous: prev };
        listeners.slice().forEach(function (fn) {
            try { fn(detail); } catch (e) { warn('listener error', e); }
        });
        try { d.dispatchEvent(new CustomEvent('cookieconsent:change', { detail: detail })); } catch (e) { /* old browsers */ }
    }

    /* ---------- service registry + script gating ---------- */
    var services = [];              // registered services (for UI details and lifecycle)
    var loadedCategories = {};      // categories whose code has actually executed in this page view

    function granted(cat) {
        if (cat === 'necessary') return true;
        return !!(state && state.categories[cat] === true);
    }

    function runService(s) {
        if (s._loaded || !granted(s.category) || typeof s.load !== 'function') return;
        s._loaded = true; // set first: guarantees a single initialisation even if load() throws
        loadedCategories[s.category] = true;
        try { s.load(); } catch (e) { warn('service "' + s.id + '" failed to load', e); }
    }

    function activateScripts() {
        var nodes = d.querySelectorAll('script[type="text/plain"][data-cc-category]:not([data-cc-done])');
        Array.prototype.forEach.call(nodes, function (old) {
            var cat = old.getAttribute('data-cc-category');
            if (CATEGORIES.indexOf(cat) < 0) { warn('unknown category "' + cat + '"'); return; }
            if (!granted(cat)) return;
            old.setAttribute('data-cc-done', '');
            var s = d.createElement('script');
            Array.prototype.forEach.call(old.attributes, function (a) {
                if (a.name === 'type' || a.name === 'data-cc-src' || a.name === 'data-cc-done') return;
                s.setAttribute(a.name, a.value);
            });
            s.type = old.getAttribute('data-cc-type') || 'text/javascript';
            var src = old.getAttribute('data-cc-src');
            if (src) s.src = src; else s.text = old.text;
            s.onerror = function () { warn('script failed: ' + (src || 'inline')); };
            loadedCategories[cat] = true;
            old.parentNode.insertBefore(s, old.nextSibling);
        });
    }

    function applyConsent() {
        activateScripts();
        services.forEach(runService);
    }

    /** Best-effort removal of cookies declared by services of revoked categories. */
    function deleteCookies(cat) {
        var host = location.hostname, parts = host.split('.'), domains = ['', host];
        for (var i = 1; i < parts.length - 1; i++) domains.push('.' + parts.slice(i).join('.'));
        var existing = (d.cookie || '').split(';').map(function (c) { return c.split('=')[0].trim(); }).filter(Boolean);
        services.filter(function (s) { return s.category === cat; }).forEach(function (s) {
            (s.cookies || []).forEach(function (c) {
                var pattern = c.match || c.name;
                existing.forEach(function (name) {
                    var hit = pattern instanceof RegExp ? pattern.test(name) : name === pattern;
                    if (!hit) return;
                    domains.forEach(function (dom) {
                        d.cookie = name + '=; Max-Age=0; path=/' + (dom ? '; domain=' + dom : '');
                    });
                });
            });
            if (s._loaded && typeof s.revoke === 'function') {
                try { s.revoke(); } catch (e) { warn('service "' + s.id + '" revoke failed', e); }
            }
        });
    }

    /** Handle a consent transition: clean up revoked categories, start newly granted ones. */
    function transition(prev) {
        var needsReload = false;
        OPTIONAL.forEach(function (c) {
            var was = !!(prev && prev.categories[c]), now = granted(c);
            if (was && !now) {
                deleteCookies(c);
                // Code that already ran cannot be "unloaded" – a reload guarantees it stops.
                if (loadedCategories[c]) needsReload = true;
            }
        });
        emit(prev);
        if (needsReload) { setTimeout(function () { location.reload(); }, 150); return; }
        applyConsent();
    }

    /* ---------- public API ---------- */
    var api = {
        config: CONFIG,
        categories: CATEGORIES.slice(),

        /** Current valid decision (copy) or null when the visitor has not decided yet. */
        get: function () { return state ? JSON.parse(JSON.stringify(state)) : null; },
        hasDecision: function () { return !!state; },
        has: granted,

        /**
         * Save a decision. choices: { functional, analytics, marketing } – anything not strictly true is false.
         * method: 'accept-all' | 'reject-optional' | 'custom' (stored for record keeping).
         */
        save: function (choices, method) {
            var prev = state, now = new Date();
            var cats = { necessary: true };
            OPTIONAL.forEach(function (c) { cats[c] = !!(choices && choices[c] === true); });
            state = {
                schema: SCHEMA,
                revision: CONFIG.revision,
                timestamp: now.toISOString(),
                expiresAt: new Date(now.getTime() + CONFIG.expiryDays * DAY).toISOString(),
                method: method || 'custom',
                categories: cats
            };
            if (!store.set(JSON.stringify(state))) warn('localStorage unavailable – decision kept for this page view only');
            transition(prev);
            return api.get();
        },
        acceptAll: function () { return api.save({ functional: true, analytics: true, marketing: true }, 'accept-all'); },
        rejectOptional: function () { return api.save({}, 'reject-optional'); },

        /** Withdraw: forget the decision entirely (optional categories off, banner shown again). */
        reset: function () {
            var prev = state;
            state = null;
            store.remove();
            transition(prev);
        },

        onChange: function (fn) {
            if (typeof fn === 'function' && listeners.indexOf(fn) < 0) listeners.push(fn);
            return function () { var i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); };
        },

        /**
         * Register an optional service. Its load() runs once, only after its category is granted.
         * { id, name, provider, category, purpose, cookies: [{ name, match?: RegExp, purpose, duration }], load(), revoke() }
         */
        register: function (s) {
            if (!s || !s.id || OPTIONAL.indexOf(s.category) < 0) { warn('invalid service registration', s); return; }
            if (services.some(function (x) { return x.id === s.id; })) return; // no duplicates
            services.push(s);
            runService(s);
        },
        services: function () {
            return services.map(function (s) {
                return { id: s.id, name: s.name, provider: s.provider, category: s.category, purpose: s.purpose, cookies: s.cookies || [] };
            });
        },
        shouldShowBanner: function () {
            if (state) return false;
            return CONFIG.showWhenNoOptionalServices || services.length > 0 ||
                !!d.querySelector('script[type="text/plain"][data-cc-category]');
        },

        /** Replaced by the UI module. */
        openSettings: function () { warn('UI not loaded'); },

        /** Re-scan the DOM for gated scripts (e.g. after inserting markup dynamically). */
        scan: applyConsent
    };

    w.CookieConsent = api;

    // Set before the first paint, so the room reserved for the phone banner (consent.css) causes no layout shift.
    // consent-ui.js removes the class together with the banner.
    if (api.shouldShowBanner()) d.documentElement.classList.add('cc-pending');

    // Keep several open tabs in sync (decision made / withdrawn in another tab).
    w.addEventListener('storage', function (e) {
        if (e.key !== CONFIG.storageKey) return;
        var prev = state;
        state = parse(e.newValue);
        transition(prev);
    });

    if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', applyConsent, { once: true });
    else applyConsent();
})(window, document);
