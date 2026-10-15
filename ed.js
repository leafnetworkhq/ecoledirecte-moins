(async () => {
try {
  document.body.innerHTML = "";
var vp=document.querySelector('meta[name=viewport]');if(!vp){vp=document.createElement('meta');vp.name='viewport';document.head.appendChild(vp);}vp.content='width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover';
var completion = (typeof completion === 'function') ? completion : function(msg){ console.log('[ED]', msg || ''); };
const ALERT_VERSION = "2";
const ALERT_MESSAGE = "salut";
if (localStorage.getItem('ed_alert_version') !== ALERT_VERSION) {
alert(ALERT_MESSAGE);
localStorage.setItem('ed_alert_version', ALERT_VERSION);
}
let tok = null;
let id = null;
let cpt = null;
try {
const idt = JSON.parse(sessionStorage.getItem("credentials"));
if (idt && idt.payload && idt.payload.authToken) {
tok = idt.payload.authToken;
cpt = JSON.parse(sessionStorage.getItem("accounts"));
if (cpt && cpt.payload && cpt.payload.accounts && cpt.payload.accounts[0]) {
id = cpt.payload.accounts[0].id;
}
}
} catch (e) {}
if (!tok || !id) {
alert("Aucune session\nConnecte toi sur ecoledirecte.com puis refait le raccourci");
completion("Erreur: Aucune session");
return;
}
var prof = cpt.payload.accounts[0];
var pren = prof.prenom || 'First';
var nom = prof.nom || 'Last';
var clas = prof.classe || prof.profile?.classe || null;
var clasTxt = '';
if (typeof clas === 'object' && clas !== null) {
clasTxt = clas.libelle || clas.code || '';
} else if (typeof clas === 'string') {
clasTxt = clas;
}
if (!clasTxt && prof.libelleClasse) {
clasTxt = prof.libelleClasse;
}
var logs = [];
var deb = false;
var maj = false;
var sur = localStorage.getItem('ed_notesSur') || '20';
var profNom = localStorage.getItem('ed_showProfName') === 'true';
var aff = localStorage.getItem('ed_notesDisplay') || 'pastilles';
var simu = JSON.parse(localStorage.getItem('ed_simulatedGrades') || '{}');
var simuAct = JSON.parse(localStorage.getItem('ed_enabledSimulated') || '{}');
var desact = JSON.parse(localStorage.getItem('ed_disabledGrades') || '{}');
var cache = JSON.parse(localStorage.getItem('ed_maskedGrades') || '{}');
var expCache = JSON.parse(localStorage.getItem('ed_maskedSenders') || '[]');
var rond = parseInt(localStorage.getItem('ed_roundness') || '8');
function logApi(url, code, duree) {
if (!deb) return;
logs.unshift({ heure: new Date().toLocaleString('fr-FR'), url: url, code: code, duree: duree + "ms" });
if (logs.length > 100) logs.pop();
}
function fetchTime(url, opts, timeout = 5000) {
return Promise.race([
fetch(url, opts),
new Promise((_, reject) => setTimeout(() => reject(new Error('Timeout')), timeout))
]);
}
function decodeTexte(str) {
  if (!str) return "";
  try {
    if (/^[A-Za-z0-9+\/=]+$/.test(str) && str.length % 4 === 0) {
      try {
        var decode = atob(str);
        var bytes = [];
        for (var i = 0; i < decode.length; i++) bytes.push(decode.charCodeAt(i) & 0xFF);
        return new TextDecoder('utf-8').decode(new Uint8Array(bytes));
      } catch (e) {}
    }
    var fix = str;
    var corr = {
      '\u00C3\u00A9': '\u00E9', '\u00C3\u00A8': '\u00E8', '\u00C3\u00AA': '\u00EA', '\u00C3\u00AB': '\u00EB', '\u00C3\u00A4': '\u00E4',
      '\u00C3\u00A2': '\u00E2', '\u00C3\u00AE': '\u00EE', '\u00C3\u00AF': '\u00EF', '\u00C3\u00B6': '\u00F6', '\u00C3\u00B9': '\u00F9',
      '\u00C3\u00BB': '\u00FB', '\u00C3\u00BC': '\u00FC', '\u00C3\u00A7': '\u00E7', '\u00E2\u201A\u00AC': '\u20AC', '\u00E2\u20AC\u2122': "'",
      '\u00E2\u20AC\u0153': '"', '\u00E2\u20AC': '"', '\u00E2\u20AC\u201D': '-', '\u00C2\u00B0': '\u00B0'
    };
    for (var mauvais in corr) {
      while (fix.indexOf(mauvais) !== -1) fix = fix.split(mauvais).join(corr[mauvais]);
    }
    return fix;
  } catch (e) {
    return str;
  }
}
function formaterDate(str) {
var d = new Date(str);
var jours = ["DIMANCHE", "LUNDI", "MARDI", "MERCREDI", "JEUDI", "VENDREDI", "SAMEDI"];
var mois = ["JANVIER", "FEVRIER", "MARS", "AVRIL", "MAI", "JUIN", "JUILLET", "AOUT", "SEPTEMBRE", "OCTOBRE", "NOVEMBRE", "DECEMBRE"];
return { jour: jours[d.getDay()], date: d.getDate() + " " + mois[d.getMonth()], complet: str };
}
function couleurMoy(m) {
if (m === null || isNaN(m)) return '#667080';
if (m < 10) return '#667080';
if (m < 12) return '#9aa3b1';
if (m < 14) return '#e9ecf2';
return '#e8f1ff';
}
function messageMoy(moy) {
if (moy === null || isNaN(moy)) return "Pret a commencer l'annee !";
var msgs = [];
if (moy >= 0 && moy < 5) msgs = ["La, va falloir bosser", "Le bon cote des choses, c'est que tu peux difficilement faire pire", "Attention a ne pas faire tomber ta moyenne en negatif"];
else if (moy >= 5 && moy < 10) msgs = ["Euuuuuuuuuuuuuh", "Bah fais tes devoirs aussi", "Pense a ton futur"];
else if (moy >= 10 && moy < 13) msgs = ["Au moins tu as une moyenne a 2 chiffre", "Arrete de jouer a Valo", "Dis toi que c'est 10/10 et pas 10/20"];
else if (moy >= 13 && moy < 15) msgs = ["Bon bah c ok", "Lache pas trop quand meme", "Dis toi que l'art et la musique ne comptent pas au exams"];
else if (moy >= 15 && moy < 17) msgs = ["Bon travail ! Tu peux geekhumtravailler !", "Vzy t chill", "async function etreAuTop()"];
else if (moy >= 17 && moy < 18.5) msgs = ["Cool cool cool", "T bien soigne", "Bravo, tu es au top !"];
else if (moy >= 18.5 && moy < 20) msgs = ["Faut pas copier sur tes voisins tu sais ?", "Bon amuse toi un peu", "L3G3ND3"];
else if (moy === 20) msgs = ["Tu as cheat comment ?"];
if (msgs.length > 0) return msgs[Math.floor(Math.random() * msgs.length)];
return "Continue tes efforts !";
}
function nbFil() {
var w = window.innerWidth;
if (w < 600) return 1;
if (w < 900) return 2;
if (w < 1200) return 3;
return 4;
}
var pNotes = fetchTime(`https://api.ecoledirecte.com/v3/eleves/${id}/notes.awp?verbe=get&v=6.17.0`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", "X-Token": tok }, body: "data=" + encodeURIComponent(JSON.stringify({ anneeScolaire: "" })) }, 5000).then(r => r.ok ? r.json() : { data: { notes: [] } }).catch(() => ({ data: { notes: [] } }));
var cdtTempCache = null;
var CDT_CACHE_TTL = 5 * 60 * 1000;
var pDevoirs = fetchTime(`https://api.ecoledirecte.com/v3/Eleves/${id}/cahierdetexte.awp?verbe=get&v=4.98.0`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", "X-Token": tok }, body: "data=" + encodeURIComponent(JSON.stringify({})) }, 5000).then(r => r.ok ? r.json() : { data: {} }).catch(() => ({ data: {} })).then(function(json) { if (json.data) { cdtTempCache = { data: json.data, time: Date.now() }; } return json; });
var pCarnet2 = fetchTime(`https://api.ecoledirecte.com/v3/eleves/${id}/eleveCarnetCorrespondance.awp?verbe=get&v=4.98.0`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", "X-Token": tok }, body: "data=" + encodeURIComponent(JSON.stringify({})) }, 5000).then(r => r.ok ? r.json() : { data: { correspondances: [] } }).catch(() => ({ data: { correspondances: [] } }));
var pVie = fetchTime(`https://api.ecoledirecte.com/v3/eleves/${id}/viescolaire.awp?verbe=get&v=4.98.0`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", "X-Token": tok }, body: "data=" + encodeURIComponent(JSON.stringify({})) }, 5000).then(r => r.ok ? r.json() : { data: { absencesRetards: [], sanctionsEncouragements: [] } }).catch(() => ({ data: { absencesRetards: [], sanctionsEncouragements: [] } }));
var pMessages = fetchTime(`https://api.ecoledirecte.com/v3/eleves/${id}/messages.awp?verbe=get&v=4.98.0`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", "X-Token": tok }, body: "data=" + encodeURIComponent(JSON.stringify({})) }, 5000).then(r => r.ok ? r.json() : { data: { messages: { received: [], sent: [], draft: [], archived: [] } } }).catch(() => ({ data: { messages: { received: [], sent: [], draft: [], archived: [] } } }));
var pFil = fetchTime(`https://api.ecoledirecte.com/v3/eleves/${id}/timeline.awp?verbe=get&v=4.98.0`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", "X-Token": tok }, body: "data=" + encodeURIComponent(JSON.stringify({})) }, 5000).then(r => r.ok ? r.json() : { data: [] }).catch(() => ({ data: [] }));
await new Promise(function(resolve) { setTimeout(resolve, 0); });
var res = await Promise.all([pNotes, pDevoirs, pCarnet2, pVie, pMessages, pFil]);
var jsonNotes = res[0], jsonDevoirs = res[1], jsonCarnet2 = res[2], jsonVie = res[3], jsonMessages = res[4], jsonFil = res[5];
var data = jsonNotes.data || {};
var notesOrig = data.notes || [];
function coefNote(n){ var c = parseFloat(String(n && n.coef != null ? n.coef : '').replace(',', '.')); return isNaN(c) ? 1 : c; }
var cahier = jsonDevoirs.data || {};
var carnet2 = jsonCarnet2.data || { correspondances: [] };
var vie = jsonVie.data || { absencesRetards: [], sanctionsEncouragements: [] };
var fil = Array.isArray(jsonFil.data) ? jsonFil.data : (Array.isArray(jsonFil) ? jsonFil : []);
var tris = {
"A001": { nom: "1er Trimestre", matieres: {} },
"A002": { nom: "2eme Trimestre", matieres: {} },
"A003": { nom: "3eme Trimestre", matieres: {} }
};
if (data.notes && Array.isArray(data.notes)) {
data.notes.slice(0, 500).forEach(function(n) {
var val = n.valeur;
var codePer = n.codePeriode;
if (val && val !== "" && val !== "NE" && val !== "Abs" && tris[codePer]) {
var num = parseFloat(val.replace(',', '.'));
if (!isNaN(num)) {
var surNote = parseFloat(n.noteSur) || 20;
var val20 = (num / surNote) * 20;
var mat = n.libelleMatiere;
var coef = coefNote(n);
if (!tris[codePer].matieres[mat]) tris[codePer].matieres[mat] = { somme: 0, sommeCoef: 0, nb: 0 };
tris[codePer].matieres[mat].somme += val20 * coef;
tris[codePer].matieres[mat].sommeCoef += coef;
tris[codePer].matieres[mat].nb++;
}
}
});
}
Object.keys(tris).forEach(function(t) {
Object.keys(tris[t].matieres).forEach(function(m) {
var mat = tris[t].matieres[m];
mat.moy = mat.sommeCoef > 0 ? mat.somme / mat.sommeCoef : null;
});
});
var widget = document.createElement('div');
widget.id = 'ed-widget';
widget.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;background:#000;z-index:999999;overflow:hidden;font-family:sans-serif;';
var onglet = "accueil";
var triActuel = "A001";
var cacheJour = {};
var vuePrec = null;
var scrollPositions = {};
var msgsOpened = localStorage.getItem('ed_msgs_opened') === 'true';
document.body.appendChild(widget);
await new Promise(function(resolve) { setTimeout(resolve, 0); });
setTimeout(function() {
var ICONS = {
inbox: '<polyline points="22 12 16 12 14 15 10 15 8 12 2 12"></polyline><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"></path>',
send: '<line x1="22" y1="2" x2="11" y2="13"></line><polygon points="22 2 15 22 11 13 2 9 22 2"></polygon>',
file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline>',
star: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon>',
trash: '<polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>',
search: '<circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line>',
plus: '<line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line>',
reply: '<polyline points="9 14 4 9 9 4"></polyline><path d="M20 20v-7a4 4 0 0 0-4-4H4"></path>',
forward: '<polyline points="15 14 20 9 15 4"></polyline><path d="M4 20v-7a4 4 0 0 1 4-4h12"></path>',
more: '<circle cx="12" cy="5" r="1.6" fill="currentColor" stroke="none"></circle><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"></circle><circle cx="12" cy="19" r="1.6" fill="currentColor" stroke="none"></circle>',
spam: '<polygon points="7.86 2 16.14 2 22 7.86 22 16.14 16.14 22 7.86 22 2 16.14 2 7.86"></polygon><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line>',
eye: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle>',
eyeoff: '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"></path><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"></path><line x1="1" y1="1" x2="23" y2="23"></line>',
chevdown: '<polyline points="6 9 12 15 18 9"></polyline>'
};
function ic(n, extra) { return '<svg class="mi' + (extra ? ' ' + extra : '') + '" viewBox="0 0 24 24">' + (ICONS[n] || '') + '</svg>'; }
function triDefaut() {
var dispo = Object.keys(tris).filter(function(t) { return Object.keys(tris[t].matieres).length > 0; });
return dispo.length > 0 ? dispo[dispo.length - 1] : "A001";
}
triActuel = triDefaut();
function appliquerRond(r) {
rond = parseInt(r);
localStorage.setItem('ed_roundness', rond);
var style = document.getElementById('ed-rond-style');
if (!style) { style = document.createElement('style'); style.id = 'ed-rond-style'; document.head.appendChild(style); }
var px = rond + 'px';
style.textContent = `#ed-widget .subject-card, #ed-widget .stat-card, #ed-widget .home-card, #ed-widget .annual-card, #ed-widget .task-card, #ed-widget .home-hero, #ed-widget .hero-card, #ed-widget .carnet2-card, #ed-widget .message-item, #ed-widget .tab-bar, #ed-widget .trimester-selector, #ed-widget .trimester-option.active, #ed-widget input, #ed-widget select, #ed-widget button:not(.tab-btn):not(.side-toggle), #ed-widget .profile-dropdown, #ed-widget .notes-table-ed, #refreshFab, #ed-widget .mui-app, #ed-widget .mui-side, #ed-widget .mui-list, #ed-widget .mui-reader, #ed-widget .mui-mail, #ed-widget .set-card, #ed-widget .cdt-card, #ed-widget .cdt-sched-item, #ed-widget .cdt-inst, #ed-widget .cdt-mark-btn, #ed-widget .cdt-btn, #ed-widget .vs-event, #ed-widget .vs-card, #ed-widget .vs-panel, #ed-widget .vs-profile { border-radius: ${px} !important; }`;
}
function ouvrirSideNav() {
var nav = document.getElementById('ed-side-nav');
var ov = document.getElementById('ed-side-overlay');
if (nav) nav.classList.add('open');
widget.classList.add('nav-open');
if (ov) ov.classList.add('active');
}
function fermerSideNav() {
var nav = document.getElementById('ed-side-nav');
var ov = document.getElementById('ed-side-overlay');
if (nav) nav.classList.remove('open');
widget.classList.remove('nav-open');
if (ov) ov.classList.remove('active');
}
function basculerSideToggle() {
if (window.innerWidth <= 768) {
var nav = document.getElementById('ed-side-nav');
if (nav && nav.classList.contains('open')) fermerSideNav();
else ouvrirSideNav();
} else {
widget.classList.toggle('nav-collapsed');
}
}
window.basculerSideToggle = basculerSideToggle;
function majCountsSide() {
var cN = document.getElementById('sideCntNotes');
var cD = document.getElementById('sideCntDevoirs');
var cM = document.getElementById('sideCntMsg');
checkNewNotes();
if (cD) { var nb = 0; for (var d in cahier) { var tt = cahier[d] || []; for (var i = 0; i < tt.length; i++) if (tt[i].effectue === false) nb++; } cD.textContent = nb || ''; }
if (cM) { if (!msgsOpened) { var jm = (jsonMessages && jsonMessages.data && jsonMessages.data.messages && jsonMessages.data.messages.received) ? jsonMessages.data.messages.received : []; cM.textContent = jm.length || ''; } else { cM.textContent = ''; } }
}
function checkNewNotes() {
var totalNotes = 0;
for (var t in tris) for (var m in tris[t].matieres) totalNotes += tris[t].matieres[m].nb;
var seenNotes = parseInt(localStorage.getItem('ed_seenNotes') || '0');
var cN = document.getElementById('sideCntNotes');
if (cN) {
if (totalNotes > seenNotes) {
cN.textContent = totalNotes - seenNotes;
} else {
cN.textContent = '';
}
}
}

function markNotesAsSeen() {
var totalNotes = 0;
for (var t in tris) for (var m in tris[t].matieres) totalNotes += tris[t].matieres[m].nb;
localStorage.setItem('ed_seenNotes', totalNotes.toString());
checkNewNotes();
}
function moyMatiereAvecSimu(matiere, triKey) {
var mat = tris[triKey].matieres[matiere];
if (!mat) return null;
if (desact[matiere]) return null;
var notesMatiere = notesOrig.filter(function(n){ return n.libelleMatiere===matiere && n.codePeriode===triKey; });
var masque = cache[matiere] || [];
var totalSomme = 0, totalCoef = 0;
for (var i=0; i<notesMatiere.length; i++) {
if (masque.includes(i)) continue;
var n = notesMatiere[i];
var v = n.valeur;
if (!v || v==="" || v==="NE" || v==="Abs" || n.nonSignificatif) continue;
var nv = parseFloat(v.replace(',','.'));
if (isNaN(nv)) continue;
var ns = parseFloat(n.noteSur)||20;
var co = coefNote(n);
totalSomme += (nv/ns)*20*co;
totalCoef += co;
}
var simGrades = simu[matiere] || [];
var enabSim = simuAct[matiere] || [];
for (var s=0; s<simGrades.length; s++) {
if (enabSim[s] !== false) {
var sim = simGrades[s];
var simVal = parseFloat(sim.value);
var simMax = parseFloat(sim.max);
var simCoef = parseFloat(sim.coef) || 1;
if (!isNaN(simVal) && !isNaN(simMax) && simMax > 0) {
totalSomme += (simVal / simMax) * 20 * simCoef;
totalCoef += simCoef;
}
}
}
return totalCoef > 0 ? totalSomme / totalCoef : null;
}
function moyTriAvecSimu(triKey) {
var triData = tris[triKey];
if (!triData) return null;
var sumMoys = 0, countMats = 0;
for (var mat in triData.matieres) {
var v = moyMatiereAvecSimu(mat, triKey);
if (v !== null && !isNaN(v)) { sumMoys += v; countMats++; }
}
return countMats > 0 ? sumMoys / countMats : null;
}
function moyAnnuelleAvecSimu() {
var allMats = {};
for (var t in tris) {
for (var m in tris[t].matieres) {
var v = moyMatiereAvecSimu(m, t);
if (v === null || isNaN(v)) continue;
if (!allMats[m]) allMats[m] = { sommeMoys: 0, nbTris: 0 };
allMats[m].sommeMoys += v;
allMats[m].nbTris++;
}
}
var sumMoys = 0, countMats = 0;
for (var m2 in allMats) {
if (allMats[m2].nbTris > 0) { sumMoys += allMats[m2].sommeMoys / allMats[m2].nbTris; countMats++; }
}
return countMats > 0 ? sumMoys / countMats : null;
}
window.basculerMasque = function(matiere, idx) {
if (!cache[matiere]) cache[matiere] = [];
var i = cache[matiere].indexOf(idx);
if (i === -1) cache[matiere].push(idx);
else cache[matiere].splice(i, 1);
localStorage.setItem('ed_maskedGrades', JSON.stringify(cache));
voirNotesMatiere(matiere);
};
window.marquerDevoir = function(idDev, fait, btn) {
if (maj) { alert("Veuillez patienter..."); return; }
maj = true;
var texteOrig = btn.textContent;
var bloc = btn.closest('.task-block') || btn.closest('.task-card');
var statutSpan = bloc ? bloc.querySelector('.task-status') : null;
btn.textContent = "...";
btn.disabled = true;
var bodyObj = fait ? { idDevoirsEffectues: [idDev], idDevoirsNonEffectues: [] } : { idDevoirsEffectues: [], idDevoirsNonEffectues: [idDev] };
var formData = new URLSearchParams();
formData.append("data", JSON.stringify(bodyObj));
fetch(`https://api.ecoledirecte.com/v3/Eleves/${id}/cahierdetexte.awp?verbe=put&v=4.98.0`, {
method: "POST",
headers: { "Content-Type": "application/x-www-form-urlencoded", "X-Token": tok },
body: formData.toString()
}).then(r => r.json()).then(rep => {
maj = false;
if (rep.code === 200) {
btn.setAttribute('data-done', fait ? 'true' : 'false');
if (statutSpan) { statutSpan.textContent = fait ? "FAIT" : "A FAIRE"; statutSpan.style.color = fait ? "#e8f1ff" : "#9aa3b1"; }
btn.textContent = fait ? "Non fait" : "Fait";
btn.disabled = false;
if (bloc) bloc.style.borderLeftColor = fait ? '#e8f1ff' : '#9aa3b1';
for (var dateKey in cahier) {
var taches = cahier[dateKey];
for (var i = 0; i < taches.length; i++) {
if ((taches[i].idDevoir || taches[i].id) === idDev) {
taches[i].effectue = fait;
if (cacheJour[dateKey]) {
for (var j = 0; j < cacheJour[dateKey].length; j++) {
if ((cacheJour[dateKey][j].idDevoir || cacheJour[dateKey][j].id) === idDev) {
cacheJour[dateKey][j].effectue = fait;
break;
}
}
}
break;
}
}
}
var cont = document.getElementById('ed-content');
if (cont && cont.innerHTML.indexOf('class="task-card"') !== -1) {
var dateKeyVisible = null;
for (var d in cacheJour) {
if (cont.innerHTML.includes('data-date="' + d + '"') || cont.innerHTML.includes(d.substring(0, 10))) {
dateKeyVisible = d;
break;
}
}
if (dateKeyVisible && cacheJour[dateKeyVisible]) {
afficherJour(dateKeyVisible, cacheJour[dateKeyVisible]);
}
}
if (onglet === 'accueil') accueil();
majCountsSide();
} else {
btn.textContent = texteOrig;
btn.disabled = false;
alert("Erreur: " + rep.message);
}
}).catch(err => {
maj = false;
btn.textContent = texteOrig;
btn.disabled = false;
alert("Erreur: " + err.message);
});
};
async function voirJour(dateKey) {
var cont = document.getElementById('ed-content');
if (!cont) return;
vuePrec = onglet;
if (cacheJour[dateKey]) {
var tachesCachees = cacheJour[dateKey];
for (var i = 0; i < tachesCachees.length; i++) {
var t = tachesCachees[i], tid = t.idDevoir || t.id;
if (cahier[dateKey]) {
for (var j = 0; j < cahier[dateKey].length; j++) {
var st = cahier[dateKey][j];
if ((st.idDevoir || st.id) === tid) { t.effectue = st.effectue; break; }
}
}
}
afficherJour(dateKey, tachesCachees);
return;
}
cont.innerHTML = '<div class="empty-state"><p>Chargement...</p></div>';
try {
var rep = await fetch(`https://api.ecoledirecte.com/v3/Eleves/${id}/cahierdetexte/${dateKey}.awp?verbe=get&v=4.98.0`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", "X-Token": tok }, body: "data=" + encodeURIComponent(JSON.stringify({})) });
var json = await rep.json();
var matieres = json.data.matieres || [], taches = [];
for (var i = 0; i < matieres.length; i++) {
if (matieres[i].aFaire) {
var tache = matieres[i].aFaire;
tache.matiere = matieres[i].matiere;
tache.codeMatiere = matieres[i].codeMatiere;
tache.interrogation = matieres[i].interrogation || false;
if (cahier[dateKey]) {
for (var j = 0; j < cahier[dateKey].length; j++) {
var st = cahier[dateKey][j];
if ((st.idDevoir || st.id) === (tache.idDevoir || tache.id)) { tache.effectue = st.effectue; break; }
}
}
taches.push(tache);
}
}
cacheJour[dateKey] = taches;
afficherJour(dateKey, taches);
} catch (e) {
cont.innerHTML = '<div class="empty-state"><p>Erreur: ' + e.message + '</p><button class="btn-ed ghost" style="margin-top:20px;" onclick="window.retour()">\u2190 Retour</button></div>';
}
}
function afficherJour(dateKey, taches) {
var formate = formaterDate(dateKey);
var cont = document.getElementById('ed-content');
if (!cont) return;
if (cahier[dateKey]) {
for (var i = 0; i < taches.length; i++) {
var tid = taches[i].idDevoir || taches[i].id;
for (var j = 0; j < cahier[dateKey].length; j++) {
if ((cahier[dateKey][j].idDevoir || cahier[dateKey][j].id) === tid) {
taches[i].effectue = cahier[dateKey][j].effectue;
break;
}
}
}
}
var html = '<div style="margin-bottom:20px;">';
html += '<button class="btn-ed ghost sm" style="margin-bottom:12px;" onclick="window.retour()">\u2190 Retour</button>';
html += '<div style="margin-bottom:16px;"><h2 style="color:#e8f1ff;margin-bottom:2px;">' + formate.jour + '</h2><p style="color:#9aa3b1;font-size:13px;">' + formate.date + '</p></div>';
for (var i = 0; i < taches.length; i++) {
var t = taches[i], fait = (t.effectue === true), type = t.interrogation ? "Interrogation" : "Devoir";
var contenu = decodeTexte(typeof t.contenu === 'string' ? t.contenu : ''), idTache = t.idDevoir || t.id;
var dernier = i === taches.length - 1;
html += '<div class="task-card" data-task-id="' + idTache + '" style="background:transparent;padding:12px 0;margin-bottom:0;border-left:none;' + (dernier ? '' : 'border-bottom:1px solid rgba(255,255,255,0.08);') + '">';
html += '<div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:8px;margin-bottom:6px;">';
html += '<div style="display:flex;align-items:center;gap:8px;">';
html += '<span style="width:6px;height:6px;border-radius:50%;background:' + (fait ? '#e8f1ff' : '#9aa3b1') + ';"></span>';
html += '<span style="font-weight:600;color:#e9ecf2;font-size:14px;">' + t.matiere + '</span>';
html += '<span style="color:#9aa3b1;font-size:11px;">' + type + '</span></div>';
html += '<div style="display:flex;align-items:center;gap:10px;">';
html += '<span class="task-status" style="color:' + (fait ? '#e8f1ff' : '#9aa3b1') + ';font-size:11px;">' + (fait ? 'FAIT' : 'A FAIRE') + '</span>';
html += '<button class="mark-homework-btn btn-ed sm" data-id="' + idTache + '" data-done="' + fait + '" data-datekey="' + dateKey + '">' + (fait ? 'Non fait' : 'Fait') + '</button></div></div>';
if (contenu) html += '<div style="color:#9aa3b1;font-size:13px;line-height:1.5;padding-left:14px;">' + contenu + '</div>';
html += '</div>';
}
html += '</div>';
cont.innerHTML = html;
var btns = document.querySelectorAll('.mark-homework-btn');
for (var i = 0; i < btns.length; i++) {
btns[i].addEventListener('click', function(e) {
e.stopPropagation();
var btn = this, idTache = parseInt(btn.getAttribute('data-id')), fait = btn.getAttribute('data-done') === 'true', dateKey = btn.getAttribute('data-datekey');
window.marquerDevoir(idTache, !fait, btn);
});
}
}
async function voirPieceJointe(idFichier, nomFichier) {
var modal = document.createElement('div');
modal.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(10,12,16,0.8);backdrop-filter:blur(8px);z-index:10000000;display:flex;align-items:center;justify-content:center;';
var contenu = document.createElement('div');
contenu.style.cssText = 'background:#1b1e25;border-radius:14px;padding:20px;width:90vw;height:90vh;display:flex;flex-direction:column;border:1px solid rgba(255,255,255,0.16);';
var entete = document.createElement('div');
entete.style.cssText = 'display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;';
entete.innerHTML = '<span style="color:#e9ecf2;font-size:16px;">' + nomFichier + '</span>';
var groupeBtn = document.createElement('div');
groupeBtn.style.cssText = 'display:flex;gap:10px;';
var telecharger = document.createElement('a');
telecharger.textContent = 'Telecharger';
telecharger.className = 'btn-ed primary sm';
telecharger.style.opacity = '0.4';
telecharger.style.pointerEvents = 'none';
var fermer = document.createElement('button');
fermer.textContent = '\u2715';
fermer.className = 'btn-ed ghost sm';
fermer.onclick = function() { modal.remove(); };
groupeBtn.appendChild(telecharger);
groupeBtn.appendChild(fermer);
entete.appendChild(groupeBtn);
var corps = document.createElement('div');
corps.style.cssText = 'flex:1;display:flex;align-items:center;justify-content:center;background:#14161c;border-radius:7px;overflow:auto;';
corps.innerHTML = '<div style="color:#9aa3b1;padding:40px;">Chargement...</div>';
contenu.appendChild(entete);
contenu.appendChild(corps);
modal.appendChild(contenu);
document.body.appendChild(modal);
modal.onclick = function(e) { if (e.target === modal) modal.remove(); };
try {
var formData = new URLSearchParams();
formData.append("data", JSON.stringify({ forceDownload: 0, anneeMessages: "2025-2026" }));
var rep = await fetch(`https://api.ecoledirecte.com/v3/telechargement.awp?verbe=get&fichierId=${idFichier}&leTypeDeFichier=PIECE_JOINTE&v=4.98.0`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", "X-Token": tok }, body: formData.toString() });
if (!rep.ok) throw new Error('HTTP ' + rep.status);
var blob = await rep.blob();
var urlBlob = URL.createObjectURL(blob);
telecharger.href = urlBlob;
telecharger.download = nomFichier;
telecharger.style.opacity = '1';
telecharger.style.pointerEvents = 'auto';
if (blob.type.startsWith('image/')) corps.innerHTML = '<img src="' + urlBlob + '" style="max-width:100%;max-height:100%;object-fit:contain;">';
else if (blob.type === 'application/pdf') corps.innerHTML = '<embed src="' + urlBlob + '" type="application/pdf" style="width:100%;height:100%;border:none;">';
else corps.innerHTML = '<div style="color:#9aa3b1;text-align:center;"><div style="font-size:48px;margin-bottom:16px;">\ud83d\udcc4</div><div>Fichier telecharge</div></div>';
} catch (err) {
corps.innerHTML = '<div style="color:#9aa3b1;text-align:center;"><div style="font-size:48px;">\u274c</div><div>Impossible de charger</div></div>';
}
}
window.voirPieceJointe = voirPieceJointe;
function getHomeStats() {
var now = new Date();
var startOfWeek = new Date(now);
var day = startOfWeek.getDay();
var diff = startOfWeek.getDate() - day + (day === 0 ? -6 : 1);
startOfWeek.setDate(diff);
startOfWeek.setHours(0,0,0,0);
var endOfWeek = new Date(startOfWeek);
endOfWeek.setDate(startOfWeek.getDate() + 6);
endOfWeek.setHours(23,59,59,999);
var startOfLastWeek = new Date(startOfWeek);
startOfLastWeek.setDate(startOfWeek.getDate() - 7);
var endOfLastWeek = new Date(startOfWeek);
endOfLastWeek.setDate(startOfWeek.getDate() - 1);
endOfLastWeek.setHours(23,59,59,999);
var tomorrow = new Date(now);
tomorrow.setDate(now.getDate() + 1);
tomorrow.setHours(0,0,0,0);
var endOfTomorrow = new Date(tomorrow);
endOfTomorrow.setHours(23,59,59,999);
var today = new Date(now);
today.setHours(0,0,0,0);
var endOfToday = new Date(today);
endOfToday.setHours(23,59,59,999);
var dem = 0, auj = 0;
for (var d in cahier) {
var dt = new Date(d);
if (dt >= tomorrow && dt <= endOfTomorrow) dem += cahier[d].length;
if (dt >= today && dt <= endOfToday) auj += cahier[d].length;
}
var demPct = auj > 0 ? Math.round(((dem - auj) / auj) * 100) : (dem > 0 ? 100 : 0);
var moyGen = moyTriAvecSimu(triActuel);
var moyAnn = moyAnnuelleAvecSimu();
var absSem = 0, absLast = 0;
var absRet = vie.absencesRetards || [];
for (var i=0; i<absRet.length; i++) {
var dtStr = absRet[i].date || absRet[i].displayDate;
if (dtStr) {
var dt = new Date(dtStr);
if (dt >= startOfWeek && dt <= endOfWeek) absSem++;
if (dt >= startOfLastWeek && dt <= endOfLastWeek) absLast++;
}
}
var absPct = absLast > 0 ? Math.round(((absSem - absLast) / absLast) * 100) : (absSem > 0 ? 100 : 0);
var devSem = 0;
var subjectCounts = {};
for (var d in cahier) {
var dt = new Date(d);
if (dt >= startOfWeek && dt <= endOfWeek) {
var tasks = cahier[d];
devSem += tasks.length;
for (var j=0; j<tasks.length; j++) {
var mat = tasks[j].matiere || 'Autre';
subjectCounts[mat] = (subjectCounts[mat] || 0) + 1;
}
}
}
var topSubjects = Object.keys(subjectCounts).map(function(k) {
return { name: k, count: subjectCounts[k] };
}).sort(function(a, b) { return b.count - a.count; }).slice(0, 3);
var topCount = 0;
for(var i=0; i<topSubjects.length; i++) topCount += topSubjects[i].count;
var otherCount = devSem - topCount;
var startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
var endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
var notesMonth = 0, nFaible = 0, nCorrect = 0, nExcell = 0;
for (var i=0; i<notesOrig.length; i++) {
var n = notesOrig[i];
var dtStr = n.date || n.dateSaisie;
if (dtStr) {
var dt = new Date(dtStr);
if (dt >= startOfMonth && dt <= endOfMonth) {
notesMonth++;
var v = parseFloat((n.valeur || "0").replace(',', '.'));
var ns = parseFloat(n.noteSur) || 20;
var val20 = (v / ns) * 20;
if (val20 < 10) nFaible++;
else if (val20 < 15) nCorrect++;
else nExcell++;
}
}
}
return { dem: dem, demPct: demPct, moyGen: moyGen, moyAnn: moyAnn, absSem: absSem, absPct: absPct, devSem: devSem, topSubjects: topSubjects, otherCount: otherCount, notesMonth: notesMonth, nFaible: nFaible, nCorrect: nCorrect, nExcell: nExcell };
}
function generateDonut(total, segments) {
var C = 502.65;
var gap = 8;
var cumStart = 14;
var arcs = '';
if (total > 0) {
for (var i = 0; i < segments.length; i++) {
var seg = segments[i];
var frac = seg.value / total;
if (frac <= 0) continue;
var rawLen = frac * C;
var arcLen = Math.max(rawLen - gap, 2);
arcs += '<circle cx="100" cy="100" r="80" stroke="' + seg.color + '" stroke-dasharray="' + arcLen.toFixed(2) + ' ' + (C - arcLen).toFixed(2) + '" stroke-dashoffset="-' + cumStart.toFixed(2) + '"></circle>';
cumStart += rawLen;
}
} else {
arcs = '<circle cx="100" cy="100" r="80" stroke="#e5e5e5"></circle>';
}
return arcs;
}

















function skl(theme, w, h, mb, rad) {
  return '<div class="ed-skl ed-skl-' + theme + '" style="width:' + w + ';height:' + h + ';' + (mb ? ('margin-bottom:' + mb + ';') : '') + (rad ? ('border-radius:' + rad + ';') : '') + '"></div>';
}

function sklEdtWeek() {
  var h = '';
  var heights = [70, 52, 88, 60, 44];
  for (var i = 0; i < 7; i++) {
    var c = '';
    for (var j = 0; j < 3 + (i % 3); j++) {
      c += skl('d', '100%', heights[(i + j) % heights.length] + 'px', '7px', '8px');
    }
    h += '<div style="background:#222;border-radius:10px;padding:8px;display:flex;flex-direction:column;">'
      + skl('d', '50%', '12px', '10px', '6px')
      + c
      + '</div>';
  }
  return h;
}

function sklEdtDay() {
  var h = '';
  for (var i = 0; i < 4; i++) {
    h += '<div style="margin-left:74px;margin-right:6px;margin-bottom:10px;">'
      + skl('d', '100%', (60 + (i % 3) * 30) + 'px', '0', '10px')
      + '</div>';
  }
  return h;
}

function sklEdtCu() {
  var h = '';
  for (var i = 0; i < 3; i++) {
    h += '<div style="display:flex;align-items:center;gap:10px;background:#2a2a2a;border-radius:8px;padding:8px 10px;margin-bottom:8px;">'
      + skl('d', '52px', '18px', '0', '6px')
      + skl('d', '60%', '11px', '0', '6px')
      + '</div>';
  }
  return h;
}

function sklMuiSide() {
  var h = '<div style="padding:6px 4px;">';
  for (var i = 0; i < 6; i++) {
    h += '<div style="display:flex;align-items:center;gap:10px;padding:9px 10px;margin-bottom:2px;">'
      + skl('l', '16px', '16px', '0', '4px')
      + skl('l', '70%', '12px', '0', '6px')
      + '</div>';
  }
  return h + '</div>';
}

function sklMuiList() {
  var h = '';
  for (var i = 0; i < 7; i++) {
    h += '<div style="padding:13px 14px;border-bottom:1px solid #f2f4f8;">'
      + skl('l', '80%', '12px', '8px', '6px')
      + skl('l', '50%', '10px', '8px', '6px')
      + skl('l', '95%', '9px', '0', '6px')
      + '</div>';
  }
  return h;
}

function sklMuiReader() {
  return '<div style="padding:24px 30px;">'
    + '<div style="display:flex;align-items:center;gap:12px;margin-bottom:20px;">'
    + skl('l', '38px', '38px', '0', '50%')
    + '<div style="flex:1;">'
    + skl('l', '40%', '13px', '6px', '6px')
    + skl('l', '60%', '10px', '0', '6px')
    + '</div></div>'
    + skl('l', '70%', '17px', '16px', '6px')
    + skl('l', '100%', '120px', '0', '8px')
    + '</div>';
}

function sklMaGrid() {
  var h = '';
  for (var i = 0; i < 8; i++) {
    h += '<div class="ma-card" style="cursor:default;">'
      + '<div class="ma-card-top">'
      + '<div class="ma-icon">' + skl('d', '30px', '30px', '0', '8px') + '</div>'
      + '<div class="ma-info">'
      + skl('d', '70%', '14px', '8px', '6px')
      + skl('d', '90%', '10px', '0', '6px')
      + '</div></div>'
      + skl('d', '40%', '12px', '0', '6px')
      + '</div>';
  }
  return h;
}

function sklVsList() {
  var h = '';
  for (var i = 0; i < 5; i++) {
    h += '<div class="vs-event" style="cursor:default;">'
      + '<div class="vs-ev-icon">' + skl('d', '20px', '20px', '0', '6px') + '</div>'
      + '<div class="vs-ev-mid">'
      + skl('d', '30%', '12px', '6px', '6px')
      + skl('d', '80%', '10px', '6px', '6px')
      + skl('d', '60%', '10px', '0', '6px')
      + '</div>'
      + '<div class="vs-ev-right">'
      + skl('d', '34px', '12px', '4px', '6px')
      + skl('d', '50px', '10px', '0', '6px')
      + '</div></div>';
  }
  return h;
}

function sklVsStats() {
  var s = '<div style="padding:4px 0;">';
  for (var i = 0; i < 4; i++) {
    s += '<div style="display:flex;justify-content:space-between;padding:8px 0;">'
      + skl('d', '45%', '11px', '0', '6px')
      + skl('d', '14px', '11px', '0', '6px')
      + '</div>';
  }
  return s + '</div>';
}

function sklVsRecents() {
  var s = '<div>';
  for (var i = 0; i < 3; i++) {
    s += '<div style="display:flex;align-items:center;gap:10px;background:#2a2a2a;border-radius:8px;padding:8px 10px;margin-bottom:8px;">'
      + skl('d', '44px', '18px', '0', '6px')
      + skl('d', '60%', '11px', '0', '6px')
      + '</div>';
  }
  return s + '</div>';
}


function getSkeleton(type) {
  if (type === 'edt') return '<div class="edt-skel-week">' + sklEdtWeek() + '</div>';
  if (type === 'list') return '<div class="skel-wrap">' + sklMuiList() + '</div>';
  if (type === 'grid') return '<div class="skel-wrap"><div class="et-grid">' + sklMaGrid() + '</div></div>';
  if (type === 'dashboard') {
    var h = '<div class="skel-wrap"><div class="skel-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:24px">';
    for (var i = 0; i < 4; i++) {
      h += '<div class="skel-card">' + skl('d', '40%', '10px', '10px', '6px') + skl('d', '70%', '18px', '0', '6px') + '</div>';
    }
    h += '</div></div>';
    return h;
  }
  return '<div class="skel-wrap">' + skl('d', '100%', '120px', '0', '10px') + '</div>';
}

function accueil() {
var cont = document.getElementById('ed-content');
if (!cont) return;
var stats = getHomeStats();
var now = new Date();
var dateStr = now.toLocaleDateString('fr-FR');
var timeStr = now.getHours().toString().padStart(2, '0') + 'h' + now.getMinutes().toString().padStart(2, '0');
var demClass = stats.demPct >= 0 ? 'dash-down' : 'dash-up';
var demArrow = stats.demPct >= 0 ? '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:middle;"><polyline points="18 15 12 9 6 15"></polyline></svg>' : '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:middle;"><polyline points="6 9 12 15 18 9"></polyline></svg>';
var absClass = stats.absPct >= 0 ? 'dash-down' : 'dash-up';
var absArrow = stats.absPct >= 0 ? '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:middle;"><polyline points="18 15 12 9 6 15"></polyline></svg>' : '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:middle;"><polyline points="6 9 12 15 18 9"></polyline></svg>';
var moyGenTxt = stats.moyGen !== null ? stats.moyGen.toFixed(2) : '\u2014';
var moyAnnTxt = stats.moyAnn !== null ? stats.moyAnn.toFixed(2) : '\u2014';
var devColors = ['#4ca070', '#eec643', '#3d6ede', '#e07b4c', '#a855f7', '#f43f5e'];
var devSegments = [];
var devLegend = '';
if (stats.topSubjects && stats.topSubjects.length > 0) {
for (var i = 0; i < stats.topSubjects.length; i++) {
var subj = stats.topSubjects[i];
var color = devColors[i % devColors.length];
devSegments.push({ value: subj.count, color: color });
devLegend += '<li><span class="dash-dot" style="background:' + color + '"></span>' + subj.name + '<b>' + subj.count + '</b></li>';
}
}
if (stats.otherCount > 0) {
devSegments.push({ value: stats.otherCount, color: '#667080' });
}
if (devSegments.length === 0) {
devLegend += '<li><span class="dash-dot" style="background:#ccc"></span>none<b>0</b></li>';
}
var devTotal = stats.devSem;
var devDonut = generateDonut(devTotal, devSegments);
var notesTotal = stats.notesMonth;
var notesDonut = generateDonut(notesTotal, [
{ value: stats.nCorrect, color: '#7c6ff0' },
{ value: stats.nExcell, color: '#52c5b0' },
{ value: stats.nFaible, color: '#e8944a' }
]);
var html = '<div class="light-wrap home-dark">';
html += '<section class="dash-stats">';
html += '<div class="dash-stat"><div class="dash-label">devoirs pour demain</div><div class="dash-num">' + stats.dem + '</div><div class="dash-delta"><span class="' + demClass + '">' + demArrow + ' ' + Math.abs(stats.demPct) + '%</span> qu\'aujourd\'hui</div></div>';
html += '<div class="dash-stat"><div class="dash-label">moyenne generale</div><div class="dash-num">' + moyGenTxt + '</div><div class="dash-delta">annuelle: ' + moyAnnTxt + '</div></div>';
html += '<div class="dash-stat"><div class="dash-label">retards/absence cette semaine</div><div class="dash-num">' + stats.absSem + '</div><div class="dash-delta"><span class="' + absClass + '">' + absArrow + ' ' + Math.abs(stats.absPct) + '%</span> par rapport a la semaine derniere</div></div>';
html += '<div class="dash-stat"><div class="dash-label">date</div><div class="dash-num" style="font-size:24px;line-height:1.2;">' + dateStr + '<br>' + timeStr + '</div></div>';
html += '</section>';
html += '<section class="dash-row">';
html += '<div class="dash-card" onclick="window.changerOnglet(\'devoirs\')" style="cursor:pointer;"><div class="dash-card-head"><h2>devoirs</h2><span class="dash-text">semaine</span></div>';
html += '<div class="dash-donut-wrap"><svg width="210" height="210" viewBox="0 0 200 200">';
html += '<g transform="rotate(-90 100 100)" fill="none" stroke-width="22" stroke-linecap="round">' + devDonut + '</g>';
html += '<circle cx="100" cy="100" r="62" fill="#fff"></circle><circle cx="100" cy="100" r="50" fill="#f8f8f8"></circle>';
html += '<text x="100" y="96" text-anchor="middle" font-size="22" font-weight="700" fill="#1a1a1a">' + devTotal + '</text>';
html += '<text x="100" y="114" text-anchor="middle" font-size="11" fill="#888">devoirs</text>';
html += '</svg></div>';
html += '<ul class="dash-legend">';
html += devLegend;
html += '</ul></div>';
html += '<div class="dash-card" onclick="window.changerOnglet(\'notes\')" style="cursor:pointer;"><div class="dash-card-head"><h2>notes</h2><span class="dash-text">mois</span></div>';
html += '<div class="dash-donut-wrap"><svg width="210" height="210" viewBox="0 0 200 200">';
html += '<g transform="rotate(-90 100 100)" fill="none" stroke-width="22" stroke-linecap="round">' + notesDonut + '</g>';
html += '<circle cx="100" cy="100" r="62" fill="#fff"></circle><circle cx="100" cy="100" r="50" fill="#f8f8f8"></circle>';
html += '<text x="100" y="96" text-anchor="middle" font-size="22" font-weight="700" fill="#1a1a1a">' + notesTotal + '</text>';
html += '<text x="100" y="114" text-anchor="middle" font-size="11" fill="#888">notes</text>';
html += '</svg></div>';
html += '<ul class="dash-legend">';
html += '<li><span class="dash-dot" style="background:#7c6ff0"></span>correct (10-14)<b>' + stats.nCorrect + '</b></li>';
html += '<li><span class="dash-dot" style="background:#52c5b0"></span>excellent (15-20)<b>' + stats.nExcell + '</b></li>';
html += '<li><span class="dash-dot" style="background:#e8944a"></span>faible (0-9)<b>' + stats.nFaible + '</b></li>';
html += '</ul></div>';
html += '</section></div>';
cont.innerHTML = html;
}
function sauvegarderScroll() {
var cont = document.getElementById('ed-content');
if (cont) { scrollPositions[onglet] = cont.scrollTop; }
}
function restaurerScroll() {
var cont = document.getElementById('ed-content');
if (cont && scrollPositions[onglet] !== undefined) {
setTimeout(function() { cont.scrollTop = scrollPositions[onglet]; }, 50);
}
}
function ntEsc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function ntBand(m) {
if (m === null || m === undefined || isNaN(m)) return { c1: '#aab6c1', c2: '#ccd5dc', bg: '#eef1f4' };
if (m >= 16) return { c1: '#7c5cf0', c2: '#a98ff8', bg: '#ece8fd' };
if (m >= 14) return { c1: '#3b82f0', c2: '#74b5f8', bg: '#e4eefd' };
if (m >= 12) return { c1: '#1fae9a', c2: '#62d6c1', bg: '#dff5f0' };
if (m >= 10) return { c1: '#eeb02a', c2: '#f8d56a', bg: '#fdf3d6' };
if (m >= 8) return { c1: '#ee8a2c', c2: '#f6b36a', bg: '#fde9d4' };
return { c1: '#e5484d', c2: '#f58f8f', bg: '#fde3e3' };
}
function ntHex(label, band, size) {
return '<span class="nt-hex' + (size ? ' ' + size : '') + '" style="background:linear-gradient(145deg,' + band.c1 + ',' + band.c2 + ');"><b>' + label + '</b></span>';
}
function ntInit(name) {
var clean = String(name).replace(/[^A-Za-z\u00c0-\u00ff0-9 \-']/g, '');
var w = clean.split(/[ \-']+/).filter(function(x) { return x.length > 1; });
if (w.length >= 2) return (w[0].charAt(0) + w[1].charAt(0)).toUpperCase();
return clean.replace(/[ \-']/g, '').slice(0, 2).toUpperCase() || '?';
}
var NT_ICO = {
book: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>',
filter: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 3H2l8 9.46V19l4 2v-8.54L22 3z"/></svg>',
chev: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>',
back: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>',
plus: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg>',
trash: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/></svg>',
eye: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
eyeoff: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.9 17.9A10.1 10.1 0 0 1 12 19c-6.5 0-10-7-10-7a18 18 0 0 1 4.1-5M9.9 5.2A9.7 9.7 0 0 1 12 5c6.5 0 10 7 10 7a18 18 0 0 1-2.2 3.2M2 2l20 20"/></svg>'
};
function notes() {
var cont = document.getElementById('ed-content');
if (!cont) return;
cont.innerHTML = '';
var triData = tris[triActuel] || { nom: '', matieres: {} };
var nbSur = parseFloat(sur) || 20;
var convert = nbSur !== 20;
var cv = function(v) { return convert ? v / 20 * nbSur : v; };
var fmt = function(v) { return (v === null || v === undefined || isNaN(v)) ? '\u2014' : cv(v).toFixed(2); };
var liste = [], totalNotes = 0;
for (var mat in triData.matieres) {
var md = triData.matieres[mat];
totalNotes += md.nb;
liste.push({
nom: mat, nb: md.nb, coef: md.sommeCoef,
notes: notesOrig.filter(function(n) { return n.libelleMatiere === mat && n.codePeriode === triActuel; }),
avg: moyMatiereAvecSimu(mat, triActuel),
off: desact[mat] === true
});
}
var moyTri = liste.length ? moyTriAvecSimu(triActuel) : null;
var moyAn = liste.length ? moyAnnuelleAvecSimu() : null;
var sorted = liste.filter(function(x) { return x.avg !== null; }).sort(function(a, b) { return b.avg - a.avg; });
var asc = sorted.map(function(x) { return x.avg; }).reverse();
var med = null;
if (asc.length) { var hf = Math.floor(asc.length / 2); med = asc.length % 2 ? asc[hf] : (asc[hf - 1] + asc[hf]) / 2; }
var best = sorted.length ? sorted[0] : null;
var nHi = sorted.filter(function(x) { return x.avg >= 12; }).length;
var nMid = sorted.filter(function(x) { return x.avg >= 10 && x.avg < 12; }).length;
var nLow = sorted.length - nHi - nMid;
var triLabels = { A001: '1er trim.', A002: '2e trim.', A003: '3e trim.' };
var mode = window.__ntSort || 'moy';
var modeLabel = { moy: 'Moyenne', az: 'A\u2013Z', recent: 'R\u00e9centes' }[mode];
var rows = liste.slice();
var lastTs = function(x) { var g = x.notes[0]; var d = g ? (g.date || g.dateSaisie) : null; return d ? (new Date(d).getTime() || 0) : 0; };
if (mode === 'az') rows.sort(function(a, b) { return a.nom.localeCompare(b.nom, 'fr'); });
else if (mode === 'recent') rows.sort(function(a, b) { return lastTs(b) - lastTs(a); });
else rows.sort(function(a, b) { return (b.avg === null ? -1 : b.avg) - (a.avg === null ? -1 : a.avg); });

var h = '<div class="nt-page">';
h += '<div class="nt-hero"><div class="nt-hero-main">';
h += '<div class="nt-hero-top"><div class="nt-hero-title"><h1>Notes</h1><p>' + liste.length + ' mati\u00e8re' + (liste.length > 1 ? 's' : '') + ' \u00b7 ' + totalNotes + ' note' + (totalNotes > 1 ? 's' : '') + ' \u00b7 sur ' + nbSur + '</p></div></div>';
h += '<div class="nt-tris">';
['A001', 'A002', 'A003'].forEach(function(c) { h += '<div class="nt-tri' + (c === triActuel ? ' on' : '') + '" data-tri="' + c + '">' + triLabels[c] + '</div>'; });
h += '</div>';
h += '<div class="nt-stats">';
h += '<div class="nt-stat"><div class="nt-sl">Moyenne g\u00e9n\u00e9rale</div><div class="nt-sv">' + fmt(moyTri) + '</div></div>';
h += '<div class="nt-stat"><div class="nt-sl">Moyenne annuelle</div><div class="nt-sv">' + fmt(moyAn) + '</div></div>';
h += '<div class="nt-stat"><div class="nt-sl">Meilleure</div><div class="nt-sv">' + fmt(best ? best.avg : null) + '</div>' + (best ? '<div class="nt-ss">' + ntEsc(best.nom) + '</div>' : '') + '</div>';
h += '</div></div>';
h += '<div class="nt-hero-side">';
h += '<div class="nt-side-h">Mati\u00e8res <span class="nt-count">' + liste.length + '</span></div><div class="nt-avatars">';
sorted.slice(0, 8).forEach(function(x) { var b = ntBand(x.avg); h += '<span class="nt-av" style="border-color:' + b.c1 + ';color:' + b.c1 + ';background:' + b.bg + ';" title="' + ntEsc(x.nom) + '">' + ntEsc(ntInit(x.nom)) + '</span>'; });
if (sorted.length > 8) h += '<span class="nt-av more">+' + (sorted.length - 8) + '</span>';
if (!sorted.length) h += '<span class="nt-muted">Aucune moyenne</span>';
h += '</div>';
h += '<div class="nt-side-h" style="margin-top:6px;">R\u00e9sum\u00e9</div>';
var tot = sorted.length;
h += '<div class="nt-seg">';
if (tot) {
if (nHi) h += '<span style="width:' + (nHi / tot * 100) + '%;background:linear-gradient(90deg,#2fb99a,#5fd3b4);"></span>';
if (nMid) h += '<span style="width:' + (nMid / tot * 100) + '%;background:#f5c95a;"></span>';
if (nLow) h += '<span style="width:' + (nLow / tot * 100) + '%;background:#ef8588;"></span>';
}
h += '</div>';
h += '<div class="nt-legend"><span><i style="background:#2fb99a"></i>\u2265 12 \u00b7 ' + nHi + '</span><span><i style="background:#f5c95a"></i>10\u201312 \u00b7 ' + nMid + '</span><span><i style="background:#ef8588"></i>&lt; 10 \u00b7 ' + nLow + '</span></div>';
h += '</div></div>';

if (!liste.length) {
h += '<div class="nt-empty">Aucune note pour ce trimestre</div>';
} else {
h += '<div class="nt-cols"><section><div class="nt-sec-head"><div class="nt-sec-title">Mati\u00e8res</div><div class="nt-sort" id="ntSort">' + NT_ICO.filter + 'Tri : ' + modeLabel + '</div></div><div class="nt-rows">';
rows.forEach(function(r) {
var band = ntBand(r.avg);
var diff = (r.avg !== null && moyTri !== null) ? r.avg - moyTri : null;
var masques = cache[r.nom] || [];
var chips = [];
r.notes.forEach(function(grade, gi) {
var gv = grade.valeur, ns = grade.noteSur || 20, isNS = grade.nonSignificatif === true;
var ov = parseFloat(String(gv).replace(',', '.'));
var dv = gv, dm = ns;
if (convert && !isNS && !isNaN(ov)) { dv = ((ov / ns) * nbSur).toFixed(2).replace('.', ','); dm = nbSur; }
var gb = ntBand(isNaN(ov) ? null : ov / ns * 20);
var coefTxt = (grade.coef && grade.coef !== '1' && grade.coef !== 1) ? '<small>\u00d7' + ntEsc(grade.coef) + '</small>' : '';
chips.push('<span class="nt-chip' + (masques.indexOf(gi) !== -1 ? ' off' : '') + '"><i style="background:' + gb.c1 + '"></i>' + (isNS ? '(' + ntEsc(gv) + '/' + ns + ')' : ntEsc(dv) + '<small>/' + dm + '</small>') + coefTxt + '</span>');
});
var shown = chips.slice(0, 5).join('');
if (chips.length > 5) shown += '<span class="nt-chip more">+' + (chips.length - 5) + '</span>';
if (!r.off) {
var sg = simu[r.nom] || [], se = simuAct[r.nom] || [];
sg.forEach(function(sm, si) { if (se[si] !== false) { var sb = ntBand(parseFloat(sm.value) / parseFloat(sm.max) * 20); shown += '<span class="nt-chip sim"><i style="background:' + sb.c1 + '"></i>' + ntEsc(sm.value) + '<small>/' + ntEsc(sm.max) + ' sim.</small></span>'; } });
}
if (!shown) shown = '<span class="nt-muted">Pas encore de note</span>';
h += '<div class="nt-row' + (r.off ? ' off' : '') + '" data-subject="' + ntEsc(r.nom) + '">';
h += '<div class="nt-badge" style="background:' + band.bg + ';">' + ntHex(r.avg === null ? '\u2014' : fmt(r.avg), band) + '</div>';
h += '<div class="nt-rmain"><div class="nt-rname">' + ntEsc(r.nom) + '</div><div class="nt-rmeta">' + r.nb + ' note' + (r.nb > 1 ? 's' : '') + (r.off ? ' \u00b7 d\u00e9sactiv\u00e9e' : '') + '</div></div>';
if (diff !== null) h += '<div class="nt-delta ' + (diff > 0.005 ? 'up' : diff < -0.005 ? 'down' : 'eq') + '">' + (diff > 0.005 ? '+' : '') + cv(diff).toFixed(2) + '</div>';
h += '<div class="nt-chips">' + shown + '</div></div>';
});
h += '</div></section>';

h += '<section><div class="nt-sec-head"><div class="nt-sec-title">Moyennes</div></div><div class="nt-card nt-chart"><div class="nt-bars">';
sorted.forEach(function(x) {
var p = Math.max(0, Math.min(100, x.avg / 20 * 100)), b = ntBand(x.avg);
var bar = '<div class="nt-bf" style="width:' + p + '%;background:linear-gradient(90deg,' + b.c1 + ',' + b.c2 + ');">' + (p >= 16 ? fmt(x.avg) : '') + '</div>' + (p < 16 ? '<span class="nt-bv" style="left:calc(' + p + '% + 8px);">' + fmt(x.avg) + '</span>' : '');
h += '<div class="nt-bar-row" data-subject="' + ntEsc(x.nom) + '"><div class="nt-bl">' + ntEsc(x.nom) + '</div><div class="nt-bt">' + bar + '</div></div>';
});
if (moyTri !== null) h += '<div class="nt-mark" style="left:calc(var(--lw) + 10px + (100% - var(--lw) - 10px) * ' + (Math.max(0, Math.min(20, moyTri)) / 20).toFixed(4) + ');"></div>';
h += '</div><div class="nt-axis"><span></span><div>';
[0, 0.25, 0.5, 0.75, 1].forEach(function(k, ki) { h += '<span style="left:' + (k * 100) + '%;' + (ki === 0 ? '' : ki === 4 ? 'transform:translateX(-100%);' : 'transform:translateX(-50%);') + '">' + (Math.round(k * nbSur * 10) / 10) + '</span>'; });
h += '</div></div>';
if (moyTri !== null) h += '<div class="nt-ch-legend"><i></i>Moyenne g\u00e9n\u00e9rale ' + fmt(moyTri) + '</div>';
h += '</div></section></div>';
}
h += '</div>';
cont.innerHTML = h;
cont.querySelectorAll('[data-subject]').forEach(function(el) {
el.addEventListener('click', function() { voirNotesMatiere(this.getAttribute('data-subject')); });
});
cont.querySelectorAll('.nt-tri').forEach(function(el) {
el.addEventListener('click', function() { triActuel = this.getAttribute('data-tri'); notes(); });
});
var sortBtn = document.getElementById('ntSort');
if (sortBtn) sortBtn.addEventListener('click', function() {
var order = ['moy', 'az', 'recent'];
window.__ntSort = order[(order.indexOf(window.__ntSort || 'moy') + 1) % order.length];
notes();
});
}
function voirNotesMatiere(matiere) {
var cont = document.getElementById('ed-content');
if (!cont) return;
vuePrec = 'notes';
var nbSur = parseFloat(sur) || 20;
var convert = nbSur !== 20;
var cv = function(v) { return convert ? v / 20 * nbSur : v; };
var notesMatiere = notesOrig.filter(function(n) { return n.libelleMatiere === matiere && n.codePeriode === triActuel; });
var affichageTri = notesMatiere.length > 0 && tris[triActuel] ? tris[triActuel].nom : 'Toutes les p\u00e9riodes';
if (!notesMatiere.length) notesMatiere = notesOrig.filter(function(n) { return n.libelleMatiere === matiere; });
var inTri = tris[triActuel] && tris[triActuel].matieres[matiere];
var avg = inTri ? moyMatiereAvecSimu(matiere, triActuel) : null;
var moyTri = tris[triActuel] ? moyTriAvecSimu(triActuel) : null;
var band = ntBand(avg);
var masques = cache[matiere] || [];
var simGrades = simu[matiere] || [], enabSim = simuAct[matiere] || [];
var coefTotal = 0;
notesMatiere.forEach(function(g, i) { if (masques.indexOf(i) === -1 && !g.nonSignificatif && g.valeur && !isNaN(parseFloat(String(g.valeur).replace(',', '.')))) coefTotal += coefNote(g); });
simGrades.forEach(function(s, i) { if (enabSim[i] !== false) coefTotal += parseFloat(s.coef) || 1; });
var diff = (avg !== null && moyTri !== null) ? avg - moyTri : null;
var q = ntEsc(matiere);

var h = '<div class="nt-page">';
h += '<div class="nt-back" id="retour-notes">' + NT_ICO.back + 'Notes</div>';
h += '<div class="nt-hero"><div class="nt-hero-main">';
h += '<div class="nt-hero-top">' + '<div class="nt-bigbadge" style="background:' + band.bg + ';">' + ntHex(avg === null ? '\u2014' : (cv(avg)).toFixed(2), band, 'lg') + '</div>' + '<div class="nt-hero-title"><h1>' + q + '</h1><p>' + ntEsc(affichageTri) + '</p></div></div>';
h += '<div class="nt-stats">';
h += '<div class="nt-stat"><div class="nt-sl">Moyenne</div><div class="nt-sv">' + (avg === null ? '\u2014' : cv(avg).toFixed(2)) + '</div></div>';
h += '<div class="nt-stat"><div class="nt-sl">\u00c9valuations</div><div class="nt-sv">' + notesMatiere.length + '</div></div>';
h += '<div class="nt-stat"><div class="nt-sl">Coeff. total</div><div class="nt-sv">' + (Math.round(coefTotal * 10) / 10) + '</div></div>';
if (diff !== null) h += '<div class="nt-stat"><div class="nt-sl">vs g\u00e9n\u00e9rale</div><div class="nt-sv" style="color:' + (diff >= 0 ? '#17805f' : '#c23b3b') + ';">' + (diff > 0 ? '+' : '') + cv(diff).toFixed(2) + '</div></div>';
h += '</div>';
h += '<div class="nt-actions"><div class="nt-btn" id="ajoutSimuBtn">' + NT_ICO.plus + 'Note simul\u00e9e</div>';
if (simGrades.length) h += '<div class="nt-btn danger" id="viderSimuBtn">' + NT_ICO.trash + 'Effacer les simul\u00e9es</div>';
h += '</div></div></div>';

h += '<div class="nt-sec-head" style="margin-top:26px;"><div class="nt-sec-title">\u00c9valuations</div></div>';
if (notesMatiere.length === 0 && !simGrades.length) {
h += '<div class="nt-empty">Aucune note</div>';
} else {
h += '<div class="nt-card nt-glist">';
notesMatiere.forEach(function(grade, i) {
var gv = grade.valeur, ns = grade.noteSur || 20, isNS = grade.nonSignificatif === true, ov = parseFloat(String(gv).replace(',', '.'));
var dateStr = grade.date || grade.dateSaisie, fd = dateStr ? new Date(dateStr).toLocaleDateString('fr-FR') : 'Date inconnue';
var comment = decodeTexte(grade.commentaire || '');
var dv = gv, dm = ns;
if (convert && !isNS && !isNaN(ov)) { dv = ((ov / ns) * nbSur).toFixed(2).replace('.', ','); dm = nbSur; }
var gb = ntBand(isNaN(ov) ? null : ov / ns * 20);
var estMasque = masques.indexOf(i) !== -1;
var prof = '';
if (profNom && grade.professeurs && grade.professeurs.length > 0) { var p = grade.professeurs[0]; prof = ' \u00b7 ' + (p.prenom ? p.prenom.charAt(0) + '. ' : '') + p.nom; }
h += '<div class="nt-grade' + (estMasque ? ' mask' : '') + '">';
h += '<div class="nt-badge" style="background:' + gb.bg + ';">' + ntHex(isNS ? 'NS' : ntEsc(isNaN(ov) ? gv : dv), gb, 'sm') + '</div>';
h += '<div class="nt-gm"><div class="nt-gv">' + (isNS ? '(' + ntEsc(gv) + '/' + ns + ')' : ntEsc(dv) + '<span>/' + dm + '</span>') + (estMasque ? '<span class="nt-tag">masqu\u00e9e</span>' : '') + '</div>';
h += '<div class="nt-gd">' + fd + ntEsc(prof) + '</div>';
if (comment) h += '<div class="nt-gc">' + comment + '</div>';
h += '</div><div class="nt-gr"><span class="nt-coef">coef. ' + ntEsc(grade.coef || 1) + '</span>';
h += '<div class="masquer-note-btn nt-mini" data-subject="' + q + '" data-index="' + i + '">' + (estMasque ? NT_ICO.eye + ' D\u00e9masquer' : NT_ICO.eyeoff + ' Masquer') + '</div></div></div>';
});
simGrades.forEach(function(sim, s) {
var sb = ntBand(parseFloat(sim.value) / parseFloat(sim.max) * 20);
var actif = enabSim[s] !== false;
h += '<div class="sim-grade-row nt-grade nt-sim' + (actif ? '' : ' mask') + '" data-subject="' + q + '" data-simidx="' + s + '">';
h += '<div class="nt-badge" style="background:' + sb.bg + ';">' + ntHex(ntEsc(sim.value), sb, 'sm') + '</div>';
h += '<div class="nt-gm"><div class="nt-gv">' + ntEsc(sim.value) + '<span>/' + ntEsc(sim.max) + '</span><span class="nt-tag">simul\u00e9e</span></div><div class="nt-gd">coef. ' + ntEsc(sim.coef) + '</div></div>';
h += '<div class="nt-gr"><label class="check" style="margin:0;"><input type="checkbox" class="sim-active-cb" data-subject="' + q + '" data-simidx="' + s + '" ' + (actif ? 'checked' : '') + '><span class="box"><svg width="9" height="8" viewBox="0 0 10 8"><path d="M1 4l2.5 2.5L9 1" stroke="currentColor" stroke-width="1.6" fill="none"/></svg></span>Activer</label>';
h += '<div class="sim-suppr-btn nt-mini" data-subject="' + q + '" data-simidx="' + s + '">' + NT_ICO.trash + ' Supprimer</div></div></div>';
});
h += '</div>';
}
h += '</div>';
cont.innerHTML = h;
document.getElementById('retour-notes').addEventListener('click', function() { notes(); });
document.getElementById('ajoutSimuBtn').addEventListener('click', function() { modalAjoutSimu(matiere); });
document.querySelectorAll('.masquer-note-btn').forEach(function(btn) {
btn.addEventListener('click', function(e) {
e.stopPropagation();
window.basculerMasque(this.getAttribute('data-subject'), parseInt(this.getAttribute('data-index')));
});
});
document.querySelectorAll('.sim-active-cb').forEach(function(cb) {
cb.addEventListener('change', function() {
var sn = this.getAttribute('data-subject');
var idx = parseInt(this.getAttribute('data-simidx'));
if (!simuAct[sn]) simuAct[sn] = [];
simuAct[sn][idx] = this.checked;
localStorage.setItem('ed_enabledSimulated', JSON.stringify(simuAct));
voirNotesMatiere(sn);
});
});
document.querySelectorAll('.sim-suppr-btn').forEach(function(btn) {
btn.addEventListener('click', function(e) {
e.stopPropagation();
var sn = this.getAttribute('data-subject');
var idx = parseInt(this.getAttribute('data-simidx'));
if (confirm('Supprimer cette note simulee ?')) {
if (!simu[sn]) return;
simu[sn].splice(idx, 1);
if (simuAct[sn]) simuAct[sn].splice(idx, 1);
localStorage.setItem('ed_simulatedGrades', JSON.stringify(simu));
localStorage.setItem('ed_enabledSimulated', JSON.stringify(simuAct));
voirNotesMatiere(sn);
}
});
});
var viderBtn = document.getElementById('viderSimuBtn');
if (viderBtn) viderBtn.addEventListener('click', function() {
if (confirm('Effacer toutes les notes simulees pour cette matiere ?')) {
simu[matiere] = [];
simuAct[matiere] = [];
localStorage.setItem('ed_simulatedGrades', JSON.stringify(simu));
localStorage.setItem('ed_enabledSimulated', JSON.stringify(simuAct));
voirNotesMatiere(matiere);
}
});
}
function modalAjoutSimu(matiere) {
var modal = document.createElement('div');
modal.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(20,35,45,0.45);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);z-index:10000001;display:flex;align-items:center;justify-content:center;';
var contenu = document.createElement('div');
contenu.style.cssText = "background:#fff;border-radius:24px;padding:24px;max-width:380px;width:90%;box-shadow:0 30px 60px rgba(20,35,45,.25);font-family:'Inter',system-ui,sans-serif;color:#1d2b36;";
contenu.innerHTML = `<style>#simValeur,#simMax,#simCoef{width:100%;padding:11px 12px;border:1px solid #dbe4e8;border-radius:12px;font:inherit;font-size:14px;background:#f7fafb;color:#1d2b36;outline:none;box-sizing:border-box;}#simValeur:focus,#simMax:focus,#simCoef:focus{border-color:#2fb99a;background:#fff;}.sim-lbl{display:block;margin-bottom:5px;font-size:12px;font-weight:600;color:#5b6b78;}</style>
<h2 style="font-size:19px;font-weight:800;color:#14232d;margin:0 0 16px;">Note simul\u00e9e</h2>
<div style="margin-bottom:12px;"><label class="sim-lbl">Note obtenue</label><input type="number" id="simValeur" step="0.01" min="0"></div>
<div style="margin-bottom:12px;"><label class="sim-lbl">Note sur</label><input type="number" id="simMax" step="0.01" min="0" value="20"></div>
<div style="margin-bottom:12px;"><label class="sim-lbl">Coefficient</label><input type="number" id="simCoef" step="0.01" min="0" value="1"></div>
<div style="display:flex;gap:10px;margin-top:18px;"><div id="simSauve" class="nt-btn solid" style="flex:1;justify-content:center;">Ajouter</div><div id="simAnnule" class="nt-btn ghost" style="flex:1;justify-content:center;">Annuler</div></div>`;
modal.appendChild(contenu);
document.body.appendChild(modal);
modal.onclick = function(e) { if (e.target === modal) modal.remove(); };
document.getElementById('simAnnule').addEventListener('click', function() { modal.remove(); });
document.getElementById('simSauve').addEventListener('click', function() {
var val = parseFloat(document.getElementById('simValeur').value), max = parseFloat(document.getElementById('simMax').value), coef = parseFloat(document.getElementById('simCoef').value);
if (isNaN(val) || isNaN(max) || isNaN(coef)) { alert('invalide'); return; }
if (val < 0 || max <= 0 || coef <= 0) { alert('faut pas abuser quand meme'); return; }
if (val > max) { alert('La note ne peut depasser le max'); return; }
if (!simu[matiere]) simu[matiere] = [];
if (!simuAct[matiere]) simuAct[matiere] = [];
simu[matiere].push({ value: val, max: max, coef: coef });
simuAct[matiere].push(true);
localStorage.setItem('ed_simulatedGrades', JSON.stringify(simu));
localStorage.setItem('ed_enabledSimulated', JSON.stringify(simuAct));
modal.remove();
voirNotesMatiere(matiere);
});
}
function devoirs() {
var cont = document.getElementById('ed-content');
if (!cont) return;
window.__cdt = window.__cdt || { month: null, selected: null };
var S = window.__cdt;
if (!S.month) { S.month = new Date(); S.month.setDate(1); }
if (!S.selected) {
var d0 = new Date(); d0.setHours(0,0,0,0);
var dow = d0.getDay();
if (dow === 5) d0.setDate(d0.getDate() + 3);
else if (dow === 6) d0.setDate(d0.getDate() + 2);
else d0.setDate(d0.getDate() + 1);
S.selected = d0;
}
var cdtCurrentMonth = S.month;
var cdtSelectedDate = S.selected;
var overrides = {};
try { overrides = JSON.parse(sessionStorage.getItem('ed_cdt_cache') || '{}'); } catch(e) {}
(function(){ for (var dk in cahier) { var arr = cahier[dk] || []; for (var i=0;i<arr.length;i++) { var t=arr[i]; var tid=String(t.idDevoir||t.id); if (overrides[tid] !== undefined) t.effectue = overrides[tid]; } } })();
function saveOverride(tid, fait) { overrides[tid] = fait; try { sessionStorage.setItem('ed_cdt_cache', JSON.stringify(overrides)); } catch(e) {} }
function pad(n){return n<10?'0'+n:''+n}
function dateKey(d){return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())}
function parseDateKey(k){var p=k.split('-');return new Date(+p[0],+p[1]-1,+p[2])}
function isSameDay(a,b){return a&&b&&a.getFullYear()===b.getFullYear()&&a.getMonth()===b.getMonth()&&a.getDate()===b.getDate()}
function moisFr(m){return ['Janvier','F\u00e9vrier','Mars','Avril','Mai','Juin','Juillet','Ao\u00fbt','Septembre','Octobre','Novembre','D\u00e9cembre'][m]}
function escH(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')}
function getWeekStats(){
var now=new Date(); var start=new Date(now); var day=start.getDay(); var diff=start.getDate()-day+(day===0?-6:1);
start.setDate(diff); start.setHours(0,0,0,0);
var end=new Date(start); end.setDate(start.getDate()+6); end.setHours(23,59,59,999);
var total=0,fait=0,maxParJour=0,parJour={};
for(var i=0;i<7;i++){var d=new Date(start);d.setDate(start.getDate()+i);parJour[dateKey(d)]={total:0,fait:0}}
for(var k in cahier){var d=parseDateKey(k);if(d>=start&&d<=end){var dk=dateKey(d);var arr=cahier[k]||[];for(var i=0;i<arr.length;i++){total++;parJour[dk].total++;if(arr[i].effectue===true){fait++;parJour[dk].fait++}}}}
for(var k2 in parJour){if(parJour[k2].total>maxParJour)maxParJour=parJour[k2].total}
return {total:total,fait:fait,reste:total-fait,pct:total?Math.round(fait/total*100):0,maxParJour:maxParJour,parJour:parJour,start:start};
}
function getTomorrowReste(){var d=new Date();d.setDate(d.getDate()+1);var arr=cahier[dateKey(d)]||[];return arr.filter(function(t){return t.effectue!==true}).length}
function getTopMatieres(){
var s=getWeekStats().start,e=new Date(s);e.setDate(s.getDate()+6);var map={};
for(var k in cahier){var d=parseDateKey(k);if(d<s||d>e)continue;var arr=cahier[k]||[];
for(var i=0;i<arr.length;i++){var m=arr[i].matiere||'Autres';if(!map[m])map[m]={count:0,fait:0,jours:{}};map[m].count++;if(arr[i].effectue===true)map[m].fait++;map[m].jours[k]=1}}
var arr2=[];for(var nom in map){arr2.push({nom:nom,count:map[nom].count,fait:map[nom].fait,jours:Object.keys(map[nom].jours).length})}
arr2.sort(function(a,b){return b.count-a.count});
if(arr2.length>3){var rest=arr2.slice(3);arr2.length=3;arr2.push({nom:'Autres',count:rest.reduce(function(s,x){return s+x.count},0),fait:rest.reduce(function(s,x){return s+x.fait},0),jours:rest.reduce(function(s,x){return s+x.jours},0)})}
return arr2;
}
function buildWeekChart(stats){
var days=['Lun','Mar','Mer','Jeu','Ven','Sam','Dim'];var vals=[];var max=0;
for(var i=0;i<7;i++){var d=new Date(stats.start);d.setDate(stats.start.getDate()+i);var v=stats.parJour[dateKey(d)]?stats.parJour[dateKey(d)].total:0;vals.push(v);if(v>max)max=v}
if(max<5)max=5;
var pts=vals.map(function(v,i){return {x:40+i*66.6667,y:209-v/max*195}});
var line='M'+pts[0].x+','+pts[0].y;
for(var i=1;i<pts.length;i++){var a=pts[i-1],b=pts[i],dx=(b.x-a.x)/3;line+=' C'+(a.x+dx)+','+a.y+' '+(b.x-dx)+','+b.y+' '+b.x+','+b.y}
var svg='<svg class="cdt-chart" viewBox="0 0 480 240"><defs><linearGradient id="cdtArea" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#dd8f2d" stop-opacity=".8"/><stop offset="100%" stop-color="#dd8f2d" stop-opacity=".04"/></linearGradient></defs>';
for(var i=0;i<6;i++){var y=209-i*39;svg+='<line x1="30" y1="'+y+'" x2="460" y2="'+y+'" stroke="#e7dbc9"/><text x="20" y="'+(y+3)+'" text-anchor="end" font-size="9" fill="#8a94a0">'+Math.round(max*i/5)+'</text>'}
svg+='<path d="'+line+' L'+pts[6].x+',209 L'+pts[0].x+',209 Z" fill="url(#cdtArea)"/><path d="'+line+'" fill="none" stroke="#d8842c" stroke-width="2.5" stroke-linecap="round"/>';
pts.forEach(function(p){svg+='<circle cx="'+p.x+'" cy="'+p.y+'" r="3.5" fill="#fff" stroke="#d8842c" stroke-width="2"/>'});
days.forEach(function(d,i){svg+='<text x="'+pts[i].x+'" y="230" text-anchor="middle" font-size="9" fill="#8a94a0">'+d+'</text>'});
return svg+'</svg>';
}
function buildCalendar(){
var y=cdtCurrentMonth.getFullYear(),m=cdtCurrentMonth.getMonth(),first=new Date(y,m,1);
var start=first.getDay();start=start===0?6:start-1;
var days=new Date(y,m+1,0).getDate(),prev=new Date(y,m,0).getDate(),today=new Date();today.setHours(0,0,0,0);
var h='<div class="cdt-cal"><div class="cdt-cal-head"><button id="cdtPrev" style="display:flex;align-items:center;justify-content:center;"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg></button><span>'+moisFr(m)+' '+y+'</span><button id="cdtNext" style="display:flex;align-items:center;justify-content:center;"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg></button></div><div class="cdt-cal-grid">';
['L','M','Me','J','V','S','D'].forEach(function(x){h+='<span class="cdt-dow">'+x+'</span>'});
for(var i=start-1;i>=0;i--)h+='<span class="cdt-day dim">'+(prev-i)+'</span>';
for(var d=1;d<=days;d++){var dt=new Date(y,m,d),dk=dateKey(dt),has=!!(cahier[dk]&&cahier[dk].length),cls='cdt-day';if(has)cls+=' att';if(isSameDay(dt,today))cls+=' today';if(cdtSelectedDate&&isSameDay(dt,cdtSelectedDate))cls+=' selected';h+='<span class="'+cls+'" data-dk="'+dk+'">'+d+'</span>'}
var total=start+days,trail=(7-total%7)%7;for(var i=1;i<=trail;i++)h+='<span class="cdt-day dim">'+i+'</span>';
return h+'</div></div>';
}

var cdtDetailCache = {};

function findTaskInCahier(tid) {
  for (var dk in cahier) {
    var arr = cahier[dk] || [];
    for (var i = 0; i < arr.length; i++) {
      if (String(arr[i].idDevoir || arr[i].id) === String(tid)) return arr[i];
    }
  }
  return null;
}

function cdtFetchDay(dateKey) {
  if (!dateKey) return Promise.resolve(null);
  if (cdtDetailCache[dateKey]) return cdtDetailCache[dateKey];

  cdtDetailCache[dateKey] = fetch(
    `https://api.ecoledirecte.com/v3/Eleves/${id}/cahierdetexte/${dateKey}.awp?verbe=get&v=4.101.4`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "X-Token": tok
      },
      body: "data=" + encodeURIComponent(JSON.stringify({}))
    }
  )
    .then(function (r) { return r.json(); })
    .then(function (json) {
      var mats = (json && json.data && json.data.matieres) || [];
      mats.forEach(function (m) {
        var a = m.aFaire;
        if (!a) return;
        for (var dk in cahier) {
          (cahier[dk] || []).forEach(function (t) {
            if (String(t.idDevoir || t.id) === String(a.idDevoir || a.id)) {
              t.contenu = a.contenu || '';
              t.contenuDeSeance =
                (a.contenuDeSeance && a.contenuDeSeance.contenu) || '';
              t.nomProf = m.nomProf || t.nomProf;
              t.rendreEnLigne = a.rendreEnLigne;
              t.documents = a.documents || [];
              t.ressourceDocuments = a.ressourceDocuments || [];
              t.liensManuel = a.liensManuel || [];
            }
          });
        }
      });
      return json;
    })
    .catch(function () { return null; });

  return cdtDetailCache[dateKey];
}


function buildSelectedList(){
if(!cdtSelectedDate)return '<div class="cdt-card"><div class="cdt-empty">Choisis un jour dans le calendrier.</div></div>';
var dk=dateKey(cdtSelectedDate);var tasks=cahier[dk]||[];
var h='<div class="cdt-card"><div class="cdt-card-head"><h2>Cahier de texte</h2></div><p class="cdt-module" style="margin-top:-10px;">Devoirs du '+cdtSelectedDate.getDate()+' '+moisFr(cdtSelectedDate.getMonth()).toLowerCase()+' '+cdtSelectedDate.getFullYear()+'</p>';
if(!tasks.length)return h+'<div class="cdt-empty">Aucun devoir ce jour-l\u00e0.</div></div>';
tasks.forEach(function(t){
var fait=t.effectue===true;var faitIcon=fait?'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21.801 10A10 10 0 1 1 17 3.335"/><path d="m9 11 3 3L22 4"/></svg>':'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="m15 9-6 6"/><path d="m9 9 6 6"/></svg>';var type=t.interrogation?'\u00c9VALUATION':'Devoir';
var tid=String(t.idDevoir||t.id);
var contenu=decodeTexte(typeof t.contenu==='string'?t.contenu:'');
h+='<div class="cdt-sched-item" data-tid="'+escH(tid)+'" data-dk="'+escH(dk)+'">';
h+='<div class="cdt-sched-main">';
h+='<div class="cdt-date-blk"><b>'+cdtSelectedDate.getDate()+'</b><i>'+moisFr(cdtSelectedDate.getMonth()).slice(0,3).toLowerCase()+'</i></div>';
h+='<div class="cdt-sched-mid"><h3>'+escH(t.matiere||'Autre')+'</h3></div>';
h+='<div class="cdt-times">'+type+'<br><span style="color:'+(fait?'#35a965':'#dd8f2d')+';font-weight:650">'+(fait?'Fait':'\u00c0 faire')+'</span></div>';
h+='<button class="cdt-mark-btn" data-id="'+escH(tid)+'" data-done="'+fait+'">'+(fait?'Annuler':'Marquer fait')+'</button>';
h+='</div>';
h+='<div class="cdt-details-panel"><div class="cdt-details-content"><strong>D\u00e9tails</strong><div class="cdt-details-text">'+(contenu?escH(contenu):'Aucun d\u00e9tail.')+'</div>'+'</div></div>';
h+='</div>';
});
return h+'</div>';
}
function render(){
var cont = document.getElementById('ed-content');
if (cont) { cont.style.overflow = 'hidden'; }
var stats=getWeekStats(),tom=getTomorrowReste(),now=new Date(),start=getWeekStats().start,end=new Date(start);end.setDate(start.getDate()+6);
var h='<div class="cdt-wrap"><div class="cdt-welcome"><div><h1>Cahier de Texte</h1><p>'+tom+' devoir'+(tom>1?'s':'')+' restant'+(tom>1?'s':'')+' pour demain</p></div><div class="cdt-stats"><div class="cdt-stat"><div class="cdt-row"><span class="cdt-num">'+stats.fait+'</span></div><div class="cdt-lbl">fait cette semaine</div></div><div class="cdt-stat"><div class="cdt-row"><span class="cdt-num">'+stats.maxParJour+'</span></div><div class="cdt-lbl">max par jour</div></div><div class="cdt-stat"><div class="cdt-row"><span class="cdt-num">'+stats.reste+'</span></div><div class="cdt-lbl">\u00e0 terminer</div></div></div></div>';
h+='<div class="cdt-grid-mid"><div class="cdt-card"><h2>Devoirs hebdomadaires</h2><p class="cdt-module">Cette semaine, du '+start.getDate()+' au '+end.getDate()+' '+moisFr(end.getMonth()).toLowerCase()+'</p><div class="cdt-track"><div class="cdt-fill" style="width:'+stats.pct+'%"></div></div><p class="cdt-pct">'+stats.pct+'% termin\u00e9</p>'+buildWeekChart(stats)+'<p class="cdt-pct">devoirs par jour</p></div><div class="cdt-card"><div class="cdt-card-head"><h2>Calendrier</h2></div><p class="cdt-att-sub">Choisis un jour pour voir les devoirs.</p>'+buildCalendar()+'</div><div id="cdtListe">'+buildSelectedList()+'</div></div>';
h+='<div class="cdt-grid-bot" style="grid-template-columns:1fr;"><div class="cdt-card"><h2>Mati\u00e8res les plus pr\u00e9sentes cette semaine</h2>'+buildTopMatieresHtml()+'</div></div></div>';
cont.innerHTML=h;bind();
if (cont) { setTimeout(function(){ cont.style.overflow = ''; }, 0); }
}
function buildTopMatieresHtml(){
var arr=getTopMatieres();
if(!arr.length)return '<div class="cdt-empty">Aucun devoir cette semaine.</div>';
return '<div class="cdt-inst-grid">'+arr.map(function(m){return '<div class="cdt-inst"><b>'+escH(m.nom)+'</b><small>'+m.jours+' fois cette semaine</small><button class="cdt-btn solid">'+escH(m.nom.toUpperCase())+'</button><button class="cdt-btn outline">'+m.fait+'/'+m.count+' devoirs</button></div>'}).join('')+'</div>';
}
function bind(){
var prev=document.getElementById('cdtPrev'),next=document.getElementById('cdtNext');
if(prev)prev.addEventListener('click',function(e){e.stopPropagation();cdtCurrentMonth.setMonth(cdtCurrentMonth.getMonth()-1);S.month=cdtCurrentMonth;render()});
if(next)next.addEventListener('click',function(e){e.stopPropagation();cdtCurrentMonth.setMonth(cdtCurrentMonth.getMonth()+1);S.month=cdtCurrentMonth;render()});
cont.querySelectorAll('.cdt-day[data-dk]').forEach(function(el){el.addEventListener('click',function(e){e.stopPropagation();cdtSelectedDate=parseDateKey(this.getAttribute('data-dk'));S.selected=cdtSelectedDate;render()})});
cont.querySelectorAll('.cdt-sched-item').forEach(function(item){
  item.addEventListener('click', function(e){
    if (e.target.closest('.cdt-mark-btn')) return;
    var p = item.querySelector('.cdt-details-panel');
    var open = p.classList.contains('open');
    cont.querySelectorAll('.cdt-details-panel.open').forEach(function(x){
      x.classList.remove('open');
      var c = x.closest('.cdt-sched-item'); if (c) c.classList.remove('expanded');
    });
    if (open) return;
    p.classList.add('open');
    item.classList.add('expanded');
    
    var tid = item.getAttribute('data-tid');
    var dk  = item.getAttribute('data-dk');
    var txtEl = p.querySelector('.cdt-details-text');
    if (!txtEl || !dk) return;
    var task = findTaskInCahier(tid);
    if (task && (task.contenu || task.contenuDeSeance)) {
      var h = '';
      if (task.contenu)          h += decodeTexte(task.contenu);
      if (task.contenuDeSeance)  h += (h ? '<hr>' : '') + decodeTexte(task.contenuDeSeance);
      txtEl.innerHTML = h || 'Aucun d\u00e9tail.';
      return;
    }
    txtEl.textContent = 'Chargement\u2026';
    cdtFetchDay(dk).then(function(){
      var t2 = findTaskInCahier(tid);
      var h2 = '';
      if (t2 && t2.contenu)         h2 += decodeTexte(t2.contenu);
      if (t2 && t2.contenuDeSeance) h2 += (h2 ? '<hr>' : '') + decodeTexte(t2.contenuDeSeance);
      txtEl.innerHTML = h2 || 'Aucun d\u00e9tail.';
    });
  });
});
cont.querySelectorAll('.cdt-mark-btn').forEach(function(btn){btn.addEventListener('click',function(e){e.stopPropagation();marquerOptimiste(this.getAttribute('data-id'),this.getAttribute('data-done')!=='true')})});
}
function marquerOptimiste(tid, fait) {
for (var dk in cahier) { var arr=cahier[dk]||[]; for (var i=0;i<arr.length;i++) { if (String(arr[i].idDevoir||arr[i].id)===String(tid)) { arr[i].effectue = fait; break; } } }
saveOverride(tid, fait);
var _sc = document.querySelector('#ed-widget .m-container'); var _scTop = _sc ? _sc.scrollTop : 0; var _openIds = [];
document.querySelectorAll('.cdt-sched-item.expanded').forEach(function(x) { _openIds.push(x.getAttribute('data-tid')); });
render();
_openIds.forEach(function(t) { var it = document.querySelector('.cdt-sched-item[data-tid="' + t + '"]'); if (it) it.click(); });
if (_sc) _sc.scrollTop = _scTop;
majCountsSide();
var bodyObj = fait ? { idDevoirsEffectues: [tid], idDevoirsNonEffectues: [] } : { idDevoirsEffectues: [], idDevoirsNonEffectues: [tid] };
var formData = new URLSearchParams();
formData.append("data", JSON.stringify(bodyObj));
fetch('https://api.ecoledirecte.com/v3/Eleves/' + id + '/cahierdetexte.awp?verbe=put&v=4.98.0', { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", "X-Token": tok }, body: formData.toString() })
.catch(function(err) { console.error('sync erreur', err); });
}
render();
}

function carnet2() { viePage('carnet'); }
function edt() {
var cont = document.getElementById('ed-content');
if (!cont) return;
var vue = 'semaine';
var dateChoisie = new Date();
var moisCal = new Date(dateChoisie.getFullYear(), dateChoisie.getMonth(), 1);
var filtre = 'both';
var events = JSON.parse(localStorage.getItem('ed_events') || '[]');
var ROW = 64, START = 8, END = 18;
var MOIS = ['janvier','fevrier','mars','avril','mai','juin','juillet','aout','septembre','octobre','novembre','decembre'];
var MOISC = ['janv','fevr','mars','avr','mai','juin','juil','aout','sept','oct','nov','dec'];
var DOWS = ['LUN','MAR','MER','JEU','VEN','SAM','DIM'];
var trashIc = '<svg width="11" height="11" viewBox="0 0 24 24"><path fill="currentColor" d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/></svg>';
var chevIc = '<svg width="10" height="6" viewBox="0 0 10 6" fill="none"><path d="M1 1l4 4 4-4" stroke="currentColor"></path></svg>';

function saveEvents() { localStorage.setItem('ed_events', JSON.stringify(events)); }
function pad(n) { return n < 10 ? '0' + n : '' + n; }
function dkey(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
function pkey(k) { var p = k.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
function lundiDe(d) { var x = new Date(d); var j = x.getDay(); x.setDate(x.getDate() - j + (j === 0 ? -6 : 1)); x.setHours(0,0,0,0); return x; }
function minDe(str) { var p = str.split(' '); var t = p[1].split(':'); return (+t[0]) * 60 + (+t[1]); }
function fmtHeure(min) { return Math.floor(min / 60) + 'h' + pad(min % 60); }
function fmtDur(min) { if (min % 60 === 0) return (min / 60) + 'h'; if (min < 60) return min + 'min'; return Math.floor(min / 60) + 'h' + pad(min % 60); }
function memeJour(a, b) { return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate(); }

var edtCache = window.__edEdtCache || (window.__edEdtCache = {});
var EDT_CACHE_TTL = 10 * 60 * 1000; 
async function fetchEdt(debut, fin) {
var cacheKey = dkey(debut) + '_' + dkey(fin);
var now = Date.now();

if (typeof window.__edEdtCache === 'undefined') window.__edEdtCache = {};
edtCache = window.__edEdtCache;

if (typeof EDT_CACHE_TTL === 'undefined') EDT_CACHE_TTL = 10 * 60 * 1000;

if (edtCache[cacheKey] && (now - edtCache[cacheKey].time) < EDT_CACHE_TTL) {
  return edtCache[cacheKey].data;
}

try {
  var ls = localStorage.getItem('ed_edt_cache_' + cacheKey);
  if (ls) {
    var cached = JSON.parse(ls);
    if (cached && cached.data && (now - cached.time) < EDT_CACHE_TTL) {
      edtCache[cacheKey] = { data: cached.data, time: cached.time };
      return cached.data;
    }
  }
} catch(e) {}

try {
  var rep = await fetch(`https://api.ecoledirecte.com/v3/E/${id}/emploidutemps.awp?verbe=get&v=4.98.0`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", "X-Token": tok },
    body: "data=" + encodeURIComponent(JSON.stringify({
      dateDebut: dkey(debut),
      dateFin: dkey(fin),
      avecTrous: true
    }))
  });
  var json = await rep.json();
  var data = json.code === 200 && Array.isArray(json.data) ? json.data : [];
  edtCache[cacheKey] = { data: data, time: Date.now() };
  try {
    localStorage.setItem('ed_edt_cache_' + cacheKey, JSON.stringify(edtCache[cacheKey]));
  } catch(e) {}
  return data;
} catch (e) {
  return [];
}
}

function itemsDuJour(cours, dk) {
var out = [];
if (filtre !== 'events') {
cours.forEach(function(c) {
if (/permanence/i.test((c.salle || '') + ' ' + (c.text || '') + ' ' + (c.matiere || ''))) return;
if (c.start_date.split(' ')[0] === dk) out.push({ s: minDe(c.start_date), e: minDe(c.end_date), titre: (c.text || c.matiere || ''), salle: c.salle || '', ann: c.isAnnule === true, type: 'edt' });
});
}
if (filtre !== 'edt') {
events.forEach(function(ev) {
var match = false;
if (ev.repeat === 'always') { match = true; }
else if (!isNaN(parseInt(ev.repeat))) {
var daysDiff = Math.floor((new Date(dk) - new Date(ev.date)) / 86400000);
if (daysDiff >= 0 && daysDiff % parseInt(ev.repeat) === 0) match = true;
}
else { if (ev.date === dk) match = true; }
if (match) out.push({ s: ev.s, e: ev.e, titre: ev.title, type: 'event', id: ev.id });
});
}
out.sort(function(a, b) { return a.s - b.s; });
return out;
}

function titreDate() {
if (vue === 'jour') return dateChoisie.getDate() + ' ' + MOIS[dateChoisie.getMonth()] + ' ' + dateChoisie.getFullYear();
var lun = lundiDe(dateChoisie), dim = new Date(lun); dim.setDate(lun.getDate() + 6);
if (lun.getMonth() === dim.getMonth()) return lun.getDate() + ' \u2013 ' + dim.getDate() + ' ' + MOIS[dim.getMonth()] + ' ' + dim.getFullYear();
return lun.getDate() + ' ' + MOISC[lun.getMonth()] + ' \u2013 ' + dim.getDate() + ' ' + MOIS[dim.getMonth()] + ' ' + dim.getFullYear();
}

function renderJour(cours) {
var dk = dkey(dateChoisie);
var items = itemsDuJour(cours, dk);
var h = '';
for (var hh = START; hh <= END; hh++) {
h += '<div class="edt-hour-line" style="top:' + ((hh - START) * ROW) + 'px"></div>';
h += '<div class="edt-hour-label" style="top:' + ((hh - START) * ROW - 4) + 'px">' + hh + 'h</div>';
}
items.forEach(function(t) {
var top = Math.max(0, (t.s / 60 - START) * ROW + 4);
var height = Math.max(40, (t.e - t.s) / 60 * ROW - 10);
var cls = t.type === 'event' ? 'edt-task yellow' : 'edt-task' + (t.ann ? ' ann' : '');
h += '<div class="' + cls + '" style="top:' + top + 'px;height:' + height + 'px">';
h += '<div class="edt-task-top"><span class="edt-t-title">' + t.titre + (t.ann ? ' (annule)' : '') + '</span><span class="edt-dur">' + fmtDur(t.e - t.s) + '</span></div>';
h += '<div class="edt-t-time">' + fmtHeure(t.s) + '\u2013' + fmtHeure(t.e) + '</div>';
h += '<div class="edt-stack">';
if (t.type === 'edt') { if (t.salle) h += '<span class="edt-badge" style="background:#3f7d8c">' + t.salle + '</span>'; }
else h += '<button class="edt-trash" data-ev="' + t.id + '" title="supprimer">' + trashIc + '</button>';
h += '</div></div>';
});
if (!items.length) h += '<div style="position:absolute;left:74px;right:6px;top:60px;color:#7b7b7b;font-size:12px;text-align:center;">rien ce jour-la</div>';
var body = document.getElementById('edtDayBody');
body.innerHTML = h;
body.style.height = ((END - START + 1) * ROW + 10) + 'px';
}

function renderSemaine(cours) {
var lun = lundiDe(dateChoisie);
var h = '';
for (var i = 0; i < 7; i++) {
var d = new Date(lun); d.setDate(lun.getDate() + i);
var dk = dkey(d);
var items = itemsDuJour(cours, dk);
var auj = memeJour(d, new Date());
h += '<div class="edt-day-col">';
h += '<div class="edt-day-head"><div class="edt-dow">' + DOWS[i] + '</div><div class="edt-dnum">' + (auj ? '<span class="edt-hexnum">' + d.getDate() + '</span>' : d.getDate()) + '</div></div>';
if (!items.length) h += '<div class="edt-chip rest">journee libre</div>';
var prevEnd = null;
items.forEach(function(t) {
if (prevEnd !== null && t.s > prevEnd) { h += '<div class="edt-gap" style="height:' + Math.max(4, Math.round((t.s - prevEnd) * 0.6)) + 'px"></div>'; }
prevEnd = (prevEnd === null) ? t.e : Math.max(prevEnd, t.e);
if (t.type === 'event') h += '<div class="edt-chip yellow"><div class="edt-c-title"><span>' + t.titre + '</span><button class="edt-trash" data-ev="' + t.id + '" title="supprimer">' + trashIc + '</button></div><div class="edt-c-time">' + fmtHeure(t.s) + '</div></div>';
else h += '<div class="edt-chip' + (t.ann ? ' ann' : '') + '"><div class="edt-c-title"><span>' + t.titre + '</span></div><div class="edt-c-time">' + fmtHeure(t.s) + '</div></div>';
});
h += '</div>';
}
document.getElementById('edtWeekView').innerHTML = h;
}

function renderCal() {
var y = moisCal.getFullYear(), m = moisCal.getMonth();
var h = '<div class="edt-cal-top"><div class="edt-big">' + pad(dateChoisie.getDate()) + '</div>';
h += '<div class="edt-cal-nav"><button id="calPrev" style="display:flex;align-items:center;justify-content:center;padding:4px 8px;"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg></button> ' + MOISC[m] + ' ' + y + ' <button id="calNext" style="display:flex;align-items:center;justify-content:center;padding:4px 8px;"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg></button></div></div>';
h += '<div class="edt-cal-grid"><span>L</span><span>M</span><span>M</span><span>J</span><span>V</span><span>S</span><span>D</span>';
var off = new Date(y, m, 1).getDay(); off = off === 0 ? 6 : off - 1;
var prevDays = new Date(y, m, 0).getDate();
for (var i = off - 1; i >= 0; i--) h += '<span class="edt-d dim">' + (prevDays - i) + '</span>';
var dim = new Date(y, m + 1, 0).getDate();
for (var d = 1; d <= dim; d++) {
var dt = new Date(y, m, d);
h += '<span class="edt-d' + (memeJour(dt, dateChoisie) ? ' sel' : '') + '" data-dk="' + dkey(dt) + '">' + d + '</span>';
}
h += '</div>';
document.getElementById('edtCal').innerHTML = h;
}

function renderCu(cours) {
var auj = new Date();
var dk = dkey(auj);
var items = itemsDuJour(cours, dk);
var nowMin = auj.getHours() * 60 + auj.getMinutes();
var rows = '', count = 0;
for (var i = 0; i < items.length && count < 4; i++) {
var t = items[i];
if (t.e > nowMin) {
var debut = t.s > nowMin;
var mins = debut ? t.s - nowMin : t.e - nowMin;
rows += '<div class="edt-cu-row"><span class="edt-cu-min">' + mins + ' min</span><span class="edt-cu-name">' + (debut ? 'DEBUT - ' : 'FIN - ') + t.titre + '</span><span class="edt-cu-time">' + fmtHeure(t.s) + '-' + fmtHeure(t.e) + '</span></div>';
count++;
}
}
if (!rows) rows = '<div style="color:#7b7b7b;font-size:11px;">rien pour l\'instant...</div>';
document.getElementById('edtCu').innerHTML = rows;
}

async function charger() {
document.getElementById('edtDateTitle').textContent = titreDate();
document.getElementById('edtViewLabel').textContent = vue === 'jour' ? 'jour' : 'semaine';
document.querySelectorAll('#edtViewMenu button').forEach(function(b) { b.classList.toggle('sel', b.getAttribute('data-view') === vue); });
document.querySelectorAll('#edtFilterMenu button').forEach(function(b) { b.classList.toggle('sel', b.getAttribute('data-f') === filtre); });
document.getElementById('edtDayView').classList.toggle('edt-hidden', vue !== 'jour');
document.getElementById('edtWeekView').classList.toggle('edt-hidden', vue !== 'semaine');


if (vue === 'jour') {
document.getElementById('edtDayBody').innerHTML = '<div class="skel-wrap"><div class="skel-block" style="height:200px"></div><div class="skel-block" style="height:100px;margin-top:20px"></div></div>';
} else {
var _edtWeekView = document.getElementById('edtWeekView'); if (_edtWeekView) _edtWeekView.innerHTML = sklEdtWeek(); 
}
document.getElementById('edtCu').innerHTML = '<div class="skel-line"></div><div class="skel-line short"></div>';

var auj = new Date();
var cacheKey = vue === 'jour' ? dkey(dateChoisie) : (dkey(lundiDe(dateChoisie)) + '_' + dkey(new Date(lundiDe(dateChoisie).getTime() + 6*86400000)));
var now = Date.now();


var cachedData = null;
if (edtCache[cacheKey] && (now - edtCache[cacheKey].time) < EDT_CACHE_TTL) {
cachedData = edtCache[cacheKey].data;
} else {

try {
var lsKey = 'ed_edt_cache_' + cacheKey;
var lsData = localStorage.getItem(lsKey);
if (lsData) {
var parsed = JSON.parse(lsData);
if (now - parsed.time < 24 * 60 * 60 * 1000) { 
cachedData = parsed.data;
edtCache[cacheKey] = { data: cachedData, time: now }; 
}
}
} catch(e){}
}


if (cachedData) {
if (vue === 'jour') {
renderJour(cachedData);
var coursAuj = memeJour(dateChoisie, auj) ? cachedData : (edtCache[dkey(auj)] ? edtCache[dkey(auj)].data : null);
if (coursAuj) renderCu(coursAuj);
} else {
renderSemaine(cachedData);
var lun = lundiDe(dateChoisie);
var dim = new Date(lun); dim.setDate(lun.getDate() + 6);
var coursAuj = (auj >= lun && auj <= dim) ? cachedData : (edtCache[dkey(auj)] ? edtCache[dkey(auj)].data : null);
if (coursAuj) renderCu(coursAuj);
}
renderCal();
}


var needsFetch = !cachedData || (now - (edtCache[cacheKey]?edtCache[cacheKey].time:0)) > 10000; 



var fetchData = async () => {
try {
var freshData = [];
if (vue === 'jour') {
freshData = await fetchEdt(dateChoisie, dateChoisie);
} else {
var lun = lundiDe(dateChoisie);
freshData = await fetchEdt(lun, new Date(lun.getFullYear(), lun.getMonth(), lun.getDate() + 6));
}


try {
localStorage.setItem('ed_edt_cache_' + cacheKey, JSON.stringify({ data: freshData, time: Date.now() }));
} catch(e){}





if (!cachedData) {
if (vue === 'jour') {
renderJour(freshData);
var coursAuj = memeJour(dateChoisie, auj) ? freshData : await fetchEdt(auj, auj);
renderCu(coursAuj);
} else {
renderSemaine(freshData);
var lun = lundiDe(dateChoisie);
var dim = new Date(lun); dim.setDate(lun.getDate() + 6);
var coursAuj = (auj >= lun && auj <= dim) ? freshData : await fetchEdt(auj, auj);
renderCu(coursAuj);
}
renderCal();
}
} catch(e) {
if (!cachedData) {
document.getElementById(vue === 'jour' ? 'edtDayBody' : 'edtWeekView').innerHTML = '<div class="empty-state"><p>Erreur de chargement</p></div>';
}
}
};

fetchData();
}

function modalEvent() {
var modal = document.createElement('div');
modal.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(10,12,16,0.8);backdrop-filter:blur(8px);z-index:10000001;display:flex;align-items:center;justify-content:center;';
var c = document.createElement('div');
c.style.cssText = 'background:#1b1e25;border-radius:14px;padding:24px;max-width:380px;width:90%;border:1px solid rgba(255,255,255,0.16);font-family:Manrope,Inter,sans-serif;';
var optsH = '';
for (var h = 7; h <= 19; h++) optsH += '<option value="' + h + '">' + h + 'h00</option>';
c.innerHTML = '<h2 style="color:#f2f2f2;margin-bottom:14px;font-size:16px;">Ajouter un evenement</h2>'
+ '<div style="margin-bottom:10px;"><label style="color:#e9ecf2;display:block;margin-bottom:3px;font-size:12px;">titre</label><input type="text" id="evTitre" style="width:100%;background:#14161c;border:1px solid rgba(255,255,255,0.16);border-radius:7px;padding:9px 12px;color:#f2f2f2;font:inherit;font-size:13px;"></div>'
+ '<div style="margin-bottom:10px;"><label style="color:#e9ecf2;display:block;margin-bottom:3px;font-size:12px;">date</label><input type="date" id="evDate" value="' + dkey(dateChoisie) + '" style="width:100%;background:#14161c;border:1px solid rgba(255,255,255,0.16);border-radius:7px;padding:9px 12px;color:#f2f2f2;font:inherit;font-size:13px;"></div>'
+ '<div style="margin-bottom:10px;"><label style="color:#e9ecf2;display:block;margin-bottom:3px;font-size:12px;">repetition</label><select id="evRepeat" style="width:100%;background:#14161c;border:1px solid rgba(255,255,255,0.16);border-radius:7px;padding:9px 12px;color:#f2f2f2;font:inherit;font-size:13px;"><option value="none">Aucune</option><option value="always">Tout le temps</option>' + (function(){var o='';for(var i=1;i<=30;i++)o+='<option value="'+i+'">Tous les '+i+' jours</option>';return o;})() + '</select></div>'
+ '<div style="display:flex;gap:10px;margin-bottom:14px;">'
+ '<div style="flex:1;"><label style="color:#e9ecf2;display:block;margin-bottom:3px;font-size:12px;">heure de debut</label><select id="evHeure" style="width:100%;background:#14161c;border:1px solid rgba(255,255,255,0.16);border-radius:7px;padding:9px 12px;color:#f2f2f2;font:inherit;font-size:13px;">' + optsH + '</select></div>'
+ '<div style="flex:1;"><label style="color:#e9ecf2;display:block;margin-bottom:3px;font-size:12px;">duree</label><select id="evDuree" style="width:100%;background:#14161c;border:1px solid rgba(255,255,255,0.16);border-radius:7px;padding:9px 12px;color:#f2f2f2;font:inherit;font-size:13px;"><option value="30">30min</option><option value="60" selected>1h</option><option value="90">1h30</option><option value="120">2h</option><option value="180">3h</option></select></div>'
+ '</div>'
+ '<div style="display:flex;gap:10px;"><button id="evSauve" class="edt-btn yellow" style="flex:1;justify-content:center;">ajouter</button><button id="evAnnule" class="edt-btn" style="flex:1;justify-content:center;">annuler</button></div>';
modal.appendChild(c);
document.body.appendChild(modal);
modal.onclick = function(e) { if (e.target === modal) modal.remove(); };
document.getElementById('evAnnule').onclick = function() { modal.remove(); };
document.getElementById('evSauve').onclick = function() {
var titre = document.getElementById('evTitre').value.trim();
var dateV = document.getElementById('evDate').value;
var heure = parseInt(document.getElementById('evHeure').value);
var duree = parseInt(document.getElementById('evDuree').value);
var repeatVal = document.getElementById('evRepeat').value;
if (!titre || !dateV) { alert('titre et date requis'); return; }
events.push({ id: Date.now(), date: dateV, s: heure * 60, e: heure * 60 + duree, title: titre, repeat: repeatVal });
saveEvents();
modal.remove();
charger();
};
}

cont.innerHTML = '<div class="edt-app">'
+ '<div class="edt-main">'
+ '<div class="edt-topbar"><h1>Emploi du temps</h1></div>'
+ '<section class="edt-panel">'
+ '<div class="edt-controls">'
+ '<h2 id="edtDateTitle"></h2>'
+ '<button class="edt-btn" id="edtTodayBtn">aujourd\'hui</button>'
+ '<div class="edt-dd" id="edtViewDD"><button class="edt-btn" id="edtViewToggle"><span id="edtViewLabel">semaine</span>' + chevIc + '</button>'
+ '<div class="edt-menu" id="edtViewMenu"><button data-view="jour">jour<span class="chk">\u2713</span></button><button data-view="semaine" class="sel">semaine<span class="chk">\u2713</span></button></div></div>'
+ '<div class="edt-dd" id="edtFilterDD"><button class="edt-btn" id="edtFilterToggle"><span id="edtFilterLabel">emploi du temps + evenements</span>' + chevIc + '</button>'
+ '<div class="edt-menu" id="edtFilterMenu"><button data-f="both" class="sel">emploi du temps + evenements<span class="chk">\u2713</span></button><button data-f="edt">emploi du temps<span class="chk">\u2713</span></button><button data-f="events">evenements<span class="chk">\u2713</span></button></div></div>'
+ '<button class="edt-btn yellow" id="edtAddEvent">ajouter un evenement +</button>'
+ '</div>'
+ '<div class="edt-timeline edt-hidden" id="edtDayView"><div id="edtDayBody"></div></div>'
+ '<div class="edt-week" id="edtWeekView"></div>'
+ '</section></div>'
+ '<aside class="edt-right">'
+ '<div class="edt-profile"><div class="edt-p-avatar">' + pren.charAt(0) + nom.charAt(0) + '</div><div><div class="edt-p-name">' + pren + ' ' + nom.toUpperCase() + '</div><div class="edt-p-role">eleve</div></div></div>'
+ '<div class="edt-cal" id="edtCal"></div>'
+ '<div class="edt-cu-card"><div class="edt-cu-head"><span>Aujourd\'hui</span><span>minutes</span></div><div class="edt-cu" id="edtCu"></div></div>'
+ '<div class="edt-cu-card"><div class="edt-cu-head"><span>Infos</span></div><div id="edtInfo" style="font-size:11px;color:#9a9a9a;line-height:1.5;">Chargement...</div></div>'
+ '</aside></div>';

var root = cont.querySelector('.edt-app');
function toggleDD(idv) {
var el = document.getElementById(idv);
var was = el.classList.contains('open');
document.querySelectorAll('.edt-dd.open').forEach(function(d) { d.classList.remove('open'); });
if (!was) el.classList.add('open');
}
document.getElementById('edtViewToggle').addEventListener('click', function(e) { e.stopPropagation(); toggleDD('edtViewDD'); });
document.getElementById('edtFilterToggle').addEventListener('click', function(e) { e.stopPropagation(); toggleDD('edtFilterDD'); });
document.querySelectorAll('#edtViewMenu button').forEach(function(b) {
b.addEventListener('click', function(e) { e.stopPropagation(); vue = this.getAttribute('data-view'); charger(); document.getElementById('edtViewDD').classList.remove('open'); });
});
document.querySelectorAll('#edtFilterMenu button').forEach(function(b) {
b.addEventListener('click', function(e) {
e.stopPropagation();
filtre = this.getAttribute('data-f');
document.getElementById('edtFilterLabel').textContent = { both: 'emploi du temps + evenements', edt: 'emploi du temps', events: 'evenements' }[filtre];
charger();
document.getElementById('edtFilterDD').classList.remove('open');
});
});
document.getElementById('edtTodayBtn').addEventListener('click', function() {
dateChoisie = new Date();
moisCal = new Date(dateChoisie.getFullYear(), dateChoisie.getMonth(), 1);
charger();
});
document.getElementById('edtAddEvent').addEventListener('click', modalEvent);
root.addEventListener('click', function(e) {
var tr = e.target.closest('.edt-trash');
if (tr) {
e.stopPropagation();
var idv = parseInt(tr.getAttribute('data-ev'));
events = events.filter(function(x) { return x.id !== idv; });
saveEvents();
charger();
return;
}
var cp = e.target.closest('#calPrev');
if (cp) { moisCal.setMonth(moisCal.getMonth() - 1); renderCal(); return; }
var cn = e.target.closest('#calNext');
if (cn) { moisCal.setMonth(moisCal.getMonth() + 1); renderCal(); return; }
var dj = e.target.closest('.edt-d[data-dk]');
if (dj) {
dateChoisie = pkey(dj.getAttribute('data-dk'));
moisCal = new Date(dateChoisie.getFullYear(), dateChoisie.getMonth(), 1);
charger();
return;
}
});
if (!window.__edtDocBound) {
window.__edtDocBound = true;
document.addEventListener('click', function() {
document.querySelectorAll('.edt-dd.open').forEach(function(d) { d.classList.remove('open'); });
});
}
charger();
}
function viePage(mode) {
var cont = document.getElementById('ed-content');
if (!cont) return;
var filtre = 'tout';
var recherche = '';
function pad(n) { return n < 10 ? '0' + n : '' + n; }
function auteurNom(a) {
if (!a) return '';
var n = ((a.prenom || '') + ' ' + (a.nom || '')).trim();
if (profNom && n) { var p = n.split(' '); if (p.length >= 2) n = p[0].charAt(0) + '. ' + p[p.length - 1]; }
return n;
}
function estSigne(m) {
if (!m.signature) return false;
var s = Array.isArray(m.signature) ? m.signature : [m.signature];
return s.some(function(x) { return x && (x.dateValidation || x.datevalidation); });
}
var IC = {
correspondance: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"></rect><path d="m22 7-8.99 5.73a2 2 0 0 1-2.02 0L2 7"></path></svg>',
absence: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line><line x1="10" y1="14" x2="14" y2="18"></line><line x1="14" y1="14" x2="10" y2="18"></line></svg>',
retard: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"></circle><polyline points="12 7 12 12 15 14"></polyline></svg>',
cantine: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"></path><path d="M7 2v20"></path><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3zm0 0v7"></path></svg>',
punition: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>',
encouragement: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>'
};
function fmtHD(str) {
var d = new Date(str);
if (isNaN(d)) return { h: '', d: '' };
return { h: d.getHours() + 'h' + pad(d.getMinutes()), d: pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear() };
}
function badgeRecent(str) {
var d = new Date(str);
if (isNaN(d)) return '\u2014';
var now = new Date();
var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
var day = new Date(d.getFullYear(), d.getMonth(), d.getDate());
var diff = Math.round((today - day) / 86400000);
if (diff <= 0) return d.getHours() + 'h';
if (diff === 1) return 'hier';
return 'avant';
}
function previewTxt(s) { return (s || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(); }
function tousEvents() {
  var evts = [];

  // --- Correspondances (carnet) ---
  var corr = (window.__vsCorresp && Array.isArray(window.__vsCorresp))
    ? window.__vsCorresp
    : (typeof carnet2 !== 'undefined' && carnet2 && Array.isArray(carnet2.correspondances) ? carnet2.correspondances : []);
  corr.forEach(function(c) {
    var signe = false;
    if (c.signature) {
      var s = Array.isArray(c.signature) ? c.signature : [c.signature];
      signe = s.some(function(x) { return x && (x.dateValidation || x.datevalidation); });
    }
    var auteurObj = c.auteur || {};
    var auteur = ((auteurObj.prenom || '') + ' ' + (auteurObj.nom || '')).trim();
    evts.push({
      type: 'correspondance',
      titre: 'CORRESPONDANCE',
      auteur: auteur,
      contenu: decodeTexte(c.contenu || c.message || ''),
      date: c.dateCreation || c.date || '',
      signe: signe,
      aSigner: c.isSignatureDemandee === true
    });
  });

  // --- Absences / retards / cantine ---
  var ar = (typeof vie !== 'undefined' && vie && vie.absencesRetards) ? vie.absencesRetards : [];
  ar.forEach(function(a) {
    var te = (a.typeElement || '').toLowerCase();
    var type = 'absence';
    if (te.indexOf('retard') !== -1) type = 'retard';
    else if (te.indexOf('repas') !== -1) type = 'cantine';
    evts.push({
      type: type,
      titre: type === 'retard' ? 'RETARD' : (type === 'cantine' ? 'ABSENCE CANTINE' : 'ABSENCE'),
      auteur: '',
      contenu: decodeTexte(a.libelle || a.motif || ''),
      date: a.date || a.displayDate || a.dateDebut || '',
      justifie: a.justifie
    });
  });

  // --- Sanctions / encouragements ---
  var se = (typeof vie !== 'undefined' && vie && vie.sanctionsEncouragements) ? vie.sanctionsEncouragements : [];
  se.forEach(function(s) {
    var te = (s.typeElement || '').toLowerCase();
    var type = te.indexOf('encourag') !== -1 ? 'encouragement' : 'punition';
    evts.push({
      type: type,
      titre: type === 'encouragement' ? 'ENCOURAGEMENT' : 'PUNITION',
      auteur: s.par || '',
      contenu: decodeTexte(s.libelle || s.motif || ''),
      date: s.date || s.dateSituation || ''
    });
  });

  evts.sort(function(a, b) { return new Date(b.date || 0) - new Date(a.date || 0); });
  return evts;
}
function filtrer(evts) {
var q = recherche.toLowerCase();
return evts.filter(function(ev) {
var okF = true;
if (mode === 'vie') okF = (filtre === 'tout') ? (ev.type !== 'correspondance') : (ev.type === filtre);
else okF = (filtre === 'tout') ? (ev.type === 'correspondance')
         : (filtre === 'nonSignes') ? (ev.type === 'correspondance' && ev.aSigner && !ev.signe)
         : (filtre === 'signes')   ? (ev.type === 'correspondance' && ev.signe)
         : true;
var okQ = !q || (ev.auteur || '').toLowerCase().indexOf(q) !== -1 || (ev.contenu || '').toLowerCase().indexOf(q) !== -1 || (ev.titre || '').toLowerCase().indexOf(q) !== -1;
return okF && okQ;
});
}
function renderList(evts) {
var wrap = document.getElementById('vsList');
if (!wrap) return;
var items = filtrer(evts);
if (!items.length) { wrap.innerHTML = '<div class="vs-empty">rien pour l\'instant...</div>'; return; }
var h = '';
items.forEach(function(ev) {
var fd = fmtHD(ev.date);
var prev = previewTxt(ev.contenu);
h += '<div class="vs-event">';
h += '<div class="vs-ev-icon">' + (IC[ev.type] || IC.correspondance) + '</div>';
h += '<div class="vs-ev-mid">';
h += '<div class="vs-ev-title">' + ev.titre + '</div>';
if (ev.auteur) h += '<div class="vs-ev-sub">' + ev.auteur + '</div>';
h += '<div class="vs-ev-preview">' + prev.slice(0, 140) + '</div>';
h += '<div class="vs-ev-full">' + ev.contenu;
if (ev.type === 'correspondance' && (ev.signe || ev.aSigner)) h += '<div class="vs-ev-extra">' + (ev.signe ? '\u2713 Signe' : '\u25cb En attente de signature') + '</div>';
if (ev.justifie !== undefined && ev.justifie !== null) h += '<div class="vs-ev-extra">' + (ev.justifie ? '\u2713 Justifie' : '\u25cb Non justifie') + '</div>';
h += '</div></div>';
h += '<div class="vs-ev-right"><b>' + fd.h + '</b><span>' + fd.d + '</span></div>';
h += '</div>';
});
wrap.innerHTML = h;
}
function renderRight(evts) {
var now = new Date();
var c = { absence: 0, retard: 0, cantine: 0, correspondance: 0 };
evts.forEach(function(ev) {
var d = new Date(ev.date);
if (!isNaN(d) && d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear() && c[ev.type] !== undefined) c[ev.type]++;
});
var el = document.getElementById('vsStats');
if (el) el.innerHTML = '<div class="vs-stat-row"><span>Correspondances</span><b>' + c.correspondance + '</b></div>';
var rec = document.getElementById('vsRecents');
if (rec) {
var top = evts.slice(0, 3);
if (!top.length) rec.innerHTML = '<div class="vs-empty">rien pour l\'instant...</div>';
else rec.innerHTML = top.map(function(ev) {
return '<div class="vs-rec-row"><span class="vs-rec-badge">' + badgeRecent(ev.date) + '</span><span class="vs-rec-name">' + (ev.auteur || ev.titre) + '</span></div>';
}).join('');
}
}
var opts = mode === 'vie'
? [['tout', 'tout'], ['absence', 'absences'], ['retard', 'retards'], ['cantine', 'absences cantines']]
: [['tout', 'tout'], ['nonSignes', 'non signes'], ['signes', 'signes']];
var titre = mode === 'vie' ? 'Vie Scolaire' : 'carnet de correspondance';
cont.innerHTML = '<div class="vs-app">'
+ '<div class="vs-main">'
+ '<div class="vs-topbar"><h1>' + titre + '</h1><label class="vs-search"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg><input id="vsSearch" placeholder="recherche"></label></div>'
+ '<section class="vs-panel">'
+ '<div class="vs-cardhead"><h2>\u00c9v\u00e9nements</h2>'
+ '<div class="vs-dd" id="vsDD"><button class="vs-dd-btn" id="vsFilterBtn"><span id="vsFilterLabel">tout</span><svg width="10" height="6" viewBox="0 0 10 6" fill="none"><path d="M1 1l4 4 4-4" stroke="currentColor"></path></svg></button>'
+ '<div class="vs-menu" id="vsMenu">' + opts.map(function(o) { return '<button data-f="' + o[0] + '"' + (o[0] === 'tout' ? ' class="sel"' : '') + '>' + o[1] + '<span class="chk">\u2713</span></button>'; }).join('') + '</div></div></div>'
+ '<div id="vsList">' + getSkeleton('list') + '</div>'
+ '</section></div>'
+ '</div>';
var _vsList = document.getElementById('vsList'); if (_vsList) _vsList.innerHTML = sklVsList();
var _vsStats = document.getElementById('vsStats'); if (_vsStats) _vsStats.innerHTML = sklVsStats();
var _vsRecents = document.getElementById('vsRecents'); if (_vsRecents) _vsRecents.innerHTML = sklVsRecents();
var root = cont.querySelector('.vs-app');
async function charger() {
if (!window.__vsCorresp) {
try {
var rep = await fetch(`https://api.ecoledirecte.com/v3/eleves/${id}/eleveCarnetCorrespondance.awp?verbe=get&v=4.98.0`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", "X-Token": tok }, body: "data=" + encodeURIComponent(JSON.stringify({})) });
var json = await rep.json();
window.__vsCorresp = (json.code === 200 && json.data && json.data.correspondances) ? json.data.correspondances : [];
} catch (e) { window.__vsCorresp = []; }
}
var evts = tousEvents();
renderList(evts);
renderRight(evts);
}
document.getElementById('vsSearch').addEventListener('input', function() { recherche = this.value; renderList(tousEvents()); });
document.getElementById('vsFilterBtn').addEventListener('click', function(e) { e.stopPropagation(); document.getElementById('vsDD').classList.toggle('open'); });
document.querySelectorAll('#vsMenu button').forEach(function(b) {
b.addEventListener('click', function(e) {
e.stopPropagation();
filtre = this.getAttribute('data-f');
var lab = opts.filter(function(o) { return o[0] === filtre; })[0];
document.getElementById('vsFilterLabel').textContent = lab ? lab[1] : 'tout';
document.querySelectorAll('#vsMenu button').forEach(function(x) { x.classList.toggle('sel', x.getAttribute('data-f') === filtre); });
renderList(tousEvents());
document.getElementById('vsDD').classList.remove('open');
});
});
root.addEventListener('click', function(e) {
var ev = e.target.closest('.vs-event');
if (ev) ev.classList.toggle('open');
});
if (!window.__vsDocBound) {
window.__vsDocBound = true;
document.addEventListener('click', function() {
document.querySelectorAll('.vs-dd.open').forEach(function(d) { d.classList.remove('open'); });
});
}
charger();
}
function vieScolaire() { viePage('vie'); }
function messagerie() {
var cont = document.getElementById('ed-content');
if (!cont) return;
cont.innerHTML = '<div class="light-wrap"><div class="mui-app"><aside class="mui-side" id="muiSide"><div class="skel-wrap"><div class="skel-line title"></div><div class="skel-line"></div><div class="skel-line short"></div></div></aside><section class="mui-list" id="muiList">' + getSkeleton('list') + '</section><main class="mui-reader" id="muiReader"><div class="skel-wrap"><div class="skel-block" style="height:200px"></div></div></main></div></div>';
var recus = [], envoyes = [], brouillons = [], archives = [];
var dossierActuel = "recus", tagActif = null, recherche = "", msgActuel = null;
var tags = JSON.parse(localStorage.getItem('ed_tags') || '[]');
var msgTags = JSON.parse(localStorage.getItem('ed_msgTags') || '{}');
var starred = JSON.parse(localStorage.getItem('ed_starredMsgs') || '[]');
var TAG_COLORS = ['#35c24e', '#2f6bff', '#a855f7', '#f59e0b', '#f43f5e', '#14b8a6'];
function saveTags() { localStorage.setItem('ed_tags', JSON.stringify(tags)); }
function saveMsgTags() { localStorage.setItem('ed_msgTags', JSON.stringify(msgTags)); }
function saveStarred() { localStorage.setItem('ed_starredMsgs', JSON.stringify(starred)); }
function fixEsc(s) { if (/&lt;\/?[a-z][^&]{0,200}?&gt;/i.test(s) && !/<[a-z][^>]*>/i.test(s)) { var t = document.createElement('textarea'); t.innerHTML = s; return t.value; } return s; }
function decodeBase64(str) {
if (!str) return "";
try { var b = atob(str), bytes = []; for (var i = 0; i < b.length; i++) bytes.push(b.charCodeAt(i) & 0xFF); return fixEsc(new TextDecoder('utf-8').decode(new Uint8Array(bytes))); } catch (e) { return str; }
}
function getExpediteur(msg) {
if (envoyes.indexOf(msg) !== -1 && msg.to && msg.to[0]) return (msg.to[0].prenom || "") + " " + (msg.to[0].nom || "");
if (msg.from) return (msg.from.prenom || "") + " " + (msg.from.nom || "");
return "";
}
function expediteurEstMasque(nom) { return expCache.indexOf(nom.trim()) !== -1; }
function basculerMasqueExpediteur(nom) {
nom = nom.trim();
var idx = expCache.indexOf(nom);
if (idx === -1) expCache.push(nom); else expCache.splice(idx, 1);
localStorage.setItem('ed_maskedSenders', JSON.stringify(expCache));
}
function tousMsgs() { return [].concat(recus, envoyes, brouillons, archives); }
function masquesCount() { return tousMsgs().filter(function(m) { return expediteurEstMasque(getExpediteur(m)); }).length; }
function tagCount(tid) { return tousMsgs().filter(function(m) { return (msgTags[m.id] || []).indexOf(tid) !== -1; }).length; }
function dateCourte(d) { if (!d) return ''; var dt = new Date(d); var mois = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']; return mois[dt.getMonth()] + ' ' + dt.getDate(); }
function avatarColor(nom) { var hsh = 0; for (var i = 0; i < nom.length; i++) hsh = (hsh * 31 + nom.charCodeAt(i)) % 360; return 'hsl(' + hsh + ',45%,45%)'; }
function initials(nom) { var p = nom.trim().split(/\s+/); var s = (p[0] || '?').charAt(0) + ((p[1] || '').charAt(0) || ''); return s.toUpperCase(); }
function modeDe(m) {
if (envoyes.indexOf(m) !== -1) return 'expediteur';
if (brouillons.indexOf(m) !== -1) return 'brouillon';
return 'destinataire';
}
function getMsgs() {
var msgs;
if (tagActif !== null) {
msgs = tousMsgs().filter(function(m) { return (msgTags[m.id] || []).indexOf(tagActif) !== -1; });
} else if (dossierActuel === 'recus') msgs = recus.slice();
else if (dossierActuel === 'envoyes') msgs = envoyes.slice();
else if (dossierActuel === 'brouillons') msgs = brouillons.slice();
else if (dossierActuel === 'archives') msgs = archives.slice();
else if (dossierActuel === 'masques') msgs = tousMsgs().filter(function(m) { return expediteurEstMasque(getExpediteur(m)); });
else msgs = [];
if (dossierActuel !== 'masques') msgs = msgs.filter(function(m) { return !expediteurEstMasque(getExpediteur(m)); });
if (recherche) {
var q = recherche.toLowerCase();
msgs = msgs.filter(function(m) { return getExpediteur(m).toLowerCase().indexOf(q) !== -1 || (m.subject || '').toLowerCase().indexOf(q) !== -1; });
}
return msgs.sort(function(a, b) { return new Date(b.date || 0) - new Date(a.date || 0); });
}
function renderSide() {
var el = document.getElementById('muiSide'); if (!el) return;
var folders = [
['recus', 'inbox', 'Recus', recus.length],
['envoyes', 'send', 'Envoyes', envoyes.length],
['brouillons', 'file', 'Brouillons', brouillons.length],
['masques', 'eyeoff', 'Masquees', masquesCount()],
['spam', 'spam', 'Spam', 0],
['archives', 'trash', 'Archivees', archives.length]
];
var h = '<div class="mui-nav">';
for (var i = 0; i < folders.length; i++) {
var f = folders[i];
var act = (tagActif === null && dossierActuel === f[0]);
h += '<button class="mui-item' + (act ? ' active' : '') + '" data-folder="' + f[0] + '">' + ic(f[1]) + '<span>' + f[2] + '</span><b class="mui-count">' + f[3] + '</b></button>';
}
h += '</div><div>';
h += '<div class="mui-tagshead"><span>tags</span></div>';
for (var t = 0; t < tags.length; t++) {
var tg = tags[t];
var act2 = tagActif === tg.id;
h += '<button class="mui-item' + (act2 ? ' active' : '') + '" data-tag="' + tg.id + '"><i class="mui-dot" style="background:' + tg.color + '"></i><span>' + tg.name + '</span><b class="mui-count">' + tagCount(tg.id) + '</b><span class="mui-deltag-side" data-deltag-side="' + tg.id + '" style="margin-left:4px;color:#8a94a6;cursor:pointer;">' + ic('trash', 'sm') + '</span></button>';
}
h += '<button class="mui-item" id="muiNewTag" style="color:#8a94a6;">' + ic('plus') + '<span>ajouter un tag</span></button>';
h += '</div>';
el.innerHTML = h;
el.querySelectorAll('[data-folder]').forEach(function(b) { b.addEventListener('click', function() { dossierActuel = this.getAttribute('data-folder'); tagActif = null; msgActuel = null; renderSide(); renderList(); renderReader(); }); });
el.querySelectorAll('[data-tag]').forEach(function(b) { b.addEventListener('click', function() { var tid = parseInt(this.getAttribute('data-tag')); tagActif = (tagActif === tid ? null : tid); msgActuel = null; renderSide(); renderList(); renderReader(); }); });
var nt = document.getElementById('muiNewTag'); if (nt) nt.addEventListener('click', function() { modalNouveauTag(); });
el.querySelectorAll('.mui-deltag-side').forEach(function(b) {
b.addEventListener('click', function(e) {
e.stopPropagation(); e.preventDefault();
var tid = parseInt(this.getAttribute('data-deltag-side'));
if (confirm('Supprimer ce tag definitivement ?')) {
tags = tags.filter(function(t) { return t.id !== tid; });
for (var mid in msgTags) { msgTags[mid] = msgTags[mid].filter(function(x) { return x !== tid; }); }
saveTags(); saveMsgTags(); renderSide(); refreshItems(); renderReader();
}
});
});
}
function itemHtml(m) {
var exp = getExpediteur(m);
var masque = expediteurEstMasque(exp);
var sel = msgActuel && String(msgActuel.id) === String(m.id);
var h = '<div class="mui-mail' + (sel ? ' selected' : '') + '" data-id="' + m.id + '">';
h += '<div class="mui-row1"><h4>' + (m.subject || '(Sans objet)') + '</h4><time>' + dateCourte(m.date) + '</time></div>';
h += '<div class="mui-sub"><span class="mui-sender">' + (masque ? 'Expediteur masque' : (exp || '(Sans nom)')) + '</span>';
h += '<button class="mui-addtag" data-tagmsg="' + m.id + '" title="Ajouter un tag">' + ic('plus', 'sm') + '</button></div>';
var preview = m.content ? decodeBase64(m.content).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) : '';
if (preview) h += '<p class="mui-preview">' + preview + '</p>';
var tgs = msgTags[m.id] || [];
if ((m.files && m.files.length) || tgs.length) {
h += '<div class="mui-chips">';
for (var g = 0; g < tgs.length; g++) { var tg = tags.filter(function(t) { return t.id === tgs[g]; })[0]; if (tg) h += '<span class="mui-tagchip"><i class="mui-dot" style="background:' + tg.color + '"></i>' + tg.name + '</span>'; }
if (m.files) for (var f = 0; f < Math.min(m.files.length, 2); f++) h += '<span class="mui-chip">' + ic('file', 'sm') + m.files[f].libelle + '</span>';
h += '</div>';
}
h += '</div>';
return h;
}
function bindItems(wrap) {
wrap.querySelectorAll('.mui-mail').forEach(function(d) {
d.addEventListener('click', function(e) {
if (e.target.closest('.mui-addtag')) return;
ouvrirMessage(this.getAttribute('data-id'));
});
});
wrap.querySelectorAll('.mui-addtag').forEach(function(b) {
b.addEventListener('click', function(e) { e.stopPropagation(); modalTagsMessage(this.getAttribute('data-tagmsg')); });
});
}
function refreshItems() {
var wrap = document.getElementById('muiMailList'); if (!wrap) return;
var msgs = getMsgs();
var cnt = document.getElementById('muiCountLabel'); if (cnt) cnt.textContent = msgs.length + ' Messages';
if (!msgs.length) { wrap.innerHTML = '<div class="mui-empty"><p>Aucun message</p></div>'; return; }
var h = '';
for (var i = 0; i < msgs.length; i++) h += itemHtml(msgs[i]);
wrap.innerHTML = h;
bindItems(wrap);
}
function renderList() {
var el = document.getElementById('muiList'); if (!el) return;
var label;
if (tagActif !== null) { var tg = tags.filter(function(t) { return t.id === tagActif; })[0]; label = tg ? tg.name : 'Tag'; }
else label = { recus: 'Recus', envoyes: 'Envoyes', brouillons: 'Brouillons', masques: 'Masquees', spam: 'Spam', archives: 'Archivees' }[dossierActuel];
var h = '<div class="mui-listhead">';
h += '<p class="mui-listcount" id="muiCountLabel"></p>';
h += '<div class="mui-searchrow"><label class="mui-search">' + ic('search') + '<input type="text" id="muiSearch" placeholder="recherche" value="' + recherche.replace(/"/g, '&quot;') + '"></label></div>';
h += '<div class="mui-dd" id="muiFolderDD"><button class="mui-chipfilter" id="muiFolderBtn">' + label + ' ' + ic('chevdown', 'sm') + '</button><div class="mui-ddmenu" id="muiFolderMenu">';
var fOpts = [['recus','Recus'],['envoyes','Envoyes'],['brouillons','Brouillons'],['masques','Masquees'],['spam','Spam'],['archives','Archivees']];
for (var fo = 0; fo < fOpts.length; fo++) h += '<button data-folder="' + fOpts[fo][0] + '"' + (tagActif === null && dossierActuel === fOpts[fo][0] ? ' class="sel"' : '') + '>' + fOpts[fo][1] + '<span class="chk">\u2713</span></button>';
h += '</div></div>';
h += '</div><div class="mui-maillist" id="muiMailList"></div>';
el.innerHTML = h;
var si = document.getElementById('muiSearch');
if (si) si.addEventListener('input', function() { recherche = this.value; refreshItems(); });
refreshItems();
var fBtn = document.getElementById('muiFolderBtn');
if (fBtn) fBtn.addEventListener('click', function(e) { e.stopPropagation(); document.getElementById('muiFolderDD').classList.toggle('open'); });
el.querySelectorAll('#muiFolderMenu button').forEach(function(b) {
b.addEventListener('click', function(e) {
e.stopPropagation();
dossierActuel = this.getAttribute('data-folder');
tagActif = null;
msgActuel = null;
renderSide(); renderList(); renderReader();
document.getElementById('muiFolderDD').classList.remove('open');
});
});
if (!window.__muiDocBound) {
window.__muiDocBound = true;
document.addEventListener('click', function() {
document.querySelectorAll('.mui-dd.open').forEach(function(d) { d.classList.remove('open'); });
});
}
}
function renderReader() {
var el = document.getElementById('muiReader'); if (!el) return;
var _app = el.closest('.mui-app'); if (_app) _app.classList.toggle('reading', !!msgActuel);
if (!msgActuel) {
el.innerHTML = '<div class="mui-readerscroll"><div class="mui-empty"><p>Selectionnez un message</p></div></div>';
return;
}
var m = msgActuel;
var exp = getExpediteur(m);
var masque = expediteurEstMasque(exp);
var h = '<div class="mui-readerscroll"><button class="mui-back" id="muiBack">\u2039 Retour</button>';
h += '<div class="mui-msghead"><div class="mui-avatar" style="background:' + (masque ? '#8a94a6' : avatarColor(exp)) + '">' + (masque ? '?' : initials(exp)) + '</div>';
h += '<div class="mui-who"><strong>' + (masque ? 'Expediteur masque' : (exp || '(Sans nom)')) + '</strong><span>From: ' + (masque ? '\u2022\u2022\u2022' : (exp || '(Sans nom)')) + ' &nbsp;\u2022&nbsp; To: Me</span></div>';
h += '<div class="mui-meta"><time>' + (m.date || '').replace(/-/g, '/').substring(0, 16) + '</time>';
h += '<button class="mui-eyebtn' + (masque ? ' on' : '') + '" id="muiEye" title="Masquer / demasquer l\'expediteur">' + ic(masque ? 'eyeoff' : 'eye') + '</button></div></div>';
h += '<h3 class="mui-subject">' + (m.subject || '(Sans objet)') + '</h3>';
h += '<div class="mui-body">' + decodeBase64(m.content || '') + '</div>';
var tgs = msgTags[m.id] || [];
h += '<div class="mui-attachhead"><h5>tags</h5></div><div class="mui-chips" style="margin-top:10px;">';
for (var g = 0; g < tgs.length; g++) { var tg = tags.filter(function(t) { return t.id === tgs[g]; })[0]; if (tg) h += '<span class="mui-tagchip"><i class="mui-dot" style="background:' + tg.color + ';"></i>' + tg.name + '<button class="mui-deltag" data-deltag="' + tg.id + '" title="Retirer ce tag">' + ic('trash', 'sm') + '</button></span>'; }
h += '<button class="mui-addtag" id="muiReaderAddTag" title="Ajouter un tag">' + ic('plus', 'sm') + '</button></div>';
if (m.files && m.files.length) {
h += '<div class="mui-attachhead"><h5>piece(s) jointe(s)</h5></div><div class="mui-attachgrid">';
for (var f = 0; f < m.files.length; f++) {
h += '<button class="mui-attach" data-file="' + f + '"><span class="mui-fileic">' + ic('file') + '</span><div><strong>' + m.files[f].libelle + '</strong><span>PDF</span></div></button>';
}
h += '</div>';
}
h += '</div>';
el.innerHTML = h;
var _bk = document.getElementById('muiBack'); if (_bk) _bk.addEventListener('click', function() { msgActuel = null; refreshItems(); renderReader(); });
document.getElementById('muiEye').addEventListener('click', function() {
basculerMasqueExpediteur(exp);
renderSide(); refreshItems(); renderReader();
});
var ra = document.getElementById('muiReaderAddTag');
if (ra) ra.addEventListener('click', function() { modalTagsMessage(String(m.id)); });
el.querySelectorAll('.mui-deltag').forEach(function(b) {
b.addEventListener('click', function(e) {
e.stopPropagation();
var tid = parseInt(this.getAttribute('data-deltag'));
var arr = msgTags[m.id] || [];
var i = arr.indexOf(tid);
if (i !== -1) { arr.splice(i, 1); saveMsgTags(); renderSide(); refreshItems(); renderReader(); }
});
});
el.querySelectorAll('.mui-attach').forEach(function(b) {
b.addEventListener('click', function() {
var f = m.files[parseInt(this.getAttribute('data-file'))];
window.voirPieceJointe(f.id, f.libelle);
});
});
}
function ouvrirMessage(mid) {
var m = tousMsgs().filter(function(x) { return String(x.id) === String(mid); })[0];
if (!m) return;
msgActuel = m;
refreshItems();
renderReader();
fetch(`https://api.ecoledirecte.com/v3/eleves/${id}/messages/${mid}.awp?verbe=get&mode=${modeDe(m)}&v=4.98.0`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", "X-Token": tok }, body: "data=" + encodeURIComponent(JSON.stringify({})) })
.then(function(r) { return r.json(); })
.then(function(json) {
if (json.data && msgActuel && String(msgActuel.id) === String(mid)) {
msgActuel = Object.assign({}, msgActuel, json.data);
renderReader();
}
}).catch(function() {});
}
function modalNouveauTag() {
var modal = document.createElement('div');
modal.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(15,23,42,.45);backdrop-filter:blur(8px);z-index:10000001;display:flex;align-items:center;justify-content:center;';
var c = document.createElement('div');
c.style.cssText = 'background:#fff;border-radius:16px;padding:22px;max-width:340px;width:90%;color:#0f172a;font-family:Inter,system-ui,sans-serif;box-shadow:0 30px 60px rgba(15,23,42,.25);';
var h = '<h2 style="font-size:16px;font-weight:700;margin-bottom:14px;">Nouveau tag</h2>';
h += '<label style="font-size:12px;color:#3f4757;display:block;margin-bottom:6px;">Nom</label>';
h += '<input id="tagNameInput" type="text" style="width:100%;padding:10px 12px;border:1px solid #edeff4;border-radius:10px;font:inherit;font-size:13px;outline:none;margin-bottom:12px;">';
h += '<div style="display:flex;gap:8px;margin-bottom:16px;align-items:center;">';
for (var i = 0; i < TAG_COLORS.length; i++) h += '<button class="tagcol" data-c="' + TAG_COLORS[i] + '" style="width:26px;height:26px;border-radius:50%;background:' + TAG_COLORS[i] + ';border:2px solid transparent;cursor:pointer;"></button>';
h += '<input type="color" id="tagColorPicker" value="#35c24e" style="width:32px;height:32px;border:none;border-radius:50%;cursor:pointer;padding:0;background:none;">';
h += '</div>';
h += '<div style="display:flex;gap:10px;"><button id="tagSave" style="flex:1;padding:11px;border:none;border-radius:10px;background:#1a56ff;color:#fff;font-weight:600;font-size:13px;cursor:pointer;">Creer</button><button id="tagCancel" style="flex:1;padding:11px;border:1px solid #edeff4;border-radius:10px;background:#fff;font-size:13px;cursor:pointer;">Annuler</button></div>';
c.innerHTML = h;
modal.appendChild(c);
document.body.appendChild(modal);
var chosen = TAG_COLORS[0];
c.querySelectorAll('.tagcol')[0].style.borderColor = '#0f172a';
c.querySelectorAll('.tagcol').forEach(function(b) {
b.addEventListener('click', function() {
chosen = this.getAttribute('data-c');
c.querySelectorAll('.tagcol').forEach(function(x) { x.style.borderColor = 'transparent'; });
this.style.borderColor = '#0f172a';
document.getElementById('tagColorPicker').value = chosen;
});
});
document.getElementById('tagColorPicker').addEventListener('input', function() {
chosen = this.value;
c.querySelectorAll('.tagcol').forEach(function(x) { x.style.borderColor = 'transparent'; });
});
modal.onclick = function(e) { if (e.target === modal) modal.remove(); };
document.getElementById('tagCancel').onclick = function() { modal.remove(); };
document.getElementById('tagSave').onclick = function() {
var name = document.getElementById('tagNameInput').value.trim();
if (!name) return;
tags.push({ id: Date.now(), name: name, color: chosen });
saveTags();
modal.remove();
renderSide(); refreshItems(); renderReader();
};
}
function modalTagsMessage(msgId) {
var modal = document.createElement('div');
modal.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(15,23,42,.45);backdrop-filter:blur(8px);z-index:10000001;display:flex;align-items:center;justify-content:center;';
var c = document.createElement('div');
c.style.cssText = 'background:#fff;border-radius:16px;padding:22px;max-width:340px;width:90%;color:#0f172a;font-family:Inter,system-ui,sans-serif;box-shadow:0 30px 60px rgba(15,23,42,.25);';
var assigned = msgTags[msgId] || [];
var h = '<h2 style="font-size:16px;font-weight:700;margin-bottom:14px;">Tags du message</h2>';
if (!tags.length) h += '<p style="font-size:12px;color:#8a94a6;margin-bottom:12px;">Aucun tag pour l\'instant. Cree-en un.</p>';
for (var i = 0; i < tags.length; i++) {
var tg = tags[i];
h += '<label style="display:flex;align-items:center;gap:10px;padding:8px 0;font-size:13px;color:#3f4757;cursor:pointer;"><input type="checkbox" class="mtag-cb" data-id="' + tg.id + '" ' + (assigned.indexOf(tg.id) !== -1 ? 'checked' : '') + ' style="accent-color:' + tg.color + ';width:15px;height:15px;"><i class="mui-dot" style="background:' + tg.color + '"></i>' + tg.name + '</label>';
}
h += '<div style="display:flex;gap:10px;margin-top:14px;"><button id="mtagDone" style="flex:1;padding:11px;border:none;border-radius:10px;background:#1a56ff;color:#fff;font-weight:600;font-size:13px;cursor:pointer;">OK</button><button id="mtagNew" style="flex:1;padding:11px;border:1px solid #edeff4;border-radius:10px;background:#fff;font-size:13px;cursor:pointer;">+ nouveau tag</button></div>';
c.innerHTML = h;
modal.appendChild(c);
document.body.appendChild(modal);
modal.onclick = function(e) { if (e.target === modal) modal.remove(); };
c.querySelectorAll('.mtag-cb').forEach(function(cb) {
cb.addEventListener('change', function() {
var tid = parseInt(this.getAttribute('data-id'));
if (!msgTags[msgId]) msgTags[msgId] = [];
var i = msgTags[msgId].indexOf(tid);
if (this.checked && i === -1) msgTags[msgId].push(tid);
if (!this.checked && i !== -1) msgTags[msgId].splice(i, 1);
saveMsgTags();
});
});
document.getElementById('mtagDone').onclick = function() { modal.remove(); renderSide(); refreshItems(); renderReader(); };
document.getElementById('mtagNew').onclick = function() { modal.remove(); modalNouveauTag(); };
}
var msgTempCache = null;
var MSG_CACHE_TTL = 3 * 60 * 1000; 
function chargerTousMessages() {
var now = Date.now();
if (msgTempCache && (now - msgTempCache.time) < MSG_CACHE_TTL) {
recus = msgTempCache.recus; envoyes = msgTempCache.envoyes; brouillons = msgTempCache.brouillons; archives = msgTempCache.archives;
renderSide(); renderList(); renderReader(); majCountsSide();
return;
}
var cached = localStorage.getItem('ed_msgs_cache');
if (cached) {
try {
var p = JSON.parse(cached);
recus = p.recus || []; envoyes = p.envoyes || []; brouillons = p.brouillons || []; archives = p.archives || [];
renderSide(); renderList(); renderReader(); majCountsSide();
} catch(e) {}
}
Promise.all([
fetch(`https://api.ecoledirecte.com/v3/eleves/${id}/messages.awp?force=false&typeRecuperation=received&idClasseur=0&orderBy=date&order=desc&query=&onlyRead=&page=0&itemsPerPage=1000&getAll=0&verbe=get&v=4.98.0`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", "X-Token": tok }, body: "data=" + encodeURIComponent(JSON.stringify({})) }).then(r => r.json()),
fetch(`https://api.ecoledirecte.com/v3/eleves/${id}/messages.awp?force=false&typeRecuperation=sent&idClasseur=0&orderBy=date&order=desc&query=&onlyRead=&page=0&itemsPerPage=1000&getAll=0&verbe=get&v=4.98.0`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", "X-Token": tok }, body: "data=" + encodeURIComponent(JSON.stringify({})) }).then(r => r.json()),
fetch(`https://api.ecoledirecte.com/v3/eleves/${id}/messages.awp?force=false&typeRecuperation=draft&idClasseur=0&orderBy=date&order=desc&query=&onlyRead=&page=0&itemsPerPage=1000&getAll=0&verbe=get&v=4.98.0`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", "X-Token": tok }, body: "data=" + encodeURIComponent(JSON.stringify({})) }).then(r => r.json()),
fetch(`https://api.ecoledirecte.com/v3/eleves/${id}/messages.awp?force=false&typeRecuperation=archived&idClasseur=0&orderBy=date&order=desc&query=&onlyRead=&page=0&itemsPerPage=1000&getAll=0&verbe=get&v=4.98.0`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", "X-Token": tok }, body: "data=" + encodeURIComponent(JSON.stringify({})) }).then(r => r.json())
]).then(function(resultats) {
if (resultats[0].code === 200) recus = resultats[0].data.messages.received || [];
if (resultats[1].code === 200) envoyes = resultats[1].data.messages.sent || [];
if (resultats[2].code === 200) brouillons = resultats[2].data.messages.draft || [];
if (resultats[3].code === 200) archives = resultats[3].data.messages.archived || [];
msgTempCache = { recus: recus, envoyes: envoyes, brouillons: brouillons, archives: archives, time: Date.now() };
try { localStorage.setItem('ed_msgs_cache', JSON.stringify({recus:recus,envoyes:envoyes,brouillons:brouillons,archives:archives})); } catch(e){}
renderSide(); renderList(); renderReader();
majCountsSide();
}).catch(function() { renderSide(); renderList(); renderReader(); });
}
chargerTousMessages();
}
function apiLog() {
var cont = document.getElementById('ed-content');
if (!cont) return;
if (!logs.length) { cont.innerHTML = '<div class="empty-state"><p>Aucun log API.</p></div>'; return; }
var html = '<div style="background:#1b1e25;border-radius:14px;padding:16px;border:1px solid rgba(255,255,255,0.08);"><h2 style="color:#e8f1ff;margin-bottom:12px;">API Logs</h2><div style="overflow-x:auto;"><table style="width:100%;border-collapse:collapse;">';
html += '<tr style="border-bottom:1px solid rgba(255,255,255,0.08);"><th style="text-align:left;padding:6px;color:#9aa3b1;">Date</th><th style="text-align:left;padding:6px;color:#9aa3b1;">API</th><th style="text-align:left;padding:6px;color:#9aa3b1;">Status</th><th style="text-align:left;padding:6px;color:#9aa3b1;">Duree</th></tr>';
for (var i = 0; i < logs.length; i++) {
var l = logs[i];
var coulCode = l.code === 200 ? '#e8f1ff' : '#667080';
html += '<tr style="border-bottom:1px solid rgba(255,255,255,0.08);"><td style="padding:6px;font-size:11px;color:#9aa3b1;">' + l.heure + '</td><td style="padding:6px;font-size:11px;">' + (l.url.length > 50 ? l.url.substring(0, 50) + '...' : l.url) + '</td><td style="padding:6px;font-size:11px;color:' + coulCode + ';">' + l.code + '</td><td style="padding:6px;font-size:11px;color:#9aa3b1;">' + l.duree + '</td></tr>';
}
html += '</table></div></div>';
cont.innerHTML = html;
}

function board() {
var cont = document.getElementById('ed-content');
if (!cont) return;
var data;
try { data = JSON.parse(localStorage.getItem('ed_board') || 'null'); } catch (e) { data = null; }
if (!data || !data.notes) data = { notes: [], links: [], view: { x: 80, y: 60, s: 1 } };
if (!data.view) data.view = { x: 80, y: 60, s: 1 };
function save() { try { localStorage.setItem('ed_board', JSON.stringify(data)); } catch (e) {} }
function esc(s) { return (s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
var linkingFrom = null, selLink = null, linkStyle = 'line';
var mode = null, st = null, pointers = {};
cont.innerHTML = '<div class="wb-app">'
+ '<div class="wb-top"><h1>Tableau blanc</h1>'
+ '<button class="wb-btn" id="wbAdd">+ note</button>'
+ '<div class="wb-linkbar" id="wbLinkBar"><label>lien:</label>'
+ '<button class="wb-btn" id="wbStLine">\u2014</button>'
+ '<button class="wb-btn" id="wbStArrow">\u2192</button>'
+ '<button class="wb-btn" id="wbStDash">- - -</button>'
+ '<input type="color" id="wbLinkColor" value="#f0d63c" title="couleur du lien">'
+ '<button class="wb-btn" id="wbDelLink" title="supprimer le lien">\u2715</button></div>'
+ '<span class="wb-sep"></span>'
+ '<button class="wb-btn" id="wbZoomOut">\u2212</button><span id="wbZoomLbl" style="color:#9aa3b1;font-size:11px;">100%</span><button class="wb-btn" id="wbZoomIn">+</button>'
+ '<button class="wb-btn" id="wbReset" title="recentrer la vue">\u2302</button>'
+ '<button class="wb-btn" id="wbClear">tout effacer</button>'
+ '</div>'
+ '<div class="wb-canvas" id="wbCanvas"><div class="wb-world" id="wbWorld"><svg class="wb-svg" id="wbSvg"></svg></div></div>'
+ '</div>';
var canvas = document.getElementById('wbCanvas');
var world = document.getElementById('wbWorld');
var svg = document.getElementById('wbSvg');
function applyView() {
world.style.transform = 'translate(' + data.view.x + 'px,' + data.view.y + 'px) scale(' + data.view.s + ')';
document.getElementById('wbZoomLbl').textContent = Math.round(data.view.s * 100) + '%';
}
function noteById(id) { for (var i = 0; i < data.notes.length; i++) if (data.notes[i].id === id) return data.notes[i]; return null; }
function center(n) { return { x: n.x + n.w / 2, y: n.y + n.h / 2 }; }
function edgePoint(n, from) {
var c = center(n);
var dx = from.x - c.x, dy = from.y - c.y;
if (dx === 0 && dy === 0) return c;
var hw = n.w / 2 + 4, hh = n.h / 2 + 4;
var t = Math.min(dx !== 0 ? hw / Math.abs(dx) : 99999, dy !== 0 ? hh / Math.abs(dy) : 99999);
if (t > 1) t = 1;
return { x: c.x + dx * t, y: c.y + dy * t };
}
function drawLinks() {
var h = '';
for (var i = 0; i < data.links.length; i++) {
var L = data.links[i];
var a = noteById(L.a), b = noteById(L.b);
if (!a || !b) continue;
var ca = center(a), cb = center(b);
var p1 = edgePoint(a, cb), p2 = edgePoint(b, ca);
var selc = selLink === L.id ? ' sel' : '';
var dash = L.style === 'dash' ? ' stroke-dasharray="9 9"' : '';
h += '<line x1="' + p1.x + '" y1="' + p1.y + '" x2="' + p2.x + '" y2="' + p2.y + '" stroke="transparent" stroke-width="18" class="wb-hit" data-link="' + L.id + '"/>';
h += '<line x1="' + p1.x + '" y1="' + p1.y + '" x2="' + p2.x + '" y2="' + p2.y + '" stroke="' + L.color + '" stroke-width="3"' + dash + ' class="wb-vis' + selc + '"/>';
if (L.style === 'arrow') {
var ang = Math.atan2(p2.y - p1.y, p2.x - p1.x);
var x1 = p2.x - 16 * Math.cos(ang - 0.42), y1 = p2.y - 16 * Math.sin(ang - 0.42);
var x2 = p2.x - 16 * Math.cos(ang + 0.42), y2 = p2.y - 16 * Math.sin(ang + 0.42);
h += '<polygon points="' + p2.x + ',' + p2.y + ' ' + x1 + ',' + y1 + ' ' + x2 + ',' + y2 + '" fill="' + L.color + '" class="wb-vis' + selc + '"/>';
}
}
svg.innerHTML = h;
}
function updateLinkBar() {
var bar = document.getElementById('wbLinkBar');
if (!bar) return;
var L = null;
if (selLink !== null) L = data.links.filter(function (x) { return x.id === selLink; })[0] || null;
bar.style.display = L ? 'flex' : 'none';
if (L) {
linkStyle = L.style;
document.getElementById('wbLinkColor').value = L.color;
}
var map = { line: 'wbStLine', arrow: 'wbStArrow', dash: 'wbStDash' };
['wbStLine', 'wbStArrow', 'wbStDash'].forEach(function (b) { document.getElementById(b).classList.remove('sel'); });
document.getElementById(map[linkStyle]).classList.add('sel');
}
function renderNotes() {
var olds = world.querySelectorAll('.wb-note');
for (var o = 0; o < olds.length; o++) olds[o].remove();
for (var i = 0; i < data.notes.length; i++) {
var n = data.notes[i];
var el = document.createElement('div');
el.className = 'wb-note' + (linkingFrom === n.id ? ' linking' : '');
el.setAttribute('data-id', n.id);
el.style.left = n.x + 'px'; el.style.top = n.y + 'px';
el.style.width = n.w + 'px'; el.style.height = n.h + 'px';
el.style.background = n.color;
el.style.transform = 'rotate(' + (n.rot || 0) + 'deg)';
el.innerHTML = '<div class="wb-bar">'
+ '<button data-act="edit" title="ecrire">\u270e</button>'
+ '<button data-act="rotL" title="pivoter">\u27f2</button>'
+ '<button data-act="rotR" title="pivoter">\u27f3</button>'
+ '<button data-act="link" title="relier">\u26d3</button>'
+ '<input type="color" value="' + n.color + '" title="couleur de la note">'
+ '<button data-act="del" title="supprimer">\u2715</button>'
+ '</div>'
+ '<div class="wb-txt" spellcheck="false">' + esc(n.text) + '</div>'
+ '<div class="wb-rz"></div>';
world.appendChild(el);
}
}
canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
canvas.addEventListener('pointerdown', function (e) {
pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
var ids = Object.keys(pointers);
if (ids.length === 2) {
var p1 = pointers[ids[0]], p2 = pointers[ids[1]];
mode = 'pinch';
st = { d: Math.hypot(p2.x - p1.x, p2.y - p1.y) || 1, s: data.view.s, x: data.view.x, y: data.view.y, mx: (p1.x + p2.x) / 2, my: (p1.y + p2.y) / 2 };
return;
}
if (ids.length > 2) return;
var noteEl = e.target.closest('.wb-note');
if (!noteEl) {
mode = 'pan';
st = { x: e.clientX - data.view.x, y: e.clientY - data.view.y };
if (selLink !== null) { selLink = null; drawLinks(); updateLinkBar(); }
e.preventDefault();
return;
}
var id = parseInt(noteEl.getAttribute('data-id'));
var n = noteById(id);
if (!n) return;
world.querySelectorAll('.wb-note.showbar').forEach(function (x) { x.classList.remove('showbar'); });
noteEl.classList.add('showbar');
if (e.target.closest('.wb-rz')) { mode = 'rez'; st = { id: id, sx: e.clientX, sy: e.clientY, w: n.w, h: n.h }; e.preventDefault(); return; }
if (e.target.closest('.wb-bar')) return;
if (e.target.classList.contains('wb-txt') && e.target.isContentEditable) return;
if (linkingFrom !== null) {
if (linkingFrom !== id) {
data.links.push({ id: Date.now(), a: linkingFrom, b: id, style: linkStyle, color: document.getElementById('wbLinkColor').value });
save();
}
linkingFrom = null;
renderNotes(); drawLinks();
return;
}
mode = 'drag';
st = { id: id, sx: e.clientX, sy: e.clientY, x: n.x, y: n.y };
e.preventDefault();
});
window.__wbMove = function (e) {
if (pointers[e.pointerId]) pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
if (mode === 'pinch') {
var ids = Object.keys(pointers);
if (ids.length < 2) return;
var p1 = pointers[ids[0]], p2 = pointers[ids[1]];
var d = Math.hypot(p2.x - p1.x, p2.y - p1.y) || 1;
var ns = Math.min(3, Math.max(0.25, st.s * (d / st.d)));
var r = canvas.getBoundingClientRect();
var mx = st.mx - r.left, my = st.my - r.top;
data.view.x = mx - (mx - st.x) * (ns / st.s);
data.view.y = my - (my - st.y) * (ns / st.s);
data.view.s = ns;
applyView();
} else if (mode === 'pan' && st) {
data.view.x = e.clientX - st.x;
data.view.y = e.clientY - st.y;
applyView();
} else if (mode === 'drag' && st) {
var n = noteById(st.id); if (!n) return;
n.x = st.x + (e.clientX - st.sx) / data.view.s;
n.y = st.y + (e.clientY - st.sy) / data.view.s;
var el = world.querySelector('.wb-note[data-id="' + n.id + '"]');
if (el) { el.style.left = n.x + 'px'; el.style.top = n.y + 'px'; }
drawLinks();
} else if (mode === 'rez' && st) {
var m = noteById(st.id); if (!m) return;
m.w = Math.max(90, st.w + (e.clientX - st.sx) / data.view.s);
m.h = Math.max(60, st.h + (e.clientY - st.sy) / data.view.s);
var el2 = world.querySelector('.wb-note[data-id="' + m.id + '"]');
if (el2) { el2.style.width = m.w + 'px'; el2.style.height = m.h + 'px'; }
drawLinks();
}
};
window.__wbUp = function (e) {
delete pointers[e.pointerId];
var left = Object.keys(pointers).length;
if (left === 0) { if (mode) save(); mode = null; st = null; }
else if (left === 1 && mode === 'pinch') {
var p = pointers[Object.keys(pointers)[0]];
mode = 'pan';
st = { x: p.x - data.view.x, y: p.y - data.view.y };
}
};
if (!window.__wbBound) {
window.__wbBound = true;
document.addEventListener('pointermove', function (e) { if (window.__wbMove) window.__wbMove(e); });
document.addEventListener('pointerup', function (e) { if (window.__wbUp) window.__wbUp(e); });
document.addEventListener('pointercancel', function (e) { if (window.__wbUp) window.__wbUp(e); });
}
canvas.addEventListener('wheel', function (e) {
e.preventDefault();
var f = e.deltaY < 0 ? 1.1 : 0.9;
var ns = Math.min(3, Math.max(0.25, data.view.s * f));
var r = canvas.getBoundingClientRect();
var mx = e.clientX - r.left, my = e.clientY - r.top;
data.view.x = mx - (mx - data.view.x) * (ns / data.view.s);
data.view.y = my - (my - data.view.y) * (ns / data.view.s);
data.view.s = ns;
applyView(); save();
}, { passive: false });
world.addEventListener('click', function (e) {
var btn = e.target.closest('.wb-bar [data-act]');
if (!btn) return;
var noteEl = e.target.closest('.wb-note');
var id = parseInt(noteEl.getAttribute('data-id'));
var n = noteById(id);
var act = btn.getAttribute('data-act');
if (act === 'del') {
data.notes = data.notes.filter(function (x) { return x.id !== id; });
data.links = data.links.filter(function (L) { return L.a !== id && L.b !== id; });
save(); renderNotes(); drawLinks();
} else if (act === 'rotL') { n.rot = (n.rot || 0) - 15; save(); renderNotes(); }
else if (act === 'rotR') { n.rot = (n.rot || 0) + 15; save(); renderNotes(); }
else if (act === 'link') { linkingFrom = (linkingFrom === id ? null : id); renderNotes(); }
else if (act === 'edit') { var t = noteEl.querySelector('.wb-txt'); if (t) { t.contentEditable = 'true'; t.focus(); } }
});
world.addEventListener('input', function (e) {
if (e.target.matches('.wb-bar input[type="color"]')) {
var noteEl = e.target.closest('.wb-note');
var n = noteById(parseInt(noteEl.getAttribute('data-id')));
if (n) { n.color = e.target.value; noteEl.style.background = n.color; save(); }
}
if (e.target.classList.contains('wb-txt') && e.target.isContentEditable) {
var ne = e.target.closest('.wb-note');
var nn = noteById(parseInt(ne.getAttribute('data-id')));
if (nn) { nn.text = e.target.innerText; save(); }
}
});
world.addEventListener('dblclick', function (e) {
var t = e.target.closest('.wb-txt');
if (t) { t.contentEditable = 'true'; t.focus(); }
});
world.addEventListener('focusout', function (e) {
if (e.target.classList && e.target.classList.contains('wb-txt')) e.target.contentEditable = 'false';
});
svg.addEventListener('click', function (e) {
var el = e.target.closest('[data-link]');
if (el) { selLink = parseInt(el.getAttribute('data-link')); drawLinks(); updateLinkBar(); }
});
function setStyle(sty, btnEl) {
linkStyle = sty;
['wbStLine', 'wbStArrow', 'wbStDash'].forEach(function (b) { document.getElementById(b).classList.remove('sel'); });
btnEl.classList.add('sel');
if (selLink !== null) {
var L = data.links.filter(function (x) { return x.id === selLink; })[0];
if (L) { L.style = sty; save(); drawLinks(); }
}
}
document.getElementById('wbStLine').addEventListener('click', function () { setStyle('line', this); });
document.getElementById('wbStArrow').addEventListener('click', function () { setStyle('arrow', this); });
document.getElementById('wbStDash').addEventListener('click', function () { setStyle('dash', this); });
document.getElementById('wbLinkColor').addEventListener('input', function () {
if (selLink !== null) {
var L = data.links.filter(function (x) { return x.id === selLink; })[0];
if (L) { L.color = this.value; save(); drawLinks(); }
}
});
document.getElementById('wbDelLink').addEventListener('click', function () {
if (selLink !== null) {
data.links = data.links.filter(function (x) { return x.id !== selLink; });
selLink = null; save(); drawLinks(); updateLinkBar();
}
});
document.getElementById('wbAdd').addEventListener('click', function () {
var r = canvas.getBoundingClientRect();
var cx = (r.width / 2 - data.view.x) / data.view.s;
var cy = (r.height / 2 - data.view.y) / data.view.s;
var colors = ['#f0d63c', '#f28bab', '#8bd3dd', '#a6e3a1', '#fab387', '#c6a9f0', '#e9ecf2'];
data.notes.push({ id: Date.now(), x: cx - 90, y: cy - 70, w: 180, h: 140, rot: 0, color: colors[data.notes.length % colors.length], text: '' });
save(); renderNotes();
});
function zoomBy(f) {
var ns = Math.min(3, Math.max(0.25, data.view.s * f));
var r = canvas.getBoundingClientRect();
var mx = r.width / 2, my = r.height / 2;
data.view.x = mx - (mx - data.view.x) * (ns / data.view.s);
data.view.y = my - (my - data.view.y) * (ns / data.view.s);
data.view.s = ns;
applyView(); save();
}
document.getElementById('wbZoomIn').addEventListener('click', function () { zoomBy(1.15); });
document.getElementById('wbZoomOut').addEventListener('click', function () { zoomBy(0.87); });
document.getElementById('wbReset').addEventListener('click', function () { data.view = { x: 80, y: 60, s: 1 }; applyView(); save(); });
document.getElementById('wbClear').addEventListener('click', function () {
if (confirm('Tout effacer sur le tableau ?')) { data.notes = []; data.links = []; selLink = null; save(); renderNotes(); drawLinks(); updateLinkBar(); }
});
applyView();
renderNotes();
drawLinks();
updateLinkBar();
}

function mesApplis() {
var cont = document.getElementById('ed-content');
if (!cont) return;
cont.innerHTML = '<div class="ma-app"><div class="ma-main"><div class="ma-topbar"><h1>Mes applis</h1><p class="ma-sub">INFO: un js ne peux pas recuperer le token CAS dans les cookies, a cause de ca tu ne peux pas ouvrir les applis avec ton compte.</p></div><section class="ma-panel"><div id="maList">' + getSkeleton('grid') + '</div></section></div></div>';
fetch('https://api.ecoledirecte.com/v3/E/' + id + '/connecteurs.awp?verbe=get&v=4.101.3', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'X-Token': tok }, body: 'data=' + encodeURIComponent(JSON.stringify({})) })
.then(function(r) { return r.json(); })
.then(function(json) {
var apps = (json && json.code === 200 && Array.isArray(json.data)) ? json.data : [];
var wrap = document.getElementById('maList');
if (!wrap) return;
if (!apps.length) { wrap.innerHTML = '<div class="ma-empty">Aucune appli disponible.</div>'; return; }
var h = '';
for (var i = 0; i < apps.length; i++) {
var a = apps[i];
var url = '';
if (a.portails && a.portails[0] && a.portails[0].url) url = a.portails[0].url;
else if (a.urlSiteConnecteur) url = a.urlSiteConnecteur;
try { url = decodeURIComponent(url); } catch (e) {}
if (url.indexOf('//') === 0) url = 'https:' + url;
var icon = a.urlIcone || '';
if (icon.indexOf('//') === 0) icon = 'https:' + icon;
var desc = (a.description || '').replace(/\s+/g, ' ').trim();
if (desc.length > 160) desc = desc.slice(0, 160) + '...';
h += '<div class="ma-card' + (url ? '' : ' ma-off') + '"' + (url ? ' data-url="' + url.replace(/"/g, '&quot;') + '"' : '') + '>';
h += '<div class="ma-card-top">';
h += '<div class="ma-icon">' + (icon ? '<img src="' + icon.replace(/"/g, '&quot;') + '" alt="" onerror="this.style.display=\'none\'">' : '') + '</div>';
h += '<div class="ma-info"><div class="ma-name">' + (a.libelle || a.code || 'Sans nom').replace(/</g, '&lt;') + '</div>';
if (desc) h += '<div class="ma-desc">' + desc.replace(/</g, '&lt;') + '</div>';
h += '</div></div>';
if (url) h += '<div class="ma-open">Ouvrir \u2192</div>';
else h += '<div class="ma-open ma-nolink">Pas de lien</div>';
h += '</div>';
}
wrap.innerHTML = h;
wrap.querySelectorAll('.ma-card[data-url]').forEach(function(c) {
c.addEventListener('click', function() { window.open(this.getAttribute('data-url'), '_blank', 'noopener'); });
});
})
.catch(function(e) {
var wrap = document.getElementById('maList');
if (wrap) wrap.innerHTML = '<div class="ma-empty">Erreur: ' + e.message + '</div>';
});
}

function espaces() {
var cont = document.getElementById('ed-content');
if (!cont) return;
var H = { "Content-Type": "application/x-www-form-urlencoded", "X-Token": tok };
var makeBody = function(obj) { return "data=" + JSON.stringify(obj, null, 4); };
var esc = function(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); };
var fmtSize = function(b) { return !b ? "" : b > 1073741824 ? (b / 1073741824).toFixed(1) + " Go" : b > 1048576 ? (b / 1048576).toFixed(1) + " Mo" : b > 1024 ? (b / 1024).toFixed(0) + " Ko" : b + " o"; };
var decodeB64 = function(s) { if (!s) return ""; try { return new TextDecoder("utf-8").decode(Uint8Array.from(atob(s), function(c) { return c.charCodeAt(0); })); } catch(e) { return s; } };
var folderCache = {};

if (!document.getElementById("et-carnet-css")) {
var style = document.createElement("style");
style.id = "et-carnet-css";
style.textContent = '.et-app{display:flex;min-height:100vh;background:#141414;font-family:\'Manrope\',\'Inter\',system-ui,sans-serif;color:#f2f2f2;}.et-side{width:260px;background:#1a1a1a;border-right:1px solid #252525;display:flex;flex-direction:column;flex-shrink:0;}.et-side-head{padding:16px;border-bottom:1px solid #252525;}.et-back-btn{background:none;border:1px solid #333;color:#9a9a9a;padding:6px 12px;border-radius:8px;font-size:12px;cursor:pointer;font-family:inherit;width:100%;text-align:center;}.et-side-title{padding:14px 16px 8px;font-size:11px;font-weight:700;color:#666;text-transform:uppercase;letter-spacing:.08em;}.et-nav{flex:1;overflow-y:auto;padding:0 8px 16px;}.et-nav-section{font-size:10px;font-weight:700;color:#555;text-transform:uppercase;letter-spacing:.08em;padding:8px 10px 4px;}.et-nav-item{display:flex;align-items:center;gap:8px;width:100%;background:none;border:none;color:#ccc;padding:8px 10px;border-radius:8px;font-size:12.5px;cursor:pointer;text-align:left;font-family:inherit;}.et-nav-icon{font-size:14px;flex-shrink:0;}.et-nav-label{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}.et-nav-empty{font-size:11px;color:#555;padding:4px 10px;}.et-main{flex:1;display:flex;flex-direction:column;min-width:0;}.et-topbar{display:flex;align-items:center;justify-content:space-between;padding:16px 24px;border-bottom:1px solid #252525;background:#1a1a1a;}.et-topbar h1{font-size:18px;font-weight:700;margin:0;}.et-close-btn{background:#252525;border:1px solid #333;color:#ccc;padding:8px 16px;border-radius:8px;font-size:12px;cursor:pointer;font-family:inherit;}.et-panel{flex:1;padding:24px;overflow-y:auto;}.et-section-head{margin-bottom:14px;}.et-section-head h2{font-size:14px;font-weight:700;color:#9a9a9a;text-transform:uppercase;letter-spacing:.06em;}.et-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:12px;margin-bottom:28px;}.et-card{display:flex;align-items:center;gap:14px;background:#1d1d1d;border:1px solid #2a2a2a;border-radius:12px;padding:16px;cursor:pointer;}.et-card-icon{width:40px;height:40px;border-radius:10px;background:#252525;display:grid;place-items:center;font-size:18px;flex-shrink:0;}.et-card-body{flex:1;min-width:0;}.et-card-title{font-size:13.5px;font-weight:600;color:#f2f2f2;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}.et-card-desc{font-size:11.5px;color:#8a8a8a;line-height:1.4;margin-top:4px;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;}.et-card-meta{display:flex;flex-wrap:wrap;gap:8px;font-size:10.5px;color:#666;margin-top:6px;align-items:center;}.et-card-arrow{color:#555;font-size:18px;flex-shrink:0;}.et-list{display:flex;flex-direction:column;gap:8px;margin-bottom:28px;}.et-file-row{display:flex;align-items:center;gap:14px;background:#1d1d1d;border:1px solid #2a2a2a;border-radius:10px;padding:14px 16px;cursor:pointer;}.et-file-icon{width:36px;height:36px;border-radius:8px;background:#252525;display:grid;place-items:center;font-size:16px;flex-shrink:0;}.et-file-info{flex:1;min-width:0;}.et-file-name{font-size:13px;font-weight:600;color:#f2f2f2;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}.et-file-meta{display:flex;flex-wrap:wrap;gap:8px;font-size:10.5px;color:#666;margin-top:4px;align-items:center;}.et-dl-btn{width:32px;height:32px;border-radius:8px;background:#252525;border:1px solid #333;color:#9a9a9a;display:grid;place-items:center;font-size:14px;cursor:pointer;flex-shrink:0;}.et-empty-state{text-align:center;padding:60px 20px;color:#666;font-size:13px;}.et-skel{background:#1d1d1d;border:1px solid #2a2a2a;border-radius:12px;padding:16px;display:flex;align-items:center;gap:14px;}.et-skel-icon{width:40px;height:40px;border-radius:10px;background:linear-gradient(90deg,#252525 25%,#2e2e2e 50%,#252525 75%);background-size:200% 100%;animation:et-shimmer 1.5s infinite;}.et-skel-body{flex:1;}.et-skel-line{height:12px;border-radius:6px;background:linear-gradient(90deg,#252525 25%,#2e2e2e 50%,#252525 75%);background-size:200% 100%;animation:et-shimmer 1.5s infinite;margin-bottom:8px;}.et-skel-line:last-child{margin-bottom:0;width:60%;}.et-skel-line.short{width:40%;}@keyframes et-shimmer{0%{background-position:200% 0}100%{background-position:-200% 0}}@media(max-width:768px){.et-side{display:none;}.et-grid{grid-template-columns:1fr;}.et-panel{padding:16px;}.et-topbar{padding:12px 16px;}}';
document.head.appendChild(style);
}

function render(html) { cont.innerHTML = html; }
function skelCard() { return '<div class="et-card" style="cursor:default;"><div class="et-card-icon">' + skl('d','22px','22px','0','6px') + '</div><div class="et-card-body">' + skl('d','65%','13px','8px','6px') + skl('d','88%','10px','0','6px') + '</div><div class="et-card-arrow">\u203a</div></div>'; }
function skelGrid(n) { var h = ''; for (var i = 0; i < n; i++) h += skelCard(); return h; }

function downloadFile(fileId, fileName) {
var u = "https"
fetch(u, { method: "POST", headers: H, body: makeBody({}) })
.then(function(r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.blob(); })
.then(function(blob) {
var a = document.createElement("a");
a.href = URL.createObjectURL(blob); a.download = fileName;
document.body.appendChild(a); a.click(); document.body.removeChild(a);
URL.revokeObjectURL(a.href);
})
.catch(function(e) { alert("Erreur: " + e.message); });
}

function fetchFolder(workspaceId, folderObj) {
var cacheKey = workspaceId + ':' + (folderObj ? folderObj.id : 'root');
if (folderCache[cacheKey]) return Promise.resolve(folderCache[cacheKey]);
if (folderObj && folderObj.isLoaded === true) { folderCache[cacheKey] = folderObj.children || []; return Promise.resolve(folderCache[cacheKey]); }
var url = "https"
var bodyData = {};
if (folderObj) {
var prefix = "\\0351502T\\W\\" + workspaceId;
var relPath = folderObj.id.indexOf(prefix) === 0 ? folderObj.id.substring(prefix.length) : folderObj.id;
url += "&idFolder=" + encodeURIComponent(relPath);
bodyData = { profondeur: 3 };
}
return fetch(url, { method: "POST", headers: H, body: makeBody(bodyData) }).then(function(r) { return r.json(); }).then(function(json) {
if (json && json.code === 200 && Array.isArray(json.data) && json.data[0]) {
folderCache[cacheKey] = json.data[0].children || [];
return folderCache[cacheKey];
}
return [];
});
}

function renderItems(items, workspaceId, backFn, title, workspaceTitle) {
var folders = items.filter(function(i) { return i.type === "folder"; }).sort(function(a, b) { return (a.libelle || "").localeCompare(b.libelle || "", "fr"); });
var files = items.filter(function(i) { return i.type === "file"; }).sort(function(a, b) { return (a.libelle || "").localeCompare(b.libelle || "", "fr"); });
var h = '<div class="et-app">';
h += '<aside class="et-side"><div class="et-side-head"><button id="et-back" class="et-back-btn">\u2190 Retour</button></div>';
h += '<div class="et-side-title">' + esc(workspaceTitle || "Espace") + '</div><nav class="et-nav">';
h += '<div class="et-nav-section">Dossiers</div>';
folders.forEach(function(f, idx) { h += '<button class="et-nav-item et-nav-folder" data-idx="' + idx + '"><span class="et-nav-icon">\ud83d\udcc1</span><span class="et-nav-label">' + esc(f.libelle) + '</span></button>'; });
if (!folders.length) h += '<div class="et-nav-empty">Aucun dossier</div>';
h += '<div class="et-nav-section" style="margin-top:16px;">Fichiers</div>';
files.forEach(function(fi, idx) { h += '<button class="et-nav-item et-nav-file" data-fidx="' + idx + '"><span class="et-nav-icon">\ud83d\udcc4</span><span class="et-nav-label">' + esc(fi.libelle) + '</span></button>'; });
if (!files.length) h += '<div class="et-nav-empty">Aucun fichier</div>';
h += '</nav></aside>';
h += '<div class="et-main"><div class="et-topbar"><h1>' + esc(title) + '</h1></div><section class="et-panel">';
if (!items.length) { h += '<div class="et-empty-state"><p>Dossier vide.</p></div>'; }
else {
if (folders.length) {
h += '<div class="et-section-head"><h2>Dossiers</h2></div><div class="et-grid">';
folders.forEach(function(f, idx) {
h += '<div class="et-card et-card-folder" data-idx="' + idx + '"><div class="et-card-icon">\ud83d\udcc1</div><div class="et-card-body"><div class="et-card-title">' + esc(f.libelle) + '</div><div class="et-card-meta">' + (f.date || "").slice(0, 10) + (f.taille ? ' \u00b7 ' + fmtSize(f.taille) : '') + '</div></div><div class="et-card-arrow">\u203a</div></div>';
});
h += '</div>';
}
if (files.length) {
h += '<div class="et-section-head"><h2>Fichiers</h2></div><div class="et-list">';
files.forEach(function(fi, idx) {
var ext = (fi.libelle || "").split('.').pop().toUpperCase();
var owner = fi.proprietaire ? ((fi.proprietaire.prenom || "") + " " + (fi.proprietaire.nom || "")).trim() : "";
h += '<div class="et-file-row et-card-file" data-fidx="' + idx + '"><div class="et-file-icon">\ud83d\udcc4</div><div class="et-file-info"><div class="et-file-name">' + esc(fi.libelle) + '</div><div class="et-file-meta">';
if (ext) h += '<span>' + esc(ext) + '</span>';
h += '<span>' + (fi.date || "").slice(0, 10) + '</span>';
if (fi.taille) h += '<span>' + fmtSize(fi.taille) + '</span>';
if (owner) h += '<span>' + esc(owner) + '</span>';
h += '</div></div><button class="et-dl-btn" data-fileid="' + esc(fi.id) + '" data-filename="' + esc(fi.libelle) + '" title="T\u00e9l\u00e9charger">\u2b07</button></div>';
});
h += '</div>';
}
}
h += '</section></div></div>';
render(h);
var backBtn = document.getElementById('et-back');
if (backBtn && backFn) backBtn.onclick = backFn;
cont.querySelectorAll('.et-card-folder, .et-nav-folder').forEach(function(el) {
el.onclick = function() { var folderObj = folders[parseInt(el.getAttribute('data-idx'))]; openFolderObj(workspaceId, folderObj, function() { renderItems(items, workspaceId, backFn, title, workspaceTitle); }, workspaceTitle); };
});
cont.querySelectorAll('.et-card-file').forEach(function(el) {
el.onclick = function(e) { if (e.target.closest('.et-dl-btn')) return; var fi = files[parseInt(el.getAttribute('data-fidx'))]; downloadFile(fi.id, fi.libelle); };
});
cont.querySelectorAll('.et-dl-btn').forEach(function(el) {
el.onclick = function(e) { e.stopPropagation(); downloadFile(el.getAttribute('data-fileid'), el.getAttribute('data-filename')); };
});
cont.querySelectorAll('.et-nav-file').forEach(function(el) {
el.onclick = function() { var fi = files[parseInt(el.getAttribute('data-fidx'))]; downloadFile(fi.id, fi.libelle); };
});
}

function openFolderObj(workspaceId, folderObj, backFn, workspaceTitle) {
if (folderObj.isLoaded && folderObj.children && folderObj.children.length) {
renderItems(folderObj.children, workspaceId, backFn, folderObj.libelle, workspaceTitle);
} else {
render('<div class="et-app"><div class="et-main"><div class="et-topbar"><h1>' + esc(folderObj.libelle) + '</h1></div><section class="et-panel"><div class="et-grid" id="et-skel-target">' + skelGrid(6) + '</div></section></div></div>');
var backBtn = document.getElementById('et-back');
fetchFolder(workspaceId, folderObj).then(function(items) {
renderItems(items, workspaceId, backFn, folderObj.libelle, workspaceTitle);
}).catch(function(e) {
var target = document.getElementById('et-skel-target');
if (target) target.innerHTML = '<div class="et-empty-state"><p>Erreur: ' + esc(e.message) + '</p></div>';
});
}
}

function openWorkspace(workspaceId, wTitle, backFn) {
render('<div class="et-app"><div class="et-main"><div class="et-topbar"><h1>' + esc(wTitle || "Espace de travail") + '</h1></div><section class="et-panel"><div class="et-grid" id="et-skel-target">' + skelGrid(8) + '</div></section></div></div>');
fetchFolder(workspaceId, null).then(function(items) {
var root = items[0] || { children: [] };
renderItems(root.children || [], workspaceId, backFn, wTitle || "Espace de travail", wTitle);
}).catch(function(e) {
var target = document.getElementById('et-skel-target');
if (target) target.innerHTML = '<div class="et-empty-state"><p>Erreur: ' + esc(e.message) + '</p></div>';
});
}

function showWorkspaces() {
render('<div class="et-app"><div class="et-main"><div class="et-topbar"><h1>Espaces de travail</h1></div><section class="et-panel"><div class="et-grid" id="et-skel-target">' + skelGrid(8) + '</div></section></div></div>');
fetch("https://api.ecoledirecte.com/v3/E/" + id + "/espacestravail.awp?verbe=get&typeModule=espaceTravail&v=4.101.3", { method: "POST", headers: H, body: makeBody({}) }).then(function(r) { return r.json(); }).then(function(json) {
var spaces = (json && json.code === 200 && Array.isArray(json.data)) ? json.data : [];
var mine = spaces.filter(function(w) { return w.estMembre; }).sort(function(a, b) { return (a.titre || "").localeCompare(b.titre || "", "fr"); });
var others = spaces.filter(function(w) { return !w.estMembre; }).sort(function(a, b) { return (a.titre || "").localeCompare(b.titre || "", "fr"); });
var h = '<div class="et-app"><div class="et-main"><div class="et-topbar"><h1>Espaces de travail</h1></div><section class="et-panel">';
if (!spaces.length) { h += '<div class="et-empty-state"><p>Aucun espace disponible.</p></div>'; }
else {
if (mine.length) {
h += '<div class="et-section-head"><h2>Tes espaces</h2></div><div class="et-grid">';
mine.forEach(function(w) {
var desc = decodeB64(w.resume || "");
var tags = []; if (w.ouvert) tags.push("(ouvert)");
h += '<div class="et-card et-card-ws" data-wid="' + w.id + '" data-wtitle="' + esc(w.titre) + '"><div class="et-card-icon">\ud83d\udcc1</div><div class="et-card-body"><div class="et-card-title">' + esc(w.titre || "Sans titre") + '</div>';
if (desc) h += '<div class="et-card-desc">' + esc(desc.slice(0, 100)) + (desc.length > 100 ? '\u2026' : '') + '</div>';
if (tags.length) h += '<div class="et-card-meta">' + tags.map(function(t) { return '<span>' + esc(t) + '</span>'; }).join('') + '</div>';
h += '</div><div class="et-card-arrow">\u203a</div></div>';
});
h += '</div>';
}
if (others.length) {
h += '<div class="et-section-head"><h2>Autres espaces</h2></div><div class="et-grid">';
others.forEach(function(w) {
var desc = decodeB64(w.resume || "");
var tags = []; if (w.ouvert) tags.push("(ouvert)");
h += '<div class="et-card et-card-ws" data-wid="' + w.id + '" data-wtitle="' + esc(w.titre) + '"><div class="et-card-icon">\ud83d\udcc1</div><div class="et-card-body"><div class="et-card-title">' + esc(w.titre || "Sans titre") + '</div>';
if (desc) h += '<div class="et-card-desc">' + esc(desc.slice(0, 100)) + (desc.length > 100 ? '\u2026' : '') + '</div>';
if (tags.length) h += '<div class="et-card-meta">' + tags.map(function(t) { return '<span>' + esc(t) + '</span>'; }).join('') + '</div>';
h += '</div><div class="et-card-arrow">\u203a</div></div>';
});
h += '</div>';
}
}
h += '</section></div></div>';
render(h);
cont.querySelectorAll('.et-card-ws').forEach(function(el) {
el.onclick = function() { openWorkspace(parseInt(el.getAttribute('data-wid')), el.getAttribute('data-wtitle'), showWorkspaces); };
});
}).catch(function(e) {
var target = document.getElementById('et-skel-target');
if (target) target.innerHTML = '<div class="et-empty-state"><p>Erreur: ' + esc(e.message) + '</p></div>';
});
}

showWorkspaces();
}



function manuels() {
var cont = document.getElementById('ed-content');
if (!cont) return;
var twoFA = (cpt && cpt.payload && cpt.payload.twoFAToken) ? cpt.payload.twoFAToken : '';
var H = { 'Content-Type': 'application/x-www-form-urlencoded', 'X-Token': tok };
if (twoFA) H['2FA-Token'] = twoFA;
cont.innerHTML = '<div class="ma-app"><div class="ma-main"><div class="ma-topbar"><h1>Manuels numeriques</h1><p class="ma-sub">Tes manuels scolaires et ressources numeriques</p></div><section class="ma-panel"><div id="mnList">' + getSkeleton('grid') + '</div></section></div></div>';
fetch('https://api.ecoledirecte.com/v3/Eleves/' + id + '/manuelsNumeriques.awp?verbe=get&v=4.101.4', { method: 'POST', headers: H, body: 'data=' + encodeURIComponent(JSON.stringify({})) })
.then(function(r) { return r.json(); })
.then(function(json) {
var books = (json && json.code === 200 && Array.isArray(json.data)) ? json.data : [];
var wrap = document.getElementById('mnList');
if (!wrap) return;
if (!books.length) { wrap.innerHTML = '<div class="ma-empty">Aucun manuel disponible.</div>'; return; }
books.sort(function(a, b) { return (a.libelle || '').localeCompare(b.libelle || '', 'fr'); });
var h = '';
for (var i = 0; i < books.length; i++) {
var b = books[i];
var url = b.url || '';
try { url = decodeURIComponent(url); } catch (e) {}
if (url.indexOf('//') === 0) url = 'https:' + url;
var cover = b.urlCouverture || '';
if (cover.indexOf('//') === 0) cover = 'https:' + cover;
var editeur = b.editeur || '';
h += '<div class="ma-card' + (url ? '' : ' ma-off') + '"' + (url ? ' data-url="' + url.replace(/"/g, '&quot;') + '"' : '') + '>';
h += '<div class="ma-card-top">';
h += '<div class="ma-icon">' + (cover ? '<img src="' + cover.replace(/"/g, '&quot;') + '" alt="" onerror="this.style.display=\'none\'">' : '') + '</div>';
h += '<div class="ma-info"><div class="ma-name">' + (b.libelle || 'Sans titre').replace(/</g, '&lt;') + '</div>';
if (editeur) h += '<div class="ma-desc">' + editeur.replace(/</g, '&lt;') + '</div>';
h += '</div></div>';
if (url) h += '<div class="ma-open">Ouvrir <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg></div>';
else h += '<div class="ma-open ma-nolink">Pas de lien</div>';
h += '</div>';
}
wrap.innerHTML = h;
wrap.querySelectorAll('.ma-card[data-url]').forEach(function(c) {
c.addEventListener('click', function() { window.open(this.getAttribute('data-url'), '_blank', 'noopener'); });
});
})
.catch(function(e) {
var wrap = document.getElementById('mnList');
if (wrap) wrap.innerHTML = '<div class="ma-empty">Erreur: ' + e.message + '</div>';
});
}

function manuels() {
var cont = document.getElementById('ed-content');
if (!cont) return;
var twoFA = '';
try { var idt2 = JSON.parse(sessionStorage.getItem('credentials')); if (idt2 && idt2.payload && idt2.payload.twoFAToken) twoFA = idt2.payload.twoFAToken; } catch(e) {}
var H2 = { 'Content-Type': 'application/x-www-form-urlencoded', 'X-Token': tok };
if (twoFA) H2['2FA-Token'] = twoFA;
cont.innerHTML = '<div class="ma-app"><div class="ma-main"><div class="ma-topbar"><h1>Manuels numeriques</h1><p class="ma-sub">Tes manuels scolaires et ressources numeriques</p></div><section class="ma-panel"><div id="mnList">' + getSkeleton('grid') + '</div></section></div></div>';
fetch('https://api.ecoledirecte.com/v3/Eleves/' + id + '/manuelsNumeriques.awp?verbe=get&v=4.101.4', { method: 'POST', headers: H2, body: 'data=' + encodeURIComponent(JSON.stringify({})) })
.then(function(r) { return r.json(); })
.then(function(json) {
var books = (json && json.code === 200 && Array.isArray(json.data)) ? json.data : [];
var wrap = document.getElementById('mnList');
if (!wrap) return;
if (!books.length) { wrap.innerHTML = '<div class="ma-empty">Aucun manuel disponible.</div>'; return; }
books.sort(function(a, b) { return (a.libelle || '').localeCompare(b.libelle || '', 'fr'); });
var h = '';
for (var i = 0; i < books.length; i++) {
var b = books[i];
var url = b.url || '';
try { url = decodeURIComponent(url); } catch (e) {}
if (url.indexOf('//') === 0) url = 'https:' + url;
var cover = b.urlCouverture || '';
if (cover.indexOf('//') === 0) cover = 'https:' + cover;
var editeur = b.editeur || '';
h += '<div class="ma-card' + (url ? '' : ' ma-off') + '"' + (url ? ' data-url="' + url.replace(/"/g, '&quot;') + '"' : '') + '>';
h += '<div class="ma-card-top">';
h += '<div class="ma-icon">' + (cover ? '<img src="' + cover.replace(/"/g, '&quot;') + '" alt="" onerror="this.style.display=\'none\'">' : '') + '</div>';
h += '<div class="ma-info"><div class="ma-name">' + (b.libelle || 'Sans titre').replace(/</g, '&lt;') + '</div>';
if (editeur) h += '<div class="ma-desc">' + editeur.replace(/</g, '&lt;') + '</div>';
h += '</div></div>';
if (url) h += '<div class="ma-open">Ouvrir \u2192</div>';
else h += '<div class="ma-open ma-nolink">Pas de lien</div>';
h += '</div>';
}
wrap.innerHTML = h;
wrap.querySelectorAll('.ma-card[data-url]').forEach(function(c) {
c.addEventListener('click', function() { window.open(this.getAttribute('data-url'), '_blank', 'noopener'); });
});
})
.catch(function(e) {
var wrap = document.getElementById('mnList');
if (wrap) wrap.innerHTML = '<div class="ma-empty">Erreur: ' + e.message + '</div>';
});
}

function param() {
var cont = document.getElementById('ed-content');
if (!cont) return;
var saveSur = localStorage.getItem('ed_notesSur') || '20';
var saveProf = localStorage.getItem('ed_showProfName') === 'true';
var saveRond = parseInt(localStorage.getItem('ed_roundness') || '8');
var html = '<div class="light-wrap set-dark"><div class="set-app">';
html += '<div class="set-head"><h1 style="color:#fff;">Parametres</h1></div>';
html += '<div class="set-card"><div class="set-row"><div>';
html += '<div class="set-title">cacher les noms</div>';
html += '<div class="set-desc"> </div>';
html += '</div><label class="set-switch"><input type="checkbox" id="profToggle" ' + (saveProf ? 'checked' : '') + '><span class="sl"></span></label></div></div>';

html += '<div class="set-card"><div class="set-row"><div>';
html += '<div class="set-title">Tableau</div>';
html += '<div class="set-desc">tableau dans le menu</div>';
html += '</div><label class="set-switch"><input type="checkbox" id="tableauToggle" ' + (localStorage.getItem('ed_showTableau') === 'true' ? 'checked' : '') + '><span class="sl"></span></label></div></div>';
html += '<div class="set-card">';
html += '<div class="set-row"><div class="set-title">Arrondi</div><span class="set-val" id="rondValLabel">' + saveRond + 'px</span></div>';
html += '<input type="range" id="rondSlider" class="set-range" min="0" max="50" value="' + saveRond + '">';
html += '</div>';
html += '<div class="set-card"><div class="set-row"><div>';
html += '<div class="set-title">Notes sur</div>';
html += '<div class="set-desc">note sur cette valeur</div>';
html += '</div><input type="number" id="notesSurInput" class="set-num" value="' + saveSur + '" step="1" min="0" max="20"></div></div>';
html += '<button id="confirmReset" class="set-confirm">reset</button>';
html += '<button id="clientInfoBtn" class="set-confirm" style="margin-top:24px;">client info</button>';
html += '<div id="clientInfoText" style="display:none;color:#9aa3b1;font-size:12px;line-height:1.8;font-family:ui-monospace,SF Mono,Menlo,Consolas,monospace;margin-top:12px;white-space:pre-wrap;text-align:center;overflow-wrap:anywhere;"></div>';
html += '</div></div>';
cont.innerHTML = html;

    var ciBtn = document.getElementById('clientInfoBtn');
var ciText = document.getElementById('clientInfoText');
if (ciBtn && ciText) {
ciBtn.addEventListener('click', function() {
if (ciText.style.display === 'none') {
ciText.style.display = 'block';
ciBtn.textContent = 'hide client info';
} else {
ciText.style.display = 'none';
ciBtn.textContent = 'client info';
}
});
    function _getOS() {
        var ua = navigator.userAgent;
        if (/Windows NT 10/.test(ua)) return 'Windows 10/11';
        if (/Windows NT 6\.3/.test(ua)) return 'Windows 8.1';
        if (/Windows NT 6\.2/.test(ua)) return 'Windows 8';
        if (/Windows NT 6\.1/.test(ua)) return 'Windows 7';
        var mac = ua.match(/Mac OS X ([\d_]+)/);
        if (mac) return 'macOS ' + mac[1].replace(/_/g, '.');
        var and = ua.match(/Android ([\d.]+)/);
        if (and) return 'Android ' + and[1];
        if (/iPhone|iPad|iPod/.test(ua)) {
            var m = ua.match(/OS ([\d_]+)/);
            return 'iOS ' + (m ? m[1].replace(/_/g, '.') : '');
        }
        if (/Linux/.test(ua)) return 'Linux';
        return 'Unknown';
    }
    function _getBrowser() {
        var ua = navigator.userAgent, m;
        if ((m = ua.match(/Edg\/([\d.]+)/))) return 'Edge ' + m[1];
        if ((m = ua.match(/OPR\/([\d.]+)/))) return 'Opera ' + m[1];
        if ((m = ua.match(/Chrome\/([\d.]+)/))) return 'Chrome ' + m[1];
        if ((m = ua.match(/Firefox\/([\d.]+)/))) return 'Firefox ' + m[1];
        if ((m = ua.match(/Version\/([\d.]+).*Safari/))) return 'Safari ' + m[1];
        return 'Unknown';
    }
    function _getGPU() {
        try {
            var c = document.createElement('canvas');
            var gl = c.getContext('webgl') || c.getContext('experimental-webgl');
            if (!gl) return 'N/A';
            var dbg = gl.getExtension('WEBGL_debug_renderer_info');
            return dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : 'N/A';
        } catch (e) { return 'N/A'; }
    }

    var lines = [];
    lines.push('OS: ' + _getOS());
    lines.push('Browser: ' + _getBrowser());
    lines.push('Platform: ' + navigator.platform);
    lines.push('Language: ' + navigator.language);
    lines.push('Languages: ' + (navigator.languages || []).join(', '));
    lines.push('CPU Cores: ' + (navigator.hardwareConcurrency || 'N/A'));
    lines.push('Device Memory: ' + (navigator.deviceMemory ? navigator.deviceMemory + ' GB' : 'N/A'));
    lines.push('Screen: ' + screen.width + 'x' + screen.height);
    lines.push('Available Screen: ' + screen.availWidth + 'x' + screen.availHeight);
    lines.push('Viewport: ' + innerWidth + 'x' + innerHeight);
    lines.push('Pixel Ratio: ' + devicePixelRatio);
    lines.push('Color Depth: ' + screen.colorDepth + '-bit');
    lines.push('Orientation: ' + (screen.orientation ? screen.orientation.type : 'N/A'));
    lines.push('Touch Support: ' + ('ontouchstart' in window ? 'Yes' : 'No'));
    lines.push('Cookies Enabled: ' + (navigator.cookieEnabled ? 'Yes' : 'No'));
    lines.push('Online: ' + (navigator.onLine ? 'Yes' : 'No'));
    lines.push('Timezone: ' + Intl.DateTimeFormat().resolvedOptions().timeZone);
    lines.push('UTC Offset: UTC' + (-new Date().getTimezoneOffset() / 60 >= 0 ? '+' : '') + (-new Date().getTimezoneOffset() / 60));
    lines.push('GPU: ' + _getGPU());
    lines.push('IP Address: <span id="ciIpValue" style="color:#8ab4f8;">***.***.***.***</span> <span id="ciIpEye" style="cursor:pointer;user-select:none;margin-left:6px;display:inline-block;vertical-align:middle;" title="Afficher / masquer IP"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:middle;"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg></span>');
    lines.push('Battery: <span id="ciBattery">Loading...</span>');
    lines.push('User Agent: ' + navigator.userAgent);
    
    ciText.innerHTML = lines.join('<br>');

    if (navigator.getBattery) {
        navigator.getBattery().then(function(b) {
            var el = document.getElementById('ciBattery');
            if (el) el.textContent = Math.round(b.level * 100) + '%' + (b.charging ? ' (Charging)' : '');
        }).catch(function() {
            var el = document.getElementById('ciBattery');
            if (el) el.textContent = 'N/A';
        });
    } else {
        var elB = document.getElementById('ciBattery');
        if (elB) elB.textContent = 'N/A';
    }

    var ipEye = document.getElementById('ciIpEye');
    var ipVal = document.getElementById('ciIpValue');
    var ipFetched = null, ipShown = false;
    var bullet = '***.***.***.***';
    if (ipEye && ipVal) {
        ipEye.addEventListener('click', function() {
            if (ipShown) { ipVal.textContent = bullet; ipShown = false; return; }
            if (ipFetched) { ipVal.textContent = ipFetched; ipShown = true; return; }
            ipVal.textContent = '...';
            fetch('https://api.ipify.org?format=json')
            .then(function(r) { return r.json(); })
            .then(function(d) { ipFetched = d.ip; ipVal.textContent = ipFetched; ipShown = true; })
            .catch(function() { ipVal.textContent = 'N/A'; });
        });
    }
}
function appliquerParams() {
var inpSur = document.getElementById('notesSurInput');
var toggleProf = document.getElementById('profToggle');
if (inpSur) { localStorage.setItem('ed_notesSur', inpSur.value); sur = inpSur.value; }
if (toggleProf) { localStorage.setItem('ed_showProfName', toggleProf.checked); profNom = toggleProf.checked; }
var tableauTab = document.getElementById('tableauToggle');
if (tableauTab) { localStorage.setItem('ed_showTableau', tableauTab.checked); applyTabVisibility(); }
var betaT = document.getElementById('betaToggle');
if (betaT) { window.__edBetaActive = betaT.checked; }

applyTabVisibility();
if (onglet === 'notes') notes();
else if (onglet === 'accueil') accueil();
else if (onglet === 'carnet2') carnet2();
else if (onglet === 'devoirs') devoirs();
else if (onglet === 'devoirs') devoirs();
}
['aiTabToggle','profToggle','tableauToggle'].forEach(function(i){ var el = document.getElementById(i); if (el) el.addEventListener('change', appliquerParams); });
var betaEl = document.getElementById('betaToggle');
if (betaEl) betaEl.addEventListener('change', function() {
window.__edBetaActive = this.checked;
updateBetaVisibility();
});
var surEl = document.getElementById('notesSurInput'); if (surEl) surEl.addEventListener('change', appliquerParams);
var slRond = document.getElementById('rondSlider');
var lbRond = document.getElementById('rondValLabel');
if (slRond) slRond.addEventListener('input', function() {
lbRond.textContent = this.value + 'px';
appliquerRond(parseInt(this.value));
});
var btnConf = document.getElementById('confirmReset');
var arme = false, timerConf = null;
if (btnConf) btnConf.addEventListener('click', function() {
if (!arme) {
arme = true;
btnConf.classList.add('armed');
btnConf.textContent = 'est tu sur? cette action est irreversible.';
timerConf = setTimeout(function() {
arme = false;
btnConf.classList.remove('armed');
btnConf.textContent = 'reset';
}, 3000);
} else {
clearTimeout(timerConf);
var keys = [];
for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k && k.startsWith('ed_')) keys.push(k); }
keys.forEach(function(k) { localStorage.removeItem(k); });
sessionStorage.removeItem("credentials");
sessionStorage.removeItem("accounts");
location.reload();
}
});
}
async function rafraichirNotes() {
var fab = document.getElementById('refreshFab');
if (fab) { fab.style.opacity = '0.5'; fab.style.pointerEvents = 'none'; }
var cont = document.getElementById('ed-content');
if (cont && onglet === 'notes') cont.innerHTML = getSkeleton('grid');
try {
var rep = await fetchTime(`https://api.ecoledirecte.com/v3/eleves/${id}/notes.awp?verbe=get&v=6.17.0`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", "X-Token": tok }, body: "data=" + encodeURIComponent(JSON.stringify({ anneeScolaire: "" })) }, 5000);
var json = await rep.json(), nouvData = json.data || {}, nouvNotes = nouvData.notes || [];
for (var t in tris) tris[t].matieres = {};
nouvNotes.forEach(function(n) {
var v = n.valeur, cp = n.codePeriode;
if (v && v !== "" && v !== "NE" && v !== "Abs" && tris[cp]) {
var nv = parseFloat(v.replace(',', '.'));
if (!isNaN(nv)) {
var ns = parseFloat(n.noteSur) || 20, vo = (nv / ns) * 20, sub = n.libelleMatiere, co = coefNote(n);
if (!tris[cp].matieres[sub]) tris[cp].matieres[sub] = { somme: 0, sommeCoef: 0, nb: 0 };
tris[cp].matieres[sub].somme += vo * co;
tris[cp].matieres[sub].sommeCoef += co;
tris[cp].matieres[sub].nb++;
}
}
});
for (var t in tris) { for (var m in tris[t].matieres) { var mat = tris[t].matieres[m]; mat.moy = mat.sommeCoef > 0 ? mat.somme / mat.sommeCoef : null; } }
notesOrig = nouvNotes;
if (onglet === "notes") notes();
else if (onglet === "accueil") accueil();
majCountsSide();
if (fab) { fab.style.opacity = '1'; fab.style.pointerEvents = 'auto'; }
} catch (e) {
if (fab) { fab.style.opacity = '1'; fab.style.pointerEvents = 'auto'; }
alert("Erreur: " + e.message);
}
}
window.rafraichirNotes = rafraichirNotes;
var refreshFab = document.createElement('button');
refreshFab.id = 'refreshFab';
refreshFab.className = 'btn-ed primary';
refreshFab.style.cssText += 'position:fixed;bottom:24px;right:24px;width:48px;height:48px;border-radius:50%;font-size:20px;box-shadow:0 4px 12px rgba(232,241,255,0.2);z-index:100000;display:flex;align-items:center;justify-content:center;opacity:0;transform:scale(0.8);transition:all 0.3s ease;pointer-events:none;padding:0;';
refreshFab.innerHTML = '\u21bb';
refreshFab.onclick = function() { window.rafraichirNotes(); };
document.body.appendChild(refreshFab);
window.montrerRefresh = function(show) {
var fab = document.getElementById('refreshFab');
if (fab) {
if (show) { fab.style.opacity = '1'; fab.style.transform = 'scale(1)'; fab.style.pointerEvents = 'auto'; }
else { fab.style.opacity = '0'; fab.style.transform = 'scale(0.8)'; fab.style.pointerEvents = 'none'; }
}
};
function updateBetaVisibility() {
var show = window.__edBetaActive === true;
['manuels','espaces','mesapplis'].forEach(function(tab) {
document.querySelectorAll('.tab-btn[data-tab="' + tab + '"]').forEach(function(btn) {
btn.style.display = show ? 'flex' : 'none';
});
});
}

function applyTabVisibility() {
var betaOn = window.__edBetaActive === true;
var tableauOn = localStorage.getItem('ed_showTableau') === 'true';
document.querySelectorAll('#ed-widget .tab-btn').forEach(function(b) {
var t = b.getAttribute('data-tab');
if (t === 'manuels' || t === 'espaces' || t === 'mesapplis') b.style.display = betaOn ? '' : 'none';
if (t === 'board') b.style.display = tableauOn ? '' : 'none';
});
}
function afficherContenu() {
sauvegarderScroll();

if (onglet === "accueil") { accueil(); window.montrerRefresh(true); }
else if (onglet === "notes") { notes(); window.montrerRefresh(true); }
else if (onglet === "devoirs") { try { devoirs(); } catch(e) { console.error('Devoirs error:', e); } window.montrerRefresh(false); }

else if (onglet === "carnet2") { carnet2(); window.montrerRefresh(false); }
else if (onglet === "viescolaire") { vieScolaire(); window.montrerRefresh(false); }
else if (onglet === "messagerie") { messagerie(); window.montrerRefresh(false); }
else if (onglet === "board") { board(); window.montrerRefresh(false); }

else if (onglet === "apilog") { apiLog(); window.montrerRefresh(false); }
else if (onglet === "settings") { param(); window.montrerRefresh(false); }
else if (onglet === "edt") { edt(); window.montrerRefresh(false); }
restaurerScroll();
}
var iconeAccueil = 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIyNCIgaGVpZ2h0PSIyNCIgdmlld0JveD0iMCAwIDI0IDI0IiBmaWxsPSJub25lIiBzdHJva2U9IiNmZmZmZmYiIHN0cm9rZS13aWR0aD0iMiIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIiBzdHJva2UtbGluZWpvaW49InJvdW5kIj48cGF0aCBkPSJNMTUgMjF2LThhMSAxIDAgMCAwLTEtMWgtNGExIDEgMCAwIDAtMSAxdjgiLz48cGF0aCBkPSJNMyAxMGEyIDIgMCAwIDEgLjcwOS0xLjUyOGw3LTZhMiAyIDAgMCAxIDIuNTgyIDBsNyA2QTIgMiAwIDAgMSAyMSAxMHY5YTIgMiAwIDAgMS0yIDJINWEyIDIgMCAwIDEtMi0yeiIvPjwvc3ZnPg==';
var iconeNotes = 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIyNCIgaGVpZ2h0PSIyNCIgdmlld0JveD0iMCAwIDI0IDI0IiBmaWxsPSJub25lIiBzdHJva2U9IiNmZmZmZmYiIHN0cm9rZS13aWR0aD0iMiIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIiBzdHJva2UtbGluZWpvaW49InJvdW5kIj48cGF0aCBkPSJNMTEgNWgxMCIvPjxwYXRoIGQ9Ik0xMSAxMmgxMCIvPjxwYXRoIGQ9Ik0xMSAxOWgxMCIvPjxwYXRoIGQ9Ik00IDRoMXY1Ii8+PHBhdGggZD0iTTQgOWgyIi8+PHBhdGggZD0iTTYuNSAyMEgzLjRjMC0xIDIuNi0xLjkyNSAyLjYtMy41YTEuNSAxLjUgMCAwIDAtMi42LTEuMDIiLz48L3N2Zz4=';
var iconeDevoirs = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>');
var iconeEdt = 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIyNCIgaGVpZ2h0PSIyNCIgdmlld0JveD0iMCAwIDI0IDI0IiBmaWxsPSJub25lIiBzdHJva2U9IiNmZmZmZmYiIHN0cm9rZS13aWR0aD0iMiIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIiBzdHJva2UtbGluZWpvaW49InJvdW5kIj48cGF0aCBkPSJNMTYgMTR2Mi4ybDEuNiAxIi8+PHBhdGggZD0iTTE2IDJ2NCIvPjxwYXRoIGQ9Ik0yMSA3LjVWNmEyIDIgMCAwIDAtMi0ySDVhMiAyIDAgMCAwLTIgMnYxNGEyIDIgMCAwIDAgMiAyaDMuNSIvPjxwYXRoIGQ9Ik0zIDEwaDUiLz48cGF0aCBkPSJNOCAydjQiLz48Y2lyY2xlIGN4PSIxNiIgY3k9IjE2IiByPSI2Ii8+PC9zdmc+';
var iconeCarnet2 = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M9 8h7"/><path d="M8 12h6"/><path d="M11 16h5"/></svg>');
var iconeVie = 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIyNCIgaGVpZ2h0PSIyNCIgdmlld0JveD0iMCAwIDI0IDI0IiBmaWxsPSJub25lIiBzdHJva2U9IiNmZmZmZmYiIHN0cm9rZS13aWR0aD0iMiIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIiBzdHJva2UtbGluZWpvaW49InJvdW5kIj48cGF0aCBkPSJNMiA2aDQiLz48cGF0aCBkPSJNMiAxMGg0Ii8+PHBhdGggZD0iTTIgMTRoNCIvPjxwYXRoIGQ9Ik0yIDE4aDQiLz48cmVjdCB3aWR0aD0iMTYiIGhlaWdodD0iMjAiIHg9IjQiIHk9IjIiIHJ4PSIyIi8+PHBhdGggZD0iTTE1IDJ2MjAiLz48cGF0aCBkPSJNMTUgN2g1Ii8+PHBhdGggZD0iTTE1IDEyaDUiLz48cGF0aCBkPSJNMTUgMTdoNSIvPjwvc3ZnPg==';
var iconeMessages = 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIyNCIgaGVpZ2h0PSIyNCIgdmlld0JveD0iMCAwIDI0IDI0IiBmaWxsPSJub25lIiBzdHJva2U9IiNmZmZmZmYiIHN0cm9rZS13aWR0aD0iMiIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIiBzdHJva2UtbGluZWpvaW49InJvdW5kIj48cGF0aCBkPSJtMjIgNy04Ljk5MSA1LjcyN2EyIDIgMCAwIDEtMi4wMDkgMEwyIDciLz48cmVjdCB4PSIyIiB5PSI0IiB3aWR0aD0iMjAiIGhlaWdodD0iMTYiIHJ4PSIyIi8+PC9zdmc+';
var iconeBoard = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="9" height="9" rx="2"/><rect x="14" y="14" width="7" height="7" rx="1.5"/><path d="M12 8h5a2 2 0 0 1 2 2v4"/><path d="M8 12v5a2 2 0 0 0 2 2h4"/></svg>');
var iconeEspaces = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="16" y="16" width="6" height="6" rx="1"/><rect x="2" y="16" width="6" height="6" rx="1"/><rect x="9" y="2" width="6" height="6" rx="1"/><path d="M5 16v-3a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v3"/><path d="M12 12V8"/></svg>');
var iconeMesApplis = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="7" height="18" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/></svg>');
var iconeManuels = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>');
var iconeManuels = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>');
var iconeParam = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/></svg>');
var iconeEspaces = (typeof iconeEspaces !== 'undefined') ? iconeEspaces : 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="16" y="16" width="6" height="6" rx="1"/><rect x="2" y="16" width="6" height="6" rx="1"/><rect x="9" y="2" width="6" height="6" rx="1"/><path d="M5 16v-3a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v3"/><path d="M12 12V8"/></svg>');
var iconeMesApplis = (typeof iconeMesApplis !== 'undefined') ? iconeMesApplis : 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="7" height="18" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/></svg>');
widget.innerHTML = `
<style>
@import url('https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&family=Inter:wght@400;500;600;700&family=Manrope:wght@400;500;600;700;800&display=swap');
* { margin:0; padding:0; box-sizing:border-box; }
body { font-family: 'Space Grotesk', system-ui, sans-serif; }
#ed-widget { background-color:#17191f; color:#e9ecf2; font-family: 'Space Grotesk', system-ui, sans-serif; -webkit-font-smoothing: antialiased; }
.m-container { padding:24px 28px; margin-left:260px; transition:margin-left 0.3s cubic-bezier(.15,.83,.66,1); position:relative; z-index:1; }
#ed-side-nav { position:fixed; left:0; top:0; bottom:0; width:260px; background:#fff; display:flex; flex-direction:column; z-index:260; overflow:hidden; border-right:1px solid #edeff4; transition:width 0.3s cubic-bezier(.15,.83,.66,1), transform 0.32s cubic-bezier(.15,.83,.66,1); }
.side-head { display:flex; align-items:center; justify-content:space-between; padding:14px 12px; gap:8px; }
.logo-text { color:#0f172a; font-weight:700; font-size:15px; padding-left:6px; white-space:nowrap; display:flex; align-items:center; gap:8px; font-family:'Inter',system-ui,sans-serif; }
.logo-dot { width:10px; height:10px; border-radius:3px; background:linear-gradient(135deg,#5b8cff,#1a56ff); flex-shrink:0; }
.side-toggle { width:36px; height:36px; border-radius:50%; background:#f2f4f8; border:1px solid #edeff4; color:#8a94a6; display:flex; align-items:center; justify-content:center; cursor:pointer; flex-shrink:0; transition:background 0.2s; padding:0; }
.side-toggle:hover { background:#e8ebf1; }
#ed-side-nav .tab-bar { flex-direction:column; align-items:stretch; background:transparent !important; margin:0; padding:8px; gap:2px; border:none !important; border-radius:0 !important; flex:1; overflow-y:auto; display:flex; }
#ed-side-nav .tab-btn { justify-content:flex-start; color:#3f4757; font-size:13.5px; font-weight:500; padding:10px 12px; border-radius:10px; border:none; background:transparent; width:100%; display:flex; align-items:center; gap:11px; cursor:pointer; transition:background 0.2s; white-space:nowrap; font-family:'Inter',system-ui,sans-serif; }
#ed-side-nav .tab-btn:hover { background:#f5f7fb; }
#ed-side-nav .tab-btn.active { background:#eef3ff; color:#1a56ff; font-weight:600; }
#ed-side-nav .tab-btn img { filter:brightness(0); opacity:0.5; flex-shrink:0; }
#ed-side-nav .tab-btn.active img { opacity:1; }
.btn-label { white-space:nowrap; overflow:hidden; }
.side-count { margin-left:auto; font-size:10.5px; font-weight:500; color:#8a94a6; }
#ed-side-nav .tab-btn.active .side-count { color:#1a56ff; }
.side-user { display:flex; align-items:center; gap:10px; padding:14px 12px; border-top:1px solid #edeff4; cursor:pointer; transition:background 0.2s; }
.side-user:hover { background:#f5f7fb; }
.side-avatar { width:34px; height:34px; border-radius:50%; background:#eef3ff; border:1px solid #d5e1ff; color:#1a56ff; display:flex; align-items:center; justify-content:center; font-weight:700; font-size:13px; flex-shrink:0; margin-left:6px; }
.side-user-name { color:#0f172a; font-size:14px; font-weight:600; white-space:nowrap; overflow:hidden; }
#ed-menu-fab { position:fixed; top:14px; left:14px; width:44px; height:44px; border-radius:50%; background:rgba(255,255,255,0.92); border:1px solid #edeff4; display:none; align-items:center; justify-content:center; cursor:pointer; z-index:300; color:#0f172a; padding:0; }
#ed-side-overlay { position:fixed; inset:0; background:rgba(10,12,16,0.6); backdrop-filter:blur(4px); z-index:250; opacity:0; pointer-events:none; transition:opacity 0.3s ease; }
#ed-side-overlay.active { opacity:1; pointer-events:auto; }
@media(min-width:769px){
#ed-menu-fab { display:none !important; }
#ed-side-overlay { display:none; }
#ed-side-nav { transform:none !important; }
#ed-widget.nav-collapsed #ed-side-nav { width:64px; }
#ed-widget.nav-collapsed .m-container { margin-left:64px; }
#ed-widget.nav-collapsed .logo-text, #ed-widget.nav-collapsed .btn-label, #ed-widget.nav-collapsed .side-user-name, #ed-widget.nav-collapsed .side-count { display:none; }
#ed-widget.nav-collapsed .side-head { justify-content:center; padding:14px 0; }
#ed-widget.nav-collapsed .tab-btn { justify-content:center; padding:11px 0; }
#ed-widget.nav-collapsed .side-user { justify-content:center; }
#ed-widget.nav-collapsed .side-avatar { margin:0; }
}
#ed-widget .mi{width:16px;height:16px;stroke:currentColor;fill:none;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round;flex-shrink:0}
#ed-widget .mi.sm{width:12px;height:12px}
.light-wrap{margin:-24px -28px;min-height:calc(100vh - 48px);padding:24px 28px;background:#1a1a1a;font-family:'Inter',system-ui,sans-serif;color:#e9ecf2;}
@media(max-width:768px){.light-wrap{margin:-70px -14px -14px;padding:70px 14px 14px;}}
.set-app{max-width:720px;margin:0 auto;font-family:'Inter',system-ui,sans-serif;color:#0f172a;}
.set-head{display:flex;align-items:center;gap:12px;margin-bottom:26px;flex-wrap:wrap;}
.set-head h1{font-size:30px;font-weight:700;letter-spacing:-0.02em;color:#0f172a;}
.set-tab{padding:5px 13px;border-radius:999px;background:#eef3ff;color:#1a56ff;font-size:12px;font-weight:600;}
.set-card{background:#fff;border:1px solid #edeff4;border-radius:16px;padding:20px 22px;margin-bottom:14px;box-shadow:0 2px 8px rgba(15,23,42,0.05);}
.set-row{display:flex;justify-content:space-between;align-items:center;gap:20px;}
.set-title{font-size:15px;font-weight:600;color:#0f172a;}
.set-desc{font-size:12.5px;color:#8a94a6;margin-top:4px;line-height:1.5;max-width:440px;}
.set-switch{position:relative;display:inline-block;width:46px;height:26px;flex-shrink:0;}
.set-switch input{opacity:0;width:0;height:0;}
.set-switch .sl{position:absolute;cursor:pointer;inset:0;background:#e2e6ee;border-radius:999px;transition:.25s;}
.set-switch .sl:before{content:"";position:absolute;height:20px;width:20px;left:3px;top:3px;background:#fff;border-radius:50%;transition:.25s;box-shadow:0 1px 3px rgba(15,23,42,.25);}
.set-switch input:checked + .sl{background:#1a56ff;}
.set-switch input:checked + .sl:before{transform:translateX(20px);}
.set-range{width:100%;accent-color:#1a56ff;margin-top:16px;cursor:pointer;}
.set-val{color:#1a56ff;font-weight:700;font-size:13px;}
.set-num{width:110px;padding:10px 12px;border:1px solid #edeff4;border-radius:10px;font:inherit;font-size:14px;color:#0f172a;background:#f8fafc;outline:none;transition:.2s;}
.set-num:focus{border-color:#1a56ff;background:#fff;box-shadow:0 0 0 3px rgba(26,86,255,.12);}
.set-confirm{width:100%;margin-top:22px;padding:15px;border:none;border-radius:14px;background:#0f172a;color:#fff;font:600 14px 'Inter',system-ui,sans-serif;cursor:pointer;transition:.25s;}
.set-confirm:hover{background:#1e293b;}
.set-confirm.armed{background:#f43f5e;}
.hui-hero{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;flex-wrap:wrap;background:#fff;padding:24px;box-shadow:0 10px 30px rgba(15,23,42,.08);margin-bottom:16px;border-radius:20px;}
.hui-eyebrow{font-size:10.5px;letter-spacing:.14em;text-transform:uppercase;color:#8a94a6;font-weight:700;margin-bottom:6px;}
.hui-title{font-size:28px;font-weight:700;letter-spacing:-.02em;color:#0f172a;}
.hui-msg{color:#8a94a6;font-size:13px;margin-top:10px;}
.hui-stats{width:280px;background:#f8fafc;border:1px solid #edeff4;padding:18px;display:grid;gap:12px;border-radius:16px;}
.hui-stat span{font-size:10.5px;text-transform:uppercase;letter-spacing:.1em;color:#8a94a6;font-weight:700;}
.hui-stat strong{display:block;font-size:26px;color:#1a56ff;font-weight:700;}
.hui-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:16px;}
.hui-card{background:#fff;padding:20px;box-shadow:0 10px 30px rgba(15,23,42,.08);border-radius:16px;}
.hui-cardtitle{font-size:10.5px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:#8a94a6;margin-bottom:12px;}
.hui-row{display:flex;justify-content:space-between;font-size:13px;color:#3f4757;margin-bottom:10px;}
.hui-row strong{color:#0f172a;}
.mui-app{display:flex;width:100%;height:calc(100vh - 96px);min-height:540px;background:#fff;border-radius:20px;overflow:hidden;box-shadow:0 30px 60px rgba(15,23,42,.18);}
.mui-side{width:225px;flex-shrink:0;border-right:1px solid #edeff4;padding:18px 12px;display:flex;flex-direction:column;gap:14px;overflow-y:auto;min-height:0;}
.mui-nav{display:flex;flex-direction:column;gap:2px;}
.mui-item{display:flex;align-items:center;gap:10px;padding:9px 10px;border-radius:9px;font-size:13px;color:#3f4757;cursor:pointer;transition:.15s;background:none;border:none;width:100%;text-align:left;font-family:inherit;}
.mui-item:hover{background:#f5f7fb;}
.mui-item.active{background:#eef3ff;color:#1a56ff;font-weight:600;}
.mui-item .mi{color:#8a94a6;}
.mui-item.active .mi{color:#1a56ff;}
.mui-count{margin-left:auto;font-size:10.5px;font-weight:500;color:#8a94a6;font-style:normal;}
.mui-tagshead{display:flex;align-items:center;justify-content:space-between;padding:0 10px;margin-bottom:4px;}
.mui-tagshead span{font-size:10.5px;font-weight:700;letter-spacing:.09em;color:#8a94a6;}
.mui-dot{width:8px;height:8px;border-radius:50%;flex-shrink:0;display:inline-block;}
.mui-list{width:330px;flex-shrink:0;border-right:1px solid #edeff4;display:flex;flex-direction:column;min-height:0;overflow:hidden;}
.mui-listhead{padding:18px 16px 12px;}
.mui-listcount{font-size:11px;color:#8a94a6;margin-bottom:10px;}
.mui-searchrow{display:flex;gap:8px;}
.mui-search{flex:1;display:flex;align-items:center;gap:8px;height:38px;padding:0 12px;border-radius:10px;background:#f2f4f8;color:#8a94a6;}
.mui-search input{flex:1;border:none;outline:none;background:transparent;font:inherit;font-size:12px;color:#0f172a;}
.mui-chipfilter{display:inline-flex;align-items:center;gap:7px;margin-top:10px;padding:6px 11px;border:1px solid #edeff4;border-radius:8px;font-size:11px;color:#3f4757;background:#fff;cursor:pointer;font-family:inherit;}
.mui-maillist{flex:1;overflow-y:auto;border-top:1px solid #edeff4;min-height:0;}
.mui-mail{padding:13px 14px;border-bottom:1px solid #f2f4f8;cursor:pointer;position:relative;}
.mui-mail:hover{background:#f8fafc;}
.mui-mail.selected{background:#eef3ff;}

.mui-row1{display:flex;align-items:center;gap:8px;}
.mui-row1 h4{flex:1;font-size:12.5px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#0f172a;}
.mui-row1 time{font-size:10px;color:#8a94a6;}
.mui-sub{display:flex;align-items:center;gap:6px;margin-top:5px;}
.mui-sender{font-size:11.5px;color:#3f4757;flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.mui-addtag{width:22px;height:22px;border-radius:6px;display:grid;place-items:center;color:#8a94a6;background:none;border:none;cursor:pointer;}
.mui-addtag:hover{background:#eef3ff;color:#1a56ff;}
.mui-preview{margin-top:5px;font-size:10.5px;line-height:1.55;color:#8a94a6;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;}
.mui-chips{display:flex;gap:6px;margin-top:8px;flex-wrap:wrap;align-items:center;}
.mui-chip{display:inline-flex;align-items:center;gap:5px;padding:4px 8px;border:1px solid #edeff4;border-radius:8px;background:#fff;font-size:9.5px;color:#8a94a6;}
.mui-tagchip{display:inline-flex;align-items:center;gap:5px;padding:4px 8px;border-radius:999px;font-size:9.5px;color:#3f4757;background:#f2f4f8;}
.mui-reader{flex:1;min-width:0;display:flex;flex-direction:column;min-height:0;}
.mui-readertop{display:flex;align-items:center;justify-content:center;padding:12px 20px;border-bottom:1px solid #edeff4;position:relative;min-height:57px;}
.mui-eyebtn{position:relative;width:32px;height:32px;border-radius:9px;display:grid;place-items:center;color:#8a94a6;cursor:pointer;background:none;border:none;}
.mui-eyebtn:hover{background:#f2f4f8;color:#0f172a;}
.mui-eyebtn.on{color:#1a56ff;}
.mui-readerscroll{flex:1;overflow-y:auto;padding:24px 30px;}
.mui-msghead{display:flex;align-items:center;gap:12px;flex-wrap:wrap;}
.mui-avatar{width:38px;height:38px;border-radius:50%;display:grid;place-items:center;color:#fff;font-weight:600;font-size:12px;flex-shrink:0;}
.mui-who{min-width:0;}
.mui-who strong{font-size:13.5px;display:block;color:#0f172a;}
.mui-who span{font-size:10.5px;color:#8a94a6;display:block;margin-top:2px;}
.mui-meta{margin-left:auto;display:flex;align-items:center;gap:4px;color:#8a94a6;}
.mui-meta time{font-size:10px;margin-right:8px;white-space:nowrap;}
.mui-star.on{color:#f2a516;}
.mui-star.on .mi{fill:currentColor;}
.mui-subject{font-size:17px;font-weight:700;margin:20px 0 16px;color:#0f172a;}
.mui-body p, .mui-body div{font-size:12.5px;line-height:1.75;color:#3f4757;margin-bottom:12px;}
.mui-attachhead{display:flex;align-items:center;justify-content:space-between;margin-top:22px;padding-top:16px;border-top:1px solid #edeff4;}
.mui-attachhead h5{font-size:10.5px;font-weight:700;letter-spacing:.08em;color:#8a94a6;}
.mui-attachgrid{display:flex;gap:12px;margin-top:12px;flex-wrap:wrap;}
.mui-attach{display:flex;align-items:center;gap:10px;min-width:170px;padding:10px 14px;border:1px solid #edeff4;border-radius:12px;cursor:pointer;background:#fff;font-family:inherit;text-align:left;}
.mui-attach:hover{border-color:#c9d4ff;box-shadow:0 6px 14px rgba(15,23,42,.06);}
.mui-fileic{width:34px;height:34px;border-radius:9px;background:#f2f4f8;display:grid;place-items:center;color:#8a94a6;}
.mui-attach strong{font-size:11.5px;display:block;color:#0f172a;}
.mui-attach span{font-size:9.5px;color:#8a94a6;}
.mui-empty{min-height:200px;height:100%;display:flex;align-items:center;justify-content:center;color:#8a94a6;font-size:12px;}
@media(max-width:1000px){.mui-side{display:none}}
@media(max-width:700px){.mui-list{width:100%}.mui-reader{display:none}}
.selector-container { margin-bottom:20px; }
.trimester-selector { background:#1b1e25; border-radius:14px; padding:6px; display:flex; gap:6px; border:1px solid rgba(255,255,255,0.08); }
.trimester-option { flex:1; padding:12px; text-align:center; font-size:13px; font-weight:500; color:#9aa3b1; background:transparent; border:none; border-radius:7px; cursor:pointer; transition: all 0.25s cubic-bezier(.15,.83,.66,1); }
.trimester-option.active { background:rgba(255,255,255,0.05); color:#e8f1ff; border:1px solid rgba(255,255,255,0.16); }
.stats-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(200px,1fr)); gap:12px; margin-bottom:24px; }
.stat-card { background:#1b1e25; border-radius:14px; padding:16px; text-align:center; border:1px solid rgba(255,255,255,0.08); }
.stat-label { font-size:11px; color:#667080; margin-bottom:6px; text-transform:uppercase; letter-spacing:0.1em; font-family: 'JetBrains Mono', monospace; }
.stat-value { font-size:40px; font-weight:700; color:#e8f1ff; }
.stat-sub { font-size:11px; color:#9aa3b1; margin-top:6px; }
.subjects-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(300px,1fr)); gap:12px; margin-bottom:24px; }
.subject-card { background:#1b1e25; border-radius:14px; padding:16px; cursor:pointer; transition:border-color 0.25s cubic-bezier(.15,.83,.66,1); border:1px solid rgba(255,255,255,0.08); }
.subject-card:hover { border-color:rgba(255,255,255,0.16); }
.subject-header { display:flex; justify-content:space-between; align-items:baseline; margin-bottom:12px; padding-bottom:10px; border-bottom:1px solid rgba(255,255,255,0.08); }
.subject-name { font-size:15px; font-weight:600; color:#e9ecf2; }
.subject-average { font-size:24px; font-weight:700; color:#e8f1ff; }
.subject-stats { display:flex; justify-content:space-between; color:#9aa3b1; font-size:12px; }
.grade-indicator { width:7px; height:7px; border-radius:50%; display:inline-block; margin-right:5px; background:#e8f1ff; }
.annual-card { background:#1b1e25; border-radius:14px; padding:24px; text-align:center; border:1px solid rgba(232,241,255,0.2); margin-top:8px; }
.annual-label { font-size:11px; color:#667080; margin-bottom:10px; text-transform:uppercase; letter-spacing:0.1em; font-family: 'JetBrains Mono', monospace; }
.annual-value { font-size:48px; font-weight:800; color:#e8f1ff; }
.annual-note-count { font-size:12px; color:#9aa3b1; margin-top:10px; }
.home-hero { display:flex; flex-direction:row; background:#1b1e25; padding:24px; border-radius:14px; margin-bottom:20px; align-items:flex-start; justify-content:space-between; flex-wrap:wrap; gap:16px; border:1px solid rgba(255,255,255,0.08); }
.hero-copy { max-width:480px; }
.eyebrow { font-size:10.5px; letter-spacing:0.14em; text-transform:uppercase; color:#667080; margin-bottom:6px; font-family: 'JetBrains Mono', monospace; }
.title-container { display:flex; align-items:baseline; gap:8px; margin-bottom:10px; }
.home-hero h1 { font-size:30px; color:#e9ecf2; margin:0; font-weight:700; letter-spacing:-0.02em; }
.dash-animated { display:inline-block; font-size:1.8em; color:#e8f1ff; }
.hero-card { max-width:300px; width:300px; background:#14161c; border:1px solid rgba(255,255,255,0.08); border-radius:14px; padding:20px; display:grid; gap:14px; height:fit-content; flex-shrink:0; }
.hero-stats { display:flex; flex-direction:column; color:#e9ecf2; gap:6px; }
.hero-stats span { color:#667080; font-size:10.5px; text-transform:uppercase; letter-spacing:0.1em; font-family: 'JetBrains Mono', monospace; }
.hero-stats strong { font-size:28px; color:#e8f1ff; }
.home-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(220px,1fr)); gap:12px; margin-bottom:20px; }
.home-card { background:#1b1e25; border-radius:14px; padding:18px; border:1px solid rgba(255,255,255,0.08); }
.card-title { color:#667080; font-size:10.5px; margin-bottom:12px; text-transform:uppercase; letter-spacing:0.14em; font-family: 'JetBrains Mono', monospace; }
.home-subject { display:flex; justify-content:space-between; margin-bottom:10px; color:#e9ecf2; font-size:14px; }
.task-card { background:#1b1e25; border-radius:14px; padding:14px; margin-bottom:10px; border:1px solid rgba(255,255,255,0.08); }
.task-meta { display:flex; justify-content:space-between; flex-wrap:wrap; gap:8px; margin-bottom:8px; }
.task-meta span { color:#9aa3b1; font-size:11px; }
.task-content { color:#e9ecf2; font-size:13px; line-height:1.6; margin-top:8px; white-space:pre-line; }
.task-badge { font-size:10px; text-transform:uppercase; padding:3px 7px; border-radius:999px; background:rgba(232,241,255,0.1); color:#e8f1ff; border:1px solid rgba(255,255,255,0.08); letter-spacing:0.05em; }
.empty-state { text-align:center; padding:48px 20px; background:#1b1e25; border-radius:14px; border:1px solid rgba(255,255,255,0.08); }
.empty-state p { color:#9aa3b1; font-size:15px; }
.date-pill { background:#1b1e25; border-radius:14px; padding:12px 16px; margin-bottom:10px; display:flex; justify-content:space-between; align-items:center; cursor:pointer; border:1px solid rgba(255,255,255,0.08); transition: all 0.25s; }
.date-pill:hover { border-color:rgba(255,255,255,0.16); background:#20242c; }
.carnet2-card { background:#1b1e25; border-radius:14px; padding:16px; margin-bottom:12px; border:1px solid rgba(255,255,255,0.08); transition: all 0.25s; }
.carnet2-card:hover { border-color:rgba(255,255,255,0.16); background:#20242c; }
.profile-overlay { position:fixed; top:0; left:0; width:100%; height:100%; background:rgba(10,12,16,0.62); backdrop-filter:blur(8px); z-index:100000; opacity:0; pointer-events:none; transition:opacity 0.2s ease; }
.profile-overlay.active { opacity:1; pointer-events:auto; }
.profile-dropdown { position:fixed; top:50% !important; left:50% !important; transform:translate(-50%,-44%) !important; width:300px; background:#1b1e25; border-radius:14px; padding:24px; z-index:100001; opacity:0; pointer-events:none; transition:opacity 0.22s ease,transform 0.22s ease; border:1px solid rgba(255,255,255,0.16); box-shadow:0 24px 60px rgba(0,0,0,0.6); }
.profile-dropdown.active { transform:translate(-50%,-50%) !important; opacity:1; pointer-events:auto; }
.profile-pic { width:56px; height:56px; border-radius:50%; background:#20242c; border:1px solid rgba(255,255,255,0.16); display:flex; align-items:center; justify-content:center; font-weight:700; font-size:22px; color:#e8f1ff; }
.profile-signout { width:100%; padding:12px; background:rgba(255,255,255,0.02); border:1px solid rgba(255,255,255,0.16); border-radius:7px; color:#e9ecf2; font-size:14px; font-weight:600; cursor:pointer; margin-top:14px; transition: all 0.25s; }
.profile-signout:hover { background:rgba(255,255,255,0.05); border-color:rgba(255,255,255,0.3); }
.notes-table-ed { border-radius:14px; overflow:hidden; border:1px solid rgba(255,255,255,0.08); }
.notes-table-ed thead tr { background:#20242c; }
.notes-table-ed tbody tr { background:#1b1e25; border-bottom:1px solid rgba(255,255,255,0.08); }
.notes-table-ed tbody tr:hover { background:#20242c; }
.notes-table-ed th { color:#e8f1ff !important; font-family: 'JetBrains Mono', monospace; font-size:11px; text-transform:uppercase; letter-spacing:0.1em; }
.notes-table-ed td { color:#e9ecf2 !important; }
.settings-container label { color:#e9ecf2; }
.settings-container strong { color:#e9ecf2; }
.settings-container input[type="number"], .settings-container input[type="text"], .settings-container select { width:100%; color:#e9ecf2; font:400 13px 'Space Grotesk', sans-serif; background:#14161c; border:1px solid rgba(255,255,255,0.08); border-radius:7px; padding:10px 12px; transition:all 0.25s; appearance:none; }
.settings-container input:hover, .settings-container select:hover { border-color:rgba(255,255,255,0.16); }
.settings-container input:focus, .settings-container select:focus { outline:none; border-color:rgba(255,255,255,0.28); box-shadow:0 0 0 1px rgba(232,241,255,0.55),0 0 18px rgba(210,228,255,0.15); }
.settings-container input[type="range"] { accent-color:#e8f1ff; }
.check{display:flex;align-items:center;gap:8px;font-size:13px;color:#9aa3b1;cursor:pointer;position:relative; margin-bottom:12px;}
.check input{position:absolute;opacity:0}
.check .box{width:16px;height:16px;border-radius:4px;border:1px solid rgba(255,255,255,0.16);background:#14161c;display:grid;place-items:center;color:#e8f1ff;transition:all .25s cubic-bezier(.15,.83,.66,1)}
.check .box svg{opacity:0;transform:scale(.4);transition:all .25s cubic-bezier(.15,.83,.66,1)}
.check input:checked ~ .box{background:#20242c;border-color:rgba(255,255,255,0.3);box-shadow:0 0 10px rgba(210,228,255,0.12)}
.check input:checked ~ .box svg{opacity:1;transform:scale(1)}
.check:hover{color:#e9ecf2}
.btn-ed { position:relative; display:inline-flex; align-items:center; gap:8px; cursor:pointer; font:500 13px/1 'Space Grotesk', sans-serif; color:#e9ecf2; padding:11px 16px; border-radius:7px; border:1px solid rgba(255,255,255,0.16); background:rgba(255,255,255,0.02); transition:border-color 0.25s, background 0.25s; }
.btn-ed:hover { border-color:rgba(255,255,255,0.3); background:rgba(255,255,255,0.05); }
.btn-ed.primary { background:radial-gradient(120% 110% at 50% 100%,rgba(210,225,255,.16),transparent 55%) #171a20; color:#e8f1ff; }
.btn-ed.ghost { background:rgba(255,255,255,0.02); border-color:rgba(255,255,255,0.08); }
.btn-ed.sm { padding:8px 12px; font-size:12px; }
.btn-ed.danger { color:#e9ecf2; border-color:rgba(255,255,255,0.16); }
.message-item { background:#1b1e25; border-radius:14px; padding:14px; margin-bottom:10px; cursor:pointer; border:1px solid rgba(255,255,255,0.08); transition:all 0.25s; }
.message-item:hover { border-color:rgba(255,255,255,0.16); background:#20242c; }
.dash-stats{background:#fff;border-radius:16px;box-shadow:0 2px 8px rgba(0,0,0,.06);padding:28px 16px;display:grid;grid-template-columns:repeat(4,1fr);margin-bottom:24px;border:1px solid rgba(0,0,0,0.06);}
.dash-stat{padding:0 20px;}
.dash-stat+.dash-stat{border-left:1px solid rgba(0,0,0,0.06);}
.dash-stat .dash-label{font-size:12px;font-weight:500;color:#666;}
.dash-stat .dash-num{font-size:32px;font-weight:700;margin:10px 0 8px;color:#1a1a1a;}
.dash-stat .dash-delta{font-size:12px;color:#888;}
.dash-up{color:#35c24e;font-weight:600;}
.dash-down{color:#f43f5e;font-weight:600;}
.dash-row{display:grid;grid-template-columns:1fr 1fr;gap:20px;}
.dash-card{background:#fff;border-radius:16px;padding:24px;border:1px solid rgba(0,0,0,0.06);box-shadow:0 2px 8px rgba(0,0,0,.06);}
.dash-card-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;}
.dash-card-head h2{font-size:17px;font-weight:600;color:#1a1a1a;}
.dash-card-head .dash-text{color:#999;font-size:12px;}
.dash-donut-wrap{position:relative;display:flex;justify-content:center;margin:20px 0 24px;}
.dash-legend{list-style:none;padding:0;}
.dash-legend li{display:flex;align-items:center;font-size:13px;color:#555;margin:10px 0;}
.dash-legend .dash-dot{width:10px;height:10px;border-radius:50%;margin-right:10px;display:inline-block;flex-shrink:0;}
.dash-legend b{margin-left:auto;color:#1a1a1a;font-size:14px;font-weight:600;}
@media(max-width:768px){
.dash-stats{grid-template-columns:1fr 1fr;row-gap:20px;}
.dash-row{grid-template-columns:1fr;}
}
@media(max-width:768px){
.m-container { margin-left:0 !important; padding:70px 14px 14px; }
#ed-menu-fab { display:flex; }
#ed-widget.nav-open #ed-menu-fab { display:none; }
#ed-side-nav { width:280px; transform:translateX(-100%); }
#ed-side-nav.open { transform:translateX(0); }
.subjects-grid{grid-template-columns:1fr;}
.stat-value{font-size:32px;}
.annual-value{font-size:40px;}
}
.cdt-wrap{margin:-24px -28px;padding:24px 28px;min-height:calc(100vh - 48px);background:linear-gradient(120deg,#fdf9f2 0%,#faeadb 55%,#f8e1cb 100%);color:var(--navy,#1f3a52);font-family:'Inter',sans-serif;}
@media(max-width:768px){.cdt-wrap{margin:-70px -14px -14px;padding:70px 14px 14px;}}
.cdt-wrap *{box-sizing:border-box;}
.cdt-welcome{display:flex;justify-content:space-between;align-items:flex-end;margin:26px 0 34px;flex-wrap:wrap;gap:24px;}
.cdt-welcome h1{font-size:32px;font-weight:600;color:#21384d;}
.cdt-welcome p{margin-top:10px;font-size:18px;color:#33475b;}
.cdt-stats{display:flex;gap:48px;}
.cdt-stat{text-align:center;pointer-events:none;}
.cdt-row{display:flex;align-items:center;gap:10px;justify-content:center;color:#31485d;}
.cdt-num{font-size:46px;font-weight:600;color:#21384d;line-height:1;pointer-events:none;}
.cdt-lbl{font-size:12px;color:#4d6072;margin-top:6px;}
.cdt-card{background:rgba(255,253,248,.55);border:1px solid rgba(255,255,255,.65);border-radius:18px;padding:24px;box-shadow:0 10px 28px rgba(180,120,60,.08);}
.cdt-card h2{font-size:20px;font-weight:600;color:#21384d;}
.cdt-grid-mid{display:grid;grid-template-columns:1.35fr .82fr 1fr;gap:24px;margin-bottom:24px;}
.cdt-grid-bot{display:grid;grid-template-columns:2.05fr 1fr;gap:24px;}
.cdt-card-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;}
.cdt-module{font-size:13px;color:#5c6c7c;margin:6px 0 18px;}
.cdt-track{height:8px;background:#e9ddcc;border-radius:99px;overflow:hidden;}
.cdt-fill{height:100%;border-radius:99px;background:linear-gradient(90deg,#d8801f,#e8a33c);}
.cdt-pct{font-size:11px;color:#5c6c7c;margin:8px 0 6px;}
.cdt-chart{width:100%;height:auto;display:block;}
.cdt-att-sub{font-size:13px;color:#33475b;margin:4px 0 18px;}
.cdt-cal-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;padding:0 6px;}
.cdt-cal-head span{font-size:14px;font-weight:600;color:#21384d;}
.cdt-cal-head button{background:none;border:none;cursor:pointer;color:#21384d;display:flex;padding:4px;}
.cdt-cal-grid{display:grid;grid-template-columns:repeat(7,1fr);row-gap:10px;text-align:center;}
.cdt-dow{font-size:11px;font-weight:600;color:#d9962b;}
.cdt-day{font-size:13px;color:#31485d;width:32px;height:32px;display:flex;align-items:center;justify-content:center;margin:0 auto;border-radius:50%;cursor:pointer;transition:.2s;}
.cdt-day.dim{color:#9aa7b4;cursor:default;}
.cdt-day.att{color:#dd8f2d;font-weight:600;}
.cdt-day.today{background:#dd8f2d;color:#fff;font-weight:600;}
.cdt-day.selected{background:#1f3a52;color:#fff;font-weight:600;}
.cdt-day:not(.dim):hover{background:rgba(221,143,45,.2);}
.cdt-sched-item{display:flex;gap:14px;background:rgba(255,255,255,.45);border-radius:14px;padding:16px;margin-bottom:14px;align-items:center;}
.cdt-sched-item:last-child{margin-bottom:0;}
.cdt-date-blk{text-align:center;min-width:34px;}
.cdt-date-blk b{display:block;font-size:17px;color:#21384d;}
.cdt-date-blk i{font-style:normal;font-size:11px;color:#7d8b99;}
.cdt-sched-mid{flex:1;}
.cdt-sched-mid h3{font-size:14px;font-weight:500;color:#21384d;line-height:1.45;}
.cdt-times{text-align:right;font-size:12px;color:#33475b;line-height:1.7;white-space:nowrap;margin-right:10px;}
.cdt-mark-btn{background:#f0e0cb;border:1px solid #f0e0cb;border-radius:8px;font-size:11px;font-weight:500;color:#21384d;cursor:pointer;padding:6px 12px;transition:.2s;font-family:inherit;}
.cdt-mark-btn:hover{background:#e9d5bb;}
.cdt-btn-sm{font-size:11px;padding:6px 12px;}
.cdt-inst-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:16px;margin-top:20px;}
.cdt-inst{background:rgba(255,255,255,.4);border-radius:14px;padding:18px 14px;}
.cdt-inst-top{display:flex;align-items:center;gap:10px;margin-bottom:16px;}
.cdt-inst-top b{display:block;font-size:14px;font-weight:600;color:#21384d;line-height:1.3;}
.cdt-inst-top small{font-size:11px;color:#7d8b99;}
.cdt-btn{display:block;width:100%;padding:9px 0;border-radius:8px;font-size:12px;font-weight:500;color:#21384d;cursor:pointer;margin-bottom:10px;transition:.2s;text-align:center;font-family:inherit;}
.cdt-btn:last-child{margin-bottom:0;}
.cdt-btn.solid{background:#f0e0cb;border:1px solid #f0e0cb;}
.cdt-btn.solid:hover{background:#e9d5bb;}
.cdt-btn.outline{background:transparent;border:1px solid #d9c7ae;}
.cdt-btn.outline:hover{background:rgba(217,199,174,.25);}
.cdt-empty{text-align:center;padding:24px 10px;color:#5c6c7c;font-size:13px;}
@media(max-width:1080px){.cdt-grid-mid,.cdt-grid-bot{grid-template-columns:1fr;}.cdt-inst-grid{grid-template-columns:repeat(2,1fr);}}
@media(max-width:560px){.cdt-inst-grid{grid-template-columns:1fr;}.cdt-stats{gap:28px;flex-wrap:wrap;justify-content:center;}}

.edt-app{display:flex;min-height:calc(100vh - 48px);margin:-24px -28px;background:#141414;font-family:'Manrope','Inter',system-ui,sans-serif;color:#f2f2f2;}
.edt-main{flex:1;display:flex;flex-direction:column;min-width:0;padding:16px 18px;}
.edt-topbar{padding:4px 4px 14px;}
.edt-topbar h1{font-size:16px;font-weight:700;}
.edt-panel{flex:1;background:#1d1d1d;border-radius:14px;padding:16px 18px;display:flex;flex-direction:column;overflow:hidden;}
.edt-controls{display:flex;align-items:center;gap:10px;margin-bottom:14px;flex-wrap:wrap;}
.edt-controls h2{font-size:15px;font-weight:700;margin-right:auto;}
.edt-btn{background:#262626;border:1px solid #363636;color:#eaeaea;padding:8px 14px;border-radius:8px;font-size:12.5px;font-weight:600;display:flex;align-items:center;gap:7px;cursor:pointer;font-family:inherit;}
.edt-btn.yellow{background:#f0d63c;border-color:#f0d63c;color:#111;}
.edt-dd{position:relative;}
.edt-menu{position:absolute;top:calc(100% + 6px);right:0;background:#262626;border:1px solid #3a3a3a;border-radius:10px;padding:6px;min-width:200px;display:none;z-index:40;box-shadow:0 14px 30px rgba(0,0,0,.45);}
.edt-dd.open .edt-menu{display:block;}
.edt-menu button{display:flex;width:100%;justify-content:space-between;align-items:center;background:none;border:none;color:#ddd;padding:8px 10px;border-radius:7px;font-size:12.5px;cursor:pointer;font-family:inherit;}
.edt-menu button:hover{background:#333;}
.edt-menu .chk{color:#f0d63c;visibility:hidden;}
.edt-menu button.sel .chk{visibility:visible;}
.edt-hidden{display:none!important;}
.edt-timeline{flex:1;overflow-y:auto;padding-right:8px;position:relative;}
.edt-timeline::-webkit-scrollbar{width:4px;}
.edt-timeline::-webkit-scrollbar-thumb{background:#f0d63c;border-radius:2px;}
#edtDayBody{position:relative;}
.edt-hour-label{position:absolute;left:0;width:60px;text-align:right;font-size:10.5px;color:#9a9a9a;line-height:1.25;}
.edt-hour-line{position:absolute;left:74px;right:0;border-top:1px solid #2a2a2a;}
.edt-task{position:absolute;left:74px;right:6px;background:#262626;border-radius:10px;padding:10px 12px;box-shadow:inset 0 0 0 1px #313131;}
.edt-task.yellow{background:#f0d63c;color:#161616;box-shadow:none;}
.edt-task.ann{opacity:.45;}
.edt-task.ann .edt-t-title{text-decoration:line-through;}
.edt-task-top{display:flex;justify-content:space-between;gap:8px;align-items:center;}
.edt-t-title{font-size:12.5px;font-weight:700;display:flex;align-items:center;gap:7px;}
.edt-dur{font-size:10.5px;color:#9a9a9a;}
.edt-task.yellow .edt-dur{color:#57491c;}
.edt-t-time{font-size:11px;color:#9a9a9a;margin:3px 0 0 2px;}
.edt-task.yellow .edt-t-time{color:#57491c;}
.edt-stack{position:absolute;right:10px;bottom:8px;display:flex;align-items:center;gap:6px;}
.edt-badge{min-width:22px;height:22px;padding:0 5px;border-radius:6px;display:inline-grid;place-items:center;font-size:8.5px;font-weight:800;color:#fff;}
.edt-trash{background:rgba(0,0,0,.25);border:none;color:#161616;width:22px;height:22px;border-radius:6px;display:grid;place-items:center;cursor:pointer;flex-shrink:0;}
.edt-trash:hover{background:rgba(0,0,0,.4);}
.edt-week{flex:1;overflow-y:auto;display:grid;grid-template-columns:repeat(7,1fr);gap:8px;padding-right:6px;}
.edt-day-col{background:#222;border-radius:10px;padding:8px;display:flex;flex-direction:column;gap:7px;}
.edt-day-head{text-align:center;padding:4px 0 8px;border-bottom:1px solid #2e2e2e;}
.edt-dow{font-size:9.5px;color:#9a9a9a;letter-spacing:1.5px;}
.edt-dnum{font-size:14px;font-weight:800;margin-top:3px;}
.edt-hexnum{width:24px;height:27px;clip-path:polygon(50% 0,100% 25%,100% 75%,50% 100%,0 75%,0 25%);background:#f0d63c;color:#111;display:inline-grid;place-items:center;}
.edt-chip{background:#262626;border-radius:8px;padding:8px;box-shadow:inset 0 0 0 1px #313131;}
.edt-chip .edt-c-title{font-size:10.5px;font-weight:700;line-height:1.35;display:flex;justify-content:space-between;align-items:center;gap:6px;}
.edt-chip .edt-c-time{font-size:9.5px;color:#9a9a9a;margin-top:3px;}
.edt-chip.yellow{background:#f0d63c;color:#161616;box-shadow:none;}
.edt-chip.yellow .edt-c-time{color:#57491c;}
.edt-chip.ann{opacity:.45;}
.edt-chip.ann .edt-c-title{text-decoration:line-through;}
.edt-chip.rest{background:transparent;box-shadow:inset 0 0 0 1px dashed #3a3a3a;color:#7b7b7b;text-align:center;font-size:10px;padding:10px 6px;}
.edt-right{width:264px;background:#181818;border-left:1px solid #232323;padding:16px;display:flex;flex-direction:column;gap:14px;overflow-y:auto;flex-shrink:0;}
.edt-profile{display:flex;align-items:center;gap:10px;background:#222;padding:10px;border-radius:12px;}
.edt-p-avatar{width:34px;height:34px;border-radius:50%;background:linear-gradient(135deg,#d9a066,#7a4a2b);display:grid;place-items:center;font-weight:800;font-size:12px;color:#fff;flex-shrink:0;}
.edt-p-name{font-size:12.5px;font-weight:700;}
.edt-p-role{font-size:10.5px;color:#9a9a9a;}
.edt-cal{background:#222;border-radius:12px;padding:14px;}
.edt-cal-top{display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;}
.edt-big{font-size:30px;font-weight:800;}
.edt-cal-nav{display:flex;align-items:center;gap:8px;color:#cfcfcf;font-size:11px;font-weight:600;}
.edt-cal-nav button{background:none;border:none;color:#bbb;font-size:13px;cursor:pointer;}
.edt-cal-grid{display:grid;grid-template-columns:repeat(7,1fr);gap:4px;text-align:center;font-size:10px;color:#9a9a9a;}
.edt-cal-grid .edt-d{padding:4px 0;color:#cfcfcf;cursor:pointer;}
.edt-cal-grid .edt-d.dim{color:#565656;cursor:default;}
.edt-cal-grid .edt-d.sel{clip-path:polygon(50% 0,100% 25%,100% 75%,50% 100%,0 75%,0 25%);background:#f0d63c;color:#111;font-weight:800;}
.edt-cu-card{background:#222;border-radius:12px;padding:14px;}
.edt-cu-head{display:flex;justify-content:space-between;font-size:12.5px;font-weight:700;margin-bottom:10px;}
.edt-cu-head span:last-child{color:#9a9a9a;font-weight:600;font-size:10.5px;}
.edt-cu{display:flex;flex-direction:column;gap:8px;}
.edt-cu-row{display:flex;align-items:center;gap:10px;background:#2a2a2a;border-radius:8px;padding:8px 10px;}
.edt-cu-min{background:#f0d63c;color:#111;font-weight:800;font-size:10px;padding:4px 8px;border-radius:6px;white-space:nowrap;}
.edt-cu-name{font-size:11px;font-weight:600;color:#ddd;}
.edt-cu-time{margin-left:auto;font-size:10px;color:#9a9a9a;white-space:nowrap;}
@media(max-width:1080px){.edt-app{flex-direction:column;}.edt-right{width:100%;border-left:none;flex-direction:row;flex-wrap:wrap;}.edt-right>*{flex:1;min-width:220px;}}
@media(max-width:900px){.edt-week{grid-template-columns:repeat(7,minmax(96px,1fr));overflow-x:auto;}}
@media(max-width:768px){.edt-app{margin:-70px -14px -14px;}}
.vs-app{display:flex;min-height:calc(100vh - 48px);margin:-24px -28px;background:#141414;font-family:'Manrope','Inter',system-ui,sans-serif;color:#f2f2f2;}
.vs-main{flex:1;display:flex;flex-direction:column;min-width:0;padding:16px 18px;}
.vs-topbar{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:4px 4px 14px;flex-wrap:wrap;}
.vs-topbar h1{font-size:16px;font-weight:700;}
.vs-search{display:flex;align-items:center;gap:8px;background:#1e1e1e;border:1px solid #2e2e2e;border-radius:8px;padding:7px 10px;width:240px;color:#8a8a8a;}
.vs-search input{background:none;border:none;outline:none;color:#ddd;font:inherit;font-size:12px;width:100%;}
.vs-panel{flex:1;background:#1d1d1d;border-radius:14px;padding:16px 18px;overflow-y:auto;}
.vs-cardhead{display:flex;align-items:center;justify-content:space-between;margin-bottom:14px;}
.vs-cardhead h2{font-size:15px;font-weight:700;}
.vs-dd{position:relative;}
.vs-dd-btn{background:#262626;border:1px solid #363636;color:#eaeaea;padding:8px 14px;border-radius:8px;font-size:12.5px;font-weight:600;display:flex;align-items:center;gap:7px;cursor:pointer;font-family:inherit;}
.vs-menu{position:absolute;top:calc(100% + 6px);right:0;background:#262626;border:1px solid #3a3a3a;border-radius:10px;padding:6px;min-width:180px;display:none;z-index:40;box-shadow:0 14px 30px rgba(0,0,0,.45);}
.vs-dd.open .vs-menu{display:block;}
.vs-menu button{display:flex;width:100%;justify-content:space-between;align-items:center;background:none;border:none;color:#ddd;padding:8px 10px;border-radius:7px;font-size:12.5px;cursor:pointer;font-family:inherit;}
.vs-menu button:hover{background:#333;}
.vs-menu .chk{color:#f0d63c;visibility:hidden;}
.vs-menu button.sel .chk{visibility:visible;}
.vs-event{display:flex;gap:14px;background:#222;border:1px solid #2a2a2a;border-radius:12px;padding:16px;margin-bottom:12px;cursor:pointer;transition:.2s;}
.vs-event:hover{border-color:#3a3a3a;}
.vs-ev-icon{width:38px;height:38px;border-radius:10px;background:#2a2a2a;color:#f0d63c;display:grid;place-items:center;flex-shrink:0;}
.vs-ev-mid{flex:1;min-width:0;}
.vs-ev-title{font-size:12px;font-weight:800;letter-spacing:.06em;color:#f2f2f2;text-transform:uppercase;}
.vs-ev-sub{font-size:11.5px;color:#9a9a9a;margin-top:3px;}
.vs-ev-preview{font-size:11.5px;color:#7b7b7b;margin-top:6px;line-height:1.5;overflow:hidden;display:-webkit-box;-webkit-line-clamp:1;-webkit-box-orient:vertical;}
.vs-event.open .vs-ev-preview{display:none;}
.vs-ev-full{display:none;font-size:12px;color:#cfcfcf;margin-top:6px;line-height:1.6;white-space:pre-line;}
.vs-event.open .vs-ev-full{display:block;}
.vs-ev-extra{margin-top:8px;font-size:11px;color:#f0d63c;}
.vs-ev-right{text-align:right;flex-shrink:0;}
.vs-ev-right b{font-size:12.5px;color:#f2f2f2;}
.vs-ev-right span{display:block;font-size:10.5px;color:#9a9a9a;margin-top:3px;}
.vs-right{width:264px;background:#181818;border-left:1px solid #232323;padding:16px;display:flex;flex-direction:column;gap:14px;overflow-y:auto;flex-shrink:0;}
.vs-profile{display:flex;align-items:center;gap:10px;background:#222;padding:10px;border-radius:12px;}
.vs-p-avatar{width:34px;height:34px;border-radius:50%;background:linear-gradient(135deg,#d9a066,#7a4a2b);display:grid;place-items:center;font-weight:800;font-size:12px;color:#fff;flex-shrink:0;}
.vs-p-name{font-size:12.5px;font-weight:700;}
.vs-p-role{font-size:10.5px;color:#9a9a9a;}
.vs-chev{margin-left:auto;color:#9a9a9a;}
.vs-card{background:#222;border-radius:12px;padding:14px;}
.vs-card h3{font-size:12.5px;font-weight:700;margin-bottom:10px;}
.vs-stat-row{display:flex;justify-content:space-between;font-size:11.5px;color:#9a9a9a;padding:8px 0;border-bottom:1px solid #2a2a2a;}
.vs-stat-row:last-child{border-bottom:none;}
.vs-stat-row b{color:#f2f2f2;}
.vs-stat-row b.warn{color:#f0d63c;}
.vs-rec-row{display:flex;align-items:center;gap:10px;background:#2a2a2a;border-radius:8px;padding:8px 10px;margin-bottom:8px;}
.vs-rec-row:last-child{margin-bottom:0;}
.vs-rec-badge{background:#f0d63c;color:#111;font-weight:800;font-size:10px;padding:4px 8px;border-radius:6px;white-space:nowrap;}
.vs-rec-name{font-size:11px;font-weight:600;color:#ddd;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.vs-empty{text-align:center;color:#7b7b7b;font-size:12px;padding:30px 10px;}
@media(max-width:1080px){.vs-app{flex-direction:column;}.vs-right{width:100%;border-left:none;flex-direction:row;flex-wrap:wrap;}.vs-right>*{flex:1;min-width:220px;}}
@media(max-width:768px){.vs-app{margin:-70px -14px -14px;}}

.mui-body img{max-width:100% !important;height:auto !important;max-height:400px;border-radius:8px;display:block;margin:10px 0;}
.mui-body{word-wrap:break-word;overflow-wrap:break-word;max-width:100%;}
.cdt-details-text img{max-width:100%;height:auto;max-height:300px;border-radius:8px;}
.cdt-details-text{word-wrap:break-word;overflow-wrap:break-word;}
.mui-deltag{display:inline-grid;place-items:center;background:none;border:none;color:#8a94a6;cursor:pointer;padding:0;margin-left:2px;}
.mui-deltag:hover{color:#f43f5e;}
.mui-deltag-side{display:inline-grid;place-items:center;}
.mui-deltag-side:hover{color:#f43f5e;}
.mui-dd{position:relative;display:inline-block;}
.mui-ddmenu{position:absolute;top:calc(100% + 6px);left:0;background:#fff;border:1px solid #edeff4;border-radius:10px;padding:6px;min-width:170px;display:none;z-index:60;box-shadow:0 14px 30px rgba(15,23,42,.12);}
.mui-dd.open .mui-ddmenu{display:block;}
.mui-ddmenu button{display:flex;width:100%;justify-content:space-between;align-items:center;background:none;border:none;color:#3f4757;padding:8px 10px;border-radius:7px;font-size:12px;cursor:pointer;font-family:inherit;}
.mui-ddmenu button:hover{background:#f5f7fb;}
.mui-ddmenu .chk{color:#1a56ff;visibility:hidden;}
.mui-ddmenu button.sel .chk{visibility:visible;}
.set-dark{background:#17191f !important;color:#e9ecf2 !important;}
.set-dark .set-card{background:#1b1e25 !important;border-color:rgba(255,255,255,0.08) !important;box-shadow:none !important;}
.set-dark .set-title{color:#e8f1ff !important;}
.set-dark .set-desc{color:#9aa3b1 !important;}
.set-dark .set-head h1{color:#fff !important;}
.set-dark .set-num{background:#14161c !important;color:#e9ecf2 !important;border-color:rgba(255,255,255,0.16) !important;}
.set-dark .set-confirm{background:#232a36 !important;border:1px solid rgba(255,255,255,0.12) !important;}
.set-dark .set-val{color:#8ab4f8 !important;}
#ed-side-nav{background:#000000 !important;border-right:1px solid #2a2a2a !important;}
.side-head{justify-content:flex-end !important;}
.side-toggle{background:rgba(255,255,255,0.1) !important;border-color:rgba(255,255,255,0.2) !important;color:#fff !important;}
#ed-side-nav .tab-btn{color:#888 !important;}
#ed-side-nav .tab-btn:hover{background:#1a1a1a !important;}
#ed-side-nav .tab-btn.active{background:#2a2a2a !important;color:#fff !important;}
#ed-side-nav .tab-btn img{filter:brightness(0) invert(1) !important;opacity:0.7 !important;order:2;margin-left:auto;}
#ed-side-nav .tab-btn.active img{opacity:1 !important;}
#ed-side-nav .tab-btn .btn-label{order:1;}
#ed-side-nav .tab-btn .side-count{order:1;margin-left:8px;margin-right:auto;}
#ed-widget.nav-collapsed .tab-btn img{margin-left:0;order:0;}
.side-user{cursor:default !important;}
.side-user:hover{background:transparent !important;}
.side-avatar{background:rgba(255,255,255,0.1) !important;border-color:rgba(255,255,255,0.2) !important;color:#fff !important;}
.side-user-name{color:#fff !important;}
.home-dark{background:#1a1a1a !important;color:#e9ecf2 !important;}
.home-dark .dash-stats,.home-dark .dash-card{background:#000 !important;border-color:rgba(255,255,255,0.08) !important;box-shadow:none !important;}
.home-dark .dash-stat+.dash-stat{border-left:1px solid rgba(255,255,255,0.08) !important;}
.home-dark .dash-label{color:#9aa3b1 !important;}
.home-dark .dash-num{color:#e8f1ff !important;}
.home-dark .dash-delta{color:#8a94a6 !important;}
.home-dark .dash-card-head h2{color:#e8f1ff !important;}
.home-dark .dash-card-head .dash-text{color:#9aa3b1 !important;}
.home-dark .dash-legend li{color:#9aa3b1 !important;}
.home-dark .dash-legend b{color:#e9ecf2 !important;}
.home-dark .dash-donut-wrap circle[fill="#fff"]{fill:#000;}
.home-dark .dash-donut-wrap circle[fill="#f8f8f8"]{fill:#111;}
.home-dark .dash-donut-wrap text[fill="#1a1a1a"]{fill:#e8f1ff;}
.home-dark .dash-donut-wrap text[fill="#888"]{fill:#9aa3b1;}
.wb-app{margin:-24px -28px;min-height:calc(100vh - 48px);display:flex;flex-direction:column;background:#14161c;}
.wb-top{display:flex;align-items:center;gap:8px;padding:10px 14px;background:#1b1e25;border-bottom:1px solid rgba(255,255,255,0.08);flex-wrap:wrap;}
.wb-top h1{font-size:15px;font-weight:700;color:#e8f1ff;margin-right:8px;}
.wb-top label{font-size:11px;color:#9aa3b1;}
.wb-btn{background:#262b36;border:1px solid rgba(255,255,255,0.12);color:#e9ecf2;border-radius:8px;padding:6px 10px;font-size:12px;cursor:pointer;font-family:inherit;}
.wb-btn:hover{background:#303645;}
.wb-btn.sel{background:#1a56ff;border-color:#1a56ff;color:#fff;}
.wb-sep{width:1px;height:20px;background:rgba(255,255,255,0.12);margin:0 4px;}
.wb-linkbar{display:none;align-items:center;gap:6px;background:#262b36;border:1px solid rgba(255,255,255,0.12);border-radius:10px;padding:4px 8px;}
.wb-linkbar input[type="color"]{width:26px;height:22px;border:none;background:none;cursor:pointer;padding:0;}
.wb-canvas{flex:1;position:relative;overflow:hidden;background-color:#17191f;background-image:radial-gradient(rgba(255,255,255,0.07) 1px, transparent 1px);background-size:24px 24px;cursor:grab;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;}
.wb-canvas:active{cursor:grabbing;}
.wb-world{position:absolute;left:0;top:0;transform-origin:0 0;}
.wb-svg{position:absolute;left:0;top:0;width:1px;height:1px;overflow:visible;pointer-events:none;}
.wb-hit{pointer-events:stroke;cursor:pointer;}
.wb-vis{pointer-events:none;}
.wb-vis.sel{filter:drop-shadow(0 0 4px #fff);}
.wb-note{position:absolute;border-radius:6px;box-shadow:0 8px 20px rgba(0,0,0,0.35);cursor:grab;user-select:none;-webkit-user-select:none;touch-action:none;}
.wb-note.linking{outline:3px dashed #1a56ff;}
.wb-txt{width:100%;height:100%;padding:10px;font-size:14px;color:#1a1a1a;outline:none;overflow:hidden;white-space:pre-wrap;word-break:break-word;cursor:inherit;}
.wb-txt:empty:before{content:"\u270e pour ecrire";color:rgba(0,0,0,0.35);font-size:11px;}
.wb-bar{position:absolute;top:-30px;left:0;display:none;gap:4px;align-items:center;background:#1b1e25;border:1px solid rgba(255,255,255,0.15);border-radius:8px;padding:3px 5px;z-index:5;}
.wb-note:hover .wb-bar, .wb-note.showbar .wb-bar{display:flex;}
.wb-bar button{background:none;border:none;color:#e9ecf2;font-size:12px;cursor:pointer;padding:2px 4px;}
.wb-bar input[type="color"]{width:22px;height:20px;border:none;background:none;cursor:pointer;padding:0;}
.wb-rz{position:absolute;right:0;bottom:0;width:18px;height:18px;cursor:nwse-resize;background:linear-gradient(135deg,transparent 50%, rgba(0,0,0,0.4) 50%);}
@media(max-width:768px){.wb-app{margin:-70px -14px -14px;}}

.ma-app{display:flex;min-height:calc(100vh - 48px);margin:-24px -28px;background:#141414;font-family:'Manrope','Inter',system-ui,sans-serif;color:#f2f2f2;}
.ma-main{flex:1;display:flex;flex-direction:column;min-width:0;padding:16px 18px;}
.ma-topbar{padding:4px 4px 18px;}
.ma-topbar h1{font-size:18px;font-weight:700;}
.ma-sub{font-size:12.5px;color:#9a9a9a;margin-top:6px;}
.ma-panel{flex:1;background:#1d1d1d;border-radius:14px;padding:18px;overflow-y:auto;}
.ma-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:14px;}
#maList{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:14px;align-content:start;}
.ma-card{background:#222;border:1px solid #2a2a2a;border-radius:12px;padding:16px;cursor:pointer;transition:.2s;display:flex;flex-direction:column;gap:12px;}
.ma-card:hover{border-color:#3a3a3a;background:#262626;}
.ma-card.ma-off{opacity:.5;cursor:default;}
.ma-card.ma-off:hover{border-color:#2a2a2a;background:#222;}
.ma-card-top{display:flex;gap:14px;align-items:flex-start;}
.ma-icon{width:52px;height:52px;border-radius:10px;background:#2a2a2a;display:flex;align-items:center;justify-content:center;flex-shrink:0;overflow:hidden;}
.ma-icon img{max-width:100%;max-height:100%;object-fit:contain;}
.ma-info{flex:1;min-width:0;}
.ma-name{font-size:14px;font-weight:700;color:#f2f2f2;line-height:1.3;margin-bottom:6px;}
.ma-desc{font-size:11.5px;color:#9a9a9a;line-height:1.5;overflow:hidden;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;}
.ma-open{font-size:12px;font-weight:600;color:#f0d63c;text-align:right;}
.ma-open.ma-nolink{color:#666;}
.ma-empty{text-align:center;color:#7b7b7b;font-size:13px;padding:40px 10px;grid-column:1/-1;}
@keyframes edSkl{0%{background-position:200% 0}100%{background-position:-200% 0}}
.ed-skl{background-size:200% 100%;animation:edSkl 1.3s linear infinite;border-radius:8px;}
.ed-skl-d{background-image:linear-gradient(90deg,#202020 25%,#2c2c2c 50%,#202020 75%);}
.ed-skl-l{background-image:linear-gradient(90deg,#e6e6e6 25%,#f3f3f3 50%,#e6e6e6 75%);}
.ed-skl-c{background-image:linear-gradient(90deg,#e4d8c0 25%,#f0e7d4 50%,#e4d8c0 75%);}

@media(max-width:768px){.ma-app{margin:-70px -14px -14px;}#maList{grid-template-columns:1fr;}}

@keyframes shimmer { 0% { background-position: -200% 0; } 100% { background-position: 200% 0; } }
.skel-wrap { padding: 20px; }
.skel-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 16px; }
.skel-card { background: #1b1e25; border-radius: 14px; padding: 20px; border: 1px solid rgba(255,255,255,0.05); }
.skel-line { height: 12px; background: linear-gradient(90deg, #252525 25%, #333 50%, #252525 75%); background-size: 200% 100%; animation: shimmer 1.5s infinite; border-radius: 6px; margin-bottom: 12px; }
.skel-line.title { height: 20px; width: 60%; margin-bottom: 16px; }
.skel-line.short { width: 40%; }
.skel-line.tiny { width: 20%; height: 8px; }
.skel-circle { width: 40px; height: 40px; border-radius: 50%; background: linear-gradient(90deg, #252525 25%, #333 50%, #252525 75%); background-size: 200% 100%; animation: shimmer 1.5s infinite; margin-bottom: 12px; }
.skel-row { display: flex; gap: 12px; align-items: center; margin-bottom: 16px; }
.skel-block { height: 120px; background: linear-gradient(90deg, #252525 25%, #333 50%, #252525 75%); background-size: 200% 100%; animation: shimmer 1.5s infinite; border-radius: 8px; margin-bottom: 12px; }
/* EDT Specific Skeleton */
.edt-skel-week { display: grid; grid-template-columns: repeat(7, 1fr); gap: 8px; height: 100%; min-height: 400px; }
.edt-skel-col { background: #222; border-radius: 10px; padding: 8px; display: flex; flex-direction: column; gap: 8px; }
.edt-skel-chip { height: 60px; background: linear-gradient(90deg, #2a2a2a 25%, #333 50%, #2a2a2a 75%); background-size: 200% 100%; animation: shimmer 1.5s infinite; border-radius: 8px; }
@media(max-width: 900px) { .edt-skel-week { grid-template-columns: repeat(7, minmax(80px, 1fr)); overflow-x: auto; } }

.cdt-sched-item{flex-direction:column;align-items:stretch;}
.cdt-sched-main{display:flex;align-items:center;gap:13px;width:100%;}
.cdt-details-panel{max-height:0;overflow:hidden;opacity:0;transition:max-height .3s,opacity .2s,margin-top .3s;padding:0;}
.cdt-details-panel.open{max-height:350px;opacity:1;margin-top:12px;padding:12px 0 2px;}
.cdt-details-content{background:rgba(240,224,203,.45);border-radius:10px;padding:13px 14px;color:#405466;font-size:12px;line-height:1.6;display:flex;align-items:flex-start;gap:10px;}
.cdt-details-content strong{color:#21384d;flex-shrink:0;}
.cdt-details-text{flex:1;white-space:pre-line;}

.mui-body img { max-width: 100% !important; height: auto !important; max-height: 400px; object-fit: contain; border-radius: 8px; }
.mui-body { word-wrap: break-word; overflow-wrap: break-word; }

.nt-page{margin:-24px -28px;padding:24px 28px 40px;min-height:calc(100vh - 20px);background:linear-gradient(135deg,#eaf3f2 0%,#f6f8fb 50%,#f5eeee 100%);color:#1d2b36;font-family:'Inter',system-ui,sans-serif;-webkit-font-smoothing:antialiased;}
.nt-page *{box-sizing:border-box;}
@media(max-width:768px){.nt-page{margin:-70px -14px -14px;padding:70px 14px 40px;min-height:100vh;}}
.nt-hero{display:grid;grid-template-columns:minmax(0,1fr) 330px;background:#f1f6f6;border-radius:26px;padding:10px;box-shadow:0 12px 34px rgba(31,70,85,.07);}
@media(max-width:900px){.nt-hero{grid-template-columns:1fr;}}
.nt-hero-main{padding:16px 18px 14px;min-width:0;}
.nt-hero-side{background:#fff;border-radius:20px;padding:18px 20px;box-shadow:0 8px 24px rgba(31,70,85,.06);display:flex;flex-direction:column;gap:12px;}
.nt-hero-top{display:flex;align-items:center;gap:14px;}
.nt-ico{width:52px;height:52px;border-radius:16px;background:linear-gradient(145deg,#1f9d8a,#4cc9b0);display:grid;place-items:center;color:#fff;box-shadow:0 8px 18px rgba(31,157,138,.28);flex-shrink:0;}
.nt-hero-title{min-width:0;}
.nt-hero-title h1{font-size:24px;font-weight:800;letter-spacing:-.01em;margin:0;color:#14232d;line-height:1.2;overflow-wrap:anywhere;}
.nt-hero-title p{margin:3px 0 0;font-size:13px;color:#6f7e8a;}
.nt-tris{display:flex;gap:8px;flex-wrap:wrap;margin:16px 0 4px;}
.nt-tri{cursor:pointer;padding:7px 14px;border-radius:999px;font-size:12px;font-weight:600;color:#5f6f7b;background:#fff;border:1px solid #e3ebee;user-select:none;-webkit-tap-highlight-color:transparent;transition:.2s;}
.nt-tri.on{background:#dff5f0;color:#14806f;border-color:#a7e3d4;}
.nt-stats{display:flex;flex-wrap:wrap;gap:16px 34px;margin-top:18px;}
@media(max-width:560px){.nt-stats{display:grid;grid-template-columns:1fr 1fr;gap:16px 12px;}}
.nt-sl{font-size:11.5px;font-weight:600;color:#6f7e8a;}
.nt-sv{font-size:30px;font-weight:800;letter-spacing:-.02em;color:#14232d;line-height:1.15;margin-top:6px;font-family:'Manrope','Inter',sans-serif;}
.nt-ss{font-size:11px;color:#8a97a2;margin-top:2px;max-width:130px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.nt-side-h{display:flex;align-items:center;gap:8px;font-size:13px;font-weight:700;color:#5b6b78;}
.nt-count{font-size:10.5px;font-weight:700;background:#e9eef0;color:#5b6b78;padding:2px 7px;border-radius:999px;}
.nt-avatars{display:flex;flex-wrap:wrap;gap:8px;}
.nt-av{width:32px;height:32px;border-radius:50%;display:grid;place-items:center;font-size:10.5px;font-weight:700;border:2px solid;}
.nt-av.more{border-color:transparent;background:#d8f3fb;color:#1e7f98;width:auto;padding:0 10px;border-radius:999px;}
.nt-muted{font-size:12px;color:#9aa6b0;}
.nt-seg{display:flex;height:9px;border-radius:999px;overflow:hidden;gap:2px;background:#e6ecee;}
.nt-seg span{display:block;height:100%;}
.nt-legend{display:flex;flex-wrap:wrap;gap:6px 14px;font-size:11px;color:#6f7e8a;}
.nt-legend i{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:5px;}
.nt-cols{display:grid;grid-template-columns:minmax(0,1fr) 380px;gap:22px;margin-top:26px;align-items:start;}
@media(max-width:1000px){.nt-cols{grid-template-columns:1fr;}}
.nt-sec-head{display:flex;align-items:center;justify-content:space-between;margin:0 0 12px 2px;}
.nt-sec-title{font-size:19px;font-weight:800;color:#33414c;letter-spacing:-.01em;}
.nt-sort{display:inline-flex;align-items:center;gap:7px;cursor:pointer;padding:8px 12px;border-radius:14px;background:#e9eef0;color:#5b6b78;font-size:11.5px;font-weight:600;user-select:none;-webkit-tap-highlight-color:transparent;}
.nt-rows{display:flex;flex-direction:column;gap:10px;}
.nt-row{display:grid;grid-template-columns:56px minmax(0,1fr) auto;grid-template-areas:"badge main delta" "badge chips chips";column-gap:14px;row-gap:8px;align-items:center;background:#fff;border:1px solid #e7eef0;border-radius:20px;padding:10px 14px 10px 10px;cursor:pointer;transition:.2s;-webkit-tap-highlight-color:transparent;}
.nt-row:hover{box-shadow:0 10px 26px rgba(31,70,85,.09);border-color:#d6e3e7;}
.nt-row.off{opacity:.55;}
.nt-badge{grid-area:badge;width:56px;height:56px;border-radius:18px;display:grid;place-items:center;flex-shrink:0;}
.nt-hex{width:46px;height:50px;display:grid;place-items:center;clip-path:polygon(50% 0,94% 25%,94% 75%,50% 100%,6% 75%,6% 25%);color:#fff;position:relative;}
.nt-hex::after{content:'';position:absolute;top:3px;right:3px;bottom:3px;left:3px;clip-path:polygon(50% 0,94% 25%,94% 75%,50% 100%,6% 75%,6% 25%);background:rgba(255,255,255,.16);}
.nt-hex b{position:relative;z-index:1;font-size:10.5px;font-weight:800;letter-spacing:-.02em;}
.nt-hex.sm{width:38px;height:42px;}
.nt-hex.sm b{font-size:9.5px;}
.nt-hex.lg{width:70px;height:77px;}
.nt-hex.lg b{font-size:16px;}
.nt-rmain{grid-area:main;min-width:0;}
.nt-rname{font-size:14.5px;font-weight:700;color:#14232d;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.nt-rmeta{font-size:11.5px;color:#7d8b96;margin-top:2px;}
.nt-delta{grid-area:delta;font-size:11.5px;font-weight:700;padding:4px 9px;border-radius:999px;}
.nt-delta.up,.nt-delta.down,.nt-delta.eq{background:#eef1f4;color:#5b6b78;box-shadow:none;text-shadow:none;}
.nt-chips{grid-area:chips;display:flex;flex-wrap:wrap;gap:6px;}
.nt-chip{display:inline-flex;align-items:center;gap:5px;padding:4px 9px;border-radius:999px;background:#f3f7f8;border:1px solid #e4ecee;font-size:11.5px;font-weight:600;color:#2a3a46;}
.nt-chip i{width:7px;height:7px;border-radius:50%;display:inline-block;}
.nt-chip small{font-size:9.5px;color:#8a97a2;font-weight:500;}
.nt-chip.sim{border-style:dashed;background:#fff;}
.nt-chip.more{background:#d8f3fb;border-color:transparent;color:#1e7f98;}
.nt-chip.off{opacity:.4;text-decoration:line-through;}
.nt-card{background:#fff;border:1px solid #e7eef0;border-radius:22px;padding:18px 18px 14px;box-shadow:0 10px 30px rgba(31,70,85,.05);}
.nt-chart{--lw:108px;}
.nt-bars{position:relative;display:flex;flex-direction:column;gap:12px;padding:6px 0 4px;}
.nt-bar-row{display:grid;grid-template-columns:var(--lw) minmax(0,1fr);gap:10px;align-items:center;cursor:pointer;}
.nt-bl{font-size:11px;font-weight:600;color:#475866;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.nt-bt{position:relative;height:16px;border-radius:9px;background:#f1f5f7;}
.nt-bf{height:100%;border-radius:9px;display:flex;align-items:center;justify-content:flex-end;padding-right:8px;color:#fff;font-size:10px;font-weight:700;min-width:6px;}
.nt-bv{position:absolute;top:50%;transform:translateY(-50%);font-size:10.5px;font-weight:700;color:#475866;}
.nt-mark{position:absolute;top:0;bottom:0;border-left:2px dashed rgba(20,35,45,.22);pointer-events:none;}
.nt-axis{display:grid;grid-template-columns:var(--lw) 1fr;gap:10px;margin-top:10px;}
.nt-axis div{position:relative;height:14px;}
.nt-axis div span{position:absolute;top:0;font-size:10px;color:#9aa6b0;white-space:nowrap;}
.nt-ch-legend{display:flex;align-items:center;gap:8px;font-size:11px;color:#6f7e8a;margin-top:12px;}
.nt-ch-legend i{display:inline-block;width:16px;border-top:2px dashed rgba(20,35,45,.35);}
.nt-empty{text-align:center;padding:48px 20px;background:#fff;border:1px solid #e7eef0;border-radius:22px;color:#7d8b96;font-size:14px;margin-top:22px;}
.nt-back{display:inline-flex;align-items:center;gap:4px;cursor:pointer;font-size:13px;font-weight:600;color:#5b6b78;margin:0 0 14px 2px;padding:6px 10px 6px 4px;border-radius:12px;user-select:none;-webkit-tap-highlight-color:transparent;}
.nt-back:hover{background:rgba(255,255,255,.7);}
.nt-bigbadge{width:84px;height:84px;border-radius:26px;display:grid;place-items:center;flex-shrink:0;}
.nt-actions{display:flex;flex-wrap:wrap;gap:10px;margin-top:20px;}
.nt-btn{display:inline-flex;align-items:center;gap:7px;cursor:pointer;padding:10px 16px;border-radius:12px;border:1.5px solid #2fb99a;color:#17805f;background:#fff;font:600 12.5px/1 'Inter',system-ui,sans-serif;user-select:none;transition:.2s;-webkit-tap-highlight-color:transparent;}
.nt-btn:hover{background:#eaf9f4;}
.nt-btn.solid{background:linear-gradient(135deg,#1f9d8a,#3dc3a8);color:#fff;border-color:transparent;}
.nt-btn.danger{border-color:#f0b4b4;color:#c23b3b;}
.nt-btn.danger:hover{background:#fdeeee;}
.nt-btn.ghost{border-color:#dbe4e8;color:#5b6b78;}
.nt-glist{padding:6px 14px;}
.nt-grade{display:grid;grid-template-columns:56px minmax(0,1fr) auto;gap:14px;align-items:center;padding:12px 0;border-bottom:1px solid #eef3f5;}
.nt-grade:last-child{border-bottom:none;}
.nt-grade.mask{opacity:.5;}
.nt-grade .nt-badge{grid-area:auto;}
.nt-gv{font-size:16px;font-weight:800;color:#14232d;}
.nt-gv span{font-size:11px;color:#8a97a2;font-weight:600;margin-left:2px;}
.nt-gv span.nt-tag{margin-left:8px;}
.nt-gd{font-size:11.5px;color:#7d8b96;margin-top:2px;}
.nt-gc{font-size:12px;color:#5b6b78;margin-top:6px;line-height:1.45;overflow-wrap:anywhere;}
.nt-gr{display:flex;flex-direction:column;align-items:flex-end;gap:8px;}
.nt-coef{font-size:10.5px;font-weight:700;color:#5b6b78;background:#eef2f4;padding:3px 8px;border-radius:999px;white-space:nowrap;}
.nt-mini{display:inline-flex;align-items:center;gap:5px;cursor:pointer;font-size:11px;font-weight:600;color:#5b6b78;padding:6px 10px;border-radius:10px;background:#f1f5f7;user-select:none;white-space:nowrap;-webkit-tap-highlight-color:transparent;}
.nt-mini:hover{background:#e6eef1;}
.nt-tag{font-size:9.5px;font-weight:700;background:#eef2f4;color:#7a8794;padding:2px 7px;border-radius:999px;vertical-align:middle;}
.nt-sim{background:linear-gradient(90deg,rgba(47,185,154,.07),transparent);}
.nt-page .check{color:#5b6b78;margin-bottom:0;font-size:12px;}
.nt-page .check .box{border-color:#cdd8de;background:#fff;color:#fff;}
.nt-page .check input:checked ~ .box{background:#2fb99a;border-color:#2fb99a;box-shadow:none;}
.nt-page .check:hover{color:#14232d;}
#ed-widget{--sw:min(72vw,300px);}
#ed-side-nav{background:#000 !important;border-right:none !important;border-radius:0 !important;z-index:1 !important;}
#ed-side-nav .side-user{border-top:none !important;}
#ed-widget #ed-side-nav .tab-btn{border-radius:12px !important;}
#ed-widget #ed-side-nav .side-toggle{border-radius:50% !important;}
.m-container{position:absolute !important;top:10px;right:10px;bottom:10px;left:270px;margin:0 !important;overflow:auto;border-radius:28px;background:#1a1a1a;z-index:2;-webkit-overflow-scrolling:touch;transition:left .3s cubic-bezier(.15,.83,.66,1),transform .38s cubic-bezier(.2,.8,.2,1),top .38s cubic-bezier(.2,.8,.2,1),bottom .38s cubic-bezier(.2,.8,.2,1),border-radius .38s;}
#ed-widget.nav-collapsed .m-container{left:74px !important;}
.edt-gap{flex-shrink:0;}
.mui-back{display:none;align-items:center;gap:6px;background:none;border:none;color:#1a56ff;font:inherit;font-size:13px;font-weight:600;cursor:pointer;padding:0 0 12px;}
@media(max-width:768px){
#ed-side-nav{width:var(--sw) !important;transform:none !important;}
.m-container{left:0 !important;right:0;top:0;bottom:0;border-radius:0;}
#ed-widget.nav-open .m-container{transform:translateX(var(--sw));top:12px;bottom:12px;border-radius:28px;}
#ed-side-overlay{display:block;left:var(--sw);background:rgba(0,0,0,.28);backdrop-filter:none;-webkit-backdrop-filter:none;z-index:3;}
}
@media(max-width:700px){
.mui-app .mui-list{width:100%;}
.mui-app .mui-reader{display:none;}
.mui-app.reading .mui-list{display:none;}
.mui-app.reading .mui-reader{display:flex;width:100%;}
.mui-back{display:inline-flex;}
.mui-readerscroll{padding:16px;}
}
.mui-attach img { max-width: 100%; height: auto; max-height: 300px; object-fit: contain; }
.cdt-details-text img { max-width: 100%; height: auto; max-height: 300px; object-fit: contain; border-radius: 8px; }
.cdt-details-text { word-wrap: break-word; overflow-wrap: break-word; }

/* notes: flat pills */
.nt-tri{transition:none;}
.nt-tri:hover{background:#fff;}
.nt-tri.on,.nt-tri.on:hover{background:#14232d;color:#fff;border-color:#14232d;box-shadow:none;}
.nt-row{transition:none;}
.nt-row:hover{box-shadow:none;border-color:#e7eef0;}
/* messagerie full */
.m-container:has(.mui-app){padding:0 !important;overflow:hidden;}
.m-container:has(.mui-app) #ed-content{height:100%;}
.m-container:has(.mui-app) .light-wrap{margin:0;padding:0;min-height:0;height:100%;background:#fff;}
.mui-app{height:100%;min-height:0;box-shadow:none;}
#ed-widget .m-container .mui-app,#ed-widget .m-container .mui-side{border-radius:0 !important;}
@media(max-width:768px){.m-container:has(.mui-app){padding-top:64px !important;}}
/* centered sidebar icons */
#ed-widget.nav-collapsed .side-head{justify-content:center !important;padding:14px 0;}
/* devoirs */
.cdt-grid-mid{grid-template-columns:1.2fr .95fr 1.1fr;align-items:start;}
#cdtListe{margin:0;min-width:0;}
.cdt-sched-item{flex-wrap:wrap;}
.cdt-sched-main{flex-wrap:wrap;}
.cdt-sched-mid{min-width:90px;}
.cdt-details-panel{flex:0 0 100%;width:100%;}
@media(max-width:1280px){.cdt-grid-mid{grid-template-columns:1fr 1fr;}#cdtListe{grid-column:1/-1;}}
@media(max-width:1080px){.cdt-grid-mid{grid-template-columns:1fr;}}
</style>
<div id="ed-side-overlay"></div>
<button id="ed-menu-fab" aria-label="Ouvrir le menu"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 9h16"></path><path d="M4 15h10"></path></svg></button>
<div id="ed-side-nav">
<div class="side-head">

<button id="side-toggle" class="side-toggle" aria-label="Ouvrir/fermer le menu"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"></rect><path d="M9.5 4v16"></path></svg></button>
</div>
<div class="tab-bar side-tab-bar">
<button class="tab-btn" data-tab="accueil"><img src="${iconeAccueil}" width="18" height="18"><span class="btn-label">Accueil</span></button>
<button class="tab-btn" data-tab="notes"><img src="${iconeNotes}" width="18" height="18"><span class="btn-label">Notes</span><b class="side-count" id="sideCntNotes"></b></button>
<button class="tab-btn" data-tab="devoirs"><img src="${iconeDevoirs}" width="18" height="18"><span class="btn-label">Devoirs</span><b class="side-count" id="sideCntDevoirs"></b></button>
<button class="tab-btn" data-tab="edt"><img src="${iconeEdt}" width="18" height="18"><span class="btn-label">Emploi du temps</span></button>
<button class="tab-btn" data-tab="carnet2"><img src="${iconeCarnet2}" width="18" height="18"><span class="btn-label">Carnet</span></button>
<button class="tab-btn" data-tab="viescolaire"><img src="${iconeVie}" width="18" height="18"><span class="btn-label">Vie scolaire</span></button>
<button class="tab-btn" data-tab="messagerie"><img src="${iconeMessages}" width="18" height="18"><span class="btn-label">Messages</span><b class="side-count" id="sideCntMsg"></b></button>
<button class="tab-btn" data-tab="board"><img src="${iconeBoard}" width="18" height="18"><span class="btn-label">Tableau</span></button>
<button class="tab-btn" data-tab="settings"><img src="${iconeParam}" width="18" height="18"><span class="btn-label">Parametres</span></button>
</div>
<div class="side-user" style="cursor:default;">
<div class="side-avatar">${pren.charAt(0)}${nom.charAt(0)}</div>
<span class="side-user-name">${pren} ${nom}</span>
</div>
</div>
<div class="m-container">
<div id="ed-content"></div>
</div>
`;
appliquerRond(rond);
window.__edBetaActive = false;
var menuFab = document.getElementById('ed-menu-fab');
if (menuFab) menuFab.addEventListener('click', function(e) { e.stopPropagation(); ouvrirSideNav(); });
var sideOverlay = document.getElementById('ed-side-overlay');
if (sideOverlay) sideOverlay.addEventListener('click', function() { fermerSideNav(); });
var sideToggle = document.getElementById('side-toggle');
if (sideToggle) sideToggle.addEventListener('click', function(e) { e.stopPropagation(); basculerSideToggle(); });
window.retour = function() { if (vuePrec === 'devoirs') devoirs(); else if (vuePrec === 'notes') notes(); else devoirs(); };
function brancherBtns() {
document.querySelectorAll('#ed-widget .tab-btn').forEach(function(btn) { btn.replaceWith(btn.cloneNode(true)); });
document.querySelectorAll('#ed-widget .tab-btn').forEach(function(btn) { btn.addEventListener('click', function() { changerOnglet(this.getAttribute('data-tab')); }); });
}
brancherBtns();
applyTabVisibility();
setTimeout(applyTabVisibility, 60);
function changerOnglet(tab) {
onglet = tab;
if (tab === 'messagerie' && !msgsOpened) { msgsOpened = true; localStorage.setItem('ed_msgs_opened', 'true'); majCountsSide(); }
if (tab === 'notes') { markNotesAsSeen(); }
document.querySelectorAll('#ed-widget .tab-btn').forEach(function(btn) { btn.classList.remove('active'); });
document.querySelectorAll('#ed-widget .tab-btn[data-tab="' + tab + '"]').forEach(function(btn) { btn.classList.add('active'); });
var sel = document.querySelector('#ed-widget .selector-container');
if (sel) sel.style.display = 'none';
if (window.innerWidth <= 768) fermerSideNav();
afficherContenu();
}
window.changerOnglet = changerOnglet;
document.querySelectorAll('#ed-widget .tab-btn[data-tab="accueil"]').forEach(function(b) { b.classList.add('active'); });
var selTri = document.createElement('div');
selTri.className = 'selector-container';
selTri.innerHTML = '<div class="trimester-selector"><button class="trimester-option" data-tri="A001">1er Trimestre</button><button class="trimester-option" data-tri="A002">2eme Trimestre</button><button class="trimester-option" data-tri="A003">3eme Trimestre</button></div>';
var contDiv = document.getElementById('ed-content');
contDiv.parentNode.insertBefore(selTri, contDiv);
selTri.style.display = 'none';
afficherContenu();
majCountsSide();
document.querySelectorAll('#ed-widget .trimester-option').forEach(function(btn) {
btn.addEventListener('click', function() {
triActuel = this.getAttribute('data-tri');
document.querySelectorAll('#ed-widget .trimester-option').forEach(function(b) { b.classList.remove('active'); });
this.classList.add('active');
if (onglet === "notes") notes();
});
});
var actifTri = document.querySelector('#ed-widget .trimester-option[data-tri="' + triActuel + '"]');
if (actifTri) actifTri.classList.add('active');
completion("Charger");
}, 50);
} catch (erreur) {
var dbg = document.createElement('div');
dbg.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:99999999;background:#400;color:#fff;font:12px monospace;padding:10px;white-space:pre-wrap;';
dbg.textContent = 'ED WIDGET ERROR: ' + (erreur && erreur.stack ? erreur.stack : erreur);
document.body.appendChild(dbg);
console.error(erreur);
}
})();
