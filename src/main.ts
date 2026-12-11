import { createApp } from 'vue'
import App from './App.vue'
import { initTheme } from './lib/theme'
import './style.css'
import './responsive.css'
import './public.css'

initTheme()
createApp(App).mount('#app')
