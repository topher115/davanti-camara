# Davanti Cámara

App web instalable (Android y iPhone) que reconoce el **diseño** de un producto con la cámara:
sacas una foto y te dice "Pamplona", "Clásica gris", etc.

- **📸 Enseñar:** escribes el nombre del diseño y le sacas 30 a 50 fotos variadas.
- **🔍 Reconocer:** sacas una foto y muestra los 3 diseños más parecidos.
- **📋 Diseños:** los diseños que conoce, cuántas fotos tiene cada uno y el link para el equipo.

## Cómo funciona

Un modelo de imágenes ya entrenado (MobileNet, corre en el celular) saca de cada foto una
"huella" de 1.280 números. **Las fotos no se guardan**: solo su huella (~1,7 KB), en una hoja de
Google de la cuenta de Davanti, compartida por todo el equipo. Reconocer = comparar la huella de
la foto nueva con las guardadas.

Este proyecto tiene solo el programa: los nombres de los diseños y las huellas viven en la hoja
de Google, protegidos con la clave del equipo.

## Puesta en marcha (una vez)

1. **Hoja de Google** (con la cuenta de Davanti, en una ventana privada): crear una hoja de
   cálculo nueva → *Extensiones → Apps Script* → borrar lo que hay y pegar `google/Codigo.gs` →
   cambiar `CAMBIA-ESTA-CLAVE` por la clave del equipo → guardar (Ctrl+S) →
   *Implementar → Nueva implementación → Aplicación web*, ejecutar como **Yo**, acceso
   **Cualquier usuario** → autorizar → copiar la **URL** (termina en `/exec`).
2. **Abrir la app** (link de GitHub Pages) → pegar la URL y la clave → Guardar.
3. **Instalar en el celular:** Android (Chrome) ⋮ → *Instalar app*; iPhone (Safari) Compartir →
   *Agregar a pantalla de inicio*.
4. **Equipo:** 📋 Diseños → *Copiar link para el equipo* → mandarlo por WhatsApp.

## Pruebas

La lógica se probó con Playwright (hoja de Google falsa y una huella falsa por colores, porque el
modelo real no se puede descargar en la sesión de desarrollo).
