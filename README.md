<div align="center">

<img src="assets/icon.png" width="128" alt="Ícono de Long Distance Love: dos pines de ubicación unidos por un camino y un corazón" />

# Long Distance Love

**Una app para parejas: vean dónde está la otra persona, sepan a cuántos km están<br>y reciban un aviso cuando llega a casa, a la universidad o al trabajo.**

![Expo SDK 58](https://img.shields.io/badge/Expo-SDK%2058-6E5FE0?logo=expo&logoColor=white)
![Android](https://img.shields.io/badge/Android-listo-2E9E6A?logo=android&logoColor=white)
![Firebase](https://img.shields.io/badge/Firebase-plan%20gratis-F4BE45?logo=firebase&logoColor=black)
![Licencia MIT](https://img.shields.io/badge/licencia-MIT-7E7896)

</div>

<table align="center">
  <tr>
    <td align="center"><img src="docs/mapa.png" width="200" alt="Mapa con la notificación de llegada y la distancia entre los dos" /><br /><sub>Mapa y avisos</sub></td>
    <td align="center"><img src="docs/lugares.png" width="200" alt="Lista de lugares propios y de la pareja" /><br /><sub>Lugares de cada uno</sub></td>
    <td align="center"><img src="docs/editar-lugar.png" width="200" alt="Editor de un lugar con mapa, nombre, ícono y tamaño de la zona" /><br /><sub>Crear un lugar</sub></td>
    <td align="center"><img src="docs/historial.png" width="200" alt="Historial de llegadas y salidas agrupado por día" /><br /><sub>Historial</sub></td>
  </tr>
</table>

> [!TIP]
> **¿Quieres verla sin instalar nada?** Descarga el repo y abre [`demo/demo.html`](demo/demo.html) en tu navegador.
> Es una maqueta interactiva con datos de ejemplo: puedes tocar las pestañas, crear lugares y simular que tu pareja llega a la universidad.

---

## Qué hace

- **Ubicación en tiempo real** de los dos en un mapa, con batería y hace cuánto se actualizó.
- **Distancia entre ustedes**: "8.540 km entre ustedes", perfecta para relaciones a distancia.
- **Lugares importantes**: cada persona marca los suyos (casa, universidad, trabajo…) con su ícono y el tamaño de la zona.
- **Avisos automáticos** cuando llegas o sales de un lugar, aunque la app esté cerrada.
- **"Llegué bien"**: un botón para avisar a mano.
- **Historial** de llegadas y salidas, agrupado por día.
- **Pausa** cuando quieras: tu pareja ve que pausaste, nunca se hace a escondidas.
- **Aguanta la mala señal**: si se corta internet, la ubicación vuelve a subirse sola apenas regresa, sin tener que reiniciar la app.

### Avisos más exactos que una geovalla normal

La app no depende solo de la geovalla de Android (que a veces avisa minutos tarde). Revisa cada lectura del GPS con su propia lógica ([`src/geo.js`](src/geo.js)):

- Ignora lecturas imprecisas (error mayor a 80 m, típico de la ubicación por antenas).
- Para decir **"llegó"** pide 2 lecturas seguidas dentro de la zona, o 1 sola si es muy precisa.
- Para decir **"salió"** usa un margen extra, así no avisa una y otra vez si te quedas en el borde.
- No repite el mismo aviso del mismo lugar en 10 minutos.
- Al abrir la app no avisa "llegó a casa" si ya estabas en casa.

### Privacidad

- Solo ustedes dos pueden ver sus datos: lo garantizan las [reglas de seguridad de Firestore](firestore.rules), no solo la app.
- Cada persona decide qué lugares avisan; nadie puede crear ni editar los lugares del otro.
- Mientras se comparte la ubicación, Android muestra una notificación fija. Así siempre se sabe que está activo.

> [!IMPORTANT]
> Esta app es para personas que **las dos** quieren compartir su ubicación. Instálenla juntos y con consentimiento.

---

## Haz tu propia versión

Todo es **gratis**: Firebase (plan Spark), Expo (compila el APK en la nube, sin Android Studio) y OpenFreeMap (mapas sin clave). Calcula unos 45 minutos la primera vez.

**Necesitas:** [Node.js](https://nodejs.org) 20 o más nuevo, [Git](https://git-scm.com), una cuenta de Google y dos celulares Android.

### 0. Descarga el proyecto

```bash
git clone https://github.com/sssamieb/longdistance-love-app.git
cd longdistance-love-app
npm install
```

Luego, en [`app.json`](app.json), cambia `android.package` (`com.tunombre.longdistancelove`) por un identificador tuyo, por ejemplo `com.maria.longdistancelove`. Lo vas a necesitar igual en el paso 1.

### 1. Firebase (cuentas y base de datos)

1. Crea un proyecto en la [consola de Firebase](https://console.firebase.google.com). Google Analytics no hace falta.
2. **Authentication** → *Comenzar* → activa **Correo electrónico/contraseña**.
3. **Firestore Database** → *Crear base de datos* → edición **Standard**, modo **producción**.
   En la pestaña **Reglas**, pega el contenido de [`firestore.rules`](firestore.rules) y toca **Publicar**.
4. Engranaje (arriba a la izquierda) → *Configuración del proyecto* → *Tus apps*:
   - **Web (`</>`)**: copia los valores que te muestra en [`src/firebaseConfig.js`](src/firebaseConfig.js).
   - **Android**: usa el mismo `package` que pusiste en `app.json`, descarga **`google-services.json`** y ponlo en la raíz del proyecto.
5. Engranaje → *Configuración del proyecto* → **Cuentas de servicio** → **Generar nueva clave privada**.

> [!CAUTION]
> La clave del paso 5 **es secreta**: guárdala fuera del proyecto y nunca la subas a GitHub.
> `google-services.json` y `firebaseConfig.js` no son secretos (la seguridad la dan las reglas de Firestore), pero son de tu proyecto.

### 2. Expo (compilar y enviar notificaciones)

```bash
npx eas-cli@latest login         # crea tu cuenta gratis en expo.dev si no tienes
npx eas-cli@latest init          # crea el proyecto en Expo y lo vincula
npx eas-cli@latest credentials   # sube la clave secreta del paso 1.5
```

En `credentials` elige: **Android** → **Google Service Account** → **Manage your Google Service Account Key for Push Notifications (FCM V1)** → **Set up…** → **Upload a new service account key** y selecciona el archivo secreto.

### 3. Crea el APK

```bash
npx eas-cli@latest build -p android --profile preview
```

La primera vez te pregunta si generar un *keystore*: responde **Yes**. En 10 a 20 minutos te da un enlace para descargar el APK. Ábrelo en cada celular e instálalo.

### 4. Primer uso

1. Cada uno crea su cuenta y se vinculan con un código de 6 letras.
2. Acepten las notificaciones.
3. **Ajustes → Dar permisos**: ubicación **"Permitir todo el tiempo"** y **"Usar ubicación precisa"**.
4. En los ajustes de Android de la app: **Batería → Sin restricciones**. Si no, algunos celulares (Xiaomi, Samsung, Huawei…) duermen la app y los avisos se atrasan.
5. Cada uno agrega sus lugares y prueban con **Ajustes → Enviar una prueba**.

---

## ¿Cuánta gente aguanta el plan gratis?

Unas **15 a 20 parejas** usándola todos los días. El límite lo pone Firestore (20.000 escrituras y 50.000 lecturas diarias gratis). Una pareja usa más o menos el 5 % del cupo diario. Si necesitas más, el plan Blaze de Firebase cuesta centavos por pareja al mes.

## Problemas comunes

| Problema | Solución |
|---|---|
| Pantalla "Falta configurar Firebase" | Completa `src/firebaseConfig.js` y vuelve a compilar. |
| El build falla por `google-services.json` | Falta el archivo del paso 1.4 en la raíz, o no está guardado en git. |
| "No se pudo enviar" la notificación de prueba | La otra persona debe abrir la app y aceptar notificaciones. Revisa que subiste la clave en el paso 2. |
| Los avisos llegan tarde | Batería → *Sin restricciones* y ubicación "todo el tiempo". |
| Error de permisos al vincular o guardar lugares | Revisa que publicaste las reglas de `firestore.rules`. |
| En Windows, `eas build` falla con `spawn git ENOENT` o rutas `/home/...` | Tienes otro git antes en el PATH (p. ej. de MSYS2). Pon `C:\Program Files\Git\cmd` primero. |

## Cómo está hecha

| Parte | Tecnología |
|---|---|
| App | [Expo](https://expo.dev) SDK 58 + React Native (JavaScript) |
| Ubicación en segundo plano | `expo-location` + `expo-task-manager` ([`src/locationTask.js`](src/locationTask.js)) |
| Cuentas y datos | Firebase Authentication + Cloud Firestore |
| Notificaciones | Servicio push de Expo (FCM por debajo) |
| Mapa | [MapLibre](https://maplibre.org) + [OpenFreeMap](https://openfreemap.org), datos de © OpenStreetMap |

```text
src/
├── locationTask.js      # corre en segundo plano: sube la ubicación, detecta llegadas y avisa
├── firestoreRest.js     # Firestore por HTTP para la tarea de fondo (no se traba sin señal)
├── geo.js               # lógica de "¿está dentro del lugar?"
├── screens/             # Inicio, Vincular, Mapa, Lugares, Historial, Ajustes
├── components/WorldMap.js
├── theme.js             # colores (lavanda = tú, amarillo = tu pareja) e íconos de lugares
└── ui.js                # botones, tarjetas, avatares…
demo/demo.html           # maqueta interactiva para ver la app en el navegador
firestore.rules          # reglas de seguridad
```

Para cambiar los colores, edita [`src/theme.js`](src/theme.js). Para cambiar el ícono, reemplaza los PNG de [`assets/`](assets).

> Solo está probada en **Android**. El código es de Expo, así que en teoría también compila para iPhone, pero instalarla ahí requiere una cuenta de Apple Developer y algunos ajustes de permisos.

## Licencia

[MIT](LICENSE): úsala, modifícala y compártela como quieras, manteniendo el aviso de licencia.

<div align="center"><sub>Hecha para estar cerca aunque estemos lejos.</sub></div>
