# Cookie consent – instrukcja dla dewelopera

Pliki:

| Plik | Rola |
|---|---|
| `consent.js` | Logika: zapis/odczyt/wygasanie zgody, blokowanie skryptów, rejestr usług, zdarzenia. Bez UI. |
| `consent-ui.js` | Baner i okno ustawień (PL). Korzysta wyłącznie z API `window.CookieConsent`. |
| `consent.css` | Style (prefiks `cc-`, tokeny kolorów strony). |

Każda strona musi mieć w `<head>` (w tej kolejności, **przed** jakimkolwiek skryptem śledzącym):

```html
<link rel="stylesheet" href="consent/consent.css">
<script src="consent/consent.js"></script>
<script src="consent/consent-ui.js" defer></script>
```

Link do ustawień: dowolny element z atrybutem `data-cc-open`.

## Konfiguracja

Na górze `consent.js` (lub `window.COOKIE_CONSENT_CONFIG = {...}` przed jego załadowaniem):

- `expiryDays` (180) – ważność decyzji. **Zmieniając, zaktualizuj tabelę w polityce prywatności (§08).**
- `revision` (1) – podbij po dodaniu/zmianie narzędzi, aby unieważnić stare zgody i ponownie zapytać.
- `storageKey` (`webbly_cookie_consent`) – klucz w localStorage.
- `showWhenNoOptionalServices` (true) – `false` = baner tylko, gdy istnieje jakaś usługa opcjonalna.

## Dodanie narzędzia (np. GA4, Meta Pixel)

**A. Blokowany tag skryptu** – nie wykona się bez zgody na wskazaną kategorię:

```html
<script type="text/plain" data-cc-category="analytics" data-cc-src="https://www.googletagmanager.com/gtag/js?id=G-XXXX" async></script>
<script type="text/plain" data-cc-category="analytics">
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  gtag('js', new Date()); gtag('config', 'G-XXXX');
</script>
```

**B. Rejestracja w JS** (zalecane – opis trafia też do „Szczegółów” w oknie ustawień, a ciasteczka są usuwane przy wycofaniu zgody):

```js
CookieConsent.register({
  id: 'ga4', name: 'Google Analytics 4', provider: 'Google Ireland Ltd.',
  category: 'analytics', purpose: 'Statystyki odwiedzin',
  cookies: [
    { name: '_ga', purpose: '…', duration: '…' },
    { name: '_ga_<ID>', match: /^_ga_/, purpose: '…', duration: '…' }
  ],
  load() { /* wstrzyknij skrypt – wywoływane maks. raz, tylko po zgodzie */ },
  revoke() { /* opcjonalnie */ }
});
```

Wartości `purpose`/`duration` przepisz z dokumentacji dostawcy – nie zgaduj.

Wycofanie zgody na kategorię, której kod już się wykonał, usuwa zadeklarowane ciasteczka i przeładowuje stronę
(załadowanego skryptu nie da się „wyładować”).

## API

`get()`, `hasDecision()`, `has(cat)`, `save({functional, analytics, marketing}, method)`, `acceptAll()`,
`rejectOptional()`, `reset()`, `onChange(fn)`, `register(service)`, `services()`, `openSettings()`, `scan()`.
Zdarzenie DOM: `document.addEventListener('cookieconsent:change', e => e.detail.consent)`.
