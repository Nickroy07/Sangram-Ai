import React, { useRef, useState } from 'react'
import { accepted, appendText, checkDraft, readAttachment } from './fileText'

export function ImportText({ field, current, other, groq, active, onActive, onInsert }) {
  const [preview, setPreview] = useState(null)
  const [error, setError] = useState('')
  const [reading, setReading] = useState(false)
  const input = useRef(null)
  const box = useRef(null)
  React.useEffect(() => {
    if (preview && box.current && document.activeElement !== box.current) box.current.focus()
  }, [Boolean(preview)])
  const warning = preview ? checkDraft(field, current, other, preview.text, groq) : ''
  const trigger = useRef(null)
  const clear = () => { onActive(null); setPreview(null); setError('') }
  function cancel() {
    clear()
    requestAnimationFrame(() => trigger.current?.focus())
  }
  async function select(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setError('')
    setReading(true)
    onActive(field)
    try {
      setPreview({ name:file.name, text:await readAttachment(file) })
    } catch (err) {
      setError(err.message || 'Unable to read this file.')
      onActive(null)
    } finally { setReading(false) }
  }
  function useSelection() {
    const {selectionStart,selectionEnd} = box.current
    if (selectionStart === selectionEnd) {
      setError('Highlight the part of the text you want to keep first.')
      return
    }
    setPreview({ ...preview, text:preview.text.slice(selectionStart, selectionEnd) })
    setError('')
  }
  return <div className="sg-import">
    <input ref={input} hidden type="file" accept={accepted} aria-label={'File for ' + field} onChange={select}/>
    <button type="button" className="sg-attach" ref={trigger} disabled={Boolean(active)} onClick={() => input.current.click()}
      aria-label={'Upload file to ' + field}>
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
        <path d="m20 11-8.6 8.6a6 6 0 0 1-8.5-8.5l9.6-9.5a4 4 0 0 1 5.7 5.7l-9.7 9.6a2 2 0 0 1-2.8-2.8l8.6-8.6"/>
      </svg>{reading ? 'Reading…' : 'Upload file'}
    </button>
    {preview && <section className="sg-excerpt" aria-label={field + ' file preview'}
      onKeyDown={e => { if (e.key === 'Escape' && !e.nativeEvent.isComposing) { e.preventDefault(); cancel() } }}>
      <strong>{preview.name}</strong>
      <p>Review the text on your device. Edit it or highlight an excerpt before inserting it into your {field}.</p>
      <textarea rows={5} ref={box} spellCheck={false} aria-label={'Review text for ' + field} value={preview.text}
        onChange={e => { setPreview({ ...preview, text:e.target.value }); setError('') }} />
      {warning && <p role="status" className="aw-invalid">{warning}</p>}
      <div className="sg-file-actions">
        <button type="button" onClick={useSelection}>Keep selection</button>
        <button type="button" onClick={cancel}>Cancel</button>
        <button type="button" disabled={!!warning} onClick={() => {
          onInsert(appendText(current, preview.text))
          clear()
        }}>Insert text</button>
      </div>
    </section>}
    {error && <p role="alert" className="aw-invalid">{error}</p>}
  </div>
}
