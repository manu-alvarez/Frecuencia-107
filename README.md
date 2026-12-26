# La Frecuencia 107 · v1.1.1
**Tu Brújula para este Atlas del Universo.**

Un refugio para el uso personal de cada visitante y una PWA estática en castellano. Brújula de reflexión, Atlas de memorias que crece con tus entradas, paisaje sonoro, mandalas y creación, mapa interactivo del sincronario y custodia de tus datos. La constelación del origen muestra el oráculo de cinco posiciones, onda de 13 días, castillo de 52 Kin, arquetipo, Psi Crono, retornos y números espejo; hilos y ecos recuperan tus propias notas de forma local sin inventar conexiones. No necesita APIs, IA en la nube, dependencias de compilación ni cuentas de terceros.

## Acceso
- GitHub Pages: https://manu-alvarez.github.io/Frecuencia-107/
- El despliegue usa `main:/docs`, sin ningún proceso de compilación.

## Arranque
```sh
python3 -m http.server 10707 --bind 127.0.0.1 --directory docs
```
Abre http://127.0.0.1:10707. Para instalar desde iPhone o Mac, usa un origen HTTPS compatible (localhost para desarrollo). En iPhone, abre el sitio directamente en Safari y usa Compartir → Añadir a pantalla de inicio. No expongas el servidor de desarrollo a Internet.

## Espacios
- Umbral: portal, Kin del día y pregunta contextual.
- Brújula: sentir, comprender, crear y guardar un gesto posible.
- Atlas: notas, etiquetas, favoritos, búsqueda, constelaciones y archivos adjuntos.
- Frecuencia: respiración a ritmo cómodo, tres paisajes sonoros originales en MP3 y reproductor nativo, audio del dispositivo, mandala exportable/guardable, escritura, voz local (si instalada), símbolos de reflexión.
- Ciclos: fecha natal opcional, 260 combinaciones, oráculo diná­mico, ondas/castillos, Psi Crono, 20 arquetipos, relaciones aritméticas y recuerdos conectados por fecha o palabra.
- Custodia: ancla, movimiento reducido, copias completas JSON y AES-GCM/PBKDF2 con adjuntos, importación de antiguas copias v1 y nuevas v2.

## Datos y multimedia
El Atlas y fecha de perfil se guardan en localStorage; los archivos en IndexedDB, no se cargan a Internet. Cada navegador y origen son independientes por diseño. Las copias cifradas permiten transferir los recuerdos y archivos a otro dispositivo. La app no cifra automáticamente el almacenamiento de navegador; la copia cifrada requiere contraseña de al menos ocho caracteres. Mantén una copia fuera del navegador; no se puede recuperar una clave perdida. Se admiten fotos, audio, vídeo corto y documentos, hasta 12 MiB por archivo y 30 MiB de archivos en el Atlas para que el backup completo pueda procesarse con fiabilidad en móviles. La reproducción local depende del soporte de formato y volumen del dispositivo. No se envían textos a una IA ni se seleccionan voces de red. Los tres MP3 son síntesis original de ruido natural, no música ni grabaciones protegidas.

## Desarrollo
- `docs/core.mjs`: fechas, entradas, validación y copias.
- `docs/galaxy-core.mjs`, `psi-data.mjs`, `galaxy.mjs`: cálculos, tablas y experiencia de ciclos.
- `docs/media.mjs`: almacenamiento y copias de adjuntos.
- `docs/sw.js`: PWA offline con recursos versionados y soporte de rangos de audio.
- Fuentes y método accesibles desde Ciclos → Fuentes.
- `tests/*.test.mjs`: `node --test tests/*.test.mjs` (Node moderno y Web Crypto).

El sistema moderno Dreamspell se diferencia de los calendarios mayas de comunidades vivas. Los textos son preguntas originales y propuestas simbólicas, no predicciones, afirmaciones físicas, diagnósticos ni sustitutos de ayuda humana. La ilustración central y la del Avatar son originales. La guía está en tu interior.

Esta edición pública no incorpora fechas natales personales ni diarios. Todos pueden introducir su propia fecha en el navegador. Los datos no se comparten entre orígenes (la edición alojada separadamente no sincroniza automáticamente). El almacenamiento de navegador es por origen, no una caja fuerte.
