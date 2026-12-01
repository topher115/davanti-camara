# davanti-camara — reconocer diseños con la cámara

App web instalable (PWA, Android e iPhone) del usuario de Davanti (Comercial Clásica Dos; no
programa, todo en español simple). Pedido 01-12-2026: "sacas una foto y te dice Pamplona o
Clásica gris"; después se le irán agregando cosas. Independiente de Davanti y de la laptop.

- Publicada en GitHub Pages: https://topher115.github.io/davanti-camara/ (repo público: solo
  código; nada de nombres de productos, clientes ni precios).
- Reconocimiento: TF.js 4.22.0 + @tensorflow-models/mobilenet 2.1.1 (v2, alpha 1.0, desde
  jsdelivr) → `infer(canvas, true)` = huella de 1280 números (verificado en el navegador de la
  laptop 01-12-2026, backend webgl, ~8 s la primera carga). Normalizada, guardada como int8 en
  base64 (~1,7 KB). Reconocer = coseno contra las huellas guardadas, promedio de las 3 mejores
  por diseño; bajo 0,55 dice "no estoy seguro". Las fotos NO se guardan.
- Datos: hoja de Google de davanti.clasica@gmail.com con Apps Script (`google/Codigo.gs`,
  aplicación web "Cualquier usuario", POST text/plain {accion: lista|agregar|borrar, clave}).
  Pestaña "Huellas": Diseño | Huella | Fecha | Id. La clave del equipo la puso el usuario en la
  línea 4 del script (no está en el repo). URL /exec + clave se guardan en localStorage; el
  "link para el equipo" las lleva en el #hash (se borra al abrir).
- Pruebas: Playwright con hoja falsa (route) y huella falsa (`window.HUELLA_PRUEBA`), porque la
  sesión de Claude no llega a jsdelivr ni a los pesos del modelo.
