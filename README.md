# RLLY portfolio

This repository contains the existing portfolio pages at the root, a React/Vite portfolio client in `frontend/client`, and an ASP.NET Core API in `backend`. The API uses .NET 10, EF Core 10, SQL Server, `PortfolioDbContext`, and the `ConnectionStrings:Portfolio` setting. The solution and existing Identity/CRUD architecture remain under `backend/`.

The React app keeps the existing navy/blue portfolio styling and uses same-origin `/api/...` URLs. It provides public project and blogpost routes, account screens, and role-protected management screens.

The legacy portfolio content lives in the root HTML pages and `js/projects.js`. The React home/contact pages use the profile and motorcycle content from those files; React project and blog lists/details still load from the API and SQL database, not from the legacy JavaScript. The legacy files provide two finished cases (Klascompas and The Hague Heights), a W.I.P. placeholder, and no blog articles. Add the two cases without changing existing database rows by running `.\tools\Import-LegacyProjects.ps1` against the local API as an Editor or Admin. New registrations are Gast; if needed, `.\tools\Import-LegacyProjects.ps1 -PromoteToEditor` can promote your own authenticated local Gast account through the existing local role command before importing. The helper asks for credentials securely, skips matching titles, and does not create blogposts. Since the source only specifies project years, the required API date uses 1 January as a storage value and the React UI displays the year only.

## Requirements

- .NET 10 SDK and the local `dotnet-ef` tool manifest in `backend/Portfolio.Api/.config/`.
- Node.js 22 and npm; install exactly from `frontend/client/package-lock.json`.
- SQL Server Express/Developer for direct local API development, or Docker Desktop for the three-service local stack.
- PowerShell 5.1+ on Windows.

The MovieLab reference README is not present in this repository. Repo-specific Azure instructions are in [docs/AZURE_STAPPEN.md](docs/AZURE_STAPPEN.md).

## Local development

### Option A: API and Vite against an existing local SQL Server

Configure `ConnectionStrings:Portfolio` using .NET user-secrets, or an environment variable named `ConnectionStrings__Portfolio`. Do not add a real connection string to `appsettings.json`. For example, with SQL Server Express, review the existing local default in `backend/Portfolio.Api/appsettings.json` without copying it into source control.

From the repository root:

```powershell
dotnet restore .\backend\Portfolio.sln
dotnet tool restore --tool-manifest .\backend\Portfolio.Api\.config\dotnet-tools.json
dotnet ef database update --project .\backend\Portfolio.Api\Portfolio.Api.csproj
dotnet run --project .\backend\Portfolio.Api\Portfolio.Api.csproj --launch-profile Portfolio.Api
```

In another PowerShell window:

```powershell
Set-Location .\frontend\client
npm ci
npm run dev
```

Vite serves the client at `http://localhost:5173` and proxies `/api` to the API's local HTTPS URL, `https://localhost:7099`. Trust the local .NET certificate when needed (`dotnet dev-certs https --trust`). You can override the Vite-only proxy target with `API_PROXY_TARGET`; it is not embedded in the frontend build.

### Option B: Compose (frontend, API, SQL Server)

The Compose stack uses one named SQL data volume and a private bridge network; only the frontend and a loopback-only SQL port are published. The frontend has a fixed private IP so the API trusts forwarded headers only from that proxy. If the default subnet overlaps a local/VPN network, change both `PORTFOLIO_NETWORK_SUBNET` and `PORTFOLIO_FRONTEND_IP` in the ignored `.env`. Pick a Compose project name that is not already in use. Reuse exactly that name on subsequent commands so the same volume is used. Never use `docker compose down -v`.

First copy `.env.example` to `.env`, then replace its dummy `DB_PASSWORD` locally. This PowerShell snippet asks for the password without echoing it and writes only the ignored `.env` file:

```powershell
$securePassword = Read-Host "Kies een sterk lokaal SQL Server-wachtwoord" -AsSecureString
$passwordPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword)
try {
    $password = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($passwordPointer)
    $settings = Get-Content .\.env.example | Where-Object { $_ -notmatch '^DB_PASSWORD=' }
    Set-Content -Path .\.env -Value (@("DB_PASSWORD=$password") + $settings) -Encoding ascii
}
finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($passwordPointer)
    $securePassword.Dispose()
    Remove-Variable password, settings -ErrorAction SilentlyContinue
}
```

Check for an existing stack before starting. If the project name is already in use, choose a different name rather than replacing it:

```powershell
$project = "portfolio-wpfw"
docker ps --filter "label=com.docker.compose.project=$project" --format "table {{.ID}}`t{{.Names}}`t{{.Status}}"
docker compose -p $project --env-file .env up --build -d
docker compose -p $project --env-file .env ps
```

On first use, the API waits for SQL Server readiness, applies pending EF migrations, then initializes the `Gast`, `Editor`, and `Admin` role rows. The migration `20261123113937_AddIdentity` adds the complete ASP.NET Identity schema, including `AspNetRoles`; it does not recreate or drop portfolio content. To apply migrations explicitly before starting the API, start only `db` and run `dotnet ef database update` using a local connection string for `localhost,14331` and the same database credentials. The API startup migration is repeatable and is not `EnsureCreated`.

Browse to `http://localhost:8080`. Direct refresh works on `/projecten/{id}` and `/blogposts/{id}`; Nginx serves the SPA fallback for frontend paths and proxies `/api/` without rewriting API errors. To verify the same record survives container replacement:

```powershell
docker compose -p $project --env-file .env ps
# Create one uniquely titled test project in the UI as an Editor/Admin and note its numeric id.
Invoke-RestMethod "http://localhost:8080/api/projects/<id>"
docker compose -p $project --env-file .env up -d --force-recreate
docker compose -p $project --env-file .env ps
Invoke-RestMethod "http://localhost:8080/api/projects/<id>"
```

The same ID should return the same title before and after recreation. Do not delete the named volume.

## API, roles, and security

| Route | Access |
|---|---|
| `GET /api/projects`, `/api/projects/{id:int}` | Anonymous, Gast, Editor, Admin |
| `GET /api/blogposts`, `/api/blogposts/{id:int}` | Anonymous, Gast, Editor, Admin |
| POST/PUT/DELETE `/api/projects` and `/api/blogposts` | Editor or Admin |
| `GET /api/auth/me`, `GET /api/auth/csrf` | Public session/token checks |
| `POST /api/auth/register`, `POST /api/auth/login` | Public, with a fresh CSRF token |
| `POST /api/auth/logout` | Authenticated, with a fresh CSRF token |

New accounts receive only `Gast` on the server. No client-supplied role is accepted. A local operator can assign the roles through the existing `--role-email`/`--role-name` administration command; do this only against a local development database. The application cookie is HttpOnly, Secure, and SameSite=Strict. The antiforgery request token is kept in frontend memory only and sent in `X-CSRF-TOKEN`. A post-login/post-logout token is fetched again because the identity changed. The same-origin proxy is important for cookie and CSRF behavior.

All writes are protected by both the API's `PortfolioWrite` policy and antiforgery validation. A valid cookie with no/invalid CSRF token receives 400; an anonymous write receives 401; a logged-in Gast write receives 403. The React app does not show management actions while session loading is unresolved.

Forwarded host/protocol headers are accepted only from configured proxy IP networks (`ForwardedHeaders:KnownNetworks`). Compose configures the frontend's single static IP as `/32`; local Vite-to-API development uses the default loopback proxy. For Azure, set `ForwardedHeaders__KnownNetworks__0` to the actual immediate ACA proxy source CIDR; do not clear the trusted-proxy list or use an unrestricted range.

Project fields: `titel` (150), `beschrijving` (4000), `categorie` (100), optional `gitHubUrl` (URL, 2048), `datum`. Blogpost fields: `titel` (200), `inhoud`, `publicatiedatum`. JSON uses the ASP.NET web defaults (camelCase); dates are ISO 8601 and the UI formats date-only values without timezone conversion. POST returns 201 and a record, PUT/DELETE return 204 or 404. Invalid DTOs return 400 ValidationProblemDetails. Authentication-required and role-denied responses are JSON 401/403, not HTML redirects.

Use the local database and your own test accounts only. Registration enforces the Identity password policy. Never put passwords, connection strings, cookies, or CSRF tokens in the frontend source, browser storage, logs, screenshots, or commits.

## Tests and checks

From the repository root:

```powershell
dotnet test .\backend\Portfolio.sln --configuration Release --logger "console;verbosity=normal"
Set-Location .\frontend\client
npm ci
npm run lint
npm run build
```

The existing API tests use isolated SQLite in-memory databases; they do not target the configured SQL Server. They exercise Identity, CSRF, public reads, both CRUD APIs, and role policy. For local container validation (Docker Desktop must be running):

```powershell
docker compose -p portfolio-wpfw --env-file .env.example config --quiet
```

The `.env.example` password is dummy-only and must not be used for a real environment. Docker images exclude `.env`, build outputs, local tool dependencies, and screenshot evidence.

## Azure publication

Read [docs/AZURE_STAPPEN.md](docs/AZURE_STAPPEN.md) before provisioning paid Azure resources. Production hosting uses Azure Static Web Apps Standard for the Vite build and the existing Azure Container App for the API. Link the API Container App in the Static Web App's **APIs** settings; Static Web Apps then proxies `/api/*` on the same origin. The linked backend requires externally reachable Container Apps ingress, and the link restricts access to traffic forwarded by that Static Web App. Do not remove its `Azure Static Web Apps (Linked)` authentication provider.

The manual `main`-only workflow `.github/workflows/publish-static-web-app.yml` runs backend tests and frontend lint/build, then deploys the built `dist` files. It requires the GitHub Actions secret `AZURE_STATIC_WEB_APPS_API_TOKEN`. The separate `.github/workflows/publish-azure.yml` publishes only the API image to ACR, updates the existing API Container App, verifies its revision, and checks `/api/projects` through the Static Web App. It uses GitHub OIDC and does not create resources or secrets. Both workflows require successful checks before deployment.

The browser continues using relative `/api/...` URLs. The same-origin API link avoids CORS and preserves the existing Secure/HttpOnly/Strict cookie and in-memory CSRF-token flow. For local Compose, `Dockerfile.frontend` and Nginx still provide the same-origin proxy. Keep one API replica unless Data Protection keys are deliberately shared. A deployment may require users to sign in again.

## Assignment documentation and evidence

- [Assignment 5 implementation and test steps](docs/opdracht-5.md)
- [Assignment 6 containers, Azure, CI, and test matrix](docs/opdracht-6.md)
- [Assignment 5 evidence index](docs/bewijs-5/index.md)
- [Assignment 6 evidence index](docs/bewijs-6/index.md)
- Browser capture helper: `tools/capture-portfolio.mjs` (run instructions are in the evidence index).

Local/live screenshots and ZIP bundles are intentionally ignored by Git. No live Azure resource is created or published by this repository change.
