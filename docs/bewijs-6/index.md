# Bewijsindex — opdracht 6

De helper `tools/capture-portfolio.mjs` gebruikt een wegwerp Chromium-context (1440×900) en slaat geen browserprofiel, cookies, tokens, wachtwoorden, HAR of traces op. Alleen echte sessies worden opgenomen; er zijn in deze fase geen lokale containers of Azure-apps gestart.

| Criterium/fase | Figuur | Bestand | Bijschrift | Verwacht | Werkelijk resultaat / blokkade |
|---|---:|---|---|---|---|
| C1 lokaal vóór recreate | — | [compose-ps-before.txt](screenshots/local/2026-12-14T11-01-03-057Z-e42b195f/compose-ps-before.txt) | Voorcontrole en services. | Drie draaiende services en container-ID's. | Niet uitgevoerd: `.env` ontbreekt; Docker-daemon is onbereikbaar. |
| C1 lokaal na recreate | — | [compose-ps-after.txt](screenshots/local/2026-12-14T11-01-03-057Z-e42b195f/compose-ps-after.txt) | Status na mogelijke vervanging. | Nieuwe IDs en hetzelfde blijvende record. | Expliciet niet uitgevoerd; er was geen RECREATE-bevestiging. Geen volume gewist of stack vervangen. |
| C1 lokaal | — | Geen PNG | Browserdetail vóór/na containervervanging. | Zelfde titel/ID na F5 en volume behouden. | Niet vastgelegd; geen database- of recordmutatie uitgevoerd. |
| C2–4 live-v1 | — | Geen PNG | Workflow-run, commit, oorspronkelijke footer, blijvend item. | Echte run/SHA, ID en detail-URL. | Geen publicatie of Azure-aanroep uitgevoerd; er is geen live-URL. |
| C2–4 live-v2 | — | Geen PNG | Tweede workflow-run, aangepaste footer, hetzelfde item na F5. | Tweede SHA en dezelfde online ID/URL. | Wacht op jouw run 1; footer is bewust niet aangepast. |
| C3 Azure | — | Geen PNG | Publieke lijsten/details, auth/rollen, 401/403/CSRF en beide CRUD-reeksen. | Echte Azure SQL, eigen accounts en wegwerpitems. | Azure niet ingericht; geen accounts of online gegevens gewijzigd. |
| C3 lokale proxy | — | [auth-csrf-smoke.txt](../bewijs-5/auth-csrf-smoke.txt) | Same-origin CSRF-token- en cookiecontrole via tijdelijke schone Vite-kopie. | Requesttoken en anonieme sessie werken; cookieflags zijn veilig en waarden blijven geheim. | `/csrf` en anonieme `/me` beide 200; token aanwezig zonder waarde te loggen; antiforgery-cookie HttpOnly, Secure, SameSite=Strict. Geen geauthenticeerde mutatie of Azure-cookieflow getest. |
| C6 | — | [compose-config.txt](compose-config.txt), [docker-daemon-check.txt](docker-daemon-check.txt) | Compose-parse en Docker-engine controle. | Config geldig; daemon beschikbaar voor build/start. | Compose-config geldig (exit 0); Docker Engine ontbreekt (`docker info` exit 1). |
| C6 | — | [npm-ci.txt](npm-ci.txt), [npm-lint.txt](npm-lint.txt), [npm-build.txt](npm-build.txt), [dotnet-test.txt](dotnet-test.txt) | Echte frontend- en backenduitvoer. | Lockfile, lint/build en werkelijk ontdekte tests slagen. | `npm ci`, lint/build geslaagd; 48/48 API-tests. npm meldde 4 dependency-auditbevindingen (3 moderate, 1 critical). |

## Uitgevoerde lokale controles

- `docker compose -p portfolio-wpfw --env-file .env.example config --quiet`: exit 0; alleen dummywaarden, geen services gestart.
- `docker info --format '{{.ServerVersion}}'`: exit 1; Docker Desktop Engine-pipe bestaat niet in deze sessie.
- Frontend lockfile-installatie, `npm run lint` en `npm run build`: geslaagd in een tijdelijke schone kopie van dezelfde frontendbron en lockfile. De gewone `npm ci` in de werkmap faalde omdat een bestaand Vite-proces de native dependency-file vergrendelde; het is niet gestopt of vervangen.
- Read-only same-origin browsercontrole via een tijdelijke schone Vite-proxykopie: `/api/auth/csrf` gaf 200 met requesttoken aanwezig; `/api/auth/me` gaf anoniem 200; antiforgery-cookieflags waren HttpOnly, Secure en SameSite=Strict. Token- en cookiewaarden zijn niet vastgelegd.
- `dotnet test .\backend\Portfolio.sln --configuration Release`: 48 geslaagd, 0 mislukt, 0 overgeslagen. Release isoleerde testbuilds van de bestaande Debug-API die door een ander proces draaide.
- `actionlint` was niet geïnstalleerd; de workflow is niet uitgevoerd en er is geen GitHub/Azure-resource gewijzigd.

## Hervatten

### Lokaal C1

Start Docker Desktop. Maak `.env` volgens [README](../README.md), kies zo nodig een niet-overlappende Compose-subnet en een ongebruikte projectnaam. Maak daarna met een eigen Editor/Admin één uniek project en noteer het ID. Controleer dezelfde projectnaam en volume vóór en na:

```powershell
Set-Location C:\Users\Railey\RLLY.github.io
$project = "portfolio-wpfw"
docker ps --filter "label=com.docker.compose.project=$project"
docker compose -p $project --env-file .env up --build -d
docker compose -p $project --env-file .env ps
Invoke-RestMethod "http://localhost:8080/api/projects/<eigen-id>"
node .\tools\capture-portfolio.mjs --phase local --base-url http://localhost:8080 --project $project --detail-path /projecten/<eigen-id> --headless
```

De helper vraagt afzonderlijk bevestiging voordat `up -d --force-recreate` wordt uitgevoerd. Controleer opnieuw `docker compose ps` en exact hetzelfde detail-ID na F5. Gebruik nooit `down -v`.

### Live-v1

Na jouw geslaagde eerste workflowrun:

```powershell
node .\tools\capture-portfolio.mjs --phase live-v1 --base-url https://<jouw-frontend-host>
```

Vul alleen de echte runlink, SHA en eigen bewijsitem-ID/URL in de prompts in; nooit een wachtwoord, cookie of token.

**Vervolgprompt:** “Run 1 is geslaagd. Hervat uitsluitend live-v1 bewijs met de echte Actions-runlink, SHA, publieke frontend en eigen bewijsitem-ID/URL. Maak en controleer screenshots; wijzig niets aan Azure of de footer.”

### Live-v2

Pas na controle van live-v1 bewijs en `docs/bewijs-6/live-v1-reference.json`:

```powershell
node .\tools\capture-portfolio.mjs --phase live-v2 --base-url https://<jouw-frontend-host>
```

De helper hergebruikt de vastgelegde ID/URL, neemt de tweede run/footer/detail na F5 op en bundelt pas dan gecontroleerde beelden uit alle fasen.

**Vervolgprompt:** “Run 2 is geslaagd. Hervat uitsluitend live-v2 bewijs uit docs/bewijs-6/live-v1-reference.json. Controleer tweede run/SHA, footer en hetzelfde item na F5; maak de gecombineerde ZIP en actualiseer de bewijsindex. Publiceer niets.”

**Huidige aantallen:** 0 PNG en 0 ZIP voor opdracht 6. Er zijn geen echte Docker-container-ID's, browseropnamen, live-runs of Azure-resultaten. De Compose-configuratie en echte opgeschoonde terminaluitvoer zijn wel bewaard.
