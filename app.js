// Davanti Cámara — reconoce el diseño de un producto con la cámara.
// Cómo funciona: un modelo de imágenes ya entrenado (MobileNet) saca de cada foto una "huella"
// (1.280 números). Al enseñar, se guardan las huellas de cada diseño en una hoja de Google (no
// se guardan las fotos). Al reconocer, se compara la huella de la foto nueva con las guardadas.
"use strict";

const $ = (id) => document.getElementById(id);
const CLAVES = { url: "dc_url", clave: "dc_clave", cache: "dc_cache" };
const LADO = 224;            // las fotos se achican a 224×224 antes de sacar la huella
const VECINOS = 3;           // por diseño, se promedian sus 3 fotos más parecidas
const MINIMO = 0.55;         // bajo este parecido, la app dice que no está segura
const POR_ENVIO = 20;        // huellas por envío a Google

let modelo = null;
let conocidas = [];          // [{d: diseño, v: Float32Array}]
let tanda = [];              // fotos sacadas en Enseñar que aún no se guardan
let flujo = null;            // la cámara encendida

// ---------- Configuración ----------
function leer(k) { try { return localStorage.getItem(k) || ""; } catch (e) { return ""; } }
function escribir(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
function configurada() { return leer(CLAVES.url) && leer(CLAVES.clave); }

function configDesdeLink() {
  if (!location.hash) return;
  const p = new URLSearchParams(location.hash.slice(1));
  if (p.get("u") && p.get("c")) {
    escribir(CLAVES.url, p.get("u"));
    escribir(CLAVES.clave, p.get("c"));
    history.replaceState(null, "", location.pathname);   // que la clave no quede a la vista
    avisar("✅ App configurada para el equipo.", "bien");
  }
}

function linkEquipo() {
  const p = new URLSearchParams({ u: leer(CLAVES.url), c: leer(CLAVES.clave) });
  return location.origin + location.pathname + "#" + p.toString();
}

// ---------- Avisos ----------
function avisar(texto, tipo) {
  const e = $("estado");
  e.textContent = texto;
  e.className = "aviso" + (tipo ? " " + tipo : "");
  if (tipo === "bien") setTimeout(() => e.classList.add("oculto"), 4000);
}
function callar() { $("estado").classList.add("oculto"); }

// ---------- Google (hoja con las huellas) ----------
async function api(accion, extra) {
  const cuerpo = JSON.stringify(Object.assign({ accion, clave: leer(CLAVES.clave) }, extra || {}));
  let r;
  try {
    r = await fetch(leer(CLAVES.url), { method: "POST", body: cuerpo });  // text/plain: sin CORS extra
  } catch (e) {
    throw new Error("No hay conexión con Google. Revisa el internet del celular.");
  }
  let datos;
  try { datos = await r.json(); } catch (e) {
    throw new Error("Google no contestó bien. Revisa la dirección en Configuración.");
  }
  if (!datos.ok) {
    throw new Error(datos.error === "clave" ? "La clave del equipo no es correcta."
                                            : "Google dijo: " + (datos.error || "error"));
  }
  return datos;
}

async function cargarConocidas() {
  const cache = leer(CLAVES.cache);
  if (cache && !conocidas.length) {
    try { conocidas = JSON.parse(cache).map(x => ({ d: x.d, v: desempacar(x.h) })); } catch (e) {}
  }
  const datos = await api("lista");
  escribir(CLAVES.cache, JSON.stringify(datos.huellas));
  conocidas = datos.huellas.map(x => ({ d: x.d, v: desempacar(x.h) }));
  dibujarListaDisenos();
}

// ---------- Huellas ----------
async function cargarModelo() {
  if (modelo) return modelo;
  if (window.HUELLA_PRUEBA) { modelo = { prueba: true }; return modelo; }   // solo en pruebas
  avisar("Cargando el reconocedor de imágenes… (la primera vez demora un poco)");
  await tf.ready();
  modelo = await mobilenet.load({ version: 2, alpha: 1.0 });
  callar();
  return modelo;
}

function cuadrado(fuente) {
  const ancho = fuente.videoWidth || fuente.naturalWidth || fuente.width;
  const alto = fuente.videoHeight || fuente.naturalHeight || fuente.height;
  const lado = Math.min(ancho, alto);
  const c = document.createElement("canvas");
  c.width = c.height = LADO;
  c.getContext("2d").drawImage(fuente, (ancho - lado) / 2, (alto - lado) / 2, lado, lado, 0, 0, LADO, LADO);
  return c;
}

async function huella(lienzo) {
  const m = await cargarModelo();
  let v;
  if (m.prueba) {
    v = Float32Array.from(window.HUELLA_PRUEBA(lienzo));
  } else {
    const t = tf.tidy(() => m.infer(lienzo, true));
    v = Float32Array.from(await t.data());
    t.dispose();
  }
  return normalizar(v);
}

function normalizar(v) {
  let s = 0;
  for (const x of v) s += x * x;
  s = Math.sqrt(s) || 1;
  return v.map(x => x / s);
}

// Para guardar poco: cada número se guarda como un byte (−127…127) en texto base64.
function empacar(v) {
  let max = 0;
  for (const x of v) max = Math.max(max, Math.abs(x));
  const b = new Int8Array(v.length);
  for (let i = 0; i < v.length; i++) b[i] = Math.round(v[i] / (max || 1) * 127);
  let s = "";
  for (const x of new Uint8Array(b.buffer)) s += String.fromCharCode(x);
  return btoa(s);
}

function desempacar(texto) {
  const s = atob(texto);
  const b = new Int8Array(s.length);
  for (let i = 0; i < s.length; i++) b[i] = (s.charCodeAt(i) << 24) >> 24;
  return normalizar(Float32Array.from(b));
}

function parecido(a, b) {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}

function ranking(v) {
  const porDiseno = {};
  for (const c of conocidas) {
    (porDiseno[c.d] = porDiseno[c.d] || []).push(parecido(v, c.v));
  }
  return Object.entries(porDiseno).map(([d, lista]) => {
    lista.sort((x, y) => y - x);
    const top = lista.slice(0, VECINOS);
    return { d, p: top.reduce((s, x) => s + x, 0) / top.length };
  }).sort((x, y) => y.p - x.p);
}

// ---------- Cámara ----------
async function encender(video) {
  apagar();
  try {
    flujo = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } }, audio: false });
    video.srcObject = flujo;
    await video.play().catch(() => {});
    return true;
  } catch (e) {
    avisar("No pude abrir la cámara. Dale permiso a la cámara, o usa el botón de la galería.", "error");
    return false;
  }
}
function apagar() {
  if (flujo) { flujo.getTracks().forEach(t => t.stop()); flujo = null; }
}

function imagenDeArchivo(archivo) {
  return new Promise((ok, mal) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = () => mal(new Error("No pude abrir esa imagen."));
    img.src = URL.createObjectURL(archivo);
  });
}

// ---------- Pestañas ----------
let pestana = "reconocer";
function mostrar(nombre) {
  pestana = nombre;
  document.querySelectorAll("nav button").forEach(b =>
    b.classList.toggle("activo", b.dataset.pestana === nombre));
  for (const p of ["config", "reconocer", "ensenar", "disenos"]) {
    $("p-" + p).classList.toggle("oculto", p !== nombre);
  }
  apagar();
  if (nombre === "reconocer") { reiniciarReconocer(); encender($("r-video")); }
  if (nombre === "ensenar") { encender($("e-video")); }
  if (nombre === "disenos") { dibujarListaDisenos(); }
  if (nombre === "config") {
    $("cfg-url").value = leer(CLAVES.url);
    $("cfg-clave").value = leer(CLAVES.clave);
  }
}

// ---------- Reconocer ----------
function reiniciarReconocer() {
  $("r-video").classList.remove("oculto");
  $("r-foto").classList.add("oculto");
  $("r-disparar").classList.remove("oculto");
  $("r-resultados").classList.add("oculto");
  $("r-otra").classList.add("oculto");
}

async function reconocer(fuente) {
  const lienzo = cuadrado(fuente);
  $("r-foto").src = lienzo.toDataURL("image/jpeg", 0.8);
  $("r-foto").classList.remove("oculto");
  $("r-video").classList.add("oculto");
  $("r-disparar").classList.add("oculto");
  apagar();
  const caja = $("r-resultados");
  caja.classList.remove("oculto");
  $("r-otra").classList.remove("oculto");
  if (!conocidas.length) {
    caja.innerHTML = "";
    caja.append(texto("p", "Todavía no conozco ningún diseño. Enséñame en la pestaña 📸 Enseñar."));
    return;
  }
  caja.textContent = "Pensando…";
  try {
    const lista = ranking(await huella(lienzo)).slice(0, 3);
    caja.innerHTML = "";
    if (lista[0].p < MINIMO) {
      caja.append(texto("p", "🤔 No estoy seguro. Puede que sea un diseño que no me han enseñado, "
        + "o prueba con otra foto más de cerca y con buena luz."));
    }
    lista.forEach((r, i) => {
      const fila = document.createElement("div");
      fila.className = "resultado" + (i === 0 && r.p >= MINIMO ? " primero" : "");
      const izq = document.createElement("div");
      izq.style.flex = "1";
      izq.append(texto("div", r.d, "nombre"));
      const barra = document.createElement("div");
      barra.className = "barra";
      const relleno = document.createElement("div");
      relleno.style.width = Math.max(0, Math.round(r.p * 100)) + "%";
      barra.append(relleno);
      izq.append(barra);
      fila.append(izq, texto("span", Math.max(0, Math.round(r.p * 100)) + "%", "pct"));
      caja.append(fila);
    });
  } catch (e) {
    caja.textContent = "";
    avisar(e.message, "error");
  }
}

// ---------- Enseñar ----------
async function agregarATanda(fuente) {
  const nombre = $("e-diseno").value.trim();
  if (!nombre) { avisar("Primero escribe qué diseño es.", "error"); $("e-diseno").focus(); return; }
  const lienzo = cuadrado(fuente);
  try {
    tanda.push({ h: empacar(await huella(lienzo)), mini: lienzo.toDataURL("image/jpeg", 0.5) });
  } catch (e) { avisar(e.message, "error"); return; }
  dibujarTanda();
}

function dibujarTanda() {
  $("e-contador").textContent = tanda.length + (tanda.length === 1 ? " foto" : " fotos");
  const m = $("e-miniaturas");
  m.innerHTML = "";
  tanda.slice(-40).forEach(x => { const i = new Image(); i.src = x.mini; m.append(i); });
  $("e-guardar").disabled = !tanda.length;
  $("e-borrar-tanda").disabled = !tanda.length;
  $("e-guardar").textContent = tanda.length
    ? `💾 Guardar ${tanda.length} fotos de "${$("e-diseno").value.trim()}"` : "💾 Guardar fotos";
}

async function guardarTanda() {
  const diseno = $("e-diseno").value.trim();
  if (!diseno || !tanda.length) return;
  $("e-guardar").disabled = true;
  try {
    for (let i = 0; i < tanda.length; i += POR_ENVIO) {
      avisar(`Guardando… ${Math.min(i + POR_ENVIO, tanda.length)} de ${tanda.length}`);
      await api("agregar", { diseno, huellas: tanda.slice(i, i + POR_ENVIO).map(x => x.h) });
    }
    const n = tanda.length;
    tanda = [];
    dibujarTanda();
    await cargarConocidas();
    avisar(`✅ Listo: aprendí ${n} fotos de "${diseno}".`, "bien");
  } catch (e) {
    avisar(e.message + " Las fotos siguen aquí; prueba guardar de nuevo.", "error");
    $("e-guardar").disabled = false;
  }
}

// ---------- Diseños ----------
function dibujarListaDisenos() {
  const cuenta = {};
  conocidas.forEach(c => { cuenta[c.d] = (cuenta[c.d] || 0) + 1; });
  const nombres = Object.keys(cuenta).sort((a, b) => a.localeCompare(b, "es"));
  const lista = $("d-lista");
  lista.innerHTML = "";
  const datalist = $("e-lista");
  datalist.innerHTML = "";
  nombres.forEach(n => { const o = document.createElement("option"); o.value = n; datalist.append(o); });
  if (!nombres.length) { lista.textContent = "Todavía ninguno. Enséñale en 📸 Enseñar."; return; }
  nombres.forEach(n => {
    const fila = document.createElement("div");
    fila.className = "fila";
    const izq = document.createElement("div");
    izq.append(texto("div", n));
    izq.append(texto("div", cuenta[n] + " fotos" + (cuenta[n] < 20 ? " · conviene sacarle más" : ""), "chico"));
    const borrar = document.createElement("button");
    borrar.className = "boton suave";
    borrar.style.width = "auto"; borrar.style.marginTop = "0"; borrar.style.padding = "8px 12px";
    borrar.textContent = "🗑️";
    borrar.setAttribute("aria-label", "Olvidar " + n);
    borrar.onclick = async () => {
      if (!confirm(`¿Olvidar el diseño "${n}" y sus ${cuenta[n]} fotos?`)) return;
      try { await api("borrar", { diseno: n }); await cargarConocidas(); avisar(`Olvidé "${n}".`, "bien"); }
      catch (e) { avisar(e.message, "error"); }
    };
    fila.append(izq, borrar);
    lista.append(fila);
  });
}

function texto(etiqueta, contenido, clase) {
  const e = document.createElement(etiqueta);
  e.textContent = contenido;
  if (clase) e.className = clase;
  return e;
}

// ---------- Inicio ----------
function conectar() {
  document.querySelectorAll("nav button").forEach(b => b.onclick = () => {
    if (!configurada()) { mostrar("config"); return; }
    mostrar(b.dataset.pestana);
  });
  $("cfg-guardar").onclick = async () => {
    const url = $("cfg-url").value.trim();
    if (!url.startsWith("https://script.google.com/") || !url.endsWith("/exec")) {
      avisar("Falta la dirección de Google: pega la que empieza con https://script.google.com/ "
             + "y termina en /exec.", "error");
      $("cfg-url").focus();
      return;
    }
    if (!$("cfg-clave").value.trim()) { avisar("Falta la clave del equipo.", "error"); return; }
    escribir(CLAVES.url, url);
    escribir(CLAVES.clave, $("cfg-clave").value.trim());
    try { await cargarConocidas(); avisar("✅ Conectada con Google.", "bien"); mostrar("reconocer"); }
    catch (e) { avisar(e.message, "error"); }
  };
  $("r-disparar").onclick = () => reconocer($("r-video"));
  $("r-otra").onclick = () => { reiniciarReconocer(); encender($("r-video")); };
  $("r-galeria").onclick = () => $("r-archivo").click();
  $("r-archivo").onchange = async (e) => {
    const f = e.target.files[0]; e.target.value = "";
    if (f) { try { await reconocer(await imagenDeArchivo(f)); } catch (x) { avisar(x.message, "error"); } }
  };
  $("e-disparar").onclick = () => agregarATanda($("e-video"));
  $("e-galeria").onclick = () => $("e-archivo").click();
  $("e-archivo").onchange = async (e) => {
    const archivos = [...e.target.files]; e.target.value = "";
    for (const f of archivos) {
      try { await agregarATanda(await imagenDeArchivo(f)); } catch (x) { avisar(x.message, "error"); }
    }
  };
  $("e-diseno").oninput = dibujarTanda;
  $("e-guardar").onclick = guardarTanda;
  $("e-borrar-tanda").onclick = () => { tanda = []; dibujarTanda(); };
  $("d-actualizar").onclick = async () => {
    try { await cargarConocidas(); avisar("✅ Actualizado.", "bien"); } catch (e) { avisar(e.message, "error"); }
  };
  $("d-config").onclick = () => mostrar("config");
  $("d-compartir").onclick = async () => {
    const link = linkEquipo();
    try { await navigator.clipboard.writeText(link); avisar("✅ Link copiado. Pégalo en WhatsApp para tu equipo.", "bien"); }
    catch (e) { prompt("Copia este link:", link); }
  };
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) apagar();
    else if (pestana === "reconocer" && !$("r-video").classList.contains("oculto")) encender($("r-video"));
    else if (pestana === "ensenar") encender($("e-video"));
  });
}

async function iniciar() {
  conectar();
  configDesdeLink();
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
  if (!configurada()) { mostrar("config"); return; }
  mostrar("reconocer");
  cargarModelo().catch(() => avisar("No pude cargar el reconocedor. Revisa el internet.", "error"));
  try { await cargarConocidas(); } catch (e) { avisar(e.message, "error"); }
}

iniciar();
