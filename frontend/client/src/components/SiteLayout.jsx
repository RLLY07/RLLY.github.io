import { useState } from 'react'
import { Link, NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'

export function SiteLayout() {
  const { status, email, canManage, logout, refreshUser, error: sessionError } = useAuth()
  const [logoutError, setLogoutError] = useState('')

  async function handleLogout() {
    setLogoutError('')
    try {
      await logout()
    } catch (error) {
      setLogoutError(error?.message || 'Uitloggen is niet gelukt.')
      if (error?.status === 401) await refreshUser()
    }
  }

  return (
    <>
      <a className="skip-link" href="#main-content">Direct naar inhoud</a>
      <header className="site-header">
        <Link className="brand" to="/" aria-label="Portfolio startpagina">
          <span className="brand-mark">R</span> RLLY<span className="brand-dot">.</span>
        </Link>
        <nav className="main-nav" aria-label="Hoofdnavigatie">
          <NavLink to="/">Whoami</NavLink>
          <NavLink to="/projecten">Projecten</NavLink>
          <NavLink to="/blogposts">Blog</NavLink>
          <NavLink to="/contact">Contact</NavLink>
        </nav>
        <div className="account-nav" aria-live="polite">
          {status === 'loading' && <span className="session-note">Sessie controleren…</span>}
          {status === 'error' && (
            <>
              <span className="session-note" role="status">{sessionError}</span>
              <button className="link-button" type="button" onClick={refreshUser}>Opnieuw controleren</button>
            </>
          )}
          {status === 'authenticated' && (
            <>
              <span className="session-note"><span className="session-email">{email}</span> · {canManage ? 'Beheer' : 'Gast'}</span>
              <button className="link-button" type="button" onClick={handleLogout}>Uitloggen</button>
            </>
          )}
          {logoutError && <span className="session-note" role="alert">{logoutError}</span>}
          {status === 'anonymous' && (
            <>
              <Link to="/login">Inloggen</Link>
              <Link className="register-link" to="/registreren">Account maken</Link>
            </>
          )}
        </div>
      </header>
      <main id="main-content" className="page-content" tabIndex="-1">
        <Outlet />
      </main>
      <footer className="site-footer">
        <p>Een portfolio van <strong>RLLY</strong></p>
        <span>Gemaakt met zorg · 2026</span>
      </footer>
    </>
  )
}
