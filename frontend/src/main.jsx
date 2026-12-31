import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './styles/global.css'
import './App.css'
import './styles/auth.css'
import './styles/dashboard.css'
import './styles/studio.css'
import './styles/publicGuide.css'
import '@fontsource/anton/latin-400.css'
import './cosmos/cosmos.css'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
