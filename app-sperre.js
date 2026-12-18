// © 2026 Christopher Korting, FahrSync (fahrsync.de). Alle Rechte vorbehalten.
// Kopieren, Veraendern und Weiterverwenden ohne schriftliche Zustimmung untersagt. Siehe LICENSE.
//
// App-Sperre mit PIN (Kartei und Kalender).
//
// Wozu: Geht ein Handy verloren oder liegt es offen im Auto, ist die App
// noch angemeldet - mit allen Schuelerdaten. Mit der Sperre fragt die App
// nach X Minuten ohne Nutzung (und bei jedem Neustart) nach einer PIN.
//
// Was sie ist - und was nicht:
//   - Freiwillig, pro Geraet und pro Konto (localStorage, Schluessel mit UID).
//     Eingeschaltet wird sie in der Kartei unter Einstellungen -> Sicherheit.
//   - Gespeichert wird nur ein Pruefwert der PIN (PBKDF2, 150 000 Runden,
//     zufaelliges Salz), nie die PIN selbst.
//   - "PIN vergessen" meldet ab; danach geht es mit E-Mail und Passwort
//     weiter, und die Sperre fuer dieses Konto ist auf dem Geraet entfernt.
//     Nach 5 falschen Versuchen ebenso.
//   - Sie ersetzt keine Bildschirmsperre des Handys: Wer das Geraet
//     entsperrt in der Hand hat und technisch versiert ist, kommt an den
//     Speicher des Browsers. Gegen den neugierigen Blick reicht sie.
// Reine Funktionen (pinPruefwert, pinGueltig, sperreFaellig) sind in
// tests/sperre.test.mjs getestet.

const SCHLUESSEL = (uid) => 'fs_sperre_' + uid;
export const SPERRE_MINUTEN = [1, 5, 15, 30, 60];
const MAX_FEHLVERSUCHE = 5;

export function pinGueltig(pin) { return /^[0-9]{4,6}$/.test(String(pin || '')); }

export function sperreFaellig(zuletztAktiv, jetzt, minuten) {
  if (!zuletztAktiv) return true;
  return jetzt - zuletztAktiv >= minuten * 60000;
}

function hex(buf) { return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join(''); }

export async function pinPruefwert(pin, salzHex, c = globalThis.crypto) {
  const salz = new Uint8Array(salzHex.match(/.{2}/g).map(h => parseInt(h, 16)));
  const key = await c.subtle.importKey('raw', new TextEncoder().encode(String(pin)), 'PBKDF2', false, ['deriveBits']);
  const bits = await c.subtle.deriveBits({ name: 'PBKDF2', salt: salz, iterations: 150000, hash: 'SHA-256' }, key, 256);
  return hex(bits);
}

export function sperreLesen(uid) {
  try { const d = JSON.parse(localStorage.getItem(SCHLUESSEL(uid)) || 'null'); return d && d.aktiv ? d : null; } catch (e) { return null; }
}
export function sperreEntfernen(uid) { try { localStorage.removeItem(SCHLUESSEL(uid)); } catch (e) {} }

export async function sperreEinrichten(uid, pin, minuten) {
  if (!pinGueltig(pin)) throw new Error('PIN muss aus 4 bis 6 Ziffern bestehen.');
  const salz = hex(crypto.getRandomValues(new Uint8Array(16)));
  const daten = { aktiv: true, minuten: SPERRE_MINUTEN.includes(minuten) ? minuten : 5, salz, wert: await pinPruefwert(pin, salz) };
  localStorage.setItem(SCHLUESSEL(uid), JSON.stringify(daten));
  return daten;
}

// ── Sperrbildschirm ─────────────────────────────────────────────────
let __uid = null, __abmelden = null, __zuletzt = 0, __gesperrt = false, __fehl = 0, __eingerichtet = false;

function aktiv() { __zuletzt = Date.now(); }

function bildschirm() {
  let el = document.getElementById('app-sperre');
  if (el) return el;
  el = document.createElement('div');
  el.id = 'app-sperre';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.setAttribute('aria-label', 'App gesperrt');
  el.style.cssText = 'position:fixed;inset:0;z-index:2147483000;background:var(--bg,#0d1117);color:var(--text,#e6edf3);display:none;align-items:center;justify-content:center;padding:24px;font-family:Manrope,system-ui,sans-serif';
  el.innerHTML = `<div style="width:100%;max-width:320px;text-align:center">
      <img src="./icon-192.png?v=5" alt="" style="width:72px;height:72px;border-radius:50%;margin-bottom:14px">
      <div style="font-weight:800;font-size:1.2rem;margin-bottom:4px">🔒 FahrSync ist gesperrt</div>
      <div style="font-size:0.85rem;opacity:0.7;margin-bottom:18px">Bitte PIN eingeben</div>
      <form id="app-sperre-form" autocomplete="off">
        <input id="app-sperre-pin" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="off" aria-label="PIN"
          style="width:100%;box-sizing:border-box;text-align:center;font-size:1.6rem;letter-spacing:0.5em;padding:12px;border-radius:12px;border:1.5px solid var(--border,#30363d);background:var(--surface,#161b22);color:inherit">
        <div id="app-sperre-fehler" role="alert" style="min-height:22px;font-size:0.82rem;color:var(--danger,#f85149);margin:8px 0"></div>
        <button type="submit" style="width:100%;padding:14px;border:none;border-radius:12px;background:var(--accent,#7fae2e);color:#0d1117;font-weight:800;font-size:1rem;cursor:pointer">Entsperren</button>
      </form>
      <button type="button" id="app-sperre-vergessen" style="margin-top:16px;background:none;border:none;color:inherit;opacity:0.7;text-decoration:underline;cursor:pointer;font:inherit;font-size:0.82rem">PIN vergessen? Abmelden und mit Passwort anmelden</button>
    </div>`;
  document.body.appendChild(el);
  el.querySelector('#app-sperre-form').addEventListener('submit', (e) => { e.preventDefault(); pruefen(); });
  el.querySelector('#app-sperre-vergessen').addEventListener('click', () => abmelden());
  return el;
}

function sperren() {
  if (!__uid || !sperreLesen(__uid)) return;
  __gesperrt = true;
  const el = bildschirm();
  el.style.display = 'flex';
  const f = el.querySelector('#app-sperre-fehler'); f.textContent = '';
  const p = el.querySelector('#app-sperre-pin'); p.value = '';
  setTimeout(() => { try { p.focus(); } catch (e) {} }, 50);
}

async function pruefen() {
  const d = sperreLesen(__uid);
  const el = bildschirm();
  if (!d) { entsperren(); return; }
  const pin = el.querySelector('#app-sperre-pin').value;
  const fehler = el.querySelector('#app-sperre-fehler');
  if (!pinGueltig(pin)) { fehler.textContent = 'Die PIN hat 4 bis 6 Ziffern.'; return; }
  if (await pinPruefwert(pin, d.salz) === d.wert) { __fehl = 0; entsperren(); return; }
  __fehl++;
  el.querySelector('#app-sperre-pin').value = '';
  if (__fehl >= MAX_FEHLVERSUCHE) { abmelden(); return; }
  fehler.textContent = `Falsche PIN. Noch ${MAX_FEHLVERSUCHE - __fehl} Versuch${MAX_FEHLVERSUCHE - __fehl === 1 ? '' : 'e'}, dann wirst du abgemeldet.`;
}

function entsperren() {
  __gesperrt = false; aktiv();
  const el = document.getElementById('app-sperre');
  if (el) el.style.display = 'none';
}

function abmelden() {
  const uid = __uid;
  sperreEntfernen(uid);
  entsperren();
  __uid = null;
  try { if (__abmelden) __abmelden(); } catch (e) {}
}

function pruefeZeit() {
  if (__gesperrt || !__uid) return;
  const d = sperreLesen(__uid);
  if (d && sperreFaellig(__zuletzt, Date.now(), d.minuten)) sperren();
}

// Nach der Anmeldung aufrufen. Ist fuer dieses Konto eine Sperre
// eingerichtet, ist die App beim Start sofort gesperrt.
export function appSperreStarten(uid, abmeldenFn) {
  if (!uid) return;
  const neu = __uid !== uid;
  __uid = uid; __abmelden = abmeldenFn;
  if (!__eingerichtet) {
    __eingerichtet = true;
    for (const ev of ['pointerdown', 'keydown', 'touchstart', 'scroll']) window.addEventListener(ev, () => { if (!__gesperrt) aktiv(); }, { passive: true, capture: true });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') pruefeZeit(); });
    setInterval(pruefeZeit, 20000);
  }
  if (neu && sperreLesen(uid)) sperren(); else aktiv();
}

// Nach dem Einrichten im laufenden Betrieb: ab jetzt zaehlen, nicht sperren.
export function appSperreNeuGestartet() { aktiv(); }
