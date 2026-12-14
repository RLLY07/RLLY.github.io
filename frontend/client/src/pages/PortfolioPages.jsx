import { useCallback, useEffect, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { ApiError } from '../api/httpClient'
import { projectsApi } from '../api/projects'
import { blogpostsApi } from '../api/blogposts'
import { useAuth } from '../auth/useAuth'
import { EntryForm } from '../components/EntryForm'
import { MotorWeather } from '../components/MotorWeather'
import { StatusMessage } from '../components/StatusMessage'
import { getLegacyProjectPresentation } from '../content/legacyProjects'

function formatDate(value, yearOnly = false) {
  if (!value) return 'Geen datum'
  const dateValue = String(value).slice(0, 10)
  if (yearOnly) return dateValue.slice(0, 4)
  const [year, month, day] = dateValue.split('-').map(Number)
  if (!year || !month || !day) return 'Ongeldige datum'
  return new Date(year, month - 1, day).toLocaleDateString('nl-NL', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

function useResource(load, dependencyKey) {
  const [result, setResult] = useState(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    Promise.resolve()
      .then(() => load({ signal: controller.signal }))
      .then((data) => {
        if (active) setResult({ key: dependencyKey, attempt, status: 'success', data, error: null })
      })
      .catch((error) => {
        if (active && error.name !== 'AbortError') {
          setResult({ key: dependencyKey, attempt, status: 'error', data: null, error })
        }
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [attempt, dependencyKey, load])

  const currentResult = result?.key === dependencyKey && result.attempt === attempt
    ? result
    : { status: 'loading', data: null, error: null }
  return { ...currentResult, retry: () => setAttempt((current) => current + 1) }
}

function readErrorMessage(error, noun) {
  if (error.status === 404) return `Deze ${noun} bestaat niet (meer).`
  if (error.status >= 500) return `De server kon de ${noun} niet laden.`
  if (!error.status) return `De ${noun} kon niet worden geladen door een netwerkfout.`
  return error.message || `De ${noun} kon niet worden geladen.`
}

function EntryCard({ entry, kind }) {
  const isProject = kind === 'project'
  const path = isProject ? `/projecten/${entry.id}` : `/blogposts/${entry.id}`
  const presentation = isProject ? getLegacyProjectPresentation(entry.titel) : null
  return (
    <article className="entry-card">
      {presentation?.cardImage && (
        <figure className="project-card-image">
          <img src={presentation.cardImage} alt={presentation.cardImageAlt} loading="lazy" />
        </figure>
      )}
      <div className="entry-card-topline">
        <span className="entry-category">{isProject ? entry.categorie : 'Blogpost'}</span>
        <time dateTime={isProject ? entry.datum : entry.publicatiedatum}>
          {formatDate(isProject ? entry.datum : entry.publicatiedatum, presentation?.yearOnly)}
        </time>
      </div>
      <h2><Link to={path}>{entry.titel}</Link></h2>
      <p>{isProject ? entry.beschrijving : entry.inhoud}</p>
      {presentation?.tags && (
        <ul className="project-tags" aria-label="Projectdisciplines">
          {presentation.tags.map((tag) => <li key={tag}>{tag}</li>)}
        </ul>
      )}
      <Link className="text-link" to={path}>Bekijk {isProject ? 'project' : 'blogpost'} <span aria-hidden="true">→</span></Link>
    </article>
  )
}

function getAge(birthDateValue) {
  const birthDate = new Date(`${birthDateValue}T00:00:00`)
  const today = new Date()
  let age = today.getFullYear() - birthDate.getFullYear()
  if (today < new Date(today.getFullYear(), birthDate.getMonth(), birthDate.getDate())) age -= 1
  return age
}

export function HomePage() {
  return (
    <div className="legacy-home">
      <section className="legacy-profile-hero">
        <div className="legacy-hero-copy">
          <p className="eyebrow">01 / Whoami</p>
          <h1>Van concept naar code <em>bouwen, leren en ontwikkelen.</em></h1>
          <p className="intro">Hoi, ik ben Railey, online bekend als RLLY. Ik maak graag heldere interfaces, slimme systemen en projecten met een eigen karakter.</p>
          <div className="hero-actions">
            <Link className="button button-primary" to="/projecten">Bekijk mijn werk <span aria-hidden="true">→</span></Link>
            <Link className="button button-secondary" to="/contact">Neem contact op</Link>
          </div>
        </div>
        <figure className="portrait-card">
          <img className="portrait-photo" src="/images/myself.jpg" alt="Railey, online bekend als RLLY" />
          <figcaption className="portrait-caption"><span>RLLY</span><span>developer</span></figcaption>
        </figure>
      </section>

      <section className="legacy-personal-section">
        <header>
          <p className="eyebrow">02 / Persoonlijk</p>
          <h2>Meer dan<br /><em>alleen code.</em></h2>
        </header>
        <div>
          <div className="legacy-body-copy">
            <p>Ik ben Railey, {getAge('2004-05-16')} jaar oud en kom uit Delft. Momenteel studeer ik Software Engineering aan De Haagse Hogeschool in Den Haag en beweeg ik graag tussen ontwerp en techniek.</p>
            <p>Buiten mijn studie en digitale projecten rijd ik graag motor. Op mijn Yamaha YZF600R Thundercat zoek ik nieuwe routes op en maak ik ruimte voor een ander soort techniek.</p>
          </div>
          <dl className="legacy-personal-facts">
            <dt>Leeftijd</dt><dd>{getAge('2004-05-16')}</dd>
            <dt>Thuisbasis</dt><dd>Delft</dd>
            <dt>Studie</dt><dd>Software Engineering · jaar 2</dd>
            <dt>Motor</dt><dd>Yamaha YZF600R Thundercat</dd>
          </dl>
        </div>
      </section>

      <section className="legacy-motor-section">
        <header className="legacy-motor-heading">
          <p className="eyebrow">03 / Op de weg</p>
          <h2>Mijn<br /><em>Thundercat.</em></h2>
          <p className="intro">Naast code is dit mijn andere favoriete vorm van techniek: rijden, ontdekken en onderweg nieuwe plekken vinden.</p>
        </header>
        <div className="motor-gallery">
          <figure className="motor-photo">
            <img src="/images/thundercat-crash.jpg" alt="De Yamaha YZF600R Thundercat voor de reparatie" loading="lazy" />
            <figcaption>Voor de reparatie</figcaption>
          </figure>
          <figure className="motor-photo">
            <img src="/images/thundercat-restored.jpg" alt="De herstelde Yamaha YZF600R Thundercat" loading="lazy" />
            <figcaption>Na de reparatie</figcaption>
          </figure>
        </div>
        <div className="legacy-motor-specs">
          <section className="spec-group">
            <h3>Fabrieksgegevens · modeljaar 2000</h3>
            <dl>
              <dt>Motor</dt><dd>599 cc, viercilinder</dd>
              <dt>Vermogen</dt><dd>72,9 kW / 100 pk</dd>
              <dt>Koppel</dt><dd>65,7 Nm</dd>
              <dt>Versnellingen</dt><dd>6</dd>
              <dt>Gewicht rijklaar</dt><dd>210 kg</dd>
              <dt>Tankinhoud</dt><dd>19 liter</dd>
              <dt>Topsnelheid</dt><dd>247 km/u</dd>
            </dl>
          </section>
          <section className="spec-group">
            <h3>Mijn uitvoering · begrensd voor 35 kW</h3>
            <dl>
              <dt>Motor</dt><dd>599 cc, viercilinder</dd>
              <dt>Vermogen</dt><dd>35 kW / 48 pk</dd>
              <dt>Koppel</dt><dd>65,7 Nm</dd>
              <dt>Versnellingen</dt><dd>6</dd>
              <dt>Gewicht rijklaar</dt><dd>210 kg</dd>
              <dt>Tankinhoud</dt><dd>19 liter</dd>
              <dt>Topsnelheid</dt><dd>180 km/u</dd>
            </dl>
          </section>
        </div>
        <div className="legacy-motor-extras">
          <MotorWeather />
          <section className="motor-video">
            <p className="eyebrow">In beeld</p>
            <h3>Een ritje met de Thundercat.</h3>
            <video controls preload="metadata" poster="/images/thundercat-restored.jpg" aria-label="Een ritje met de Thundercat">
              <source src="/videos/thundercat.mp4" type="video/mp4" />
              Je browser ondersteunt geen video.
            </video>
          </section>
        </div>
      </section>
    </div>
  )
}

export function ResourceListPage({ kind }) {
  const isProject = kind === 'project'
  const api = isProject ? projectsApi : blogpostsApi
  const collectionPath = isProject ? '/projecten' : '/blogposts'
  const { canManage, status: sessionStatus } = useAuth()
  const location = useLocation()
  const loadList = useCallback(({ signal }) => api.list({ signal }), [api])
  const resource = useResource(loadList, kind)

  return (
    <section className="content-section">
      <div className="section-heading">
        <div>
          <p className="eyebrow">{isProject ? 'Geselecteerd werk' : 'Notities en verhalen'}</p>
          <h1>{isProject ? 'Projecten' : 'Blogposts'}</h1>
        </div>
        {sessionStatus === 'authenticated' && canManage && (
          <Link className="button button-primary" to={`/beheer${collectionPath}/nieuw`}>
            {isProject ? 'Project toevoegen' : 'Blogpost toevoegen'}
          </Link>
        )}
      </div>
      {location.state?.notice && <StatusMessage kind="success">{location.state.notice}</StatusMessage>}
      {resource.status === 'loading' && <StatusMessage>Laden…</StatusMessage>}
      {resource.status === 'error' && (
        <StatusMessage kind="error" onRetry={resource.retry}>
          {readErrorMessage(resource.error, isProject ? 'projectenlijst' : 'blogpostlijst')}
        </StatusMessage>
      )}
      {resource.status === 'success' && resource.data.length === 0 && (
        <StatusMessage>Er zijn nog geen {isProject ? 'projecten' : 'blogposts'} gepubliceerd.</StatusMessage>
      )}
      {resource.status === 'success' && resource.data.length > 0 && (
        <div className="entry-grid">
          {resource.data.map((entry) => <EntryCard key={entry.id} entry={entry} kind={kind} />)}
        </div>
      )}
    </section>
  )
}

export function ResourceDetailPage({ kind }) {
  const isProject = kind === 'project'
  const api = isProject ? projectsApi : blogpostsApi
  const collectionPath = isProject ? '/projecten' : '/blogposts'
  const { id } = useParams()
  const { canManage, status: sessionStatus, refreshUser } = useAuth()
  const validId = /^\d+$/.test(id) && Number(id) > 0
  const loadEntry = useCallback(({ signal }) => (
    validId
      ? api.get(id, { signal })
      : Promise.reject(new ApiError('Vul een positief geheel getal in.', { status: 400 }))
  ), [api, id, validId])
  const resource = useResource(loadEntry, `${kind}:${id}:${validId}`)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [deleteMessage, setDeleteMessage] = useState('')
  const [deleting, setDeleting] = useState(false)
  const navigate = useNavigate()
  const presentation = isProject && resource.status === 'success'
    ? getLegacyProjectPresentation(resource.data.titel)
    : null

  async function removeEntry() {
    if (deleting) return
    setDeleting(true)
    setDeleteMessage('')
    try {
      await api.remove(id)
      navigate(collectionPath, { replace: true, state: { notice: 'Het item is verwijderd.' } })
    } catch (error) {
      setDeleteMessage(error.message)
      if (error.status === 401) await refreshUser()
      if (error.status === 404) resource.retry()
    } finally {
      setDeleting(false)
    }
  }

  if (!validId) {
    return (
      <section className="content-section">
        <Link className="back-link" to={collectionPath}>← Terug naar {isProject ? 'projecten' : 'blogposts'}</Link>
        <StatusMessage kind="error">Dit is geen geldig itemnummer. Gebruik een positief geheel getal.</StatusMessage>
      </section>
    )
  }

  return (
    <section className="content-section detail-section">
      <Link className="back-link" to={collectionPath}>← Terug naar {isProject ? 'projecten' : 'blogposts'}</Link>
      {resource.status === 'loading' && <StatusMessage>Laden…</StatusMessage>}
      {resource.status === 'error' && (
        <StatusMessage kind="error" onRetry={resource.retry}>
          {readErrorMessage(resource.error, isProject ? 'project' : 'blogpost')}
        </StatusMessage>
      )}
      {deleteMessage && <StatusMessage kind="error">{deleteMessage}</StatusMessage>}
      {resource.status === 'success' && (
        <article className="entry-detail">
          <p className="eyebrow">{isProject ? resource.data.categorie : 'Blogpost'} · #{resource.data.id}</p>
          {presentation?.detailImage && (
            <figure className="project-detail-image">
              <img src={presentation.detailImage} alt={presentation.detailImageAlt} />
            </figure>
          )}
          <h1>{resource.data.titel}</h1>
          <time className="detail-date" dateTime={isProject ? resource.data.datum : resource.data.publicatiedatum}>
            {formatDate(isProject ? resource.data.datum : resource.data.publicatiedatum, presentation?.yearOnly)}
          </time>
          {presentation?.tags && (
            <ul className="project-tags project-detail-tags" aria-label="Projectdisciplines">
              {presentation.tags.map((tag) => <li key={tag}>{tag}</li>)}
            </ul>
          )}
          <div className="detail-copy">
            {(isProject ? resource.data.beschrijving : resource.data.inhoud).split(/\r?\n/).map((paragraph, index) => (
              <p key={`${index}-${paragraph}`}>{paragraph}</p>
            ))}
          </div>
          {isProject && resource.data.gitHubUrl && (
            <a className="text-link" href={resource.data.gitHubUrl} target="_blank" rel="noreferrer">Bekijk op GitHub ↗</a>
          )}
          {sessionStatus === 'authenticated' && canManage && (
            <div className="detail-admin">
              <Link className="button button-secondary" to={`/beheer${collectionPath}/${id}/bewerken`}>Bewerken</Link>
              {!confirmingDelete
                ? <button className="button button-danger" type="button" onClick={() => setConfirmingDelete(true)}>Verwijderen</button>
                : (
                    <div className="delete-confirmation" role="group" aria-label="Verwijdering bevestigen">
                      <span>Weet je zeker dat je dit item wilt verwijderen?</span>
                      <button className="button button-danger" type="button" onClick={removeEntry} disabled={deleting}>
                        {deleting ? 'Bezig…' : 'Ja, verwijderen'}
                      </button>
                      <button className="button button-secondary" type="button" onClick={() => setConfirmingDelete(false)} disabled={deleting}>Annuleren</button>
                    </div>
                  )}
            </div>
          )}
        </article>
      )}
    </section>
  )
}

function ProtectedRoute({ children }) {
  const { status, canManage, error, refreshUser } = useAuth()
  const location = useLocation()
  if (status === 'loading') return <StatusMessage>Toegang controleren…</StatusMessage>
  if (status === 'error') {
    return <StatusMessage kind="error" onRetry={refreshUser}>{error}</StatusMessage>
  }
  if (status !== 'authenticated') {
    return (
      <div className="content-section">
        <StatusMessage kind="error">Log in om verder te gaan</StatusMessage>
        <Link className="button button-primary" to="/login" state={{ from: location }}>Inloggen</Link>
      </div>
    )
  }
  if (!canManage) return <StatusMessage kind="error">Je hebt geen rechten voor deze actie</StatusMessage>
  return children
}

function useEditableEntry(api, id) {
  const validId = id !== undefined && /^\d+$/.test(id) && Number(id) > 0
  const loadEntry = useCallback(({ signal }) => (
    validId
      ? api.get(id, { signal })
      : Promise.reject(new ApiError('Dit itemnummer is ongeldig.', { status: 400 }))
  ), [api, id, validId])
  return useResource(loadEntry, `${api === projectsApi ? 'project' : 'blogpost'}:${id}:${validId}`)
}

function ManagementFormPage({ kind, editing = false }) {
  const isProject = kind === 'project'
  const api = isProject ? projectsApi : blogpostsApi
  const collectionPath = isProject ? '/projecten' : '/blogposts'
  const detailPath = `${collectionPath}/`
  const { id } = useParams()
  const navigate = useNavigate()
  const entry = useEditableEntry(api, editing ? id : undefined)

  if (editing && entry.status === 'loading') return <StatusMessage>Item laden…</StatusMessage>
  if (editing && entry.status === 'error') {
    return <StatusMessage kind="error" onRetry={entry.retry}>{readErrorMessage(entry.error, isProject ? 'project' : 'blogpost')}</StatusMessage>
  }

  async function save(values) {
    if (editing) {
      await api.update(id, values)
      navigate(`${detailPath}${id}`, { replace: true, state: { notice: 'De wijzigingen zijn opgeslagen.' } })
      return
    }
    const created = await api.create(values)
    if (!created?.id) throw new Error('De API heeft geen nieuw itemnummer teruggegeven.')
    navigate(`${detailPath}${created.id}`, { replace: true, state: { notice: 'Het item is toegevoegd.' } })
  }

  return (
    <section className="content-section form-section">
      <Link className="back-link" to={editing ? `${detailPath}${id}` : collectionPath}>← Terug</Link>
      <p className="eyebrow">Beheer · {isProject ? 'Project' : 'Blogpost'}</p>
      <h1>{editing ? 'Item bewerken' : `${isProject ? 'Project' : 'Blogpost'} toevoegen`}</h1>
      <EntryForm
        key={`${kind}-${editing ? id : 'new'}`}
        kind={kind}
        entry={editing ? entry.data : null}
        onSave={save}
        onCancel={() => navigate(editing ? `${detailPath}${id}` : collectionPath)}
      />
    </section>
  )
}

export function ManageEntryPage({ kind, editing = false }) {
  return <ProtectedRoute><ManagementFormPage kind={kind} editing={editing} /></ProtectedRoute>
}

export function AuthPage({ registering = false }) {
  const { login, register, status, error: sessionError, refreshUser } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [fieldErrors, setFieldErrors] = useState({})

  if (status === 'authenticated') return <Navigate to="/projecten" replace />

  async function submit(event) {
    event.preventDefault()
    if (submitting) return
    const validation = {}
    if (!email.trim()) validation.email = 'Vul je e-mailadres in.'
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) validation.email = 'Vul een geldig e-mailadres in.'
    if (!password) validation.password = 'Vul je wachtwoord in.'
    setFieldErrors(validation)
    setMessage('')
    if (Object.keys(validation).length) return

    setSubmitting(true)
    try {
      if (registering) {
        await register({ email: email.trim(), password })
        setMessage('Registratie gelukt. Je account heeft de rol Gast. Log nu in om verder te gaan.')
        setPassword('')
      } else {
        await login({ email: email.trim(), password })
        navigate(location.state?.from?.pathname ?? '/projecten', { replace: true })
      }
    } catch (error) {
      setMessage(error.message || 'De aanvraag is niet gelukt.')
      if (error.body?.errors && Array.isArray(error.body.errors)) {
        const messages = error.body.errors.map((code) => ({
          DuplicateUserName: 'Dit e-mailadres is al geregistreerd.',
          PasswordTooShort: 'Het wachtwoord moet minimaal 12 tekens bevatten.',
          PasswordRequiresDigit: 'Voeg minstens één cijfer toe.',
          PasswordRequiresUpper: 'Voeg minstens één hoofdletter toe.',
          PasswordRequiresLower: 'Voeg minstens één kleine letter toe.',
          PasswordRequiresNonAlphanumeric: 'Voeg minstens één speciaal teken toe.',
          InvalidEmail: 'Vul een geldig e-mailadres in.',
        }[code] ?? 'De registratie voldoet niet aan de accountvoorwaarden.'))
        setMessage(messages.join(' '))
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="content-section auth-section">
      <p className="eyebrow">Account</p>
      <h1>{registering ? 'Account maken' : 'Welkom terug'}</h1>
      <p className="intro">{registering ? 'Nieuwe accounts krijgen uitsluitend de rol Gast.' : 'Meld je aan met je e-mailadres en wachtwoord.'}</p>
      {status === 'error' && <StatusMessage kind="error" onRetry={refreshUser}>{sessionError}</StatusMessage>}
      {message && <StatusMessage kind={message.includes('gelukt') ? 'success' : 'error'}>{message}</StatusMessage>}
      <form className="entry-form" onSubmit={submit} noValidate>
        <div className="form-field">
          <label htmlFor="account-email">E-mailadres</label>
          <input
            id="account-email"
            name="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            data-sensitive={email ? 'true' : undefined}
            aria-invalid={Boolean(fieldErrors.email)}
            aria-describedby={fieldErrors.email ? 'account-email-error' : undefined}
            required
          />
          {fieldErrors.email && <span className="field-error" id="account-email-error">{fieldErrors.email}</span>}
        </div>
        <div className="form-field">
          <label htmlFor="account-password">Wachtwoord</label>
          <input
            id="account-password"
            name="password"
            type="password"
            autoComplete={registering ? 'new-password' : 'current-password'}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            data-sensitive={password ? 'true' : undefined}
            aria-invalid={Boolean(fieldErrors.password)}
            aria-describedby={fieldErrors.password ? 'account-password-error' : undefined}
            required
          />
          {fieldErrors.password && <span className="field-error" id="account-password-error">{fieldErrors.password}</span>}
          {registering && <span className="field-hint">Minimaal 12 tekens met hoofdletter, kleine letter, cijfer en speciaal teken.</span>}
        </div>
        <button className="button button-primary" type="submit" disabled={submitting}>
          {submitting ? 'Bezig…' : registering ? 'Registreren' : 'Inloggen'}
        </button>
      </form>
      <p className="auth-switch">
        {registering ? 'Heb je al een account?' : 'Nog geen account?'}{' '}
        <Link to={registering ? '/login' : '/registreren'}>{registering ? 'Inloggen' : 'Account maken'}</Link>
      </p>
    </section>
  )
}

export function NotFoundPage() {
  return (
    <section className="content-section not-found">
      <p className="eyebrow">404 · Pagina niet gevonden</p>
      <h1>Deze route bestaat niet.</h1>
      <p>Controleer het webadres of ga terug naar de startpagina.</p>
      <Link className="button button-primary" to="/">Naar de startpagina</Link>
    </section>
  )
}
