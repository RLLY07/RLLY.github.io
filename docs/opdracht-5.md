# Opdracht 5 — React CRUD en Identity

## Huidige implementatie

De API is de bestaande `backend/Portfolio.Api` (.NET 10, SQL Server, `PortfolioDbContext`). De bestaande services en controllers blijven verantwoordelijk voor projecten en blogposts. De migratie `20261123113937_AddIdentity` bevat `AspNetRoles`, alle overige ASP.NET Identity-tabellen en indexen. De API voert migraties uit vóór `IdentityRoleInitializer`; er is geen nieuwe of dubbele Identity-stack en geen `EnsureCreated` in de productie-API.

De React-app staat in `frontend/client`. React Router bedient `/projecten`, `/projecten/:id`, `/blogposts`, `/blogposts/:id`, `/login`, `/registreren` en afgeschermde `/beheer/...`-routes. De frontend gebruikt afzonderlijke modules voor HTTP, projecten, blogposts en auth. Alle requests gaan naar relatieve `/api/...`-paden; Vite proxyt in ontwikkeling naar `https://localhost:7099`.

| Onderwerp | Contract |
|---|---|
| Project | `titel` 150, `beschrijving` 4000, `categorie` 100, optionele `gitHubUrl` 2048, `datum` |
| Blogpost | `titel` 200, `inhoud`, `publicatiedatum` |
| JSON/datum | ASP.NET web-default camelCase; ISO 8601. UI maakt datumweergave op basis van jaar/maand/dag en verschuift geen dag via UTC |
| Create/update/read | POST 201 met item en Location; PUT 204 of 404; GET 200 of 404; DELETE 204 of 404; DTO-validatie 400 |
| Identity | `GET /api/auth/me`, `GET /api/auth/csrf`, POST `/api/auth/register`, `/api/auth/login`, `/api/auth/logout` |

Anonieme registratie en login hebben een vers CSRF-token nodig. Na registratie vraagt de client opnieuw de gebruiker/rollen op; de registratie logt niet automatisch in. Na login en logout wordt een nieuw requesttoken opgehaald. Token en cookie blijven in geheugen/HttpOnly-cookie, nooit in localStorage. De controller kent uitsluitend `Gast` toe. Identity-fouten en `ValidationProblemDetails` worden getoond. De API retourneert 401/403 zonder HTML-redirect; CSRF-fouten zijn 400, onafhankelijk van rolweigering.

## Verzoekstroom

```mermaid
sequenceDiagram
    autonumber
    participant UI as React component
    participant Router as React Router
    participant Client as HTTP client
    participant Proxy as Vite/Nginx same-origin proxy
    participant Controller as ProjectsController
    participant Service as ProjectService
    participant EF as PortfolioDbContext / EF Core
    participant SQL as SQL Server
    participant Identity as ASP.NET Identity / Authorization

    UI->>Router: Open /projecten/17
    Router->>Client: GET project(id, AbortSignal)
    Client->>Proxy: GET /api/projects/17, credentials include
    Proxy->>Controller: GET /api/projects/17
    Controller->>Service: GetByIdAsync(17)
    Service->>EF: AsNoTracking query
    EF->>SQL: SELECT project
    SQL-->>EF: Project row
    EF-->>Service: Project entity
    Service-->>Controller: ProjectDto
    Controller-->>Proxy: 200 JSON or 404
    Proxy-->>Client: Same-origin response
    Client-->>UI: DTO / explicit status
    UI-->>Router: Render detail or retry/404 state

    UI->>Client: POST /api/projects + DTO
    Client->>Proxy: GET /api/auth/csrf, then POST + cookie/header
    Proxy->>Identity: Validate application cookie
    Identity-->>Proxy: Authenticated principal or anonymous
    Proxy->>Identity: RequireRole(Editor, Admin)
    Identity-->>Proxy: Continue or 401/403
    Proxy->>Identity: Validate antiforgery cookie/header
    Identity-->>Proxy: CSRF valid or 400
    Proxy->>Controller: POST /api/projects
    Controller->>Service: CreateAsync(dto)
    Service->>EF: Add + SaveChangesAsync
    EF->>SQL: INSERT project
    SQL-->>EF: Generated ID
    EF-->>Service: Saved entity
    Service-->>Controller: ProjectDto
    Controller-->>Proxy: 201 JSON + Location
    Proxy-->>Client: Response
    Client-->>UI: Navigate to new detail; GET again from API
```

**Authenticatie** is cookie-gebaseerd en wordt gevalideerd door ASP.NET Identity. **Autorisatie** is apart: `[Authorize(Policy = "PortfolioWrite")]` vereist Editor of Admin op elke POST/PUT/DELETE. Antiforgery valideert de combinatie van cookie en `X-CSRF-TOKEN` op mutaties en beschermt ook register/login/logout. De React-beheerroute is alleen UX; de serverpolicy is de beveiligingsgrens.

## Reproduceerbare controles

De volledige geautomatiseerde integratietestmatrix staat in `backend/Portfolio.Api.Tests`. De tests gebruiken een geïsoleerde SQLite in-memory-database, echte registratie/login/cookies, eigen unieke testgebruikers en geen vaste wachtwoorden. Testtotalen en echte uitvoer staan na de lokale run in `docs/bewijs-5/`.

1. Start SQL Server, voer `dotnet ef database update` uit en start API en Vite zoals in [README](../README.md).
2. Open `/projecten` en `/blogposts`; controleer loading en daarna lijst of lege toestand. Open elk item en laad direct `/projecten/{id}` en `/blogposts/{id}` opnieuw met F5.
3. Open een onbekend numeriek ID (verwacht 404) en een niet-numeriek ID (client-validatie); open een onbekend React-pad (eigen 404).
4. Navigeer snel tussen twee bestaande IDs; alleen de laatste response mag zichtbaar blijven. Simuleer in DevTools Network een vertraging en offline/serverfout; controleer foutmelding en Opnieuw proberen.
5. Registreer een eigen account. Controleer in `GET /api/auth/me` uitsluitend `Gast`; probeer een `role`/`roles`-veld mee te sturen en bevestig dat het geen rol toekent. Log in, ververs met F5, en log uit.
6. Als anoniem, voer met geldige DTO een beveiligde POST uit: 401. Log in als Gast, haal een verse CSRF-token op en stuur dezelfde geldige POST: 403. Herhaal met Editor en Admin: toegestane POST/PUT/DELETE, beide inhoudstypen.
7. Met Editor/Admin: maak een uniek testitem, bewerk het vooraf ingevulde formulier, bevestig en annuleer verwijderen, verwijder daarna alleen dit testitem. Controleer na iedere succesvolle mutatie de API-response en F5; controleer 404 voor een verdwenen record.
8. Test verplichte velden, maxima, optionele GitHub-URL en ongeldige datum/URL. Controleer focus op het eerste foutveld, gekoppelde fouttekst en API-ValidationProblemDetails/Identity-foutmelding.
9. In DevTools Network controleer methode, pad, status en relevante JSON-velden. Leg alleen deze informatie vast; verberg `Cookie`, `Set-Cookie`, `X-CSRF-TOKEN`, wachtwoorden en alle andere gevoelige waarden. Exporteer geen HAR.

## Bewijs en grenzen

Zie [bewijsoverzicht opdracht 5](bewijs-5/index.md). De lokale API was bereikbaar voor read-only GET-captures; de bestaande projecten/blogpost zijn niet gewijzigd. Er waren geen eigen interactieve testaccounts beschikbaar voor auth/rollen/CRUD-bewijs. Gebruik `tools/capture-portfolio.mjs` om die echte browserstaten op te nemen zodra je eigen accounts en lokale stack beschikbaar zijn.
