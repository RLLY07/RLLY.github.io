import { chromium } from 'playwright'
import { execFileSync, spawnSync } from 'node:child_process'
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { basename, dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createInterface } from 'node:readline/promises'
import { randomUUID } from 'node:crypto'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const args = Object.fromEntries(process.argv.slice(2).reduce((pairs, arg, index, list) => {
  if (!arg.startsWith('--')) return pairs
  pairs.push([arg.slice(2), list[index + 1]?.startsWith('--') ? 'true' : (list[index + 1] ?? 'true')])
  return pairs
}, []))
const phase = args.phase ?? 'assignment5'
const allowedPhases = ['assignment5', 'local', 'live-v1', 'live-v2']
if (!allowedPhases.includes(phase)) throw new Error(`Unknown phase: ${phase}`)

const evidenceRoot = join(root, phase === 'assignment5' ? 'docs' : 'docs', phase === 'assignment5' ? 'bewijs-5' : 'bewijs-6')
const screenshotsRoot = join(evidenceRoot, 'screenshots')
const stamp = `${new Date().toISOString().replace(/[:.]/g, '-')}-${randomUUID().slice(0, 8)}`
const phaseDirectory = join(screenshotsRoot, phase, stamp)
mkdirSync(phaseDirectory, { recursive: true })
const indexPath = join(evidenceRoot, 'index.md')
const baseUrl = args['base-url'] ?? (phase === 'assignment5' ? 'http://localhost:5173' : 'http://localhost:8080')
const projectName = args.project ?? 'portfolio-wpfw'
const noninteractive = args.noninteractive === 'true'
const metadata = []
const networkEvidence = []
const networkTasks = []
let screenshotNumber = 0

const prompt = createInterface({ input: process.stdin, output: process.stdout })
const ask = async (message) => noninteractive ? '' : prompt.question(`${message}\n> `)

function captureNetwork(response) {
  const url = new URL(response.url())
  if (!url.pathname.match(/^\/api\/(projects|blogposts)(\/\d+)?$/)) return
  const task = response.json().then((body) => {
    const records = Array.isArray(body) ? body : [body]
    networkEvidence.push({
      method: response.request().method(),
      path: url.pathname,
      status: response.status(),
      fields: records.slice(0, 5).map((record) => ({
        id: record?.id,
        titel: record?.titel,
        categorie: record?.categorie,
      })),
    })
  }).catch(() => {
    networkEvidence.push({
      method: response.request().method(),
      path: url.pathname,
      status: response.status(),
      fields: [],
    })
  })
  networkTasks.push(task)
}

async function takeScreenshot(page, label, caption, condition = 'Werkelijke browserweergave; controleer voor inlevering de status en inhoud.') {
  if (page.url().startsWith('chrome-error://') || page.url() === 'about:blank') {
    console.log(`OVERGESLAGEN ${label}: er staat geen geladen webpagina klaar (${page.url()}).`)
    return null
  }
  screenshotNumber += 1
  const filename = `${String(screenshotNumber).padStart(2, '0')}-${label.replace(/[^a-z0-9-]/gi, '-').toLowerCase()}.png`
  const file = join(phaseDirectory, filename)
  await page.screenshot({
    path: file,
    fullPage: true,
    animations: 'disabled',
    mask: [
      page.locator('.session-email'),
      page.locator('[data-sensitive]'),
    ],
  })
  metadata.push({
    label,
    file: relative(root, file).replaceAll('\\', '/'),
    url: page.url(),
    title: await page.title(),
    caption,
    condition,
  })
  console.log(`PNG ${relative(root, file)}`)
  return file
}

async function safeGoto(page, url) {
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 15000 })
    return !page.url().startsWith('chrome-error://')
  } catch (error) {
    console.log(`NAVIGATIE MISLUKT ${url}: ${error.message.split('\n')[0]}`)
    return false
  }
}

function captureCommand(outputName, command, commandArgs) {
  const result = spawnSync(command, commandArgs, {
    cwd: root,
    encoding: 'utf8',
    windowsHide: true,
    timeout: 20000,
  })
  const output = [result.stdout, result.stderr].filter(Boolean).join('\n').trim()
  writeFileSync(join(phaseDirectory, outputName), `${output || '(geen uitvoer)'}\n`, 'utf8')
  return { status: result.status, output }
}

async function capturePortfolioPages(page) {
  const base = new URL(baseUrl)
  const routes = [
    ['/projecten', 'project-list'],
    ['/blogposts', 'blogpost-list'],
    ['/registreren', 'registration-screen'],
    ['/login', 'login-screen'],
    ['/een-onbekende-react-route', 'unknown-react-route'],
  ]

  for (const [route, label] of routes) {
    if (await safeGoto(page, new URL(route, base).href)) {
      await page.waitForTimeout(900)
      await takeScreenshot(page, label, `Route ${route}; werkelijke API-/browserstatus is zichtbaar.`)
    }
  }

  await captureProjectLoading(page, base)

  const api = await page.request.get(new URL('/api/projects', base).href, { timeout: 5000 }).catch(() => null)
  let projects = []
  if (api?.ok()) {
    const body = await api.json().catch(() => [])
    projects = Array.isArray(body) ? body : []
  }

  if (projects.length === 0 && api?.ok()) {
    await safeGoto(page, new URL('/projecten', base).href)
    await page.waitForTimeout(500)
    await takeScreenshot(page, 'empty-project-list', 'De API retourneerde een werkelijk lege projectlijst.', 'Echte GET /api/projects met een lege lijst; er is geen mockdata gebruikt.')
  }

  for (const [route] of [
    ['/api/blogposts', 'blogposts'],
  ]) {
    const response = await page.request.get(new URL(route, base).href, { timeout: 5000 }).catch(() => null)
    if (response?.ok()) {
      const entries = await response.json().catch(() => [])
      if (Array.isArray(entries) && entries.length === 0) {
        await safeGoto(page, new URL('/blogposts', base).href)
        await page.waitForTimeout(500)
        await takeScreenshot(page, 'empty-blogpost-list', 'De API retourneerde een werkelijk lege blogpostlijst.', 'Echte GET /api/blogposts met een lege lijst; er is geen mockdata gebruikt.')
      }
    }
  }

  if (projects.length > 0) {
    const first = projects[0]
    const detailRoute = `/projecten/${first.id}`
    if (await safeGoto(page, new URL(detailRoute, base).href)) {
      await page.waitForTimeout(500)
      await takeScreenshot(page, 'project-detail', `Echt projectdetail met ID ${first.id}.`)
    }

    const unknownId = Math.max(...projects.map((project) => Number(project.id) || 0)) + 1
    if (unknownId <= 2147483647 && await safeGoto(page, new URL(`/projecten/${unknownId}`, base).href)) {
      await page.waitForTimeout(400)
      await takeScreenshot(page, 'unknown-project-id', `Echt onbekend project-ID ${unknownId}; de API bepaalt de response.`)
    }

    if (projects.length > 1) {
      const [firstProject, secondProject] = projects
      await safeGoto(page, new URL('/projecten', base).href)
      await page.waitForTimeout(300)
      const firstLink = page.locator(`a[href="/projecten/${firstProject.id}"]`).first()
      const secondLink = page.locator(`a[href="/projecten/${secondProject.id}"]`).first()
      if (await firstLink.count() && await secondLink.count()) {
        let markRequestStarted
        const requestStarted = new Promise((resolveStarted) => {
          markRequestStarted = resolveStarted
        })
        const delayedRoute = async (route) => {
          markRequestStarted()
          await new Promise((resolveDelay) => setTimeout(resolveDelay, 1800))
          await route.continue().catch(() => {})
        }
        const delayedPath = `**/api/projects/${firstProject.id}`
        await page.route(delayedPath, delayedRoute)
        await firstLink.waitFor({ state: 'visible', timeout: 5000 })
        await firstLink.click({ timeout: 5000 })
        await requestStarted
        await page.evaluate((path) => {
          window.history.pushState({}, '', path)
          window.dispatchEvent(new PopStateEvent('popstate'))
        }, `/projecten/${secondProject.id}`)
        await page.waitForTimeout(2100)
        const heading = await page.locator('h1').first().textContent().catch(() => '')
        await takeScreenshot(
          page,
          'rapid-project-switch',
          `Snel gewisseld van ID ${firstProject.id} naar ${secondProject.id}; zichtbaar detail: ${heading?.trim() || '(geen titel)'}.`,
          'Tijdelijke browservertraging op alleen de eerste detail-GET; API-responses zijn echt.',
        )
        await page.unroute(delayedPath, delayedRoute)
      }
    }
  }

  const posts = await page.request.get(new URL('/api/blogposts', base).href, { timeout: 5000 }).then((response) =>
    response.ok() ? response.json() : [],
  ).catch(() => [])
  if (Array.isArray(posts) && posts.length > 0) {
    const post = posts[0]
    if (await safeGoto(page, new URL(`/blogposts/${post.id}`, base).href)) {
      await page.waitForTimeout(500)
      await takeScreenshot(page, 'blogpost-detail', `Echte blogpostdetail met ID ${post.id}.`)
    }
    const unknownId = Math.max(...posts.map((item) => Number(item.id) || 0)) + 1
    if (unknownId <= 2147483647 && await safeGoto(page, new URL(`/blogposts/${unknownId}`, base).href)) {
      await page.waitForTimeout(400)
      await takeScreenshot(page, 'unknown-blogpost-id', `Echt onbekend blogpost-ID ${unknownId}; de API bepaalt de response.`)
    }
  }

  await page.route('**/api/projects', (route) => route.abort('failed'))
  if (await safeGoto(page, new URL('/projecten', base).href)) {
    await page.waitForTimeout(600)
    await takeScreenshot(page, 'isolated-network-failure', 'De API-route is alleen in dit browsercontext tijdelijk geblokkeerd.', 'Geïsoleerde Playwright-interceptie abort de GET; er wordt geen respons of record verzonnen.')
  }
  await page.unroute('**/api/projects')
}

async function captureProjectLoading(page, base) {
  let markListRequest
  const listRequestStarted = new Promise((resolveStarted) => {
    markListRequest = resolveStarted
  })
  const delayedListRoute = async (route) => {
    markListRequest()
    await new Promise((resolveDelay) => setTimeout(resolveDelay, 1800))
    await route.continue().catch(() => {})
  }
  await page.route('**/api/projects', delayedListRoute)
  if (await safeGoto(page, new URL('/projecten', base).href)) {
    const requestReceived = await Promise.race([
      listRequestStarted.then(() => true),
      page.waitForTimeout(5000).then(() => false),
    ])
    if (requestReceived) {
      await page.waitForTimeout(100)
      await takeScreenshot(page, 'project-list-loading', 'Lijst in loadingstatus tijdens een tijdelijke vertraging.')
      await page.waitForTimeout(1800)
    }
  }
  await page.unroute('**/api/projects', delayedListRoute)
}

async function guidedCaptures(page) {
  const cases = phase === 'assignment5'
    ? [
        ['registration-success', 'Voer in deze geïsoleerde browser een echte registratie uit en toon het succes. Wacht tot de nieuwe gebruiker als Gast is gecontroleerd.'],
        ['guest-after-login', 'Log in met je eigen Gast-account en toon de rol-/sessiestatus.'],
        ['role-after-refresh', 'Ververs de pagina en toon dezelfde actuele rol na GET /api/auth/me.'],
        ['logout', 'Log uit en toon de anonieme toestand zonder sessiegegevens.'],
        ['anonymous-401', 'Voer met geldige DTO een beveiligde anonieme write uit; toon de echte HTTP 401 en melding.'],
        ['guest-403', 'Voer dezelfde geldige write met een Gast-sessie en verse CSRF-token uit; toon echte HTTP 403.'],
        ['editor-actions', 'Log in als Editor en toon de zichtbare beheeracties; gebruik alleen eigen testrecords.'],
        ['admin-actions', 'Log in als Admin en toon de zichtbare beheeracties; gebruik alleen eigen testrecords.'],
        ['project-post', 'Maak een uniek tijdelijk project aan; toon de echte POST-response en teruggelezen detail.'],
        ['project-put', 'Bewerk dat tijdelijke project; toon de vooraf ingevulde vorm, echte PUT en gewijzigde detaildata na F5.'],
        ['project-delete-confirm', 'Open de verwijderbevestiging voor je tijdelijke project.'],
        ['project-delete-cancel', 'Annuleer de bevestiging en toon dat het record behouden blijft.'],
        ['project-delete', 'Verwijder uitsluitend je tijdelijke project; toon de DELETE-response en resultaat na F5.'],
        ['blogpost-post', 'Maak een uniek tijdelijk blogitem aan; toon de echte POST-response en teruggelezen detail.'],
        ['blogpost-put', 'Bewerk dat tijdelijke blogitem; toon echte PUT en gewijzigd detail na F5.'],
        ['blogpost-delete-confirm', 'Open de verwijderbevestiging voor je tijdelijke blogpost.'],
        ['blogpost-delete-cancel', 'Annuleer de bevestiging en toon dat het record behouden blijft.'],
        ['blogpost-delete', 'Verwijder uitsluitend je tijdelijke blogpost; toon DELETE-response en resultaat na F5.'],
        ['client-validation', 'Toon formulier-validatie en focus op het eerste ongeldige veld. Gebruik geen wachtwoord in beeld.'],
        ['api-validation', 'Toon een echte API ValidationProblemDetails- of Identity-validatiefout met gekoppelde veldmelding.'],
      ]
    : []

  for (const [label, instruction] of cases) {
    const response = await ask(`${instruction}\nControleer gevoelige velden en druk Enter om alleen het zichtbare scherm op te nemen (leeg laten om over te slaan).`)
    if (response === '') await takeScreenshot(page, label, instruction, 'Handmatig bediende, echte lokale/live applicatiestatus; geen HAR of requestheaders opgeslagen.')
  }
}

async function captureLocalPhase(page) {
  const before = captureCommand('compose-ps-before.txt', 'docker', [
    'compose', '-p', projectName, '--env-file', '.env', 'ps', '--no-trunc',
  ])
  console.log(before.output || 'Compose-status vóór vervanging kon niet worden opgehaald.')
  if (await safeGoto(page, baseUrl)) {
    await page.waitForTimeout(500)
    await takeScreenshot(page, 'local-frontend', 'Werkelijke lokale frontend voor de persistentiestap.')
  }
  const detailPath = args['detail-path'] ?? await ask('Geef het bestaande eigen detailpad voor de persistentiestest (bijv. /projecten/123); leeg om C1-browserstap over te slaan.')
  if (detailPath && /^\/(projecten|blogposts)\/\d+$/.test(detailPath)) {
    if (await safeGoto(page, new URL(detailPath, baseUrl).href)) {
      await page.waitForTimeout(700)
      await takeScreenshot(page, 'same-detail-before-recreate', `Bestaand item ${detailPath} vóór containervervanging.`)
    }
  }

  const confirm = await ask(`Controleer dat Compose-project '${projectName}' uitsluitend jouw geïsoleerde portfolio-stack is. Typ RECREATE om alleen containers te vervangen (volume blijft behouden).`)
  if (confirm === 'RECREATE') {
    const result = spawnSync('docker', [
      'compose', '-p', projectName, '--env-file', '.env', 'up', '-d', '--force-recreate',
    ], { cwd: root, encoding: 'utf8', windowsHide: true, timeout: 180000 })
    const output = [result.stdout, result.stderr].filter(Boolean).join('\n').trim()
    writeFileSync(join(phaseDirectory, 'compose-force-recreate.txt'), `${output || '(geen uitvoer)'}\n`, 'utf8')
    if (result.status !== 0) {
      console.log(`Compose force-recreate faalde met status ${result.status}. De service- en datacontainers zijn niet als geslaagd bewijs vastgelegd.`)
    }
    const after = captureCommand('compose-ps-after.txt', 'docker', [
      'compose', '-p', projectName, '--env-file', '.env', 'ps', '--no-trunc',
    ])
    console.log(after.output || 'Compose-status na vervanging kon niet worden opgehaald.')
    if (result.status === 0 && detailPath) {
      await page.goto(new URL(detailPath, baseUrl).href, { waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => {})
      await page.reload({ waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => {})
      await page.waitForTimeout(1000)
      await takeScreenshot(page, 'same-detail-after-recreate', `Hetzelfde item ${detailPath} na force-recreate en F5.`)
    }
  } else {
    writeFileSync(join(phaseDirectory, 'compose-ps-after.txt'), 'Niet uitgevoerd: geen expliciete RECREATE-bevestiging.\n', 'utf8')
  }
}

async function captureLivePhase(page) {
  const stateFile = join(evidenceRoot, 'live-v1-reference.json')
  let reference
  if (phase === 'live-v1') {
    const runUrl = args['run-url'] ?? await ask('Plak de echte geslaagde GitHub Actions-run-URL.')
    const sha = args.sha ?? await ask('Plak de echte commit-SHA van run 1.')
    if (!/^https:\/\//.test(runUrl) || !/^[a-f0-9]{7,64}$/i.test(sha)) {
      throw new Error('Run 1 vereist een echte HTTPS-runlink en een geldige SHA.')
    }
    await safeGoto(page, runUrl)
    await ask('Log zo nodig zelf in in de zichtbare browser. Controleer jobs, status en SHA; druk Enter als de runpagina echt zichtbaar is.')
    await takeScreenshot(page, 'live-v1-actions-run', `GitHub Actions-run 1 · ${sha}.`, 'Alleen vastleggen nadat de daadwerkelijke run als geslaagd en de SHA gecontroleerd is.')
    await safeGoto(page, baseUrl)
    await page.waitForTimeout(500)
    await takeScreenshot(page, 'live-v1-original-footer', 'De originele footer vóór de v2-tekstwijziging.')
    const itemId = args['item-id'] ?? await ask('Vul het ID van het nieuw aangemaakte blijvende bewijsitem in.')
    const itemUrl = args['item-url'] ?? await ask('Vul de werkelijke publieke HTTPS-detail-URL van dat item in.')
    if (!/^\d+$/.test(itemId) || !/^https:\/\//.test(itemUrl)) {
      throw new Error('Een geldig eigen item-ID en publieke HTTPS-detail-URL zijn vereist.')
    }
    await safeGoto(page, itemUrl)
    await page.waitForTimeout(700)
    await takeScreenshot(page, 'live-v1-proof-item', `Blijvend bewijsitem ID ${itemId} op de publieke detailroute.`)
    reference = { itemId, itemUrl, runUrl, sha }
    writeFileSync(stateFile, JSON.stringify(reference, null, 2), 'utf8')
    console.log(`Referentie lokaal opgeslagen in ${relative(root, stateFile)} (geen cookies/tokens).`)
  } else {
    if (!existsSync(stateFile)) throw new Error(`Run-1-referentie ontbreekt: ${relative(root, stateFile)}. Rond live-v1 eerst af.`)
    reference = JSON.parse(readFileSync(stateFile, 'utf8'))
    const runUrl = args['run-url'] ?? await ask('Plak de echte geslaagde GitHub Actions-run-URL van run 2.')
    const sha = args.sha ?? await ask('Plak de echte commit-SHA van run 2.')
    if (!/^https:\/\//.test(runUrl) || !/^[a-f0-9]{7,64}$/i.test(sha)) {
      throw new Error('Run 2 vereist een echte HTTPS-runlink en een geldige SHA.')
    }
    await safeGoto(page, runUrl)
    await ask('Log zo nodig zelf in in de zichtbare browser. Controleer jobs, status en SHA; druk Enter als de tweede run echt zichtbaar is.')
    await takeScreenshot(page, 'live-v2-actions-run', `GitHub Actions-run 2 · ${sha}.`, 'Alleen vastleggen nadat de daadwerkelijke run als geslaagd en de SHA gecontroleerd is.')
    await safeGoto(page, baseUrl)
    await page.waitForTimeout(500)
    await takeScreenshot(page, 'live-v2-updated-footer', 'De gewijzigde footer na de tweede publicatie.')
    await safeGoto(page, reference.itemUrl)
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => {})
    await page.waitForTimeout(700)
    await takeScreenshot(page, 'live-v2-same-proof-item', `Hetzelfde bewijsitem ID ${reference.itemId} op dezelfde URL na F5.`)
    writeFileSync(join(phaseDirectory, 'live-v2-reference.txt'),
      `Run 1: ${reference.runUrl}\nSHA 1: ${reference.sha}\nItem ID: ${reference.itemId}\nItem URL: ${reference.itemUrl}\nRun 2: ${runUrl}\nSHA 2: ${sha}\n`,
      'utf8')
  }
}

async function verifyPngs(browser, images) {
  const verifier = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const valid = []
  for (const file of images) {
    const bytes = readFileSync(file)
    const signature = bytes.subarray(0, 8).toString('hex')
    if (signature !== '89504e470d0a1a0a') continue
    const width = bytes.readUInt32BE(16)
    const height = bytes.readUInt32BE(20)
    await verifier.goto(pathToFileURL(file).href)
    const rendered = await verifier.locator('img').evaluate((image) => ({
      width: image.naturalWidth,
      height: image.naturalHeight,
    })).catch(() => ({ width: 0, height: 0 }))
    if (width > 0 && height > 0 && rendered.width === width && rendered.height === height) valid.push(file)
  }
  await verifier.close()
  return valid
}

function writeCaptureIndex() {
  const lines = [
    `# Opnamen ${phase} · ${stamp}`,
    '',
    '| Figuur | Bestand | Bijschrift | Testconditie |',
    '|---:|---|---|---|',
    ...metadata.map((item, index) =>
      `| ${index + 1} | [${basename(item.file)}](${item.file.replace(/^docs\/bewijs-[56]\//, '')}) | ${item.caption} | ${item.condition} |`),
    '',
    'Alle screenshots zijn PNG-bestanden van de actuele browserpagina. Ingevulde e-mail- en wachtwoordvelden en `.session-email` worden gemaskeerd; de zichtbare rol blijft behouden. Controleer vóór delen dat de pagina verder geen persoonsgegevens of geheimen bevat.',
  ]
  writeFileSync(join(phaseDirectory, 'capture-index.md'), `${lines.join('\n')}\n`, 'utf8')
  if (networkEvidence.length) {
    const output = networkEvidence.map((event) =>
      `${event.method} ${event.path} HTTP ${event.status} ${JSON.stringify(event.fields)}`,
    ).join('\n')
    writeFileSync(join(phaseDirectory, 'api-get-evidence.txt'), `${output}\n`, 'utf8')
  }
  writeFileSync(join(phaseDirectory, 'capture-manifest.json'), JSON.stringify(metadata, null, 2), 'utf8')
}

function readdirRecursive(directory) {
  if (!existsSync(directory)) return []
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = join(directory, entry.name)
    return entry.isDirectory() ? readdirRecursive(file) : [file]
  })
}

async function main() {
  const browser = await chromium.launch({ headless: args.headless === 'true' })
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    locale: 'nl-NL',
    reducedMotion: 'reduce',
  })
  const page = await context.newPage()
  page.on('response', captureNetwork)
  let error

  try {
    if (phase === 'assignment5') {
      if (await safeGoto(page, baseUrl)) {
        await page.waitForTimeout(500)
        await takeScreenshot(page, 'home', 'Werkelijke portfolio-startpagina.')
        if (args['only-loading'] === 'true') await captureProjectLoading(page, new URL(baseUrl))
        else await capturePortfolioPages(page)
        if (args.guided === 'true') await guidedCaptures(page)
      }
    } else if (phase === 'local') {
      await captureLocalPhase(page)
    } else {
      await captureLivePhase(page)
    }
  } catch (exception) {
    error = exception
    console.error(exception.message)
  } finally {
    await Promise.allSettled(networkTasks)
    await context.close()
    await browser.close()
    prompt.close()
    writeCaptureIndex()
    const images = metadata.map((item) => join(root, item.file.replaceAll('/', '\\')))
    const validImages = await verifyPngsForArchive(images)
    await createZipPlaceholder(validImages)
  }
  if (error) process.exitCode = 1
}

async function verifyPngsForArchive(images) {
  const browser = await chromium.launch({ headless: true }).catch(() => null)
  if (!browser) return []
  try {
    return await verifyPngs(browser, images)
  } finally {
    await browser.close()
  }
}

async function createZipPlaceholder(validImages) {
  if (!validImages.length) {
    console.log(`Geen geverifieerde screenshots in ${relative(root, phaseDirectory)}; ZIP overgeslagen.`)
    return
  }
  const candidates = phase === 'live-v2'
    ? readdirRecursive(screenshotsRoot).filter((file) => file.endsWith('.png'))
    : validImages
  const checkedImages = await verifyPngsForArchive(candidates)
  const staging = join(phaseDirectory, 'zip-stage')
  mkdirSync(staging, { recursive: true })
  for (const image of checkedImages) {
    const target = join(staging, 'screenshots', relative(screenshotsRoot, image))
    mkdirSync(dirname(target), { recursive: true })
    copyFileSync(image, target)
  }
  copyFileSync(indexPath, join(staging, 'index.md'))
  const zipPath = join(evidenceRoot, `brightspace-${phase}-${stamp}.zip`)
  const command = "Compress-Archive -Path (Join-Path $env:EVIDENCE_STAGE '*') -DestinationPath $env:EVIDENCE_ZIP"
  const result = spawnSync('powershell.exe', ['-NoProfile', '-Command', command], {
    cwd: root,
    encoding: 'utf8',
    windowsHide: true,
    env: { ...process.env, EVIDENCE_STAGE: staging, EVIDENCE_ZIP: zipPath },
  })
  rmSync(staging, { recursive: true, force: true })
  if (result.status === 0 && existsSync(zipPath)) console.log(`ZIP ${relative(root, zipPath)}`)
  else console.log(`ZIP niet aangemaakt: ${result.stderr || result.stdout || 'Compress-Archive niet beschikbaar.'}`)
}

await main()
