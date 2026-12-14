# Opdracht 6 — Docker, Azure en publicatie

## Architectuur en gegevensbehoud

```mermaid
flowchart LR
    Browser[Browser HTTPS]
    Frontend[Frontend Container App<br/>React static + Nginx]
    API[Interne API Container App<br/>ASP.NET Core 10]
    DB[(Azure SQL Database)]
    LocalBrowser[Lokale browser]
    ComposeFE[Compose frontend<br/>Nginx]
    ComposeAPI[Compose API<br/>ASP.NET Core]
    ComposeDB[(SQL Server container<br/>/var/opt/mssql)]
    Volume[(Benoemd volume<br/>portfolio-sql-data)]

    Browser -->|same-origin /api/*| Frontend
    Frontend -->|HTTPS + Host/SNI + forwarded headers| API
    API -->|EF Core + ConnectionStrings__Portfolio| DB
    LocalBrowser --> ComposeFE
    ComposeFE -->|/api/*, intern netwerk| ComposeAPI
    ComposeAPI -->|EF Core| ComposeDB
    ComposeDB --- Volume

    subgraph Publish[GitHub Actions: handmatige main-run]
      Dispatch[workflow_dispatch + branchcontrole]
      Tests[dotnet test]
      BuildUI[npm ci + npm run build]
      Images[Build API + frontend<br/>SHA-tags]
      Registry[(Azure Container Registry)]
      Update[Update bestaande Container Apps]
      Verify[Actieve revisies + publieke GET]
      Dispatch --> Tests
      Dispatch --> BuildUI
      Tests --> Images
      BuildUI --> Images
      Images --> Registry
      Registry --> Update
      Update --> Verify
    end
    Update --> API
    Update --> Frontend
```

De Docker-buildcontext is de repositoryroot; `.dockerignore` sluit secrets, lokale builds, testartefacten, `node_modules`, screenshots en lokale `appsettings*.json` uit. `Dockerfile.frontend` doet `npm ci` en `npm run build`, waarna Nginx alleen `dist` serveert. `Dockerfile.api` doet `dotnet publish` van alleen `Portfolio.Api` en gebruikt ASP.NET Core runtime 10. De API-container moet de connectionstring via `ConnectionStrings__Portfolio` krijgen; lokale settings worden niet in de image opgenomen. De testprojecten zitten niet in de runtime-image.

`compose.yaml` heeft precies `frontend`, `api` en `db`. Het SQL Server-volume is op `/var/opt/mssql` gemount. `db` heeft een readinesscheck; `api` wacht op SQL-readiness, voert bestaande EF-migraties uit en seedt rollen vóór de API healthcheck; `frontend` wacht op de API. API en SQL hebben geen extern gepubliceerde poort; lokale SQL is optioneel alleen op loopback gepubliceerd. Het Compose-project (`-p`) bepaalt de stabiele volume-naam. `down -v` wist records en is nadrukkelijk geen stap in deze handleiding.

Nginx proxy't `/api/` zonder pad/query-wijziging en met cookieheaders, upstream-Host, TLS/SNI-validatie en forwarded headers. Een variabele upstream ondersteunt Compose (`api:8080`, HTTP) en Azure (`<interne-fqdn>:443`, HTTPS). Alleen niet-API-paden vallen terug op `index.html`; API-fouten worden nooit als SPA-HTML geserveerd. De API accepteert forwarded headers uitsluitend van geconfigureerde proxy-CIDR's: Compose gebruikt de vaste frontend-IP als `/32`; Azure moet het werkelijke subnet van de directe ACA-proxypeer configureren. Publiceer de API niet als publieke ingress.

De huidige API past migraties toe met EF Core `MigrateAsync()` en seedt rollen daarna; er is geen `EnsureCreated`, database reset of `Drop`. SQL Server wordt niet vervangen door SQLite in productie. Azure SQL blijft beheerde SQL Server; de API-configuratienaam blijft `ConnectionStrings__Portfolio`. In Azure moet het DB-account de benodigde schema- en datarechten hebben om de bestaande migraties en Identity-role seeding uit te voeren. Maak eerst een herstelbare DB-back-up vóór migratie.

## Runtime-authenticatie en CSRF

De Auth-cookie is Secure/HttpOnly/SameSite=Strict. Het tokenendpoint `GET /api/auth/csrf` retourneert het requesttoken; het antiforgery-cookie blijft HttpOnly en de frontend bewaart het requesttoken uitsluitend in geheugen. POST login/registratie en geauthenticeerde POST/PUT/DELETE vereisen `X-CSRF-TOKEN`; tokenuitgifte wordt na identiteitswisseling vernieuwd. CSRF is 400; anonieme beveiligde mutaties 401; Gast 403. Nieuwe registratie kent server-side alleen Gast toe.

De frontend is de enige publieke Container App. De API-app gebruikt internal ingress in dezelfde Container Apps-omgeving; de frontendproxy gebruikt de API-app-FQDN als upstream, HTTPS, correcte Host/SNI en valideert het certificaat. Zet `minReplicas=1` en `maxReplicas=1` voor de API zolang Data Protection-sleutels niet gedeeld persistent worden opgeslagen. Dan blijven cookies geldig bij normaal verkeer naar dezelfde replica; na een nieuwe container/revisie kan een nieuwe login nodig zijn. Schaal niet horizontaal zonder gedeelde, beveiligde Data Protection key-ring.

## Release workflow

`.github/workflows/publish-azure.yml` is `workflow_dispatch`-only en controleert expliciet `refs/heads/main`. Backend-tests en frontend lint/build moeten succesvol zijn (`needs`) voordat een image wordt gebouwd/gepusht. De concurrency-groep voorkomt overlappende productiereleases. Beide images krijgen de volledige commit-SHA-tag; de workflow werkt uitsluitend bestaande Container Apps bij, controleert actieve revisies en doet daarna `GET /api/projects`. Er is geen `continue-on-error` en geen deploy vanaf deze sessie.

### GitHub-repository Variables en Azure-rollen

Maak in GitHub **Settings → Secrets and variables → Actions → Variables** deze repository Variables:

| Variable | Waarde |
|---|---|
| `AZURE_CLIENT_ID` | app/client-ID van de federated workflow identity |
| `AZURE_TENANT_ID` | Entra tenant-ID |
| `AZURE_SUBSCRIPTION_ID` | Azure subscription-ID |
| `AZURE_RESOURCE_GROUP` | resource group met beide Container Apps |
| `AZURE_FRONTEND_APP` | bestaande publieke frontend Container App |
| `AZURE_API_APP` | bestaande interne API Container App |
| `AZURE_PUBLIC_BASE_URL` | HTTPS-origin van de frontend, zonder `/api` |
| `ACR_NAME` | alleen de ACR-naam, zonder `.azurecr.io` |

De workflow heeft geen GitHub secret nodig wanneer OIDC correct is ingesteld. De API-DB connection string hoort uitsluitend als Container App secret `portfolio-connectionstring` te staan en als `ConnectionStrings__Portfolio=secretref:portfolio-connectionstring` naar de API-container te worden gemapt. Voer geen DB-credential in GitHub variables, workflow YAML, Docker ARG, `VITE_`-variabele of build output in.

Ken de workflow-identity toe:

- **AcrPush** op de scope van de ene ACR (image push).
- **Container Apps Contributor** op de scope van de resource group met de bestaande frontend/API-apps (image update en revision-inspectie).

Ken de Container Apps pull-identity **AcrPull** toe op de ACR-scope en configureer die identity als registry pull identity op beide apps. De workflow identity en runtime pull identity zijn verschillende vertrouwensgrenzen. Configureer GitHub OIDC federated credentials uitsluitend voor `repo:RLLY07/RLLY.github.io:ref:refs/heads/main` met issuer `https://token.actions.githubusercontent.com` en audience `api://AzureADTokenExchange`. Beperk workflow-write-rechten tot de genoemde scopes.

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

Dezelfde rolmatrix geldt voor projects en blogposts. De bestaande integratietests isoleren de provider; productie/Compose/Azure blijft SQL Server.

## Twee-run-v2 bewijs

De zichtbare footer is [SiteLayout.jsx](../frontend/client/src/components/SiteLayout.jsx), in het `<footer className="site-footer">`-blok. Laat de zichtbare footerwijziging achterwege tot live-v1 echt geslaagd is. Voor v2 is een mogelijke korte tekst: **“Meer werk in ontwikkeling.”**

Na run 1: bewaar de Actions-runlink en SHA lokaal, registreer via een Editor/Admin een uniek blijvend bewijsitem, noteer het ID en de publieke detail-URL, maak echte voor-run2 screenshots en controleer die. Laat het bewijsitem staan. Pas daarna alleen de footertekst aan, commit dat kleine wijzigingspakket zelf en start dezelfde handmatige workflow op `main`. Na run 2: fotografeer de tweede run/SHA, nieuwe footer en hetzelfde item op dezelfde detail-URL na F5. Dit repositorywerk heeft geen runlinks, SHAs, livebeelden of publieke URL verzonnen; er zijn nog geen twee publicaties vanuit deze sessie.

## Nog zelf uit te voeren

1. Start Docker Desktop en voer de lokale Compose-stappen uit. Controleer eerst of de gekozen Compose-projectnaam al actief is; behoud het volume.
2. Provision/prijs Azure-resources en voltooi de stappen in [AZURE_STAPPEN.md](AZURE_STAPPEN.md). Maak beide apps vóór workflow run 1, maak API-ingress intern, configureer SQL-secret en ACR pull identity.
3. Vul de GitHub Variables/OIDC trust en Azure role assignments in. Test met handmatige `main`-run 1; controleer beide revisies en de publieke GET.
4. Maak het eigen bewijsitem en leg run/SHA/URL vast. Pas uitsluitend daarna de footer aan en start run 2.
5. Leg de resterende scenario's vast met de Playwright-helper; zie [bewijs opdracht 6](bewijs-6/index.md).
