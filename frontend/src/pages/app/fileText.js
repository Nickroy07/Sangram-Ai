const maxBytes = 2 * 1024 * 1024
const charLimit = 80000
export const accepted = '.txt,.md,.csv,.json,.pdf'

export function inputBytes(question, context) {
  return new TextEncoder().encode(question.trim() + context).length
}

export function appendText(original, excerpt) {
  return original + (original && !original.endsWith('\n') ? '\n' : '') + excerpt.trim()
}

export function checkDraft(field, current, other, excerpt, groq) {
  if (!excerpt?.trim()) return 'Choose some text to insert.'
  const combined = appendText(current, excerpt)
  const limit = field === 'question' ? 1000 : 4000
  if (Array.from(combined).length > limit) return 'Shorten the excerpt to fit the ' + limit + '-character ' + field + ' limit.'
  const bytes = field === 'question' ? inputBytes(combined, other) : inputBytes(other, combined)
  if (groq && bytes > 1600) return 'Shorten the excerpt by ' + (bytes - 1600) + ' bytes to fit the 1,600-byte battle limit.'
  return ''
}

async function readPdf(data) {
  const [pdf, worker] = await Promise.all([
    import('pdfjs-dist/build/pdf.mjs'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  ])
  pdf.GlobalWorkerOptions.workerSrc = worker.default
  const task = pdf.getDocument({ data, isEvalSupported:false, useWasm:false, disableFontFace:true, enableXfa:false })
  const timer = setTimeout(() => task.destroy().catch(() => {}), 18000)
  try {
    const doc = await task.promise
    if (doc.numPages > 20) throw new Error('too-large')
    let result = ''
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i)
      const content = await page.getTextContent()
      for (const part of content.items) {
        if (typeof part.str !== 'string') continue
        result += part.str + (part.hasEOL ? '\n' : ' ')
        if (result.length > charLimit) throw new Error('too-large')
      }
      result += '\n'
      page.cleanup()
    }
    return result
  } catch (error) {
    if (error.message === 'too-large') throw new Error('Use a PDF with up to 20 pages and 80,000 characters.')
    throw new Error('Cannot read this PDF. Use an unlocked PDF with selectable text or paste the text.')
  } finally {
    clearTimeout(timer)
    await task.destroy().catch(() => {})
  }
}

export async function readAttachment(file) {
  if (!file.size) throw new Error('This file is empty.')
  if (file.size > maxBytes) throw new Error('Choose a file up to 2 MB.')
  const extension = file.name.toLowerCase().match(/\.[a-z0-9]+$/)?.[0]
  if (!accepted.split(',').includes(extension)) throw new Error('Choose a TXT, Markdown, CSV, JSON or PDF file.')
  const bytes = new Uint8Array(await file.arrayBuffer())
  let text
  if (extension === '.pdf') {
    text = await readPdf(bytes)
  } else {
    try {
      text = new TextDecoder('utf-8', { fatal:true }).decode(bytes)
      if (/[\u0000-\u0008\u000b\u000e-\u001f]/.test(text)) throw new Error()
    } catch { throw new Error('Choose a UTF-8 text file. Binary files cannot be imported.') }
  }
  text = text.replace(/\r\n?/g, '\n').trim()
  if (!text) throw new Error('No readable text found. For scanned files, paste the text instead.')
  if (text.length > charLimit) throw new Error('Choose a shorter file with up to 80,000 characters.')
  return text
}
