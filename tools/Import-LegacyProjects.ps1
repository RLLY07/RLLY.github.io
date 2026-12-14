[CmdletBinding()]
param(
    [string]$BaseUrl = "https://localhost:7099",
    [switch]$PromoteToEditor
)

$ErrorActionPreference = "Stop"
$repositoryRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$apiProject = Join-Path $repositoryRoot "backend\Portfolio.Api\Portfolio.Api.csproj"

$projectsToImport = @(
    [PSCustomObject]@{
        Titel = "Klascompas"
        Categorie = "Webapplicatie"
        Datum = "2025-01-01T00:00:00"
        GitHubUrl = $null
        Beschrijving = @(
            "Een rustige digitale plek waar leerlingen en docenten overzicht houden op alles wat een schooldag vraagt."
            "De opdracht: Ontwerp een oplossing die hulpvragen in de klas inzichtelijk maakt, zodat leerlingen niet onnodig hoeven te wachten en leraren hun aandacht eerlijker en efficiënter kunnen verdelen."
            "Projectomschrijving: Klascompas brengt schoolwerk, planning en communicatie samen in een rustige digitale omgeving. Het doel is leerlingen te helpen focussen op wat nu belangrijk is."
            "Mijn rol: Onderzoek, interfaceontwerp, front-end en back-end development."
        ) -join "`n`n"
    },
    [PSCustomObject]@{
        Titel = "The Hague Heights"
        Categorie = "Desktop app"
        Datum = "2026-01-01T00:00:00"
        GitHubUrl = $null
        Beschrijving = @(
            "Een simulatieomgeving voor het testen van verschillende hotel layouts en risicoscenario’s."
            "De opdracht: Ontwerp een desktopapplicatie die verschillende hotel layouts kan simuleren en scenario’s met risico’s inzichtelijk maakt."
            "Projectomschrijving: The Hague Heights is een concept voor een desktopapplicatie die verschillende hotelindelingen simuleert. De app vergelijkt scenario’s en laat zien hoe layoutkeuzes gebruik, efficiëntie en risico’s beïnvloeden. De tool richt zich op realistische bedrijfs- en operationele variaties, zodat ontwerpkeuzes beter onderbouwd kunnen worden op basis van flow, capaciteit en potentiële risico’s."
            "Mijn rol: Concept, interface-ontwerp en productdenken."
        ) -join "`n`n"
    }
)

function Get-RequestToken {
    $csrfResponse = Invoke-RestMethod -Uri "$BaseUrl/api/auth/csrf" -Method Get -WebSession $session
    if ([string]::IsNullOrWhiteSpace($csrfResponse.requestToken)) {
        throw "De API gaf geen CSRF-requesttoken terug."
    }
    return $csrfResponse.requestToken
}

function Get-PortfolioRequestErrorMessage([System.Management.Automation.ErrorRecord]$ErrorRecord) {
    $exception = $ErrorRecord.Exception
    $responseProperty = $exception.PSObject.Properties["Response"]
    $response = if ($null -ne $responseProperty) { $responseProperty.Value } else { $null }
    $statusCode = $null
    $statusCodeProperty = if ($null -ne $response) { $response.PSObject.Properties["StatusCode"] } else { $null }
    if ($null -ne $statusCodeProperty -and $null -ne $statusCodeProperty.Value) {
        $statusCode = [int]$statusCodeProperty.Value
    }

    if ($statusCode -eq 401) {
        return "De API wees het aanmelden af (HTTP 401). Controleer het e-mailadres en wachtwoord. Na meerdere mislukte pogingen kan het account tijdelijk vergrendeld zijn; probeer dan later opnieuw."
    }
    if ($statusCode -eq 400) {
        $responseBody = $null
        if ($null -ne $response -and $response.PSObject.Methods["GetResponseStream"]) {
            $stream = $response.GetResponseStream()
            if ($null -ne $stream) {
                $reader = New-Object System.IO.StreamReader($stream)
                try {
                    $responseBody = $reader.ReadToEnd()
                }
                finally {
                    $reader.Dispose()
                }
            }
        }

        if (-not [string]::IsNullOrWhiteSpace($responseBody)) {
            try {
                $problem = ConvertFrom-Json -InputObject $responseBody -ErrorAction Stop
                if ($problem.title -eq "A valid CSRF token is required.") {
                    return "De API weigerde het verzoek (HTTP 400): de CSRF-cookie of requesttoken ontbreekt of is ongeldig."
                }
                $errorsProperty = $problem.PSObject.Properties["errors"]
                if ($null -ne $errorsProperty -and $null -ne $errorsProperty.Value) {
                    $fieldNames = @($errorsProperty.Value.PSObject.Properties.Name)
                    if ($fieldNames.Count -gt 0) {
                        return "De API-validatie wees het project af (HTTP 400). Controleer deze velden: $($fieldNames -join ', ')."
                    }
                }
            }
            catch {
                return "De API weigerde het verzoek (HTTP 400). Dit kan een CSRF- of validatiefout zijn; de response kon niet als standaard validatiefout worden gelezen."
            }
        }

        return "De API weigerde het verzoek (HTTP 400). Dit kan een CSRF- of DTO-validatiefout zijn; er is geen project toegevoegd."
    }
    if ($null -ne $exception -and $exception -is [System.Net.WebException] -and $exception.Status -eq [System.Net.WebExceptionStatus]::TrustFailure) {
        return "PowerShell vertrouwt het lokale HTTPS-certificaat niet. Voer 'dotnet dev-certs https --trust' uit en probeer daarna opnieuw."
    }

    $currentException = $exception
    while ($null -ne $currentException) {
        if ($currentException -is [System.Security.Authentication.AuthenticationException]) {
            return "PowerShell kan het lokale HTTPS-certificaat niet valideren. Voer 'dotnet dev-certs https --trust' uit en probeer daarna opnieuw."
        }
        $currentException = $currentException.InnerException
    }

    if ($null -ne $statusCode) {
        return "Het lokale portfolio-API-verzoek is mislukt (HTTP $statusCode). Controleer de API-uitvoer en configuratie; er zijn geen projectgegevens toegevoegd."
    }

    return "Het lokale portfolio-API-verzoek is mislukt ($($exception.GetType().Name)). Controleer of de API draait op '$BaseUrl' en of de lokale HTTPS-configuratie geldig is."
}

function Invoke-PortfolioLogin([string]$Email, [string]$Password) {
    try {
        $requestToken = Get-RequestToken
        $body = @{
            email = $Email
            password = $Password
        } | ConvertTo-Json -Compress
        $bodyBytes = [System.Text.Encoding]::UTF8.GetBytes($body)

        Invoke-RestMethod `
            -Uri "$BaseUrl/api/auth/login" `
            -Method Post `
            -WebSession $session `
            -Headers @{ "X-CSRF-TOKEN" = $requestToken } `
            -ContentType "application/json; charset=utf-8" `
            -Body $bodyBytes | Out-Null
    }
    catch {
        throw (Get-PortfolioRequestErrorMessage $_)
    }
    finally {
        $body = $null
        $bodyBytes = $null
    }
}

$session = New-Object Microsoft.PowerShell.Commands.WebRequestSession
$accountEmail = (Read-Host "E-mailadres van je lokale portfolio-account").Trim()
if ([string]::IsNullOrWhiteSpace($accountEmail)) {
    throw "Importeren geannuleerd; er zijn geen gegevens gewijzigd."
}

$securePassword = Read-Host "Wachtwoord (invoer blijft verborgen)" -AsSecureString
$passwordPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword)
try {
    $password = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($passwordPointer)
}
finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($passwordPointer)
}

try {
    Invoke-PortfolioLogin $accountEmail $password

    $currentUser = Invoke-RestMethod -Uri "$BaseUrl/api/auth/me" -Method Get -WebSession $session
    $roles = @($currentUser.roles)
    if ($roles -contains "Gast" -and $PromoteToEditor) {
        Push-Location $repositoryRoot
        try {
            & dotnet run --no-build --project $apiProject --launch-profile "Portfolio.Api" -- --role-email $accountEmail --role-name Editor
            if ($LASTEXITCODE -ne 0) {
                throw "De lokale roltoekenning is mislukt."
            }
        }
        finally {
            Pop-Location
        }

        $session = New-Object Microsoft.PowerShell.Commands.WebRequestSession
        try {
            Invoke-PortfolioLogin $accountEmail $password
        }
        catch {
            throw "De Editor-rol is toegekend, maar de vernieuwde sessie kon niet worden aangemaakt. $($_.Exception.Message)"
        }
        $currentUser = Invoke-RestMethod -Uri "$BaseUrl/api/auth/me" -Method Get -WebSession $session
        $roles = @($currentUser.roles)
    }
    if (-not ($roles -contains "Editor" -or $roles -contains "Admin")) {
        throw "Importeren vereist Editor of Admin. Voor een Gast-account kun je dit script opnieuw uitvoeren met -PromoteToEditor; er zijn geen projectrecords toegevoegd."
    }

    $existingProjects = @(Invoke-RestMethod -Uri "$BaseUrl/api/projects" -Method Get -WebSession $session)
    foreach ($project in $projectsToImport) {
        $alreadyExists = @($existingProjects | Where-Object { $_.titel -eq $project.Titel }).Count -gt 0
        if ($alreadyExists) {
            Write-Host "Overgeslagen: '$($project.Titel)' bestaat al; bestaande records blijven ongewijzigd."
            continue
        }

        $token = Get-RequestToken
        $requestBody = @{
            titel = $project.Titel
            beschrijving = $project.Beschrijving
            categorie = $project.Categorie
            gitHubUrl = $project.GitHubUrl
            datum = $project.Datum
        } | ConvertTo-Json -Compress
        $requestBodyBytes = [System.Text.Encoding]::UTF8.GetBytes($requestBody)

        try {
            $created = Invoke-RestMethod `
                -Uri "$BaseUrl/api/projects" `
                -Method Post `
                -WebSession $session `
                -Headers @{ "X-CSRF-TOKEN" = $token } `
                -ContentType "application/json; charset=utf-8" `
                -Body $requestBodyBytes
        }
        catch {
            throw (Get-PortfolioRequestErrorMessage $_)
        }
        finally {
            $requestBody = $null
            $requestBodyBytes = $null
        }

        if (-not $created.id) {
            throw "De API heeft geen ID teruggegeven voor '$($project.Titel)'."
        }
        $existingProjects += $created
        Write-Host "Toegevoegd: '$($created.titel)' met ID $($created.id)."
    }

    Write-Host "De HTML geeft alleen projectjaren; de API vereist een datum. Voor deze imports is 1 januari als opslagdatum gebruikt en de React-pagina toont alleen het jaar."
    Write-Host "De legacy blog bevat geen artikelen en de W.I.P.-pagina is een placeholder; die zijn niet geïmporteerd."
}
finally {
    $password = $null
    if ($null -ne $securePassword) {
        $securePassword.Dispose()
    }
}
