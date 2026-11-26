// La tarea de ubicación en segundo plano debe registrarse ANTES que la app.
import './src/locationTask';
import { registerRootComponent } from 'expo';

import App from './App';

registerRootComponent(App);
