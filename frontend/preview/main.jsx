import React from 'react'
import { createRoot } from 'react-dom/client'
import { ArenaStudio } from '../src/components/ArenaStudio'
import '../src/styles/studio.css'
import './preview.css'

createRoot(document.getElementById('example')).render(<ArenaStudio />)
