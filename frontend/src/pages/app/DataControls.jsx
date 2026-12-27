import React, { useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { userApi } from '../../services/api'
import { Button } from '../../components/common/Button'

export function DataControls() {
  const { setUser } = useAuth()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  async function download() {
    setBusy(true)
    setMessage('')
    try {
      const data = await userApi.workspaceExport()
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], {type:'application/json'}))
      const link = document.createElement('a')
      link.href = url
      link.download = 'sangram-workspace.json'
      document.body.append(link)
      link.click()
      link.remove()
      setTimeout(() => URL.revokeObjectURL(url), 60000)
      setMessage('Your browser received the download request. Keep this file private.')
    } catch {
      setMessage('Could not prepare the download. Please sign in again and retry.')
    } finally { setBusy(false) }
  }
  async function remove(event) {
    event.preventDefault()
    const form = event.currentTarget
    if (busy || !window.confirm('Permanently delete your account and saved workspace? This cannot be undone.')) return
    setBusy(true)
    setMessage('')
    try {
      const result = await userApi.removeAccount(form.elements.password.value)
      if (!result?.deleted) throw new Error()
      setUser(null)
      window.location.replace('/auth/login')
    } catch {
      form.reset()
      setMessage('Account deletion was not confirmed. Check your password and account status before retrying.')
      setBusy(false)
    }
  }
  return <section className="clean-card-box mt-6" aria-labelledby="data-controls">
    <h2 className="panel-title" id="data-controls">Your workspace data</h2>
    <p className="panel-desc">Download a private JSON copy of your profile, debates, replies and saved answers.</p>
    <Button type="button" variant="outline" disabled={busy} onClick={download}>Download my data</Button>
    <details className="mt-6">
      <summary>Delete my account</summary>
      <p className="panel-desc">This permanently removes your account, debates and saved copies and ends all sessions. Usage receipts may remain without an account link. You need a password to confirm.</p>
      <form onSubmit={remove}>
        <label className="field-label">Current password
          <input name="password" className="clean-input mt-1" type="password" required maxLength={128} autoComplete="current-password" />
        </label>
        <Button type="submit" variant="outline" disabled={busy}>Permanently delete account</Button>
      </form>
    </details>
    <p role="status">{message}</p>
  </section>
}
