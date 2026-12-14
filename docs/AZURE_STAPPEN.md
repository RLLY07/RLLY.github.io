# Azure Container Apps — inrichting en publicatie

Deze gids beschrijft de bestaande RLLY-app in deze repository. Er is geen `MovieLab/`-lesrepo meegeleverd; de root `docs/AZURE_STAPPEN.md` ontbrak aanvankelijk. Gebruik geen commando's uit een andere stack zonder de waarden hieronder met de huidige repo te vergelijken.

> **Kosten:** ACR Basic, Azure SQL Database, Container Apps-omgeving, logging, netwerk en mogelijk private endpoints kunnen kosten veroorzaken. Controleer prijs, regio, quotum en budget vóór provisioning. Deze sessie maakt geen Azure-resource en publiceert geen image.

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
4. Maak twee bestaande Container Apps in dezelfde environment: `API` met internal ingress en target port `8080`; `frontend` met external HTTPS ingress en target port `80`. De API-app is niet publiek bereikbaar.
5. Maak/assign een managed identity met **AcrPull** op ACR en configureer die als registry pull identity op beide apps. Gebruik niet de ACR admin username/password.
6. Configureer in de API Container App Secrets de secret `portfolio-connectionstring`, map die als `ConnectionStrings__Portfolio`, zet `ASPNETCORE_ENVIRONMENT=Production`, `ASPNETCORE_URLS=http://+:8080` en `minReplicas=1`, `maxReplicas=1`. Configureer `ForwardedHeaders__KnownNetworks__0` met uitsluitend het werkelijke CIDR van de directe ACA-proxypeer die de frontendrequest naar de API doorstuurt. Leid dit af uit de gekozen ACA/VNet-configuratie; gebruik geen `0.0.0.0/0`. Plak de connection string alleen in het beveiligde Azure Portal-secretveld of een goedgekeurde secretmanager; niet in shell-history, terminaluitvoer, GitHub variables, logs of screenshots.
7. Start API met de eerste image: startup voert `Database.MigrateAsync()` uit en maakt daarna de drie vaste rollen `Gast`, `Editor`, `Admin` aan. Controleer revision health en API-health voordat frontend wordt gekoppeld. De migratie is additief; laat bestaande Projects/Blogposts staan.
8. Lees de werkelijke interne API-FQDN uit Azure en configureer die als `API_UPSTREAM_HOST` op de frontend. Stel `API_UPSTREAM_SCHEME=https`, `API_UPSTREAM_PORT=443`, `API_DNS_RESOLVER=168.63.129.16` in. Nginx behoudt pad/query, zet upstream Host en TLS/SNI op die FQDN en valideert het upstream-certificaat.
9. De frontend is de enige publieke ingang. Azure's HTTPS ingress levert TLS aan de browser. Voor een eigen domein: voeg het in de frontend Container App toe, plaats exact de door Azure getoonde CNAME/TXT-records bij je DNS-provider, wacht op DNS-validatie, bind het Azure managed certificate en verifieer HTTPS voordat je `AZURE_PUBLIC_BASE_URL` vastlegt. Een API-DNS-record hoeft niet publiek aangemaakt te worden.
10. Registreer een eigen account via `/registreren`; de server kent alleen `Gast` toe. Gebruik een beheerder om roltoekenning volgens het eigen beheerproces af te handelen. Gebruik geen vast/gecommitteerd wachtwoord. Na rolwijziging/security-stamp invalidatie moet opnieuw worden ingelogd.

De API-cookie en antiforgery-cookie blijven Secure, HttpOnly en SameSite=Strict; de frontend en API delen één browser-origin via Nginx. Requesttokens worden via `GET /api/auth/csrf` opgehaald en alleen in frontend-geheugen bijgehouden, inclusief voor registratie/login/logout en mutaties. De token gaat als `X-CSRF-TOKEN`; identiteit wordt na aanmelden/uitloggen opnieuw opgehaald. Verifieer een missing-token CSRF-fout als 400, anonieme rolbeveiligde actie als 401 en Gast als 403. De API mag niet publiek worden gemaakt: forwarded headers worden alleen geaccepteerd van de geconfigureerde directe proxy-netwerken.

## 3. Bootstrap-images en eerste Container Apps

De workflow kan alleen **bestaande** Container Apps updaten; bootstrap de eerste apps voordat je de workflow start. De onderstaande CLI-stappen bevatten geen wachtwoorden. Vervang placeholdernamen lokaal en controleer elke resource-scope. Azure SQL credential wordt buiten de CLI in een Azure Portal secret ingevoerd.

```powershell
az login
az account set --subscription "<jouw subscription-id>"
$resourceGroup = "<jouw resource group>"
$location = "<jouw Azure-regio>"
$acrName = "<unieke acr-naam>"
$environmentName = "<jouw Container Apps environment>"
$apiApp = "<api appnaam>"
$frontendApp = "<frontend appnaam>"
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
$frontendImage = "$registry/portfolio-frontend:$initialTag"
az acr login --name $acrName
docker build --file Dockerfile.api --tag $apiImage .
docker push $apiImage
docker build --file Dockerfile.frontend --tag $frontendImage .
docker push $frontendImage
```

Deze lokale bootstrap vereist Docker Desktop, voldoende lokale schijfruimte en ACR-pushrecht voor jouw Azure-identiteit. De image-tag is de gecontroleerde lokale commit-SHA; dit publiceert nog geen appverkeer.

Maak een API-app met internal ingress en een image-pull identity. Start tijdelijk op nul replicas totdat de database-secret is ingesteld:

```powershell
az containerapp create --name $apiApp --resource-group $resourceGroup --environment $environmentName --image $apiImage --target-port 8080 --ingress internal --user-assigned $identityId --registry-server $registry --registry-identity $identityId --min-replicas 0 --max-replicas 1 --env-vars ASPNETCORE_ENVIRONMENT=Production ASPNETCORE_URLS=http://+:8080
```

Maak de API-secret via **Azure Portal → Container App → Secrets** (secretnaam `portfolio-connectionstring`), voeg de environment variable `ConnectionStrings__Portfolio` met secret reference toe en schaal na DB-configuratie naar één replica. Zet voor productie een private endpoint of gecontroleerde DB-firewall in. Inspecteer geen secretwaarde in screenshots of terminal.

```powershell
az containerapp update --name $apiApp --resource-group $resourceGroup --min-replicas 1 --max-replicas 1
$apiHost = az containerapp show --name $apiApp --resource-group $resourceGroup --query properties.configuration.ingress.fqdn --output tsv
```

Controleer API revision health en bereikbaarheid vanuit de omgeving. Maak daarna de frontend-app. Een frontend app die start voordat `apiHost` is geconfigureerd kan tijdelijk proxyfouten geven; zet deze app pas publiek beschikbaar als de API ready is.

```powershell
az containerapp create --name $frontendApp --resource-group $resourceGroup --environment $environmentName --image $frontendImage --target-port 80 --ingress external --user-assigned $identityId --registry-server $registry --registry-identity $identityId --min-replicas 1 --max-replicas 2 --env-vars API_UPSTREAM_SCHEME=https API_UPSTREAM_HOST=$apiHost API_UPSTREAM_PORT=443 API_DNS_RESOLVER=168.63.129.16
$frontendHost = az containerapp show --name $frontendApp --resource-group $resourceGroup --query properties.configuration.ingress.fqdn --output tsv
$publicBaseUrl = "https://$frontendHost"
```

Container Apps moet API-upstream TLS-certificaat voor de API-FQDN presenteren. Test via frontend alleen:

```powershell
Invoke-WebRequest "$publicBaseUrl/api/projects" -Method Get
Invoke-WebRequest "$publicBaseUrl/api/blogposts" -Method Get
```

Stel de API-app in als internal-only ingress; gebruik de door `az containerapp show` geretourneerde FQDN, geen verzonnen host. Een API health check op `/health` is geen publieke browserroute. Er is geen SPA-fallback voor `/api/`-fouten.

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

Ken de workflow-principal `AcrPush` toe op de exacte ACR en `Container Apps Contributor` op de resource group waar de twee bestaande apps staan:

```powershell
$acrId = az acr show --name $acrName --resource-group $resourceGroup --query id --output tsv
$resourceGroupId = az group show --name $resourceGroup --query id --output tsv
az role assignment create --assignee $clientId --role AcrPush --scope $acrId
az role assignment create --assignee $clientId --role "Container Apps Contributor" --scope $resourceGroupId
```

`ACR_NAME`, `AZURE_RESOURCE_GROUP`, `AZURE_FRONTEND_APP`, `AZURE_API_APP`, `AZURE_PUBLIC_BASE_URL`, `AZURE_CLIENT_ID`, `AZURE_TENANT_ID` en `AZURE_SUBSCRIPTION_ID` zijn de exacte GitHub Actions **Variables**. Maak geen GitHub Secret voor Azure client secret: workflow gebruikt OIDC `id-token: write`. De app-registration permission en federated subject moeten overeenkomen; gebruik geen brede `repo:*`-trust. De runtime managed identity heeft apart `AcrPull` op ACR en wordt op beide apps aangewezen.

## 5. Eerste en volgende workflow runs

Voor de allereerste run moeten API en frontend app al bestaan met ingress, DB secret/reference, health, ACR pull identity, API upstream en gewenste min/max replicas. Workflow creëert geen app en database. De eerste bootstrapimage kan lokaal met SHA-tag worden gebouwd/gepusht zoals hierboven; daarna kan workflow run 1 vanaf `main` dezelfde branchhistorie publiceren.

1. Push/merge de gewenste commit naar `main`; controleer workflowfile en branch.
2. GitHub **Actions → Test and publish portfolio → Run workflow → main**.
3. Wacht tot `Backend tests` en `Frontend build` (lint plus productie-build) slagen; de publicatie job staat op `needs` en start anders niet.
4. Controleer run job logs op SHA-tags en status. Logs bevatten geen DB-secret of requestheaders.
5. Controleer de actieve revisions van beide apps op de volledige commit SHA. `GET $publicBaseUrl/api/projects` wordt workflowmatig geverifieerd; controleer ook zelf `GET /api/blogposts`.
6. Als run faalt: open alleen de falende jobstap; wijzig geen branchguard, `needs`, tests of `continue-on-error`. Controleer IAM scope, OIDC issuer/subject/audience, ACR pull identity, API internal hostname, DB secret reference, DNS, cert/SNI en startup migration errors.
7. Volgende runs gebruiken dezelfde workflow en SHA-tag, zonder handmatig `latest` te overschrijven. Concurrency voorkomt parallelle deployment. Na nieuwe revision kan een login opnieuw nodig zijn.

Workflowverificatie ziet alleen de publieke frontend. API direct publiek maken is geen diagnoseoplossing. Voor een onbeschikbare API controleer ACA health/logging, container env **namen** (niet waarden), DB netwerkresolutie/permissions en migration status.

## 6. Kosten en opruimen

- Stel Azure budget/alerts in vóór resources. Controleer ACR SKU, SQL compute/storage/backups, ACA replicas/CPU/RAM, Log Analytics-retentie, NAT Gateway, VNet, private endpoints, DNS zones en publieke domeincertificaten.
- Beperk replicas; API max=1 totdat Data Protection key-ring veilig gedeeld is. Een nieuwe replica met ephemeral keys kan cookies niet valideren.
- Test niet met productie-wachtwoorden of echte persoonsgegevens. Gebruik wegwerpaccounts/items en maak een gecontroleerde DB-back-up vóór migraties.
- Na beoordeling: bewaar eerst de vereiste runlinks/SHA's en bewijsitems, exporteer alleen goedgekeurde artifacts, en maak pas daarna expliciet een back-up en verwijder de eigen Azure resource group. Deze opdracht voert geen delete uit.
- Lokaal: `docker compose -p portfolio-wpfw --env-file .env down` stopt/verwijdert containers en netwerk maar behoudt het named volume. Verwijder `.env` alleen wanneer je lokaal geen credentials meer nodig hebt; `down -v` wist alle SQL-records en is niet nodig voor normaal opruimen.
