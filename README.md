# La Frecuencia 107 · v1.3.4
**Tu Brújula para este Atlas del Universo.**

PWA en castellano, sin generación de IA en la nube ni dependencias de compilación. Exploración de ciclos, oráculo, escritura, respiración y creación. La entrada única solicita la frase de la bóveda antes de mostrar los espacios. La custodia privada sincroniza el Atlas entre los dos sitios mediante una bóveda cifrada en el Mac, independiente de GitHub Pages.

## Acceso
- GitHub Pages: https://manu-alvarez.github.io/Frecuencia-107/
- El despliegue usa `main:/docs`, sin ningún proceso de compilación.

## Arranque
```sh
python3 -m http.server 10707 --bind 127.0.0.1 --directory docs
```
Abre http://127.0.0.1:10707. En iPhone, utiliza Safari en HTTPS y Compartir → Añadir a pantalla de inicio.

## Espacios
- Umbral: portal animado, Kin diario, 13 lunas, Psi Crono y mirador celeste.
- Brújula: sentir, comprender, crear.
- Atlas: notas, etiquetas, favoritos, búsqueda, constelaciones y archivos adjuntos al abrir la bóveda.
- Frecuencia: respiración a ritmo cómodo, tres grabaciones ambientales reales CC0, audio del dispositivo, mandala, escritura y voz española local si está instalada.
- Ciclos: módulo armónico de 13 columnas × 20 filas; 52 PAG, columna mística, tonos con puntos y barras; oráculo, castillos, ondas, Psi Crono, arquetipos y relaciones de calendario. Dreamspell es una tradición esotérica moderna, no la cuenta ceremonial maya viva.
- Custodia: AES-GCM/PBKDF2, activación única, control de revisiones, resolución explícita de conflictos y copia cifrada en navegador y dispositivo.

## Bóveda
El propietario configura su propio origen HTTPS una sola vez (por ejemplo, un servidor privado en su red). La primera configuración de un servidor propio empieza sin activar; el código único está en el Mac, en su carpeta de aplicación. La contraseña se elige e introduce en el navegador; nunca se guarda en Git, código o servidor. Las credenciales y los datos descifrados permanecen en RAM mientras está abierta; el servidor recibe solo sobres cifrados. IndexedDB guarda la última revisión cifrada, si hay espacio. Un servidor compatible puede replicar las revisiones cifradas a una carpeta de respaldo. El navegador permite recuperar/descargar la copia, abrir los textos en solo lectura sin conexión o exportar datos voluntariamente. Con el Mac apagado no se sincronizan cambios. Si hay una edición simultánea, el sistema no sobreescribe otra revisión: permite recuperar y combinar. Las copias anteriores del navegador no se borran automáticamente; se pueden incorporar al activar la bóveda.

## Multimedia
Imágenes de Webb NASA/ESA/CSA/STScI con sus créditos y fuentes; esquema original de Orión. Grabaciones reales de campo CC0 de SamsterBirdies y Cinetony. Véase `ASSETS-CREDITS.json`. Animación suave de portada, iconos, tarjetas y resonancias; modo de movimiento reducido. Hasta 12 MiB por adjunto y 30 MiB de archivos en Atlas para el tamaño del formato cifrado actual.

## Pruebas
```sh
node --test tests/*.test.mjs
```
Verifica calendarios, posiciones Tzolk’in, tonos, AES-GCM, archivos, API multipart, CAS, integridad, caché y fusión. No ejecuta llamadas a la bóveda real.

### Plasmas, heptadas y audio de cuarzo
En Ciclos se incluye un mapa de los siete plasmas y chakras en la interpretación de la Ley del Tiempo, 52 senderos de heptada y siete mudras históricos documentados como biblioteca independiente. En Frecuencia hay nueve cuencos originales con tonos fundamentales exactos; pueden descargarse a la caché con el botón voluntario, sin reproducir música ajena ni hacer promesas médicas.

### Música de fondo personal
El botón ♫ permite escuchar pistas privadas obtenidas por la API autenticada del Mac una vez abierta la bóveda, o un archivo elegido desde el propio dispositivo. La interfaz mantiene la reproducción durante la navegación, ofrece volumen independiente e intenta iniciar la pista personal al abrir la bóveda. Si el navegador bloquea la reproducción automática, espera el siguiente gesto del usuario. Al cerrar la bóveda se retiran las pistas privadas de memoria y no se guardan en la caché web. El código y la edición pública no incluyen música del propietario.
