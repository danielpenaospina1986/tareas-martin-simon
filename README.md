# Tareas y créditos

Calendario de tareas para Martín y Simón. Daniel, Natalia y Chad ponen las tareas; los niños las marcan y ganan créditos. Una tarea puede ser de un solo día, repetirse cada semana o repetirse solo entre dos fechas (unas vacaciones, por ejemplo). Un crédito son 15 minutos y llega apenas marcan la tarea. Los usan en lo que escojan: Xbox, celular o tablet, VR, o jugar en la calle con los amigos. YouTube cuesta el doble: 2 créditos por cada 15 minutos (se cambia en `ACTIVIDADES`, en `app.js`). Si un niño hizo la tarea y se le olvidó marcarla, un adulto toca el círculo y la aprueba. Si una tarea se vence, un adulto puede recordarla o marcar "No la hizo" y quitar créditos; el saldo puede quedar en deuda. Para usarlos los piden y un adulto aprueba o no.

Está en inglés y español. Cada persona arranca en su idioma y lo puede cambiar arriba. Los nombres de las tareas salen como los escriba el adulto.

La página lleva la cuenta. No bloquea ni desbloquea los aparatos.

Mientras `firebase-config.js` esté vacío, corre en modo prueba, con datos de ejemplo guardados en ese navegador.

## Encenderla

1. **GitHub Pages.** En el repositorio: Settings, Pages, rama `main`, carpeta `/ (root)`. Queda en `https://danielpenaospina1986.github.io/NOMBRE-DEL-REPO/`.
2. **Proyecto de Firebase.** En https://console.firebase.google.com crea un proyecto nuevo, sin Analytics. No uses el de Cerdísimo.
3. **Base de datos.** Firestore Database, crear en modo producción. En Reglas, pega `firestore.rules` y publica.
4. **Entrada.** En Authentication, Método de acceso, activa **Anónimo**. Nadie usa correo: cada quien entra con su clave.
5. **Tu clave.** En Firestore, crea la colección `codigos` con un documento cuyo ID sea tu clave, en minúsculas y sin espacios ni guiones, algo difícil de adivinar. Campos de texto: `rol` = `adulto`, `quien` = `Daniel`, `idioma` = `es`.
6. **Conectar.** En Configuración del proyecto, Tus apps, Web, copia `firebaseConfig` en `firebase-config.js`. Estos valores no son secretos: la seguridad está en las reglas.
7. Entra con tu clave y toca **Crear a la familia**. En **Familia** salen las claves de Martín, Simón, Natalia y Chad.

## En cada teléfono

Martín abre la dirección terminada en `/martin/` y Simón la terminada en `/simon/`, para que el icono sea su carita. Los adultos también tienen la suya: `/daniel/`, `/natalia/`, `/chad/` y `/esteban/`. Un adulto sin dibujo usa la dirección principal. La dirección solo cambia el icono; quién entra lo decide la clave.

Primero se agrega a la pantalla de inicio (iPhone: Safari, Compartir, Agregar a inicio; Android: Chrome, menú, Agregar a pantalla principal). **Después** se abre desde el icono y se escribe la clave, una sola vez. En iPhone el orden importa: el icono no hereda la entrada hecha en Safari.

## La pantalla del iPad

`/ipad/` muestra las tareas de hoy de Simón y Martín en dos columnas, para dejarla en el corredor. La primera vez pide las claves de los dos niños, una en cada lado. Tiene los mismos permisos que ellos: marcar tareas, nada de administrar. Cada medianoche se actualiza sola.

## Alexa

Los adultos pueden hacer que el Echo de cada cuarto diga un recordatorio. Usa Voice Monkey, con la cuenta de Amazon donde están los Echo: un parlante por niño (`Martin Room`, `Simon Room`) y una rutina de Alexa para cada uno. La clave (token) se pega en Familia, se guarda en Firestore donde solo la leen los adultos y nunca va en este repositorio. El botón solo aparece para el niño cuyo parlante ya se probó.
