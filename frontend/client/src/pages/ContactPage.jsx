import { useState } from 'react'

const contactAddress = 'raileyboer04@gmail.com'

export function ContactPage() {
  const [values, setValues] = useState({ name: '', email: '', message: '' })
  const [errors, setErrors] = useState({})
  const [mailtoUrl, setMailtoUrl] = useState('')

  function updateField(event) {
    const { name, value } = event.target
    setValues((current) => ({ ...current, [name]: value }))
    setErrors((current) => ({ ...current, [name]: undefined }))
    setMailtoUrl('')
  }

  function submit(event) {
    event.preventDefault()
    const nextErrors = {}
    if (!values.name.trim()) nextErrors.name = 'Vul dit veld in.'
    else if (values.name.trim().length < 2) nextErrors.name = 'Je naam moet minimaal 2 tekens bevatten.'
    if (!values.email.trim()) nextErrors.email = 'Vul dit veld in.'
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) nextErrors.email = 'Vul een geldig e-mailadres in.'
    if (!values.message.trim()) nextErrors.message = 'Vul dit veld in.'
    else if (values.message.trim().length < 10) nextErrors.message = 'Je bericht moet minimaal 10 tekens bevatten.'

    setErrors(nextErrors)
    setMailtoUrl('')
    if (Object.keys(nextErrors).length) {
      document.getElementById(Object.keys(nextErrors)[0])?.focus()
      return
    }

    const subject = encodeURIComponent(`Bericht van ${values.name.trim()} via RLLY`)
    const body = encodeURIComponent(`${values.message.trim()}\n\nNaam: ${values.name.trim()}\nE-mailadres: ${values.email.trim()}`)
    setMailtoUrl(`mailto:${contactAddress}?subject=${subject}&body=${body}`)
  }

  return (
    <section className="content-section contact-section">
      <p className="eyebrow">Contact</p>
      <h1>Stuur me<br /><em>een bericht.</em></h1>
      <p className="intro">Heb je een vraag of een idee? Vul het formulier in. Je e-mailprogramma wordt geopend; het bericht wordt niet automatisch verstuurd.</p>
      <form className="entry-form contact-form" onSubmit={submit} noValidate>
        <div className="form-field">
          <label htmlFor="contact-name">Naam</label>
          <input id="contact-name" name="name" type="text" autoComplete="name" value={values.name} onChange={updateField} aria-invalid={Boolean(errors.name)} aria-describedby={errors.name ? 'contact-name-error' : undefined} required />
          {errors.name && <span className="field-error" id="contact-name-error">{errors.name}</span>}
        </div>
        <div className="form-field">
          <label htmlFor="contact-email">E-mailadres</label>
          <input id="contact-email" name="email" type="email" autoComplete="email" value={values.email} onChange={updateField} aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? 'contact-email-error' : undefined} required />
          {errors.email && <span className="field-error" id="contact-email-error">{errors.email}</span>}
        </div>
        <div className="form-field">
          <label htmlFor="contact-message">Bericht</label>
          <textarea id="contact-message" name="message" rows={5} value={values.message} onChange={updateField} aria-invalid={Boolean(errors.message)} aria-describedby={errors.message ? 'contact-message-error' : undefined} required />
          {errors.message && <span className="field-error" id="contact-message-error">{errors.message}</span>}
        </div>
        <button className="button button-primary" type="submit">Controleer bericht <span aria-hidden="true">↗</span></button>
        <p className="contact-status" role="status" aria-live="polite">
          {mailtoUrl && <>Je gegevens zijn gecontroleerd. <a className="text-link" href={mailtoUrl}>Open je e-mailprogramma om het bericht te versturen</a></>}
        </p>
      </form>
    </section>
  )
}
