import { createRoot } from 'react-dom/client'
import { LazyMotion, domMax, MotionConfig } from 'motion/react'
import App from './App.jsx'

/* Motion con LazyMotion: las piezas se pintan con el componente
   ligero «m» y las funciones de animación van aparte. domMax trae
   también las de cambio de sitio, que usa la fila que viaja de un
   grupo a otro en la ficha. reducedMotion="user" hace caso al
   «movimiento reducido» del sistema en todas las animaciones. */
createRoot(document.getElementById('root')).render(
  <LazyMotion features={domMax}>
    <MotionConfig reducedMotion="user">
      <App />
    </MotionConfig>
  </LazyMotion>
)
