# Opdracht 6 — Docker, Azure en publicatie

## Architectuur en gegevensbehoud

```mermaid
flowchart LR
    Browser[Browser HTTPS]
    Frontend[Azure Static Web Apps Standard<br/>React/Vite]
    API[API Container App<br/>ASP.NET Core 10]
    DB[(Azure SQL Database)]
    LocalBrowser[Lokale browser]
    ComposeFE[Compose frontend<br/>Nginx]
    ComposeAPI[Compose API<br/>ASP.NET Core]
    ComposeDB[(SQL Server container<br/>/var/opt/mssql)]
    Volume[(Benoemd volume<br/>portfolio-sql-data)]

    Browser -->|same-origin /api/*| Frontend
    Frontend -->|SWA linked backend + access provider| API
    API -->|EF Core + ConnectionStrings__Portfolio| DB
    LocalBrowser --> ComposeFE
    ComposeFE -->|/api/*, intern netwerk| ComposeAPI
    ComposeAPI -->|EF Core| ComposeDB
    ComposeDB --- Volume

    subgraph Publish[GitHub Actions: twee handmatige main-workflows]
      DispatchAPI[API workflow_dispatch + branchguard]
      DispatchUI[Static Web App workflow_dispatch + branchguard]
      Tests[dotnet test]
      BuildUI[npm ci + lint + npm run build]
      Image[Build API SHA-tag]
      Registry[(Azure Container Registry)]
      Update[Update bestaande API Container App]
      StaticDeploy[Deploy dist to Static Web Apps]
      Verify[Actieve API-revisie + GET via Static Web App]
      DispatchAPI --> Tests
      DispatchAPI --> BuildUI
      DispatchUI --> Tests
      DispatchUI --> BuildUI
      Tests --> Image
      Image --> Registry
      Registry --> Update
      Update --> Verify
      BuildUI --> StaticDeploy
    end
    Update --> API
    StaticDeploy --> Frontend
```

Voor Azure publiceert `publish-static-web-app.yml` de Vite-build naar Azure Static Web Apps Standard. `frontend/client/public/staticwebapp.config.json` stuurt React-routes naar `index.html` en sluit `/api` uit van de SPA-fallback. De API blijft in Azure Container Apps en wordt via de Static Web App **APIs → Link → Container App** onder dezelfde `/api`-origin beschikbaar gemaakt. Deze API-integratie vereist een bereikbaar Container App en de Standard Static Web Apps-laag; de link beheert de `Azure Static Web Apps (Linked)`-toegangsprovider.

De Docker-buildcontext blijft de repositoryroot voor de lokale Compose-stack; `.dockerignore` sluit secrets, lokale builds, testartefacten, `node_modules`, screenshots en lokale `appsettings*.json` uit. `Dockerfile.frontend` doet `npm ci` en `npm run build`, waarna Nginx alleen `dist` serveert. `Dockerfile.api` doet `dotnet publish` van alleen `Portfolio.Api` en gebruikt ASP.NET Core runtime 10. De API-container moet de connectionstring via `ConnectionStrings__Portfolio` krijgen; lokale settings worden niet in de image opgenomen. De testprojecten zitten niet in de runtime-image. De lokale Compose/Nginx frontend blijft ongewijzigd; alleen Azure gebruikt Static Web Apps.

`compose.yaml` heeft precies `frontend`, `api` en `db`. Het SQL Server-volume is op `/var/opt/mssql` gemount. `db` heeft een readinesscheck; `api` wacht op SQL-readiness, voert bestaande EF-migraties uit en seedt rollen vóór de API healthcheck; `frontend` wacht op de API. API en SQL hebben geen extern gepubliceerde poort; lokale SQL is optioneel alleen op loopback gepubliceerd. Het Compose-project (`-p`) bepaalt de stabiele volume-naam. `down -v` wist records en is nadrukkelijk geen stap in deze handleiding.

Voor lokaal gebruik proxy't Nginx `/api/` zonder pad/query-wijziging en met cookieheaders; alleen frontendroutes vallen terug op `index.html`. Azure gebruikt geen Nginx-container: Static Web Apps proxyt `/api/*` same-origin naar de gekoppelde API en de configuratie voorkomt dat API-errors als `index.html` worden teruggegeven. Er is geen CORS-configuratie nodig. Een API Container App die aan SWA is gekoppeld moet external ingress gebruiken omdat netwerk-geïsoleerde backends niet worden ondersteund; de SWA-link beperkt toegestane toegang. Verwijder de gekoppelde authenticatieprovider niet en stel die niet in op publieke toegang.

De huidige API past migraties toe met EF Core `MigrateAsync()` en seedt rollen daarna; er is geen `EnsureCreated`, database reset of `Drop`. SQL Server wordt niet vervangen door SQLite in productie. Azure SQL blijft beheerde SQL Server; de API-configuratienaam blijft `ConnectionStrings__Portfolio`. In Azure moet het DB-account de benodigde schema- en datarechten hebben om de bestaande migraties en Identity-role seeding uit te voeren. Maak eerst een herstelbare DB-back-up vóór migratie.

## Runtime-authenticatie en CSRF

De Auth-cookie is Secure/HttpOnly/SameSite=Strict. Het tokenendpoint `GET /api/auth/csrf` retourneert het requesttoken; het antiforgery-cookie blijft HttpOnly en de frontend bewaart het requesttoken uitsluitend in geheugen. POST login/registratie en geauthenticeerde POST/PUT/DELETE vereisen `X-CSRF-TOKEN`; tokenuitgifte wordt na identiteitswisseling vernieuwd. CSRF is 400; anonieme beveiligde mutaties 401; Gast 403. Nieuwe registratie kent server-side alleen Gast toe.

Static Web Apps is de publieke frontend. De API Container App gebruikt external ingress achter de door Azure beheerde SWA-link, niet een publieke browser-URL of frontend-Nginx upstream. Houd de API op `minReplicas=1` en `maxReplicas=1` zolang Data Protection-sleutels niet gedeeld persistent worden opgeslagen. Dan blijven cookies geldig bij normaal verkeer naar dezelfde replica; na een nieuwe container/revisie kan een nieuwe login nodig zijn. Schaal niet horizontaal zonder gedeelde, beveiligde Data Protection key-ring.

## Release workflow

`.github/workflows/publish-static-web-app.yml` en `.github/workflows/publish-azure.yml` zijn `workflow_dispatch`-only en controleren expliciet `refs/heads/main`. De Static Web App-workflow test API/frontend, bouwt met lockfile/lint en deployt alleen `dist`. De API-workflow test/buildt, pusht alleen de API-image met commit-SHA-tag, werkt uitsluitend de bestaande API Container App bij en controleert de actieve revisie plus `GET /api/projects` via de Static Web App. Elke workflow heeft een eigen concurrency-groep; geen `continue-on-error`. Er is geen deployment vanuit deze sessie.

### GitHub-repository Variables en Azure-rollen

Maak in GitHub **Settings → Secrets and variables → Actions → Variables** deze repository Variables:

| Variable | Waarde |
|---|---|
| `AZURE_CLIENT_ID` | app/client-ID van de federated workflow identity |
| `AZURE_TENANT_ID` | Entra tenant-ID |
| `AZURE_SUBSCRIPTION_ID` | Azure subscription-ID |
| `AZURE_RESOURCE_GROUP` | resource group met de API Container App |
| `AZURE_API_APP` | bestaande API Container App gekoppeld aan Static Web Apps |
| `AZURE_STATIC_WEB_APP_URL` | HTTPS-origin van Static Web Apps, zonder `/api` |
| `ACR_NAME` | alleen de ACR-naam, zonder `.azurecr.io` |

De API-workflow heeft geen GitHub secret nodig wanneer OIDC correct is ingesteld. De Static Web App-workflow heeft één repository Secret: `AZURE_STATIC_WEB_APPS_API_TOKEN` (SWA deployment token). De API-DB connection string hoort uitsluitend als Container App secret `portfolio-connectionstring` te staan en als `ConnectionStrings__Portfolio=secretref:portfolio-connectionstring` naar de API-container te worden gemapt. Voer geen DB-credential in GitHub variables, workflow YAML, Docker ARG, `VITE_`-variabele of build output in.

Ken de workflow-identity toe:

- **AcrPush** op de scope van de ene ACR (image push).
- **Container Apps Contributor** op de scope van uitsluitend de bestaande API Container App (image update en revision-inspectie).

Ken de API Container App pull-identity **AcrPull** toe op de ACR-scope en configureer die als registry pull identity op die app. De workflow identity en runtime pull identity zijn verschillende vertrouwensgrenzen. Configureer GitHub OIDC federated credentials uitsluitend voor `repo:RLLY07/RLLY.github.io:ref:refs/heads/main` met issuer `https://token.actions.githubusercontent.com` en audience `api://AzureADTokenExchange`. Beperk workflow-write-rechten tot de genoemde scopes.

## Release- en testmatrix

| Controle | Verwacht |
|---|---|
| `GET /api/projects`, detail, F5 | 200; zelfde bestaande record via SQL |
| `GET /api/blogposts`, detail, F5 | 200; zelfde bestaande record via SQL |
| Create/update/delete project en blogpost | Editor/Admin toegestaan; API-response en blijvende status na F5 |
| Registratie en nieuwe sessie | Alleen Gast; geen clientrol; login geeft Identity-cookie |
| Login/logout en sessiecontrole | `GET /api/auth/me` geeft actuele rol; logout wist cookie/sessiestate |
| Anonieme mutatie met geldige DTO | 401, geen HTML redirect |
| Gast-muutatie met geldige DTO + verse CSRF | 403, geen wijziging |
| Missing/invalid CSRF na authwisseling | 400 ProblemDetails; nieuwe token herstellen via `GET /api/auth/csrf` |
| Frontend rechtstreeks openen op detailpad | SPA `index.html`, daarna echte detail GET; API 404 blijft API 404 |
| Azure workflow op andere branch of test/build-fout | Publicatiejob niet uitgevoerd |
| Compose `up -d --force-recreate`, identiek `-p` | `docker compose ps` toont nieuwe IDs; hetzelfde unieke SQL-record blijft bestaan |

Dezelfde rolmatrix geldt voor projects en blogposts. De bestaande integratietests isoleren de provider; productie/Compose/Azure blijft SQL Server. Voer Azure-auth- en cookietests uit via de Static Web App-origin; test niet rechtstreeks via de API-app-FQDN.

## Twee-run-v2 bewijs

De zichtbare footer is [SiteLayout.jsx](../frontend/client/src/components/SiteLayout.jsx), in het `<footer className="site-footer">`-blok. Laat de zichtbare footerwijziging achterwege tot live-v1 echt geslaagd is. Voor v2 is een mogelijke korte tekst: **“Meer werk in ontwikkeling.”**

Na de eerste geslaagde Static Web App-run: bewaar de Actions-runlink en SHA lokaal, registreer via een Editor/Admin een uniek blijvend bewijsitem, noteer het ID en de publieke detail-URL, maak echte voor-run2 screenshots en controleer die. Laat het bewijsitem staan. Pas daarna alleen de footertekst aan, commit dat kleine wijzigingspakket zelf en start dezelfde Static Web App-workflow op `main`. Na de tweede run: fotografeer de tweede run/SHA, nieuwe footer en hetzelfde item op dezelfde detail-URL na F5. Dit repositorywerk heeft geen runlinks, SHAs, livebeelden of publieke URL verzonnen; er zijn nog geen twee publicaties vanuit deze sessie.

## Nog zelf uit te voeren

1. Start Docker Desktop en voer de lokale Compose-stappen uit. Controleer eerst of de gekozen Compose-projectnaam al actief is; behoud het volume.
2. Provision/prijs Azure-resources en voltooi de stappen in [AZURE_STAPPEN.md](AZURE_STAPPEN.md). Maak de API Container App, database-secret, ACR pull identity en Static Web App Standard; koppel de API in Static Web Apps **APIs**.
3. Vul de GitHub Variables, het Static Web Apps deployment-token Secret, OIDC trust en Azure role assignments in. Start eerst de Static Web App-workflow en daarna de API-workflow vanaf `main`; controleer de API-revisie en publieke GET via SWA.
4. Maak het eigen bewijsitem en leg run/SHA/URL vast. Pas uitsluitend daarna de footer aan en start run 2.
5. Leg de resterende scenario's vast met de Playwright-helper; zie [bewijs opdracht 6](bewijs-6/index.md).
