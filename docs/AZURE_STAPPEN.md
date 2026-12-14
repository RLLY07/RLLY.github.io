# Azure Static Web Apps en Container Apps — inrichting en publicatie

Deze gids beschrijft de bestaande RLLY-app in deze repository. De genoemde `MovieLab/`-lesrepo is niet aanwezig; gebruik geen commando's uit een andere stack zonder de waarden hieronder met de huidige repo te vergelijken.

> **Kosten:** Azure Static Web Apps Standard is vereist voor de Container Apps-koppeling. ACR, Azure SQL Database, Container Apps, logging, netwerk en mogelijk private endpoints kunnen daarnaast kosten veroorzaken. Controleer prijs, regio, quotum en budget vóór provisioning. Deze sessie maakt geen Azure-resource en publiceert niets.

## 1. Repo en lokale voorbereiding

- API-project: `backend/Portfolio.Api/Portfolio.Api.csproj`, target `net10.0`.
- Solution/tests: `backend/Portfolio.sln`, `backend/Portfolio.Api.Tests`.
- Data: SQL Server via `PortfolioDbContext`; connectionstringsetting `ConnectionStrings:Portfolio` (containernaam `ConnectionStrings__Portfolio`).
- EF-schema: bestaande migraties `InitialCreate` en `AddIdentity`. `AddIdentity` bevat `AspNetRoles` en alle overige Identity-tabellen; role seeding volgt migratie in de API-startup.
- Frontend: `frontend/client`, Node 22, `package-lock.json`; build `npm ci` gevolgd door `npm run build`.
- Behoud de bestaande SQL Server/EF-provider; de testprovider SQLite is uitsluitend geïsoleerde integratietests.

Docker Desktop moet lokaal gestart zijn om Compose te gebruiken. Maak `.env` vanuit `.env.example` zoals in de root [README](../README.md); gebruik een eigen sterk wachtwoord en print de inhoud niet:

```powershell
docker compose -p portfolio-wpfw --env-file .env config --quiet
docker compose -p portfolio-wpfw --env-file .env up --build -d
docker compose -p portfolio-wpfw --env-file .env ps
```

Kies vóór de eerste run een projectnaam waarvan `docker ps --filter label=com.docker.compose.project=<naam>` geen bestaande persoonlijke containers toont. Herhaal exact dezelfde `-p`-naam. Het volume bevat `/var/opt/mssql`; `docker compose down -v` is nooit vereist. Zie [opdracht 6](opdracht-6.md) voor de blijvend-record-proef met `--force-recreate`.

## 2. Azure resourceplan

Kies zelf unieke resource- en appnamen, subscription, regio, DNS-zone en prijsniveau; deze handleiding verzint geen publieke hostname of live-URL.

1. Maak een resource group, ACR en Azure Container Apps environment. Gebruik bij voorkeur een VNet-geïntegreerde environment als de SQL Database via Private Endpoint bereikbaar wordt. Een private endpoint, VNet-subnetten, Private DNS en NAT/egress kunnen extra kosten en quota vragen.
2. Maak een **Azure SQL Database** (beheerde SQL Server-database) en configureer database-connectiviteit vóór de API. Aanbevolen: SQL private endpoint + private DNS in de Container Apps VNet. Als een tijdelijke publieke SQL-endpoint wordt gekozen, beperk firewallregels tot de bekende, stabiele ACA egress-IP's; zet niet `Allow Azure services` of `0.0.0.0–255.255.255.255` aan. Gebruik geen publieke database die vanaf internet openstaat.
3. Gebruik een aparte databaseprincipal voor de API met alleen de bestaande migratie- en runtime-rechten in die database. Omdat de API de bestaande EF-migraties bij opstart uitvoert, moet deze principal de benodigde DDL-rechten hebben naast lezen/schrijven. Maak vóór migratie een herstelbare DB-back-up.
4. Maak één API Container App met target port `8080`. Azure Static Web Apps kan geen netwerk-geïsoleerde backend koppelen; gebruik daarom external ingress en koppel de app direct daarna aan Static Web Apps Standard. Die koppeling voegt de provider `Azure Static Web Apps (Linked)` toe en beperkt backendverkeer tot verzoeken via de gekoppelde Static Web App. Verwijder deze provider niet.
5. Maak/assign een managed identity met **AcrPull** op ACR en configureer die als registry pull identity op alleen de API-app. Gebruik niet de ACR admin username/password.
6. Configureer in de API Container App Secrets de secret `portfolio-connectionstring`, map die als `ConnectionStrings__Portfolio`, zet `ASPNETCORE_ENVIRONMENT=Production`, `ASPNETCORE_URLS=http://+:8080` en `minReplicas=1`, `maxReplicas=1`. Vul alleen vertrouwde forwarded-headernetwerken in als die exact bekend zijn; gebruik geen `0.0.0.0/0`. Plak de connection string alleen in het beveiligde Azure Portal-secretveld of een goedgekeurde secretmanager; niet in shell-history, terminaluitvoer, GitHub variables, logs of screenshots.
7. Start API met de eerste image: startup voert `Database.MigrateAsync()` uit en maakt daarna de drie vaste rollen `Gast`, `Editor`, `Admin` aan. Controleer revision health; de migratie is additief en laat bestaande Projects/Blogposts staan.
8. Maak een Static Web App op het **Standard**-plan en publiceer de frontend met de handmatige GitHub Actions-workflow. In **Static Web App → APIs** koppel je de bestaande API Container App als backend. De route `/api/*` wordt daarna same-origin naar dezelfde API-route geproxied. API, login en CRUD blijven bestaande ASP.NET-routes; er is geen extra Functions-API of frontend-URL nodig.
9. De Static Web App is de publieke ingang en levert HTTPS. Voor een eigen domein: voeg dit toe aan Static Web Apps, plaats exact de door Azure getoonde DNS-records, wacht op validatie en controleer HTTPS. De browser blijft `/api/...` op dezelfde origin aanroepen.
10. Registreer een eigen account via `/registreren`; de server kent alleen `Gast` toe. Gebruik een beheerder om roltoekenning volgens het eigen beheerproces af te handelen. Gebruik geen vast/gecommitteerd wachtwoord. Na rolwijziging/security-stamp invalidatie moet opnieuw worden ingelogd.

De API-cookie en antiforgery-cookie blijven Secure, HttpOnly en SameSite=Strict. Static Web Apps koppelt `/api` aan de API op dezelfde browser-origin; er is geen CORS-configuratie nodig. Requesttokens worden via `GET /api/auth/csrf` opgehaald en alleen in frontend-geheugen bijgehouden, inclusief voor registratie/login/logout en mutaties. De token gaat als `X-CSRF-TOKEN`; identiteit wordt na aanmelden/uitloggen opnieuw opgehaald. Verifieer een missing-token CSRF-fout als 400, anonieme rolbeveiligde actie als 401 en Gast als 403. De Container App gebruikt external ingress omdat SWA-linked backends niet netwerk-geïsoleerd kunnen zijn; de door de koppeling beheerde provider beperkt directe toegang tot verkeer van de Static Web App.

## 3. Bootstrap API en eerste Static Web App

De API-workflow werkt alleen een **bestaande** Container App bij. Bootstrap eerst de API en database; maak daarna de Static Web App en koppel de API. De onderstaande CLI-stappen bevatten geen wachtwoorden. Vervang placeholdernamen lokaal en controleer elke resource-scope. Azure SQL credentials worden buiten de CLI in een Azure Portal secret ingevoerd.

```powershell
az login
az account set --subscription "<jouw subscription-id>"
$resourceGroup = "<jouw resource group>"
$location = "<jouw Azure-regio>"
$acrName = "<unieke acr-naam>"
$environmentName = "<jouw Container Apps environment>"
$apiApp = "<api appnaam>"
az group create --name $resourceGroup --location $location
az acr create --resource-group $resourceGroup --name $acrName --sku Basic --admin-enabled false
az containerapp env create --name $environmentName --resource-group $resourceGroup --location $location
```

Maak eerst de database/server, private networking/firewallregels en DB principal met gecontroleerde portal/SQL-adminsessie. Gebruik nooit SQL-admin credentials als image setting. Maak een user-assigned managed identity voor image pull en koppel `AcrPull` op uitsluitend de ACR-resource:

```powershell
$pullIdentityName = "<pull identity naam>"
$identity = az identity create --name $pullIdentityName --resource-group $resourceGroup --location $location | ConvertFrom-Json
$acrId = az acr show --name $acrName --resource-group $resourceGroup --query id --output tsv
az role assignment create --assignee-object-id $identity.principalId --assignee-principal-type ServicePrincipal --role AcrPull --scope $acrId
$registry = az acr show --name $acrName --resource-group $resourceGroup --query loginServer --output tsv
$identityId = $identity.id
$initialTag = (git rev-parse HEAD)
$apiImage = "$registry/portfolio-api:$initialTag"
az acr login --name $acrName
docker build --file Dockerfile.api --tag $apiImage .
docker push $apiImage
```

Deze lokale bootstrap vereist Docker Desktop, voldoende lokale schijfruimte en ACR-pushrecht voor jouw Azure-identiteit. De image-tag is de gecontroleerde lokale commit-SHA; dit publiceert nog geen appverkeer.

Maak een API-app met external ingress en een image-pull identity. Koppel hem zo snel mogelijk aan Static Web Apps; de API schrijft alleen voor Editor/Admin en publieke GET's zijn bewust openbaar:

```powershell
az containerapp create --name $apiApp --resource-group $resourceGroup --environment $environmentName --image $apiImage --target-port 8080 --ingress external --user-assigned $identityId --registry-server $registry --registry-identity $identityId --min-replicas 0 --max-replicas 1 --env-vars ASPNETCORE_ENVIRONMENT=Production ASPNETCORE_URLS=http://+:8080
```

Maak de API-secret via **Azure Portal → Container App → Secrets** (secretnaam `portfolio-connectionstring`), voeg de environment variable `ConnectionStrings__Portfolio` met secret reference toe en schaal na DB-configuratie naar één replica. Zet voor productie een private endpoint of gecontroleerde DB-firewall in. Inspecteer geen secretwaarde in screenshots of terminal.

```powershell
az containerapp update --name $apiApp --resource-group $resourceGroup --min-replicas 1 --max-replicas 1
```

Controleer API revision health en maak een Azure Static Web App op het **Standard**-plan. Publiceer eerst de frontend via **Actions → Publish static web app → Run workflow → main**. Voeg de deployment-token van de Static Web App in GitHub toe als repository **Secret** `AZURE_STATIC_WEB_APPS_API_TOKEN`; kopieer/plak deze alleen via de Portal en GitHub Secrets-interface, niet via terminal of logs.

Open daarna **Static Web App → APIs → Link → Container App** en koppel de bestaande API-app. De link beheert de `Azure Static Web Apps (Linked)`-authenticatieprovider op de API. Laat deze staan; schakel de provider niet uit en maak de API niet los van de Static Web App. De API-route is `/api/*`; navigatiepaden vallen terug op `index.html`, maar `/api` is daarvan uitgesloten zodat API-fouten HTML worden.

Test via de Static Web App-origin die Azure werkelijk toont (geen voorbeeldhost invullen):

```powershell
$site = Read-Host "Plak de HTTPS-origin van je Azure Static Web App"
Invoke-RestMethod "$site/api/projects"
Invoke-RestMethod "$site/api/blogposts"
Invoke-WebRequest "$site/projecten/1" -Method Get
```

## 4. GitHub OIDC en minimale rechten

Maak een Entra app/service principal voor de workflow, voeg een federated credential toe voor de exacte repository en `main`-ref:

```powershell
$app = az ad app create --display-name "github-portfolio-publish" | ConvertFrom-Json
$clientId = $app.appId
az ad sp create --id $clientId
$federatedCredential = @{
    name = "github-main"
    issuer = "https://token.actions.githubusercontent.com"
    subject = "repo:RLLY07/RLLY.github.io:ref:refs/heads/main"
    description = "GitHub Actions workflow on main"
    audiences = @("api://AzureADTokenExchange")
} | ConvertTo-Json -Compress
az ad app federated-credential create --id $clientId --parameters $federatedCredential
```

Ken de API-workflow-principal `AcrPush` toe op de exacte ACR en `Container Apps Contributor` op uitsluitend de API Container App-resource waar mogelijk:

```powershell
$acrId = az acr show --name $acrName --resource-group $resourceGroup --query id --output tsv
$apiAppId = az containerapp show --name $apiApp --resource-group $resourceGroup --query id --output tsv
az role assignment create --assignee $clientId --role AcrPush --scope $acrId
az role assignment create --assignee $clientId --role "Container Apps Contributor" --scope $apiAppId
```

Voor `.github/workflows/publish-azure.yml` maak je de repository **Variables** `ACR_NAME`, `AZURE_RESOURCE_GROUP`, `AZURE_API_APP`, `AZURE_STATIC_WEB_APP_URL` (HTTPS-origin zonder slash op het eind), `AZURE_CLIENT_ID`, `AZURE_TENANT_ID` en `AZURE_SUBSCRIPTION_ID`. Voor `.github/workflows/publish-static-web-app.yml` is het enige benodigde GitHub **Secret** `AZURE_STATIC_WEB_APPS_API_TOKEN`. Maak geen GitHub Secret voor een Azure client secret: de API-workflow gebruikt OIDC `id-token: write`. De app-registration permission en federated subject moeten overeenkomen; gebruik geen brede `repo:*`-trust. De runtime managed identity heeft apart `AcrPull` op ACR en wordt alleen op de API-app aangewezen.

## 5. Eerste en volgende workflow runs

Voor de allereerste run moeten de API-app, database, DB secret/reference, ACR pull identity, Static Web App Standard en de API-link klaar zijn. Workflows creëren geen Azure-resources of secrets. De eerste API-image kan lokaal met SHA-tag worden gebouwd/gepusht zoals hierboven.

1. Push/merge de gewenste commit naar `main`; controleer de workflowfiles en branch.
2. Start **Actions → Publish static web app → Run workflow → main**. De workflow voert backendtests, `npm ci`, lint en productie-build uit vóór de upload.
3. Configureer/controleer de API-koppeling via Static Web App **APIs**; daarna controleert **Actions → Test and publish portfolio API → Run workflow → main** de API-tests/build, publiceert alleen de API-image en controleert `/api/projects` via de Static Web App-origin.
4. Controleer dat de API Container App-revisie de volledige commit-SHA gebruikt en open de Static Web App. Test ook `/api/blogposts`, registratie, login, logout, role-based CRUD en F5 op details.
5. Bij fouten: open alleen de falende jobstap; wijzig geen branchguard, tests of `continue-on-error`. Controleer OIDC-scope, ACR pull identity, API database-secret/reference, Container App `Azure Static Web Apps (Linked)`-provider en de exacte Static Web App URL.
6. Beide workflows zijn handmatig gestart en `main`-only. De API-workflow gebruikt unieke SHA-tags; de Static Web App workflow uploadt alleen de gebouwde statische bestanden. Concurrency voorkomt overlappende releases. Na API-revisie kan een login opnieuw nodig zijn.

Workflowverificatie test de API via de Static Web App; gebruik geen rechtstreekse API-URL als workaround voor een kapotte link. Voor een onbeschikbare API controleer ACA health/logging, container env **namen** (niet waarden), DB netwerkresolutie/permissions, migratiestatus en de Static Web Apps API-link.

## 6. Kosten en opruimen

- Stel Azure budget/alerts in vóór resources. Controleer Static Web Apps Standard, ACR SKU, SQL compute/storage/backups, ACA replicas/CPU/RAM, Log Analytics-retentie, NAT Gateway, VNet, private endpoints, DNS zones en domeincertificaten.
- Beperk replicas; API max=1 totdat Data Protection key-ring veilig gedeeld is. Een nieuwe replica met ephemeral keys kan cookies niet valideren.
- Test niet met productie-wachtwoorden of echte persoonsgegevens. Gebruik wegwerpaccounts/items en maak een gecontroleerde DB-back-up vóór migraties.
- Na beoordeling: bewaar eerst de vereiste runlinks/SHA's en bewijsitems, exporteer alleen goedgekeurde artifacts, en maak pas daarna expliciet een back-up en verwijder de eigen Azure resource group. Deze opdracht voert geen delete uit.
- Lokaal: `docker compose -p portfolio-wpfw --env-file .env down` stopt/verwijdert containers en netwerk maar behoudt het named volume. Verwijder `.env` alleen wanneer je lokaal geen credentials meer nodig hebt; `down -v` wist alle SQL-records en is niet nodig voor normaal opruimen.
