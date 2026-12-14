import { useState } from 'react'
import { ApiError } from '../api/httpClient'
import { StatusMessage } from './StatusMessage'

const projectFields = [
  { name: 'titel', label: 'Titel', type: 'text', maxLength: 150, required: true },
  { name: 'categorie', label: 'Categorie', type: 'text', maxLength: 100, required: true },
  { name: 'datum', label: 'Datum', type: 'date', required: true },
  { name: 'githubUrl', label: 'GitHub-URL (optioneel)', type: 'url', maxLength: 2048 },
  { name: 'beschrijving', label: 'Beschrijving', type: 'textarea', maxLength: 4000, required: true },
]

const blogFields = [
  { name: 'titel', label: 'Titel', type: 'text', maxLength: 200, required: true },
  { name: 'publicatiedatum', label: 'Publicatiedatum', type: 'date', required: true },
  { name: 'inhoud', label: 'Inhoud', type: 'textarea', required: true },
]

const emptyValues = {
  titel: '',
  categorie: '',
  datum: '',
  githubUrl: '',
  beschrijving: '',
  publicatiedatum: '',
  inhoud: '',
}

function dateInputValue(value) {
  return value ? String(value).slice(0, 10) : ''
}

function valuesFromEntry(entry) {
  return {
    titel: entry.titel ?? '',
    categorie: entry.categorie ?? '',
    datum: dateInputValue(entry.datum),
    githubUrl: entry.gitHubUrl ?? '',
    beschrijving: entry.beschrijving ?? '',
    publicatiedatum: dateInputValue(entry.publicatiedatum),
    inhoud: entry.inhoud ?? '',
  }
}

function validate(values, fields) {
  const errors = {}
  for (const field of fields) {
    const value = values[field.name].trim()
    if (field.required && !value) errors[field.name] = 'Vul dit veld in.'
    else if (field.maxLength && value.length > field.maxLength) {
      errors[field.name] = `Gebruik maximaal ${field.maxLength} tekens.`
    }
  }
  if (values.githubUrl && !/^https?:\/\/.+/i.test(values.githubUrl)) {
    errors.githubUrl = 'Vul een volledige URL in die begint met http:// of https://.'
  }
  return errors
}

function apiValidationErrors(error) {
  const errors = {}
  const apiErrors = error.body?.errors
  if (apiErrors && typeof apiErrors === 'object') {
    for (const [key, messages] of Object.entries(apiErrors)) {
      const field = key.toLowerCase()
      const fieldName = ['titel', 'beschrijving', 'categorie', 'datum', 'githuburl', 'inhoud', 'publicatiedatum']
        .find((name) => name === field)
      const message = Array.isArray(messages) ? messages[0] : messages
      if (fieldName) errors[fieldName === 'githuburl' ? 'githubUrl' : fieldName] = message
    }
  }
  if (Array.isArray(apiErrors)) {
    errors.form = apiErrors.map((code) => ({
      DuplicateUserName: 'Dit e-mailadres is al geregistreerd.',
      PasswordTooShort: 'Het wachtwoord voldoet niet aan de minimale lengte.',
      PasswordRequiresDigit: 'Voeg minstens één cijfer toe.',
      PasswordRequiresUpper: 'Voeg minstens één hoofdletter toe.',
      PasswordRequiresLower: 'Voeg minstens één kleine letter toe.',
      PasswordRequiresNonAlphanumeric: 'Voeg minstens één speciaal teken toe.',
      InvalidEmail: 'Vul een geldig e-mailadres in.',
    }[code] ?? 'De API heeft de invoer afgewezen. Controleer de velden.')).join(' ')
  }
  return errors
}

export function EntryForm({ kind, entry, onSave, onCancel }) {
  const isProject = kind === 'project'
  const fields = isProject ? projectFields : blogFields
  const [values, setValues] = useState(entry ? valuesFromEntry(entry) : emptyValues)
  const [errors, setErrors] = useState({})
  const [notice, setNotice] = useState('')
  const [saving, setSaving] = useState(false)

  function updateField(event) {
    const { name, value } = event.target
    setValues((current) => ({ ...current, [name]: value }))
    setErrors((current) => ({ ...current, [name]: undefined, form: undefined }))
  }

  async function submit(event) {
    event.preventDefault()
    if (saving) return
    const validation = validate(values, fields)
    setErrors(validation)
    setNotice('')
    if (Object.keys(validation).length) {
      document.getElementById(Object.keys(validation)[0])?.focus()
      return
    }

    const payload = isProject
      ? {
          titel: values.titel.trim(),
          beschrijving: values.beschrijving.trim(),
          categorie: values.categorie.trim(),
          gitHubUrl: values.githubUrl.trim() || null,
          datum: `${values.datum}T00:00:00`,
        }
      : {
          titel: values.titel.trim(),
          inhoud: values.inhoud.trim(),
          publicatiedatum: `${values.publicatiedatum}T00:00:00`,
        }

    setSaving(true)
    try {
      await onSave(payload)
    } catch (error) {
      const fieldErrors = error instanceof ApiError ? apiValidationErrors(error) : {}
      setErrors(fieldErrors)
      setNotice(fieldErrors.form || error.message || 'Opslaan is niet gelukt.')
      if (error.status === 404) setNotice('Dit item bestaat niet meer. Ga terug naar de lijst en laad de gegevens opnieuw.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="entry-form" onSubmit={submit} noValidate>
      {notice && <StatusMessage kind="error">{notice}</StatusMessage>}
      {fields.map((field) => {
        const errorId = `${field.name}-error`
        const common = {
          id: field.name,
          name: field.name,
          value: values[field.name],
          onChange: updateField,
          required: field.required,
          maxLength: field.maxLength,
          'aria-invalid': Boolean(errors[field.name]),
          'aria-describedby': errors[field.name] ? errorId : undefined,
        }
        return (
          <div className="form-field" key={field.name}>
            <label htmlFor={field.name}>{field.label}{field.required && <span aria-hidden="true"> *</span>}</label>
            {field.type === 'textarea'
              ? <textarea {...common} rows={8} />
              : <input {...common} type={field.type} />}
            {errors[field.name] && <span className="field-error" id={errorId}>{errors[field.name]}</span>}
            {field.maxLength && <span className="field-hint">Maximaal {field.maxLength} tekens.</span>}
          </div>
        )
      })}
      <div className="form-actions">
        <button className="button button-primary" type="submit" disabled={saving}>
          {saving ? 'Bezig met opslaan…' : entry ? 'Wijzigingen opslaan' : 'Item toevoegen'}
        </button>
        <button className="button button-secondary" type="button" onClick={onCancel} disabled={saving}>Annuleren</button>
      </div>
    </form>
  )
}
