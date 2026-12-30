import React from 'react'

export const PrivacyPage = () => <main className="section-container legal-page py-12"><h1 className="page-title">Privacy</h1><p className="page-sub">How Sangram AI handles information when you use the service.</p>
  <section className="mt-6"><h2>Google sign-in</h2><p>When you continue with Google, Google shares your account identifier, name, email address and optional profile picture. We use these details to create and recognise your account. Our app runs on Render and stores account and session records in MongoDB Atlas. Secure cookies keep you signed in. You can sign out from My account.</p></section>
  <section className="mt-6"><h2>Account and service data</h2><p>Account details, preferences, battle prompts, and generated battle records are sent to and stored by the Sangram AI backend to provide the service. Your browser uses an authentication cookie to make signed-in requests.</p></section>
  <section className="mt-6"><h2>Free AI battles</h2><p>With your consent, Sangram AI sends your question, optional context and debate replies to Groq to run two GPT-OSS models. We do not attach your Google account details. We save the debate in your private history in MongoDB Atlas. Do not enter secrets or personal information. Groq retains usage metadata and may temporarily keep content for reliability and abuse monitoring. <a href="https://console.groq.com/docs/your-data">Read Groq’s data policy</a>.</p></section>
  <section className="mt-6"><h2>Payments and email</h2><p>Payment processing is not currently enabled. Email verification and password recovery depend on the backend email configuration.</p></section>
  <section className="mt-6"><h2>Questions</h2><p>Contact the Sangram AI team for questions about your account or data.</p></section>
</main>
