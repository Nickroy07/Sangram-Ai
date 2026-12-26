import React from 'react'
import { isLocalDemo } from '../services/apiClient'
import { LOCAL_DEMO_CODE } from '../services/localDemoApi'

export function LocalDemoNotice({ verificationCode = false, children }) {
  if (!isLocalDemo) return null
  return (
    <aside className="local-demo-notice" role="status">
      <strong>Local demo</strong>
      <span>{children || 'Fictional account data stays in this browser. No backend, email service, or AI provider is contacted.'}</span>
      {verificationCode && <span className="local-demo-code">Verification code: <code>{LOCAL_DEMO_CODE}</code></span>}
    </aside>
  )
}
