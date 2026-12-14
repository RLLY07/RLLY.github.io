export function StatusMessage({ children, kind = 'info', onRetry }) {
  return (
    <div className={`status-message status-${kind}`} role={kind === 'error' ? 'alert' : 'status'} aria-live="polite">
      <p>{children}</p>
      {onRetry && <button className="button button-secondary" type="button" onClick={onRetry}>Opnieuw proberen</button>}
    </div>
  )
}
