/**
 * main.jsx - Entry point for the Examplify Dashboard
 *
 * This is a single-page React application that mimics the ExamSoft/Examplify
 * "My Exams" dashboard experience. No routing, no backend.
 */

import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './styles.css'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
