# Bewijsindex — opdracht 5

De captures zijn echte Chromium-opnamen uit een wegwerpcontext van 1440×900. De 33 PNG's zijn opnieuw gedecodeerd; alle zijn 1440×900. De helper maskeert wachtwoord-/e-mailvelden en sessielabels en schrijft geen cookies, tokens, HAR of browserprofieldata weg. De primaire set staat in `screenshots/assignment5/2026-12-14T11-00-03-225Z-884d07d8/`; de vertraagde laadopname staat in de sessie van `11-00-51-743Z`.

| Criterium | Figuur | Bestand | Bijschrift | Verwacht | Werkelijk resultaat / blokkade |
|---|---:|---|---|---|---|
| C1–2 | 1 | [Projectenlijst](screenshots/assignment5/2026-12-14T11-00-03-225Z-884d07d8/02-project-list.png) | `/projecten` | Publieke GET toont API-records. | Echt antwoord: 2 projecten, IDs 5 en 8. |
| C1–2 | 2 | [Projectdetail](screenshots/assignment5/2026-12-14T11-00-03-225Z-884d07d8/07-project-detail.png) | `/projecten/5` | Detail en relevante DTO-velden laden. | GET 200, ID 5, titel `New`. |
| C1–2 | 3 | [Blogpostlijst](screenshots/assignment5/2026-12-14T11-00-03-225Z-884d07d8/03-blogpost-list.png) | `/blogposts` | Publieke GET toont API-records. | Echt antwoord: 1 blogpost, ID 3. |
| C1–2 | 4 | [Blogpostdetail](screenshots/assignment5/2026-12-14T11-00-03-225Z-884d07d8/10-blogpost-detail.png) | `/blogposts/3` | Detail en inhoud laden. | GET 200, ID 3, titel `titel`. |
| C1–2 | 5 | [Laden](screenshots/assignment5/2026-12-14T11-00-51-743Z-d2eb6f40/02-project-list-loading.png) | `/projecten` | Laadstatus zichtbaar vóór antwoord. | Echte GET tijdelijk vertraagd in geïsoleerde capture; laadtoestand is vastgelegd. |
| C1–2 | 6 | [Netwerkfout](screenshots/assignment5/2026-12-14T11-00-03-225Z-884d07d8/12-isolated-network-failure.png) | `/projecten` | Netwerkfout en opnieuw proberen. | Playwright blokkeerde alleen in deze browsercontext de GET; geen API-antwoord verzonnen. |
| C1–2 | 7 | [Onbekend project-ID](screenshots/assignment5/2026-12-14T11-00-03-225Z-884d07d8/08-unknown-project-id.png) | `/projecten/9` | Onbekend ID wordt als 404 getoond. | Echte API-response 404. |
| C1–2 | 8 | [Onbekend blogpost-ID](screenshots/assignment5/2026-12-14T11-00-03-225Z-884d07d8/11-unknown-blogpost-id.png) | `/blogposts/4` | Onbekend ID wordt als 404 getoond. | Echte API-response 404. |
| C1–2 | 9 | [Onbekende React-route](screenshots/assignment5/2026-12-14T11-00-03-225Z-884d07d8/06-unknown-react-route.png) | `/een-onbekende-react-route` | Eigen 404, geen lege pagina. | Echte frontendroute vastgelegd. |
| C1–2 | 10 | [Snel wisselen](screenshots/assignment5/2026-12-14T11-00-03-225Z-884d07d8/09-rapid-project-switch.png) | ID 5 → 8 | Geen oud detail; uiteindelijk alleen het nieuwe detail. | Eerste GET vertraagd; zichtbaar eindresultaat ID 8, titel `New Project`. |
| C2 | 2 | [GET-responses](screenshots/assignment5/2026-12-14T11-00-03-225Z-884d07d8/api-get-evidence.txt) | Methode, pad, status en beperkte JSON-velden plus gekoppeld detail. | Echte GET 200 en JSON die overeenkomt met beeld. | Vastgelegd: `GET /api/projects/5` 200, `id:5`, `titel:New`; ook lijsten en onbekende IDs. Geen DevTools Network-screenshot. |
| C3–4 | 11 | [Registratiescherm](screenshots/assignment5/2026-12-14T11-00-03-225Z-884d07d8/04-registration-screen.png) | `/registreren` | Registratie bevestigt uitsluitend Gast. | Alleen lege UI vastgelegd; geen testaccount aangemaakt of registratie ingediend. |
| C3–4 | 12 | [Loginscherm](screenshots/assignment5/2026-12-14T11-00-03-225Z-884d07d8/05-login-screen.png) | `/login` | Login, rol na refresh en logout. | Alleen lege UI vastgelegd; succes, rol, logout, 401/403 ontbreken. |
| C3–4 | — | [auth-csrf-smoke.txt](auth-csrf-smoke.txt) | Echte same-origin fetch via geïsoleerde Vite-proxykopie. | CSRF-token ophalen en anonieme sessie controleren zonder token- of cookiewaarden vast te leggen. | `/api/auth/csrf` 200 met token aanwezig; `/api/auth/me` 200 anoniem; antiforgery-cookie aanwezig met HttpOnly, Secure en SameSite=Strict. Geen login of mutatie uitgevoerd. |
| C3–5 | — | Geen PNG | Editor/Admin, project/blog POST/PUT/DELETE, verwijderen annuleren, F5, API-validatie en toetsenbordfocus. | Echte respons en blijvende status van eigen tijdelijke records. | Niet uitgevoerd: geen lokale geïsoleerde DB/testaccounts gebruikt; bestaande inhoud ongemoeid gelaten. |
| C1–2 | — | Geen PNG | Lege lijst en 5xx-serverfout. | Alleen echte API-staten. | De lokale API bevatte records; lege lijst en 5xx zijn niet geforceerd of verzonnen. |
| C6 | — | [npm-ci.txt](npm-ci.txt), [npm-lint.txt](npm-lint.txt), [npm-build.txt](npm-build.txt), [dotnet-test.txt](dotnet-test.txt) | Echte lockfile-installatie, lint, build en testuitvoer. | Build/lint slagen; tests worden uitgevoerd. | `npm ci`, lint en build geslaagd; 48/48 backendtests geslaagd. npm meldde 4 dependency-auditbevindingen (3 moderate, 1 critical). |

## Hervatten en PDF-selectie

Start API/SQL en Vite volgens [README](../README.md), gebruik eigen testaccounts/items en leg resterende scenario's vast met:

```powershell
Set-Location C:\Users\Railey\RLLY.github.io
node .\tools\capture-portfolio.mjs --phase assignment5 --base-url http://localhost:5173 --headless --guided
```

Maak eerst de registratie/login/rol/CRUD-stappen in de geopende browser. De helper slaat uitsluitend echte zichtbare states op; lege lijsten worden alleen vastgelegd als de API echt `[]` terugstuurt. De compacte PDF-selectie is figuren 1–10; figuren 11–12 tonen alleen lege accountformulieren. De ZIP bevat alle captures, de index, beperkte GET-evidence en de geschoonde CSRF-smoke-uitvoer; eerdere sessie-ZIP's zijn niet overschreven.

**Gecontroleerd:** 33 PNG, 1440×900 en leesbaar ([validatie](png-validation.txt)). De actuele gecontroleerde Brightspace-ZIP is `brightspace-assignment5-checked-33-png-v4.zip`; er staan nu 7 ZIP's naast elkaar en geen eerdere capture/ZIP is overschreven. DevTools Network, lege lijst, serverfout, echte auth/rol/CRUD en validatiefocus blijven ontbrekend.
