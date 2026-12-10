import { mergeConfig } from 'vite'
import configuracionWeb from './web/vite.config.ts'

// La tienda vive en web/: ejecutar `vite` desde la raíz sirve esa app.
export default mergeConfig(configuracionWeb, {
  root: 'web',
})
