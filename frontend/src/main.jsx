import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { Provider } from 'react-redux'
import { store } from './redux/store.js'

let dark = true
try { dark = localStorage.getItem('theme') !== 'light' } catch { /* Storage disabled */ }
document.documentElement.classList.toggle('dark', dark)

createRoot(document.getElementById('root')).render(
  <Provider store={store}>
    <App />
  </Provider>
)
