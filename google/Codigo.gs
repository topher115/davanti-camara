// Davanti Cámara: guarda las "huellas" de las fotos de cada diseño en esta hoja de Google.
// Pegar completo en: Hoja de cálculo → Extensiones → Apps Script.
// IMPORTANTE: cambia la clave de abajo por una tuya (la misma que vas a usar en la app).
const CLAVE = 'CAMBIA-ESTA-CLAVE';

function hoja_() {
  const libro = SpreadsheetApp.getActiveSpreadsheet();
  let h = libro.getSheetByName('Huellas');
  if (!h) {
    h = libro.insertSheet('Huellas');
    h.appendRow(['Diseño', 'Huella', 'Fecha', 'Id']);
  }
  return h;
}

function doGet() {
  return responder_({ok: true, davanti: 'camara'});
}

function doPost(e) {
  let d = {};
  try { d = JSON.parse(e.postData.contents); } catch (x) {}
  if (d.clave !== CLAVE) return responder_({ok: false, error: 'clave'});
  const h = hoja_();
  if (d.accion === 'lista') {
    const filas = h.getDataRange().getValues().slice(1).filter(f => f[0] && f[1]);
    return responder_({ok: true, huellas: filas.map(f => ({d: String(f[0]), h: String(f[1])}))});
  }
  const candado = LockService.getScriptLock();
  candado.waitLock(20000);
  try {
    if (d.accion === 'agregar') {
      const diseno = String(d.diseno || '').trim();
      const huellas = (d.huellas || []).filter(x => typeof x === 'string' && x.length < 40000);
      if (!diseno || !huellas.length) return responder_({ok: false, error: 'vacío'});
      const ahora = new Date();
      const filas = huellas.map(x => [diseno, x, ahora, Utilities.getUuid()]);
      h.getRange(h.getLastRow() + 1, 1, filas.length, 4).setValues(filas);
      return responder_({ok: true, agregadas: filas.length});
    }
    if (d.accion === 'borrar') {
      const valores = h.getDataRange().getValues();
      let borradas = 0;
      for (let i = valores.length - 1; i >= 1; i--) {
        if (String(valores[i][0]) === d.diseno) { h.deleteRow(i + 1); borradas++; }
      }
      return responder_({ok: true, borradas: borradas});
    }
    return responder_({ok: false, error: 'acción desconocida'});
  } finally {
    candado.releaseLock();
  }
}

function responder_(datos) {
  return ContentService.createTextOutput(JSON.stringify(datos))
    .setMimeType(ContentService.MimeType.JSON);
}
