/* ============================================================================
   EcoleDirecte — interface élève
   ----------------------------------------------------------------------------
   Script autonome exécuté par le raccourci Apple « Exécuter du JavaScript
   sur une page web » depuis ecoledirecte.com. Il remplace la page par un
   overlay sombre et interroge directement l'API EcoleDirecte.

   Contraintes du raccourci (ne pas casser) :
   - un seul fichier, IIFE immédiate, aucune dépendance ni import ;
   - le token et l'id viennent de sessionStorage (remplis par le site) ;
   - `completion()` est fourni par Raccourcis et doit être appelé à la fin.

   Sommaire :
     01. Bootstrap et authentification
     02. État local et préférences
     03. Helpers (API, texte, dates, moyennes)
     04. Chargement initial des données
     05. Coquille de l'overlay et navigation
     06. Vues : accueil, notes, devoirs, EDT, vie scolaire, messages,
         tableau blanc, applis/espaces, réglages
     07. Feuille de style et thème unifié (CSS)
     08. Démarrage
   ========================================================================== */
(async () => {
  try {
    document.body.innerHTML = "";
    var vp = document.querySelector("meta[name=viewport]");
    if (!vp) {
      vp = document.createElement("meta");
      vp.name = "viewport";
      document.head.appendChild(vp);
    }
    vp.content =
      "width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover";
    /* 00. Apparence : appliquée avant le premier rendu pour éviter tout
       clignotement. Thème, accent, densité et animations sont mémorisés
       dans localStorage et reflétés en attributs sur <html>. */
    function edThemeResolu() {
      var choix = lsLire("ed_theme") || "dark";
      if (choix === "auto") {
        var clair =
          window.matchMedia &&
          window.matchMedia("(prefers-color-scheme: light)").matches;
        return clair ? "light" : "dark";
      }
      return choix === "light" ? "light" : "dark";
    }
    function edAppliquerApparence() {
      var racine = document.documentElement;
      var theme = edThemeResolu();
      racine.setAttribute("data-ed-theme", theme);
      racine.setAttribute(
        "data-ed-accent",
        lsLire("ed_accent") || "blue",
      );
      racine.setAttribute(
        "data-ed-density",
        lsLire("ed_density") || "confort",
      );
      racine.setAttribute(
        "data-ed-motion",
        lsLire("ed_motion") === "0" ? "off" : "on",
      );
      racine.style.colorScheme = theme === "light" ? "light" : "dark";
    }
    edAppliquerApparence();
    if (window.matchMedia) {
      var edMediaClair = window.matchMedia("(prefers-color-scheme: light)");
      var edSurSchema = function () {
        if ((lsLire("ed_theme") || "dark") === "auto")
          edAppliquerApparence();
      };
      if (edMediaClair.addEventListener)
        edMediaClair.addEventListener("change", edSurSchema);
      else if (edMediaClair.addListener) edMediaClair.addListener(edSurSchema);
    }
    var completion =
      typeof completion === "function"
        ? completion
        : function (msg) {
            console.log("[ED]", msg || "");
          };
    const ALERT_VERSION = "2";
    const ALERT_MESSAGE = "salut";
    if (lsLire("ed_alert_version") !== ALERT_VERSION) {
      alert(ALERT_MESSAGE);
      lsEcrire("ed_alert_version", ALERT_VERSION);
    }
    /* 01bis. Stockage local ---------------------------------------------
       Toutes les lectures et ecritures passent par ces helpers : une valeur
       corrompue, un quota plein ou un mode prive ne doivent jamais empecher
       l'overlay de demarrer. */
    var ED_SCHEMA = 2;
    var LS_EDT_PREFIXE = "ed_edt_cache_";
    function lsLire(cle, defaut) {
      try {
        var v = localStorage.getItem(cle);
        return v === null || v === undefined ? defaut : v;
      } catch (e) {
        return defaut;
      }
    }
    function lsJSON(cle, defaut) {
      var brut = lsLire(cle, null);
      if (brut === null) return defaut;
      try {
        var v = JSON.parse(brut);
        return v === null || v === undefined ? defaut : v;
      } catch (e) {
        try {
          localStorage.removeItem(cle);
        } catch (e2) {}
        return defaut;
      }
    }
    /** Supprime les caches d'emploi du temps pour liberer de la place. */
    function lsViderCaches() {
      var cles = [];
      try {
        for (var i = 0; i < localStorage.length; i++) {
          var k = localStorage.key(i);
          if (k && k.indexOf(LS_EDT_PREFIXE) === 0) cles.push(k);
        }
        cles.forEach(function (k) {
          localStorage.removeItem(k);
        });
      } catch (e) {}
      return cles.length > 0;
    }
    function lsEcrire(cle, val) {
      var txt = typeof val === "string" ? val : JSON.stringify(val);
      try {
        localStorage.setItem(cle, txt);
        return true;
      } catch (e) {
        if (lsViderCaches()) {
          try {
            localStorage.setItem(cle, txt);
            return true;
          } catch (e2) {}
        }
        return false;
      }
    }
    /** Entretien au demarrage : caches EDT de plus de trois jours supprimes,
       six conserves au maximum, puis numero de schema ecrit. */
    function lsEntretien() {
      var gardes = [],
        cles = [],
        limite = Date.now() - 3 * 24 * 60 * 60 * 1000;
      try {
        /* Les clés sont d'abord listées : supprimer pendant la boucle
           décalerait les index et sauterait des entrées. */
        for (var i = 0; i < localStorage.length; i++) {
          var k = localStorage.key(i);
          if (k && k.indexOf(LS_EDT_PREFIXE) === 0) cles.push(k);
        }
        cles.forEach(function (k) {
          var t = 0;
          try {
            t = (JSON.parse(localStorage.getItem(k)) || {}).time || 0;
          } catch (e) {}
          if (t < limite) localStorage.removeItem(k);
          else gardes.push({ k: k, t: t });
        });
        gardes.sort(function (a, b) {
          return b.t - a.t;
        });
        gardes.slice(6).forEach(function (x) {
          localStorage.removeItem(x.k);
        });
      } catch (e) {}
      if (lsLire("ed_schema", null) !== String(ED_SCHEMA))
        lsEcrire("ed_schema", String(ED_SCHEMA));
    }
    lsEntretien();
    let tok = null;
    let id = null;
    let cpt = null;
    try {
      const idt = JSON.parse(sessionStorage.getItem("credentials"));
      if (idt && idt.payload && idt.payload.authToken) {
        tok = idt.payload.authToken;
        cpt = JSON.parse(sessionStorage.getItem("accounts"));
        if (
          cpt &&
          cpt.payload &&
          cpt.payload.accounts &&
          cpt.payload.accounts[0]
        ) {
          id = cpt.payload.accounts[0].id;
        }
      }
    } catch (e) {}
    if (!tok || !id) {
      alert(
        "Aucune session\nConnecte toi sur ecoledirecte.com puis refait le raccourci",
      );
      completion("Erreur: Aucune session");
      return;
    }
    /* 01. Profil de l'élève connecté ---------------------------------- */
    var prof = cpt.payload.accounts[0];
    var pren = prof.prenom || "First";
    var nom = prof.nom || "Last";
    var clas = prof.classe || prof.profile?.classe || null;
    var clasTxt = "";
    if (typeof clas === "object" && clas !== null) {
      clasTxt = clas.libelle || clas.code || "";
    } else if (typeof clas === "string") {
      clasTxt = clas;
    }
    if (!clasTxt && prof.libelleClasse) {
      clasTxt = prof.libelleClasse;
    }
    /* 02. État local, préférences et petits drapeaux ----------------- */
    var logs = [];
    var deb = false;
    var maj = false;
    var sur = lsLire("ed_notesSur", "20") || "20";
    var profNom = lsLire("ed_showProfName", "false") === "true";
    var aff = lsLire("ed_notesDisplay", "pastilles") || "pastilles";
    var simu = lsJSON("ed_simulatedGrades", {});
    var simuAct = lsJSON("ed_enabledSimulated", {});
    var desact = lsJSON("ed_disabledGrades", {});
    var cache = lsJSON("ed_maskedGrades", {});
    var expCache = lsJSON("ed_maskedSenders", []);
    if (!simu || typeof simu !== "object" || Array.isArray(simu)) simu = {};
    if (!simuAct || typeof simuAct !== "object" || Array.isArray(simuAct))
      simuAct = {};
    if (!desact || typeof desact !== "object" || Array.isArray(desact))
      desact = {};
    if (!cache || typeof cache !== "object" || Array.isArray(cache)) cache = {};
    if (!Array.isArray(expCache)) expCache = [];
    var rond = parseInt(lsLire("ed_roundness", "12"), 10);
    if (!isFinite(rond) || rond < 0 || rond > 50) rond = 12;
    /* 03. Helpers transverses ---------------------------------------- */
    function logApi(url, code, duree) {
      if (!deb) return;
      logs.unshift({
        heure: new Date().toLocaleString("fr-FR"),
        url: url,
        code: code,
        duree: duree + "ms",
      });
      if (logs.length > 100) logs.pop();
    }
    /** fetch() avec un délai maximum : le reseau d'EcoleDirecte peut trainer. */
    function fetchTime(url, opts, timeout = 5000) {
      return Promise.race([
        fetch(url, opts),
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error("Timeout")), timeout),
        ),
      ]);
    }
    /** Decode une chaine base64/UTF-8 renvoyee par l'API. */
    function decodeTexte(str) {
      if (!str) return "";
      try {
        if (/^[A-Za-z0-9+\/=]+$/.test(str) && str.length % 4 === 0) {
          try {
            var decode = atob(str);
            var bytes = [];
            for (var i = 0; i < decode.length; i++)
              bytes.push(decode.charCodeAt(i) & 0xff);
            return new TextDecoder("utf-8").decode(new Uint8Array(bytes));
          } catch (e) {}
        }
        var fix = str;
        var corr = {
          "\u00C3\u00A9": "\u00E9",
          "\u00C3\u00A8": "\u00E8",
          "\u00C3\u00AA": "\u00EA",
          "\u00C3\u00AB": "\u00EB",
          "\u00C3\u00A4": "\u00E4",
          "\u00C3\u00A2": "\u00E2",
          "\u00C3\u00AE": "\u00EE",
          "\u00C3\u00AF": "\u00EF",
          "\u00C3\u00B6": "\u00F6",
          "\u00C3\u00B9": "\u00F9",
          "\u00C3\u00BB": "\u00FB",
          "\u00C3\u00BC": "\u00FC",
          "\u00C3\u00A7": "\u00E7",
          "\u00E2\u201A\u00AC": "\u20AC",
          "\u00E2\u20AC\u2122": "'",
          "\u00E2\u20AC\u0153": '"',
          "\u00E2\u20AC": '"',
          "\u00E2\u20AC\u201D": "-",
          "\u00C2\u00B0": "\u00B0",
        };
        for (var mauvais in corr) {
          while (fix.indexOf(mauvais) !== -1)
            fix = fix.split(mauvais).join(corr[mauvais]);
        }
        return fix;
      } catch (e) {
        return str;
      }
    }
    /** Retourne { jour, date, complet } a partir d'une date ISO. */
    function formaterDate(str) {
      var d = new Date(str);
      var jours = [
        "DIMANCHE",
        "LUNDI",
        "MARDI",
        "MERCREDI",
        "JEUDI",
        "VENDREDI",
        "SAMEDI",
      ];
      var mois = [
        "JANVIER",
        "FEVRIER",
        "MARS",
        "AVRIL",
        "MAI",
        "JUIN",
        "JUILLET",
        "AOUT",
        "SEPTEMBRE",
        "OCTOBRE",
        "NOVEMBRE",
        "DECEMBRE",
      ];
      return {
        jour: jours[d.getDay()],
        date: d.getDate() + " " + mois[d.getMonth()],
        complet: str,
      };
    }
    /** Couleur d'une moyenne sur 20 (du gris au bleu glace). */
    function couleurMoy(m) {
      if (m === null || isNaN(m)) return "var(--ed-muted)";
      if (m < 10) return "var(--ed-muted)";
      if (m < 12) return "var(--ed-text-2)";
      if (m < 14) return "var(--ed-text)";
      return "var(--ed-accent-2)";
    }
    function messageMoy(moy) {
      if (moy === null || isNaN(moy)) return "Pret a commencer l'annee !";
      var msgs = [];
      if (moy >= 0 && moy < 5)
        msgs = [
          "La, va falloir bosser",
          "Le bon cote des choses, c'est que tu peux difficilement faire pire",
          "Attention a ne pas faire tomber ta moyenne en negatif",
        ];
      else if (moy >= 5 && moy < 10)
        msgs = [
          "Euuuuuuuuuuuuuh",
          "Bah fais tes devoirs aussi",
          "Pense a ton futur",
        ];
      else if (moy >= 10 && moy < 13)
        msgs = [
          "Au moins tu as une moyenne a 2 chiffre",
          "Arrete de jouer a Valo",
          "Dis toi que c'est 10/10 et pas 10/20",
        ];
      else if (moy >= 13 && moy < 15)
        msgs = [
          "Bon bah c ok",
          "Lache pas trop quand meme",
          "Dis toi que l'art et la musique ne comptent pas au exams",
        ];
      else if (moy >= 15 && moy < 17)
        msgs = [
          "Bon travail ! Tu peux geekhumtravailler !",
          "Vzy t chill",
          "async function etreAuTop()",
        ];
      else if (moy >= 17 && moy < 18.5)
        msgs = ["Cool cool cool", "T bien soigne", "Bravo, tu es au top !"];
      else if (moy >= 18.5 && moy < 20)
        msgs = [
          "Faut pas copier sur tes voisins tu sais ?",
          "Bon amuse toi un peu",
          "L3G3ND3",
        ];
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
    /* 04. Chargement initial : toutes les API en parallèle ------------ */
    var pNotes = fetchTime(
      `https://api.ecoledirecte.com/v3/eleves/${id}/notes.awp?verbe=get&v=6.17.0`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "X-Token": tok,
        },
        body:
          "data=" + encodeURIComponent(JSON.stringify({ anneeScolaire: "" })),
      },
      5000,
    )
      .then((r) => (r.ok ? r.json() : { data: { notes: [] } }))
      .catch(() => ({ data: { notes: [] } }));
    var cdtTempCache = null;
    var CDT_CACHE_TTL = 5 * 60 * 1000;
    var pDevoirs = fetchTime(
      `https://api.ecoledirecte.com/v3/Eleves/${id}/cahierdetexte.awp?verbe=get&v=4.98.0`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "X-Token": tok,
        },
        body: "data=" + encodeURIComponent(JSON.stringify({})),
      },
      5000,
    )
      .then((r) => (r.ok ? r.json() : { data: {} }))
      .catch(() => ({ data: {} }))
      .then(function (json) {
        if (json.data) {
          cdtTempCache = { data: json.data, time: Date.now() };
        }
        return json;
      });
    var pCarnet2 = fetchTime(
      `https://api.ecoledirecte.com/v3/eleves/${id}/eleveCarnetCorrespondance.awp?verbe=get&v=4.98.0`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "X-Token": tok,
        },
        body: "data=" + encodeURIComponent(JSON.stringify({})),
      },
      5000,
    )
      .then((r) => (r.ok ? r.json() : { data: { correspondances: [] } }))
      .catch(() => ({ data: { correspondances: [] } }));
    var pVie = fetchTime(
      `https://api.ecoledirecte.com/v3/eleves/${id}/viescolaire.awp?verbe=get&v=4.98.0`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "X-Token": tok,
        },
        body: "data=" + encodeURIComponent(JSON.stringify({})),
      },
      5000,
    )
      .then((r) =>
        r.ok
          ? r.json()
          : { data: { absencesRetards: [], sanctionsEncouragements: [] } },
      )
      .catch(() => ({
        data: { absencesRetards: [], sanctionsEncouragements: [] },
      }));
    var pMessages = fetchTime(
      `https://api.ecoledirecte.com/v3/eleves/${id}/messages.awp?verbe=get&v=4.98.0`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "X-Token": tok,
        },
        body: "data=" + encodeURIComponent(JSON.stringify({})),
      },
      5000,
    )
      .then((r) =>
        r.ok
          ? r.json()
          : {
              data: {
                messages: { received: [], sent: [], draft: [], archived: [] },
              },
            },
      )
      .catch(() => ({
        data: { messages: { received: [], sent: [], draft: [], archived: [] } },
      }));
    var pFil = fetchTime(
      `https://api.ecoledirecte.com/v3/eleves/${id}/timeline.awp?verbe=get&v=4.98.0`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "X-Token": tok,
        },
        body: "data=" + encodeURIComponent(JSON.stringify({})),
      },
      5000,
    )
      .then((r) => (r.ok ? r.json() : { data: [] }))
      .catch(() => ({ data: [] }));
    await new Promise(function (resolve) {
      setTimeout(resolve, 0);
    });
    var res = await Promise.all([
      pNotes,
      pDevoirs,
      pCarnet2,
      pVie,
      pMessages,
      pFil,
    ]);
    var jsonNotes = res[0],
      jsonDevoirs = res[1],
      jsonCarnet2 = res[2],
      jsonVie = res[3],
      jsonMessages = res[4],
      jsonFil = res[5];
    var data = jsonNotes.data || {};
    var notesOrig = data.notes || [];
    function coefNote(n) {
      var c = parseFloat(
        String(n && n.coef != null ? n.coef : "").replace(",", "."),
      );
      return isNaN(c) ? 1 : c;
    }
    /** Valeur d'une note normalisee sur 20, ou null quand elle ne doit pas
       entrer dans la moyenne. Accepte les nombres, "12,5", "12/15",
       "15/20", les noteSur textuels, et ecarte NE, Abs et nonSignificatif.
       Tous les calculs de moyenne passent par ici pour rester coherents. */
    function noteNum(n) {
      if (!n || n.nonSignificatif === true) return null;
      var brut = n.valeur !== undefined ? n.valeur : n;
      if (brut === null || brut === undefined) return null;
      var v = 0,
        sur = 0;
      if (typeof brut === "number") {
        v = brut;
      } else {
        var t = String(brut).trim();
        if (!t || /^(ne|abs|abs\.|nn|n\/a|\u2014|-|\?)$/i.test(t)) return null;
        var m = t.match(
          /^(-?\d+(?:[.,]\d+)?)\s*(?:\/\s*(\d+(?:[.,]\d+)?))?$/,
        );
        if (!m) return null;
        v = parseFloat(m[1].replace(",", "."));
        if (m[2]) sur = parseFloat(m[2].replace(",", "."));
      }
      if (!isFinite(v)) return null;
      if (!sur)
        sur = parseFloat(
          String(n && n.noteSur != null ? n.noteSur : "").replace(",", "."),
        );
      if (!isFinite(sur) || sur <= 0) sur = 20;
      return { v: v, sur: sur, v20: (v / sur) * 20 };
    }
    var cahier = jsonDevoirs.data || {};
    var carnet2 = jsonCarnet2.data || { correspondances: [] };
    var vie = jsonVie.data || {
      absencesRetards: [],
      sanctionsEncouragements: [],
    };
    var fil = Array.isArray(jsonFil.data)
      ? jsonFil.data
      : Array.isArray(jsonFil)
        ? jsonFil
        : [];
    var tris = {
      A001: { nom: "1er Trimestre", matieres: {} },
      A002: { nom: "2eme Trimestre", matieres: {} },
      A003: { nom: "3eme Trimestre", matieres: {} },
    };
    if (data.notes && Array.isArray(data.notes)) {
      data.notes.slice(0, 500).forEach(function (n) {
        var codePer = n.codePeriode;
        if (tris[codePer]) {
          var nn = noteNum(n);
          if (nn) {
            var val20 = nn.v20;
            var mat = n.libelleMatiere;
            var coef = coefNote(n);
            if (!tris[codePer].matieres[mat])
              tris[codePer].matieres[mat] = { somme: 0, sommeCoef: 0, nb: 0 };
            tris[codePer].matieres[mat].somme += val20 * coef;
            tris[codePer].matieres[mat].sommeCoef += coef;
            tris[codePer].matieres[mat].nb++;
          }
        }
      });
    }
    Object.keys(tris).forEach(function (t) {
      Object.keys(tris[t].matieres).forEach(function (m) {
        var mat = tris[t].matieres[m];
        mat.moy = mat.sommeCoef > 0 ? mat.somme / mat.sommeCoef : null;
      });
    });
    /* 05. Coquille de l'overlay (conteneur plein écran) ---------------- */
    var widget = document.createElement("div");
    widget.id = "ed-widget";
    widget.style.cssText =
      "position:fixed;top:0;left:0;width:100%;height:100%;background:#000;z-index:999999;overflow:hidden;font-family:sans-serif;";
    var onglet = "accueil";
    var triActuel = "A001";
    var cacheJour = {};
    var vuePrec = null;
    var scrollPositions = {};
    var msgsOpened = lsLire("ed_msgs_opened") === "true";
    document.body.appendChild(widget);
    await new Promise(function (resolve) {
      setTimeout(resolve, 0);
    });
    setTimeout(function () {
      /* Icônes SVG de l'interface + helpers de navigation. */
      var ICONS = {
        inbox:
          '<polyline points="22 12 16 12 14 15 10 15 8 12 2 12"></polyline><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"></path>',
        send: '<line x1="22" y1="2" x2="11" y2="13"></line><polygon points="22 2 15 22 11 13 2 9 22 2"></polygon>',
        file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline>',
        star: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon>',
        trash:
          '<polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>',
        search:
          '<circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line>',
        plus: '<line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line>',
        reply:
          '<polyline points="9 14 4 9 9 4"></polyline><path d="M20 20v-7a4 4 0 0 0-4-4H4"></path>',
        forward:
          '<polyline points="15 14 20 9 15 4"></polyline><path d="M4 20v-7a4 4 0 0 1 4-4h12"></path>',
        more: '<circle cx="12" cy="5" r="1.6" fill="currentColor" stroke="none"></circle><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"></circle><circle cx="12" cy="19" r="1.6" fill="currentColor" stroke="none"></circle>',
        spam: '<polygon points="7.86 2 16.14 2 22 7.86 22 16.14 16.14 22 7.86 22 2 16.14 2 7.86"></polygon><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line>',
        eye: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle>',
        eyeoff:
          '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"></path><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"></path><line x1="1" y1="1" x2="23" y2="23"></line>',
        chevdown: '<polyline points="6 9 12 15 18 9"></polyline>',
      };
      function ic(n, extra) {
        return (
          '<svg class="mi' +
          (extra ? " " + extra : "") +
          '" viewBox="0 0 24 24">' +
          (ICONS[n] || "") +
          "</svg>"
        );
      }
      function triDefaut() {
        var dispo = Object.keys(tris).filter(function (t) {
          return Object.keys(tris[t].matieres).length > 0;
        });
        return dispo.length > 0 ? dispo[dispo.length - 1] : "A001";
      }
      triActuel = triDefaut();
      /* Le rayon choisi dans les reglages alimente les jetons --ed-r-* :
         toutes les surfaces de l'interface suivent, sans regle !important
         injectee a cote de la feuille de style. */
      function appliquerRond(r) {
        var v = parseInt(r, 10);
        rond = isFinite(v) ? Math.max(0, Math.min(50, v)) : 12;
        lsEcrire("ed_roundness", String(rond));
        var racine = document.documentElement;
        racine.style.setProperty("--ed-r", rond + "px");
        racine.style.setProperty("--ed-r-sm", Math.round(rond * 0.75) + "px");
        racine.style.setProperty("--ed-r-lg", Math.round(rond * 1.4) + "px");
        var old = document.getElementById("ed-rond-style");
        if (old) old.remove();
      }
      function ouvrirSideNav() {
        var nav = document.getElementById("ed-side-nav");
        var ov = document.getElementById("ed-side-overlay");
        if (nav) nav.classList.add("open");
        widget.classList.add("nav-open");
        if (ov) ov.classList.add("active");
      }
      function fermerSideNav() {
        var nav = document.getElementById("ed-side-nav");
        var ov = document.getElementById("ed-side-overlay");
        if (nav) nav.classList.remove("open");
        widget.classList.remove("nav-open");
        if (ov) ov.classList.remove("active");
      }
      function basculerSideToggle() {
        if (window.innerWidth <= 768) {
          var nav = document.getElementById("ed-side-nav");
          if (nav && nav.classList.contains("open")) fermerSideNav();
          else ouvrirSideNav();
        } else {
          widget.classList.toggle("nav-collapsed");
        }
      }
      window.basculerSideToggle = basculerSideToggle;
      function majCountsSide() {
        var cN = document.getElementById("sideCntNotes");
        var cD = document.getElementById("sideCntDevoirs");
        var cM = document.getElementById("sideCntMsg");
        checkNewNotes();
        if (cD) {
          var nb = 0;
          for (var d in cahier) {
            var tt = cahier[d] || [];
            for (var i = 0; i < tt.length; i++)
              if (tt[i].effectue === false) nb++;
          }
          cD.textContent = nb || "";
        }
        if (cM) {
          if (!msgsOpened) {
            var jm =
              jsonMessages &&
              jsonMessages.data &&
              jsonMessages.data.messages &&
              jsonMessages.data.messages.received
                ? jsonMessages.data.messages.received
                : [];
            cM.textContent = jm.length || "";
          } else {
            cM.textContent = "";
          }
        }
      }
      function checkNewNotes() {
        var totalNotes = 0;
        for (var t in tris)
          for (var m in tris[t].matieres) totalNotes += tris[t].matieres[m].nb;
        var seenNotes = parseInt(lsLire("ed_seenNotes") || "0");
        var cN = document.getElementById("sideCntNotes");
        if (cN) {
          if (totalNotes > seenNotes) {
            cN.textContent = totalNotes - seenNotes;
          } else {
            cN.textContent = "";
          }
        }
      }

      function markNotesAsSeen() {
        var totalNotes = 0;
        for (var t in tris)
          for (var m in tris[t].matieres) totalNotes += tris[t].matieres[m].nb;
        lsEcrire("ed_seenNotes", totalNotes.toString());
        checkNewNotes();
      }
      /* Calcul des moyennes (notes réelles + notes simulées). */
      function moyMatiereAvecSimu(matiere, triKey) {
        var mat = tris[triKey].matieres[matiere];
        if (!mat) return null;
        if (desact[matiere]) return null;
        var notesMatiere = notesOrig.filter(function (n) {
          return n.libelleMatiere === matiere && n.codePeriode === triKey;
        });
        var masque = cache[matiere] || [];
        var totalSomme = 0,
          totalCoef = 0;
        for (var i = 0; i < notesMatiere.length; i++) {
          if (masque.includes(i)) continue;
          var nn = noteNum(notesMatiere[i]);
          if (!nn) continue;
          var co = coefNote(notesMatiere[i]);
          totalSomme += nn.v20 * co;
          totalCoef += co;
        }
        var simGrades = simu[matiere] || [];
        var enabSim = simuAct[matiere] || [];
        for (var s = 0; s < simGrades.length; s++) {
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
      /** Moyenne du trimestre, notes simulees incluses. */
      function moyTriAvecSimu(triKey) {
        var triData = tris[triKey];
        if (!triData) return null;
        var sumMoys = 0,
          countMats = 0;
        for (var mat in triData.matieres) {
          var v = moyMatiereAvecSimu(mat, triKey);
          if (v !== null && !isNaN(v)) {
            sumMoys += v;
            countMats++;
          }
        }
        return countMats > 0 ? sumMoys / countMats : null;
      }
      /** Moyenne annuelle, notes simulees incluses. */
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
        var sumMoys = 0,
          countMats = 0;
        for (var m2 in allMats) {
          if (allMats[m2].nbTris > 0) {
            sumMoys += allMats[m2].sommeMoys / allMats[m2].nbTris;
            countMats++;
          }
        }
        return countMats > 0 ? sumMoys / countMats : null;
      }
      window.basculerMasque = function (matiere, idx) {
        if (!cache[matiere]) cache[matiere] = [];
        var i = cache[matiere].indexOf(idx);
        if (i === -1) cache[matiere].push(idx);
        else cache[matiere].splice(i, 1);
        lsEcrire("ed_maskedGrades", JSON.stringify(cache));
        voirNotesMatiere(matiere);
      };
      window.marquerDevoir = function (idDev, fait, btn) {
        if (maj) {
          alert("Veuillez patienter...");
          return;
        }
        maj = true;
        var texteOrig = btn.textContent;
        var bloc = btn.closest(".task-block") || btn.closest(".task-card");
        var statutSpan = bloc ? bloc.querySelector(".task-status") : null;
        btn.textContent = "...";
        btn.disabled = true;
        var bodyObj = fait
          ? { idDevoirsEffectues: [idDev], idDevoirsNonEffectues: [] }
          : { idDevoirsEffectues: [], idDevoirsNonEffectues: [idDev] };
        var formData = new URLSearchParams();
        formData.append("data", JSON.stringify(bodyObj));
        fetch(
          `https://api.ecoledirecte.com/v3/Eleves/${id}/cahierdetexte.awp?verbe=put&v=4.98.0`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/x-www-form-urlencoded",
              "X-Token": tok,
            },
            body: formData.toString(),
          },
        )
          .then((r) => r.json())
          .then((rep) => {
            maj = false;
            if (rep.code === 200) {
              btn.setAttribute("data-done", fait ? "true" : "false");
              if (statutSpan) {
                statutSpan.textContent = fait ? "FAIT" : "A FAIRE";
                statutSpan.style.color = fait
                  ? "var(--ed-text)"
                  : "var(--ed-text-2)";
              }
              btn.textContent = fait ? "Non fait" : "Fait";
              btn.disabled = false;
              if (bloc)
                bloc.style.borderLeftColor = fait
                  ? "var(--ed-text)"
                  : "var(--ed-text-2)";
              for (var dateKey in cahier) {
                var taches = cahier[dateKey];
                for (var i = 0; i < taches.length; i++) {
                  if ((taches[i].idDevoir || taches[i].id) === idDev) {
                    taches[i].effectue = fait;
                    if (cacheJour[dateKey]) {
                      for (var j = 0; j < cacheJour[dateKey].length; j++) {
                        if (
                          (cacheJour[dateKey][j].idDevoir ||
                            cacheJour[dateKey][j].id) === idDev
                        ) {
                          cacheJour[dateKey][j].effectue = fait;
                          break;
                        }
                      }
                    }
                    break;
                  }
                }
              }
              var cont = document.getElementById("ed-content");
              if (cont && cont.innerHTML.indexOf('class="task-card"') !== -1) {
                var dateKeyVisible = null;
                for (var d in cacheJour) {
                  if (
                    cont.innerHTML.includes('data-date="' + d + '"') ||
                    cont.innerHTML.includes(d.substring(0, 10))
                  ) {
                    dateKeyVisible = d;
                    break;
                  }
                }
                if (dateKeyVisible && cacheJour[dateKeyVisible]) {
                  afficherJour(dateKeyVisible, cacheJour[dateKeyVisible]);
                }
              }
              if (onglet === "accueil") accueil();
              majCountsSide();
            } else {
              btn.textContent = texteOrig;
              btn.disabled = false;
              alert("Erreur: " + rep.message);
            }
          })
          .catch((err) => {
            maj = false;
            btn.textContent = texteOrig;
            btn.disabled = false;
            alert("Erreur: " + err.message);
          });
      };
      /** Ouvre le cahier de texte d'un jour (cache memoire). */
      async function voirJour(dateKey) {
        var cont = document.getElementById("ed-content");
        if (!cont) return;
        vuePrec = onglet;
        if (cacheJour[dateKey]) {
          var tachesCachees = cacheJour[dateKey];
          for (var i = 0; i < tachesCachees.length; i++) {
            var t = tachesCachees[i],
              tid = t.idDevoir || t.id;
            if (cahier[dateKey]) {
              for (var j = 0; j < cahier[dateKey].length; j++) {
                var st = cahier[dateKey][j];
                if ((st.idDevoir || st.id) === tid) {
                  t.effectue = st.effectue;
                  break;
                }
              }
            }
          }
          afficherJour(dateKey, tachesCachees);
          return;
        }
        cont.innerHTML = '<div class="empty-state"><p>Chargement...</p></div>';
        try {
          var rep = await fetch(
            `https://api.ecoledirecte.com/v3/Eleves/${id}/cahierdetexte/${dateKey}.awp?verbe=get&v=4.98.0`,
            {
              method: "POST",
              headers: {
                "Content-Type": "application/x-www-form-urlencoded",
                "X-Token": tok,
              },
              body: "data=" + encodeURIComponent(JSON.stringify({})),
            },
          );
          var json = await rep.json();
          var matieres = json.data.matieres || [],
            taches = [];
          for (var i = 0; i < matieres.length; i++) {
            if (matieres[i].aFaire) {
              var tache = matieres[i].aFaire;
              tache.matiere = matieres[i].matiere;
              tache.codeMatiere = matieres[i].codeMatiere;
              tache.interrogation = matieres[i].interrogation || false;
              if (cahier[dateKey]) {
                for (var j = 0; j < cahier[dateKey].length; j++) {
                  var st = cahier[dateKey][j];
                  if ((st.idDevoir || st.id) === (tache.idDevoir || tache.id)) {
                    tache.effectue = st.effectue;
                    break;
                  }
                }
              }
              taches.push(tache);
            }
          }
          cacheJour[dateKey] = taches;
          afficherJour(dateKey, taches);
        } catch (e) {
          cont.innerHTML =
            '<div class="empty-state"><p>Erreur: ' +
            e.message +
            '</p><button class="btn-ed ghost" style="margin-top:20px;" onclick="window.retour()">\u2190 Retour</button></div>';
        }
      }
      function afficherJour(dateKey, taches) {
        var formate = formaterDate(dateKey);
        var cont = document.getElementById("ed-content");
        if (!cont) return;
        if (cahier[dateKey]) {
          for (var i = 0; i < taches.length; i++) {
            var tid = taches[i].idDevoir || taches[i].id;
            for (var j = 0; j < cahier[dateKey].length; j++) {
              if (
                (cahier[dateKey][j].idDevoir || cahier[dateKey][j].id) === tid
              ) {
                taches[i].effectue = cahier[dateKey][j].effectue;
                break;
              }
            }
          }
        }
        var html = '<div style="margin-bottom:20px;">';
        html +=
          '<button class="btn-ed ghost sm" style="margin-bottom:12px;" onclick="window.retour()">\u2190 Retour</button>';
        html +=
          '<div style="margin-bottom:16px;"><h2 style="color:var(--ed-text);margin-bottom:2px;">' +
          formate.jour +
          '</h2><p style="color:var(--ed-muted);font-size:13px;">' +
          formate.date +
          "</p></div>";
        for (var i = 0; i < taches.length; i++) {
          var t = taches[i],
            fait = t.effectue === true,
            type = t.interrogation ? "Interrogation" : "Devoir";
          var contenu = decodeTexte(
              typeof t.contenu === "string" ? t.contenu : "",
            ),
            idTache = t.idDevoir || t.id;
          var dernier = i === taches.length - 1;
          html +=
            '<div class="task-card" data-task-id="' +
            idTache +
            '" style="background:transparent;padding:12px 0;margin-bottom:0;border-left:none;' +
            (dernier ? "" : "border-bottom:1px solid rgba(255,255,255,0.08);") +
            '">';
          html +=
            '<div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:8px;margin-bottom:6px;">';
          html += '<div style="display:flex;align-items:center;gap:8px;">';
          html +=
            '<span style="width:6px;height:6px;border-radius:50%;background:' +
            (fait ? "var(--ed-text)" : "var(--ed-text-2)") +
            ';"></span>';
          html +=
            '<span style="font-weight:600;color:var(--ed-text);font-size:14px;">' +
            t.matiere +
            "</span>";
          html +=
            '<span style="color:var(--ed-muted);font-size:11px;">' +
            type +
            "</span></div>";
          html += '<div style="display:flex;align-items:center;gap:10px;">';
          html +=
            '<span class="task-status" style="color:' +
            (fait ? "var(--ed-text)" : "var(--ed-text-2)") +
            ';font-size:11px;">' +
            (fait ? "FAIT" : "A FAIRE") +
            "</span>";
          html +=
            '<button class="mark-homework-btn btn-ed sm" data-id="' +
            idTache +
            '" data-done="' +
            fait +
            '" data-datekey="' +
            dateKey +
            '">' +
            (fait ? "Non fait" : "Fait") +
            "</button></div></div>";
          if (contenu)
            html +=
              '<div style="color:var(--ed-muted);font-size:13px;line-height:1.5;padding-left:14px;">' +
              contenu +
              "</div>";
          html += "</div>";
        }
        html += "</div>";
        cont.innerHTML = html;
        var btns = document.querySelectorAll(".mark-homework-btn");
        for (var i = 0; i < btns.length; i++) {
          btns[i].addEventListener("click", function (e) {
            e.stopPropagation();
            var btn = this,
              idTache = parseInt(btn.getAttribute("data-id")),
              fait = btn.getAttribute("data-done") === "true",
              dateKey = btn.getAttribute("data-datekey");
            window.marquerDevoir(idTache, !fait, btn);
          });
        }
      }
      async function voirPieceJointe(idFichier, nomFichier) {
        var modal = document.createElement("div");
        modal.style.cssText =
          "position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(10,12,16,0.8);backdrop-filter:blur(8px);z-index:10000000;display:flex;align-items:center;justify-content:center;";
        var contenu = document.createElement("div");
        contenu.style.cssText =
          "background:var(--ed-surface);border-radius:14px;padding:20px;width:90vw;height:90vh;display:flex;flex-direction:column;border:1px solid var(--ed-line);";
        var entete = document.createElement("div");
        entete.style.cssText =
          "display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;";
        entete.innerHTML =
          '<span style="color:var(--ed-text);font-size:16px;">' +
          nomFichier +
          "</span>";
        var groupeBtn = document.createElement("div");
        groupeBtn.style.cssText = "display:flex;gap:10px;";
        var telecharger = document.createElement("a");
        telecharger.textContent = "Telecharger";
        telecharger.className = "btn-ed primary sm";
        telecharger.style.opacity = "0.4";
        telecharger.style.pointerEvents = "none";
        var fermer = document.createElement("button");
        fermer.textContent = "\u2715";
        fermer.className = "btn-ed ghost sm";
        fermer.onclick = function () {
          modal.remove();
        };
        groupeBtn.appendChild(telecharger);
        groupeBtn.appendChild(fermer);
        entete.appendChild(groupeBtn);
        var corps = document.createElement("div");
        corps.style.cssText =
          "flex:1;display:flex;align-items:center;justify-content:center;background:var(--ed-bg-deep);border-radius:7px;overflow:auto;";
        corps.innerHTML =
          '<div style="color:var(--ed-muted);padding:40px;">Chargement...</div>';
        contenu.appendChild(entete);
        contenu.appendChild(corps);
        modal.appendChild(contenu);
        document.body.appendChild(modal);
        modal.onclick = function (e) {
          if (e.target === modal) modal.remove();
        };
        try {
          var formData = new URLSearchParams();
          formData.append(
            "data",
            JSON.stringify({ forceDownload: 0, anneeMessages: "2025-2026" }),
          );
          var rep = await fetch(
            `https://api.ecoledirecte.com/v3/telechargement.awp?verbe=get&fichierId=${idFichier}&leTypeDeFichier=PIECE_JOINTE&v=4.98.0`,
            {
              method: "POST",
              headers: {
                "Content-Type": "application/x-www-form-urlencoded",
                "X-Token": tok,
              },
              body: formData.toString(),
            },
          );
          if (!rep.ok) throw new Error("HTTP " + rep.status);
          var blob = await rep.blob();
          var urlBlob = URL.createObjectURL(blob);
          telecharger.href = urlBlob;
          telecharger.download = nomFichier;
          telecharger.style.opacity = "1";
          telecharger.style.pointerEvents = "auto";
          if (blob.type.startsWith("image/"))
            corps.innerHTML =
              '<img src="' +
              urlBlob +
              '" style="max-width:100%;max-height:100%;object-fit:contain;">';
          else if (blob.type === "application/pdf")
            corps.innerHTML =
              '<embed src="' +
              urlBlob +
              '" type="application/pdf" style="width:100%;height:100%;border:none;">';
          else
            corps.innerHTML =
              '<div style="color:var(--ed-muted);text-align:center;"><div style="font-size:48px;margin-bottom:16px;">\ud83d\udcc4</div><div>Fichier telecharge</div></div>';
        } catch (err) {
          corps.innerHTML =
            '<div style="color:var(--ed-muted);text-align:center;"><div style="font-size:48px;">\u274c</div><div>Impossible de charger</div></div>';
        }
      }
      window.voirPieceJointe = voirPieceJointe;
      /* Agrégats affichés sur l'accueil (semaine / mois / absences). */
      function getHomeStats() {
        var now = new Date();
        var startOfWeek = new Date(now);
        var day = startOfWeek.getDay();
        var diff = startOfWeek.getDate() - day + (day === 0 ? -6 : 1);
        startOfWeek.setDate(diff);
        startOfWeek.setHours(0, 0, 0, 0);
        var endOfWeek = new Date(startOfWeek);
        endOfWeek.setDate(startOfWeek.getDate() + 6);
        endOfWeek.setHours(23, 59, 59, 999);
        var startOfLastWeek = new Date(startOfWeek);
        startOfLastWeek.setDate(startOfWeek.getDate() - 7);
        var endOfLastWeek = new Date(startOfWeek);
        endOfLastWeek.setDate(startOfWeek.getDate() - 1);
        endOfLastWeek.setHours(23, 59, 59, 999);
        var tomorrow = new Date(now);
        tomorrow.setDate(now.getDate() + 1);
        tomorrow.setHours(0, 0, 0, 0);
        var endOfTomorrow = new Date(tomorrow);
        endOfTomorrow.setHours(23, 59, 59, 999);
        var today = new Date(now);
        today.setHours(0, 0, 0, 0);
        var endOfToday = new Date(today);
        endOfToday.setHours(23, 59, 59, 999);
        var dem = 0,
          auj = 0;
        for (var d in cahier) {
          var dt = new Date(d);
          if (dt >= tomorrow && dt <= endOfTomorrow) dem += cahier[d].length;
          if (dt >= today && dt <= endOfToday) auj += cahier[d].length;
        }
        var demPct =
          auj > 0 ? Math.round(((dem - auj) / auj) * 100) : dem > 0 ? 100 : 0;
        var moyGen = moyTriAvecSimu(triActuel);
        var moyAnn = moyAnnuelleAvecSimu();
        var absSem = 0,
          absLast = 0;
        var absRet = vie.absencesRetards || [];
        for (var i = 0; i < absRet.length; i++) {
          var dtStr = absRet[i].date || absRet[i].displayDate;
          if (dtStr) {
            var dt = new Date(dtStr);
            if (dt >= startOfWeek && dt <= endOfWeek) absSem++;
            if (dt >= startOfLastWeek && dt <= endOfLastWeek) absLast++;
          }
        }
        var absPct =
          absLast > 0
            ? Math.round(((absSem - absLast) / absLast) * 100)
            : absSem > 0
              ? 100
              : 0;
        var devSem = 0;
        var subjectCounts = {};
        for (var d in cahier) {
          var dt = new Date(d);
          if (dt >= startOfWeek && dt <= endOfWeek) {
            var tasks = cahier[d];
            devSem += tasks.length;
            for (var j = 0; j < tasks.length; j++) {
              var mat = tasks[j].matiere || "Autre";
              subjectCounts[mat] = (subjectCounts[mat] || 0) + 1;
            }
          }
        }
        var topSubjects = Object.keys(subjectCounts)
          .map(function (k) {
            return { name: k, count: subjectCounts[k] };
          })
          .sort(function (a, b) {
            return b.count - a.count;
          })
          .slice(0, 3);
        var topCount = 0;
        for (var i = 0; i < topSubjects.length; i++)
          topCount += topSubjects[i].count;
        var otherCount = devSem - topCount;
        var startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
        var endOfMonth = new Date(
          now.getFullYear(),
          now.getMonth() + 1,
          0,
          23,
          59,
          59,
          999,
        );
        var notesMonth = 0,
          nFaible = 0,
          nCorrect = 0,
          nExcell = 0;
        for (var i = 0; i < notesOrig.length; i++) {
          var n = notesOrig[i];
          var dtStr = n.date || n.dateSaisie;
          if (dtStr) {
            var dt = new Date(dtStr);
            if (dt >= startOfMonth && dt <= endOfMonth) {
              var nn = noteNum(n);
              if (!nn) continue;
              notesMonth++;
              var val20 = nn.v20;
              if (val20 < 10) nFaible++;
              else if (val20 < 15) nCorrect++;
              else nExcell++;
            }
          }
        }
        return {
          dem: dem,
          demPct: demPct,
          moyGen: moyGen,
          moyAnn: moyAnn,
          absSem: absSem,
          absPct: absPct,
          devSem: devSem,
          topSubjects: topSubjects,
          otherCount: otherCount,
          notesMonth: notesMonth,
          nFaible: nFaible,
          nCorrect: nCorrect,
          nExcell: nExcell,
        };
      }
      /* Squelettes de chargement réutilisables. */
      function skl(theme, w, h, mb, rad) {
        return (
          '<div class="ed-skl ed-skl-' +
          theme +
          '" style="width:' +
          w +
          ";height:" +
          h +
          ";" +
          (mb ? "margin-bottom:" + mb + ";" : "") +
          (rad ? "border-radius:" + rad + ";" : "") +
          '"></div>'
        );
      }

      function sklEdtWeek() {
        var h = "";
        var heights = [70, 52, 88, 60, 44];
        for (var i = 0; i < 7; i++) {
          var c = "";
          for (var j = 0; j < 3 + (i % 3); j++) {
            c += skl(
              "d",
              "100%",
              heights[(i + j) % heights.length] + "px",
              "7px",
              "8px",
            );
          }
          h +=
            '<div style="background:var(--surface-2);border-radius:var(--r-sm);padding:8px;display:flex;flex-direction:column;">' +
            skl("d", "50%", "12px", "10px", "6px") +
            c +
            "</div>";
        }
        return h;
      }

      function sklEdtDay() {
        var h = "";
        for (var i = 0; i < 4; i++) {
          h +=
            '<div style="margin-left:74px;margin-right:6px;margin-bottom:10px;">' +
            skl("d", "100%", 60 + (i % 3) * 30 + "px", "0", "10px") +
            "</div>";
        }
        return h;
      }

      function sklEdtCu() {
        var h = "";
        for (var i = 0; i < 3; i++) {
          h +=
            '<div style="display:flex;align-items:center;gap:10px;background:var(--ed-surface-2);border-radius:8px;padding:8px 10px;margin-bottom:8px;">' +
            skl("d", "52px", "18px", "0", "6px") +
            skl("d", "60%", "11px", "0", "6px") +
            "</div>";
        }
        return h;
      }

      function sklMuiSide() {
        var h = '<div style="padding:6px 4px;">';
        for (var i = 0; i < 6; i++) {
          h +=
            '<div style="display:flex;align-items:center;gap:10px;padding:9px 10px;margin-bottom:2px;">' +
            skl("l", "16px", "16px", "0", "4px") +
            skl("l", "70%", "12px", "0", "6px") +
            "</div>";
        }
        return h + "</div>";
      }

      function sklMuiList() {
        var h = "";
        for (var i = 0; i < 7; i++) {
          h +=
            '<div style="padding:13px 14px;border-bottom:1px solid var(--ed-line);">' +
            skl("l", "80%", "12px", "8px", "6px") +
            skl("l", "50%", "10px", "8px", "6px") +
            skl("l", "95%", "9px", "0", "6px") +
            "</div>";
        }
        return h;
      }

      function sklMuiReader() {
        return (
          '<div style="padding:24px 30px;">' +
          '<div style="display:flex;align-items:center;gap:12px;margin-bottom:20px;">' +
          skl("l", "38px", "38px", "0", "50%") +
          '<div style="flex:1;">' +
          skl("l", "40%", "13px", "6px", "6px") +
          skl("l", "60%", "10px", "0", "6px") +
          "</div></div>" +
          skl("l", "70%", "17px", "16px", "6px") +
          skl("l", "100%", "120px", "0", "8px") +
          "</div>"
        );
      }

      function sklMaGrid() {
        var h = "";
        for (var i = 0; i < 8; i++) {
          h +=
            '<div class="ma-card" style="cursor:default;">' +
            '<div class="ma-card-top">' +
            '<div class="ma-icon">' +
            skl("d", "30px", "30px", "0", "8px") +
            "</div>" +
            '<div class="ma-info">' +
            skl("d", "70%", "14px", "8px", "6px") +
            skl("d", "90%", "10px", "0", "6px") +
            "</div></div>" +
            skl("d", "40%", "12px", "0", "6px") +
            "</div>";
        }
        return h;
      }

      function sklVsList() {
        var h = "";
        for (var i = 0; i < 5; i++) {
          h +=
            '<div class="vs-event" style="cursor:default;">' +
            '<div class="vs-ev-icon">' +
            skl("d", "20px", "20px", "0", "6px") +
            "</div>" +
            '<div class="vs-ev-mid">' +
            skl("d", "30%", "12px", "6px", "6px") +
            skl("d", "80%", "10px", "6px", "6px") +
            skl("d", "60%", "10px", "0", "6px") +
            "</div>" +
            '<div class="vs-ev-right">' +
            skl("d", "34px", "12px", "4px", "6px") +
            skl("d", "50px", "10px", "0", "6px") +
            "</div></div>";
        }
        return h;
      }

      function sklVsStats() {
        var s = '<div style="padding:4px 0;">';
        for (var i = 0; i < 4; i++) {
          s +=
            '<div style="display:flex;justify-content:space-between;padding:8px 0;">' +
            skl("d", "45%", "11px", "0", "6px") +
            skl("d", "14px", "11px", "0", "6px") +
            "</div>";
        }
        return s + "</div>";
      }

      function sklVsRecents() {
        var s = "<div>";
        for (var i = 0; i < 3; i++) {
          s +=
            '<div style="display:flex;align-items:center;gap:10px;background:var(--ed-surface-2);border-radius:8px;padding:8px 10px;margin-bottom:8px;">' +
            skl("d", "44px", "18px", "0", "6px") +
            skl("d", "60%", "11px", "0", "6px") +
            "</div>";
        }
        return s + "</div>";
      }

      function getSkeleton(type) {
        if (type === "edt")
          return '<div class="edt-skel-week">' + sklEdtWeek() + "</div>";
        if (type === "list")
          return '<div class="skel-wrap">' + sklMuiList() + "</div>";
        if (type === "grid")
          return (
            '<div class="skel-wrap"><div class="et-grid">' +
            sklMaGrid() +
            "</div></div>"
          );
        if (type === "dashboard") {
          var h =
            '<div class="skel-wrap"><div class="skel-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:24px">';
          for (var i = 0; i < 4; i++) {
            h +=
              '<div class="skel-card">' +
              skl("d", "40%", "10px", "10px", "6px") +
              skl("d", "70%", "18px", "0", "6px") +
              "</div>";
          }
          h += "</div></div>";
          return h;
        }
        return (
          '<div class="skel-wrap">' +
          skl("d", "100%", "120px", "0", "10px") +
          "</div>"
        );
      }

      /* ================== 06. VUES ==================================== */

      /* Accueil : indicateurs de la semaine, devoirs et notes du mois. */
      function accueil() {
        var cont = document.getElementById("ed-content");
        if (!cont) return;
        var stats = getHomeStats();
        var now = new Date();
        var heure = now.getHours();
        var salut =
          heure < 6
            ? "Bonne nuit"
            : heure < 12
              ? "Bonjour"
              : heure < 18
                ? "Bon après-midi"
                : "Bonsoir";
        var dateStr = now.toLocaleDateString("fr-FR", {
          weekday: "long",
          day: "numeric",
          month: "long",
        });
        dateStr = dateStr.charAt(0).toUpperCase() + dateStr.slice(1);
        var heureStr =
          now.getHours().toString().padStart(2, "0") +
          "h" +
          now.getMinutes().toString().padStart(2, "0");
        var demTonalite = stats.demPct > 0 ? "down" : stats.demPct < 0 ? "up" : "";
        var demIndication =
          stats.demPct === 0
            ? "autant qu'aujourd'hui"
            : (stats.demPct > 0 ? "+" : "") +
              stats.demPct +
              " % qu'aujourd'hui";
        var absTonalite = stats.absPct > 0 ? "down" : stats.absPct < 0 ? "up" : "";
        var absIndication =
          stats.absPct === 0
            ? "comme la semaine dernière"
            : (stats.absPct > 0 ? "+" : "") +
              stats.absPct +
              " % vs la semaine dernière";
        function kpi(label, valeur, indication, tonalite) {
          return (
            '<article class="pg-card pg-kpi"><span class="pg-kpi-label">' +
            label +
            '</span><strong class="pg-kpi-value">' +
            valeur +
            '</strong><span class="pg-kpi-hint' +
            (tonalite ? " " + tonalite : "") +
            '">' +
            indication +
            "</span></article>"
          );
        }
        var html = '<div class="light-wrap"><div class="pg">';
        html += '<header class="pg-head"><div>';
        html +=
          '<p class="pg-eyebrow">' + dateStr + " · " + heureStr + "</p>";
        html +=
          '<h1 class="pg-title">' + salut + ", " + ntEsc(pren) + "</h1>";
        html +=
          '<p class="pg-sub">' +
          (clasTxt ? ntEsc(clasTxt) + " · " : "") +
          messageMoy(stats.moyGen) +
          "</p>";
        html +=
          '</div><button type="button" class="pg-action" data-act="refresh">Actualiser</button></header>';
        html += '<section class="pg-kpis">';
        html += kpi("Devoirs pour demain", stats.dem, demIndication, demTonalite);
        html += kpi(
          "Moyenne générale",
          stats.moyGen !== null ? stats.moyGen.toFixed(2) : "—",
          "annuelle : " + (stats.moyAnn !== null ? stats.moyAnn.toFixed(2) : "—"),
        );
        html += kpi(
          "Absences et retards",
          stats.absSem,
          absIndication,
          absTonalite,
        );
        html += kpi(
          "Notes ce mois",
          stats.notesMonth,
          stats.notesMonth > 0 ? "reçues ce mois-ci" : "aucune note reçue",
        );
        html += "</section>";
        var maxCount = 1;
        for (var i = 0; i < stats.topSubjects.length; i++)
          if (stats.topSubjects[i].count > maxCount)
            maxCount = stats.topSubjects[i].count;
        html += '<section class="pg-grid">';
        html += '<article class="pg-card pg-card-link" data-go="devoirs">';
        html +=
          '<div class="pg-card-head"><h2>Devoirs de la semaine</h2><span class="pg-meta">' +
          stats.devSem +
          (stats.devSem > 1 ? " tâches" : " tâche") +
          "</span></div>";
        if (stats.topSubjects.length > 0) {
          html += '<ul class="pg-bars">';
          for (var j = 0; j < stats.topSubjects.length; j++) {
            var sujet = stats.topSubjects[j];
            html += '<li class="pg-bar-row">';
            html +=
              '<span class="pg-bar-label">' + ntEsc(sujet.name) + "</span>";
            html += '<span class="pg-bar-value">' + sujet.count + "</span>";
            html +=
              '<span class="pg-bar-track"><span class="pg-bar-fill" style="width:' +
              Math.max(6, Math.round((sujet.count / maxCount) * 100)) +
              '%"></span></span>';
            html += "</li>";
          }
          if (stats.otherCount > 0) {
            html += '<li class="pg-bar-row">';
            html += '<span class="pg-bar-label">Autres matières</span>';
            html += '<span class="pg-bar-value">' + stats.otherCount + "</span>";
            html +=
              '<span class="pg-bar-track"><span class="pg-bar-fill" style="width:' +
              Math.max(6, Math.round((stats.otherCount / maxCount) * 100)) +
              '%"></span></span>';
            html += "</li>";
          }
          html += "</ul>";
        } else {
          html += '<div class="pg-empty">Aucun devoir cette semaine.</div>';
        }
        html += "</article>";
        html += '<article class="pg-card pg-card-link" data-go="notes">';
        html +=
          '<div class="pg-card-head"><h2>Notes du mois</h2><span class="pg-meta">' +
          stats.notesMonth +
          (stats.notesMonth > 1 ? " notes" : " note") +
          "</span></div>";
        if (stats.notesMonth > 0) {
          html += '<ul class="pg-legend">';
          html +=
            '<li><i class="ok"></i>Excellent (15-20)<b>' +
            stats.nExcell +
            "</b></li>";
          html +=
            '<li><i class="mid"></i>Correct (10-14)<b>' +
            stats.nCorrect +
            "</b></li>";
          html +=
            '<li><i class="low"></i>Faible (0-9)<b>' +
            stats.nFaible +
            "</b></li>";
          html += "</ul>";
        } else {
          html += '<div class="pg-empty">Aucune note ce mois-ci.</div>';
        }
        html += "</article>";
        html += "</section></div></div>";
        cont.innerHTML = html;
        var sujetsLiens = cont.querySelectorAll("[data-go]");
        for (var k = 0; k < sujetsLiens.length; k++) {
          sujetsLiens[k].addEventListener("click", function () {
            window.changerOnglet(this.getAttribute("data-go"));
          });
        }
        var bouton = cont.querySelector('[data-act="refresh"]');
        if (bouton)
          bouton.addEventListener("click", function () {
            window.rafraichirNotes();
          });
      }

      /** Memorise la position de scroll de l'onglet courant. */
      function sauvegarderScroll() {
        var cont = document.getElementById("ed-content");
        if (cont) {
          scrollPositions[onglet] = cont.scrollTop;
        }
      }
      /** Restaure la position de scroll apres un changement de vue. */
      function restaurerScroll() {
        var cont = document.getElementById("ed-content");
        if (cont && scrollPositions[onglet] !== undefined) {
          setTimeout(function () {
            cont.scrollTop = scrollPositions[onglet];
          }, 50);
        }
      }
      /** Echappe le HTML des contenus venus de l'API. */
      function ntEsc(s) {
        return String(s == null ? "" : s)
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/"/g, "&quot;");
      }
      /** Niveau de couleur (jetons du thème) associe a une moyenne. */
      function ntBand(m) {
        if (m === null || m === undefined || isNaN(m))
          return { lvl: "nt-lvl-0" };
        if (m >= 16) return { lvl: "nt-lvl-1" };
        if (m >= 12) return { lvl: "nt-lvl-2" };
        if (m >= 10) return { lvl: "nt-lvl-3" };
        return { lvl: "nt-lvl-4" };
      }
      /** Pastille hexagonale (initiale de matiere) coloree par la moyenne. */
      function ntHex(label, band, size) {
        return (
          '<span class="nt-hex ' +
          band.lvl +
          (size ? " " + size : "") +
          '"><b>' +
          label +
          "</b></span>"
        );
      }
      /** Initiales d'une matiere pour les pastilles. */
      function ntInit(name) {
        var clean = String(name).replace(/[^A-Za-z\u00c0-\u00ff0-9 \-']/g, "");
        var w = clean.split(/[ \-']+/).filter(function (x) {
          return x.length > 1;
        });
        if (w.length >= 2)
          return (w[0].charAt(0) + w[1].charAt(0)).toUpperCase();
        return (
          clean
            .replace(/[ \-']/g, "")
            .slice(0, 2)
            .toUpperCase() || "?"
        );
      }
      var NT_ICO = {
        book: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>',
        filter:
          '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 3H2l8 9.46V19l4 2v-8.54L22 3z"/></svg>',
        chev: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>',
        back: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>',
        plus: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg>',
        trash:
          '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/></svg>',
        eye: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
        eyeoff:
          '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.9 17.9A10.1 10.1 0 0 1 12 19c-6.5 0-10-7-10-7a18 18 0 0 1 4.1-5M9.9 5.2A9.7 9.7 0 0 1 12 5c6.5 0 10 7 10 7a18 18 0 0 1-2.2 3.2M2 2l20 20"/></svg>',
      };
      /* Notes : moyennes par matière, trimestre et année. */
      function notes() {
        var cont = document.getElementById("ed-content");
        if (!cont) return;
        cont.innerHTML = "";
        var triData = tris[triActuel] || { nom: "", matieres: {} };
        var nbSur = parseFloat(sur) || 20;
        var convert = nbSur !== 20;
        var cv = function (v) {
          return convert ? (v / 20) * nbSur : v;
        };
        var fmt = function (v) {
          return v === null || v === undefined || isNaN(v)
            ? "\u2014"
            : cv(v).toFixed(2);
        };
        var liste = [],
          totalNotes = 0;
        for (var mat in triData.matieres) {
          var md = triData.matieres[mat];
          totalNotes += md.nb;
          liste.push({
            nom: mat,
            nb: md.nb,
            coef: md.sommeCoef,
            notes: notesOrig.filter(function (n) {
              return n.libelleMatiere === mat && n.codePeriode === triActuel;
            }),
            avg: moyMatiereAvecSimu(mat, triActuel),
            off: desact[mat] === true,
          });
        }
        var moyTri = liste.length ? moyTriAvecSimu(triActuel) : null;
        var moyAn = liste.length ? moyAnnuelleAvecSimu() : null;
        var sorted = liste
          .filter(function (x) {
            return x.avg !== null;
          })
          .sort(function (a, b) {
            return b.avg - a.avg;
          });
        var asc = sorted
          .map(function (x) {
            return x.avg;
          })
          .reverse();
        var med = null;
        if (asc.length) {
          var hf = Math.floor(asc.length / 2);
          med = asc.length % 2 ? asc[hf] : (asc[hf - 1] + asc[hf]) / 2;
        }
        var best = sorted.length ? sorted[0] : null;
        var nHi = sorted.filter(function (x) {
          return x.avg >= 12;
        }).length;
        var nMid = sorted.filter(function (x) {
          return x.avg >= 10 && x.avg < 12;
        }).length;
        var nLow = sorted.length - nHi - nMid;
        var triLabels = {
          A001: "1er trim.",
          A002: "2e trim.",
          A003: "3e trim.",
        };
        var mode = window.__ntSort || "moy";
        var modeLabel = {
          moy: "Moyenne",
          az: "A\u2013Z",
          recent: "R\u00e9centes",
        }[mode];
        var rows = liste.slice();
        var lastTs = function (x) {
          var g = x.notes[0];
          var d = g ? g.date || g.dateSaisie : null;
          return d ? new Date(d).getTime() || 0 : 0;
        };
        if (mode === "az")
          rows.sort(function (a, b) {
            return a.nom.localeCompare(b.nom, "fr");
          });
        else if (mode === "recent")
          rows.sort(function (a, b) {
            return lastTs(b) - lastTs(a);
          });
        else
          rows.sort(function (a, b) {
            return (
              (b.avg === null ? -1 : b.avg) - (a.avg === null ? -1 : a.avg)
            );
          });

        /* --- donnees agregees pour les modules --- */
        var nf0 = fmt;
        fmt = function (v) {
          return nf0(v).replace(".", ",");
        };
        var allG = [];
        liste.forEach(function (r) {
          r.notes.forEach(function (g, gi) {
            if ((cache[r.nom] || []).indexOf(gi) !== -1) return;
            var nn = noteNum(g);
            if (!nn) return;
            allG.push({
              mat: r.nom,
              v20: nn.v20,
              date: g.date || g.dateSaisie,
            });
          });
        });
        var bins = [0, 0, 0, 0];
        allG.forEach(function (g) {
          var i = g.v20 < 10 ? 0 : g.v20 < 12 ? 1 : g.v20 < 14 ? 2 : 3;
          bins[i]++;
        });
        var BIN_DEF = [
          { c: "var(--ed-danger)", l: "Moins de 10" },
          { c: "var(--ed-warning)", l: "10 à 12" },
          { c: "var(--ed-accent)", l: "12 à 14" },
          { c: "var(--ed-success)", l: "14 et plus" },
        ];
        var recent = allG
          .slice()
          .sort(function (a, b) {
            return (
              (new Date(b.date).getTime() || 0) -
              (new Date(a.date).getTime() || 0)
            );
          })
          .slice(0, 5);
        var genPct =
          moyTri === null ? 0 : Math.max(0, Math.min(100, (moyTri / 20) * 100));
        var nOK = sorted.filter(function (x) {
          return x.avg >= 10;
        }).length;
        var nvCell = function (k, v, sub, tone) {
          return (
            '<div class="nv-cell"><span class="nv-cell-k">' +
            k +
            '</span><span class="nv-cell-v"' +
            (tone ? ' style="color:' + tone + '"' : "") +
            ">" +
            v +
            "</span>" +
            (sub ? '<span class="nv-cell-s">' + sub + "</span>" : "") +
            "</div>"
          );
        };

        var out = [];
        out.push('<div class="nv-page">');
        out.push('<header class="nv-head"><div class="nv-head-main">');
        out.push(
          '<div class="nv-eyebrow">Bulletin \u00b7 ' +
            ntEsc(triLabels[triActuel] || "Trimestre") +
            "</div>",
        );
        out.push("<h1>Notes</h1>");
        out.push(
          '<p class="nv-sub">' +
            liste.length +
            " mati\u00e8re" +
            (liste.length > 1 ? "s" : "") +
            " \u00b7 " +
            totalNotes +
            " note" +
            (totalNotes > 1 ? "s" : "") +
            " \u00b7 bar\u00e8me " +
            nbSur +
            "</p>",
        );
        out.push('</div><div class="nv-tools"><div class="nv-seg">');
        ["A001", "A002", "A003"].forEach(function (c) {
          out.push(
            '<button class="nv-seg-btn' +
              (c === triActuel ? " on" : "") +
              '" data-tri="' +
              c +
              '">' +
              triLabels[c] +
              "</button>",
          );
        });
        out.push('</div><button class="nv-ghost" id="ntSort">' + NT_ICO.filter);
        out.push("Tri \u00b7 " + modeLabel + "</button></div></header>");

        out.push('<section class="nv-hero"><div class="nv-hero-v">');
        out.push('<span class="nv-hero-k">Moyenne g\u00e9n\u00e9rale</span>');
        out.push(
          '<div class="nv-hero-num">' +
            fmt(moyTri) +
            "<span>/" +
            nbSur +
            "</span></div>",
        );
        out.push(
          '<div class="nv-meter"><div class="nv-meter-fill" style="width:' +
            genPct.toFixed(1) +
            '%"></div><i class="nv-meter-mark" style="left:50%"></i></div>',
        );
        out.push(
          '<div class="nv-meter-x"><span>0</span><span>10</span><span>' +
            nbSur +
            "</span></div>",
        );
        if (moyTri !== null) {
          var ecart10 = cv(moyTri) - cv(10);
          out.push(
            '<div class="nv-hero-note' +
              (ecart10 < 0 ? " low" : "") +
              '">' +
              (ecart10 >= 0 ? "+" : "\u2212") +
              Math.abs(ecart10).toFixed(1).replace(".", ",") +
              " pt" +
              (Math.abs(ecart10) >= 2 ? "s" : "") +
              " par rapport \u00e0 10</div>",
          );
        }
        out.push('</div><div class="nv-hero-grid">');
        out.push(nvCell("Moyenne annuelle", fmt(moyAn), "les trois trimestres"));
        out.push(
          nvCell("M\u00e9diane", med === null ? "\u2014" : fmt(med), "des moyennes"),
        );
        out.push(
          nvCell(
            "Meilleure mati\u00e8re",
            best ? fmt(best.avg) : "\u2014",
            best ? ntEsc(best.nom) : "",
          ),
        );
        out.push(
          nvCell(
            "Mati\u00e8res au-dessus de 10",
            nOK + " / " + sorted.length,
            null,
            nOK === sorted.length ? "var(--ed-success)" : null,
          ),
        );
        out.push("</div></section>");

        if (!liste.length) {
          out.push(
            '<section class="nv-mod"><div class="nv-empty">Aucune note pour ce trimestre.</div></section>',
          );
        } else {
          out.push('<div class="nv-cols"><div><section class="nv-mod">');
          out.push(
            '<div class="nv-mod-h"><h2>Mati\u00e8res</h2><span class="nv-mod-x">' +
              rows.length +
              "</span></div>",
          );
          if (moyTri !== null)
            out.push(
              '<div class="nv-genbar"><div class="nv-genbar-l"><span>Moyenne g\u00e9n\u00e9rale</span><b>' +
                fmt(moyTri) +
                '</b></div><div class="nv-genbar-t"><div style="width:' +
                genPct.toFixed(1) +
                '%"></div></div><div class="nv-genbar-x"><span>0</span><span>10</span><span>' +
                nbSur +
                "</span></div></div>",
            );
          rows.forEach(function (r) {
            var band = ntBand(r.avg);
            var bpct =
              r.avg === null ? 0 : Math.max(3, Math.min(100, (r.avg / 20) * 100));
            var diff =
              r.avg !== null && moyTri !== null ? r.avg - moyTri : null;
            var masques = cache[r.nom] || [];
            var chips = [];
            r.notes.forEach(function (grade, gi) {
              var gv = grade.valeur,
                ns = grade.noteSur || 20,
                isNS = grade.nonSignificatif === true;
              var ov = parseFloat(String(gv).replace(",", "."));
              var dv = gv,
                dm = ns;
              if (convert && !isNS && !isNaN(ov)) {
                dv = ((ov / ns) * nbSur).toFixed(2).replace(".", ",");
                dm = nbSur;
              }
              var gb = ntBand(isNaN(ov) ? null : (ov / ns) * 20);
              var coefTxt =
                grade.coef && grade.coef !== "1" && grade.coef !== 1
                  ? "<small>\u00d7" + ntEsc(grade.coef) + "</small>"
                  : "";
              chips.push(
                '<span class="nt-chip' +
                  (masques.indexOf(gi) !== -1 ? " off" : "") +
                  '"><i class="' +
                  gb.lvl +
                  '"></i>' +
                  (isNS
                    ? "(" + ntEsc(gv) + "/" + ns + ")"
                    : ntEsc(dv) + "<small>/" + dm + "</small>") +
                  coefTxt +
                  "</span>",
              );
            });
            var shown = chips.slice(0, 4).join("");
            if (chips.length > 4)
              shown +=
                '<span class="nt-chip more">+' + (chips.length - 4) + "</span>";
            if (!r.off) {
              var sg = simu[r.nom] || [],
                se = simuAct[r.nom] || [];
              sg.forEach(function (sm, si) {
                if (se[si] !== false) {
                  var sb = ntBand(
                    (parseFloat(sm.value) / parseFloat(sm.max)) * 20,
                  );
                  shown +=
                    '<span class="nt-chip sim"><i class="' +
                    sb.lvl +
                    '"></i>' +
                    ntEsc(sm.value) +
                    "<small>/" +
                    ntEsc(sm.max) +
                    " sim.</small></span>";
                }
              });
            }
            if (!shown) shown = '<span class="nv-none">Pas encore de note</span>';
            out.push(
              '<div class="nv-subj" data-subject="' + ntEsc(r.nom) + '">',
            );
            out.push(
              '<span class="nv-sbadge">' +
                ntHex(r.avg === null ? "\u2014" : fmt(r.avg), band) +
                "</span>",
            );
            out.push(
              '<div class="nv-subj-m"><div class="nv-subj-n">' +
                ntEsc(r.nom) +
                '</div><div class="nv-subj-s">' +
                r.nb +
                " note" +
                (r.nb > 1 ? "s" : "") +
                (r.off ? " \u00b7 d\u00e9sactiv\u00e9e" : "") +
                '</div><div class="nv-sbar">' +
                (bpct
                  ? '<i class="' +
                    band.lvl +
                    '" style="width:' +
                    bpct.toFixed(1) +
                    '%"></i>'
                  : "") +
                (moyTri !== null
                  ? '<i class="nv-sbar-avg" style="left:' +
                    ((moyTri / 20) * 100).toFixed(2) +
                    '%" title="Moyenne g\u00e9n\u00e9rale : ' +
                    fmt(moyTri) +
                    '"></i>'
                  : "") +
                '</div><div class="nv-chips">' +
                shown +
                "</div></div>",
            );
            if (diff !== null)
              out.push(
                '<span class="nv-d ' +
                  (diff > 0.005 ? "up" : diff < -0.005 ? "down" : "eq") +
                  '">' +
                  (diff > 0.005 ? "+" : "") +
                  cv(diff).toFixed(2) +
                  "</span>",
              );
            out.push("</div>");
          });
          out.push("</section></div><div class=\"nv-side\">");

          var nbG = allG.length;
          out.push('<section class="nv-mod"><div class="nv-mod-h"><h2>R\u00e9partition</h2><span class="nv-mod-x">' + nbG + " notes</span></div><div class=\"nv-mod-b\">");
          if (nbG) {
            out.push('<div class="nv-dist">');
            BIN_DEF.forEach(function (b, bi) {
              if (!bins[bi]) return;
              out.push(
                '<span style="width:' +
                  ((bins[bi] / nbG) * 100).toFixed(2) +
                  "%;background:" +
                  b.c +
                  '"></span>',
              );
            });
            out.push('</div><div class="nv-legend">');
            BIN_DEF.forEach(function (b, bi) {
              out.push(
                '<div><i style="background:' +
                  b.c +
                  '"></i>' +
                  b.l +
                  "<b>" +
                  bins[bi] +
                  "</b></div>",
              );
            });
            out.push("</div>");
          } else {
            out.push('<div class="nv-none">Aucune note chiffr\u00e9e.</div>');
          }
          out.push("</div></section>");

          out.push(
            '<section class="nv-mod"><div class="nv-mod-h"><h2>Derni\u00e8res notes</h2></div>',
          );
          if (!recent.length) out.push('<div class="nv-empty">Rien \u00e0 afficher.</div>');
          recent.forEach(function (g) {
            var dd = g.date ? new Date(g.date) : null;
            var dstr =
              dd && !isNaN(dd.getTime())
                ? dd.toLocaleDateString("fr-FR", {
                    day: "numeric",
                    month: "short",
                  })
                : "\u2014";
            out.push(
              '<div class="nv-rec"><span class="nv-rec-n">' +
                ntEsc(g.mat) +
                '</span><span class="nv-rec-d">' +
                dstr +
                '</span><span class="nv-rec-v">' +
                fmt(g.v20) +
                "</span></div>",
            );
          });
          out.push("</section></div></div>");
        }
        out.push("</div>");
        cont.innerHTML = out.join("");
        cont.querySelectorAll("[data-subject]").forEach(function (el) {
          el.addEventListener("click", function () {
            voirNotesMatiere(this.getAttribute("data-subject"));
          });
        });
        cont.querySelectorAll(".nv-seg-btn").forEach(function (el) {
          el.addEventListener("click", function () {
            triActuel = this.getAttribute("data-tri");
            notes();
          });
        });
        var sortBtn = document.getElementById("ntSort");
        if (sortBtn)
          sortBtn.addEventListener("click", function () {
            var order = ["moy", "az", "recent"];
            window.__ntSort =
              order[
                (order.indexOf(window.__ntSort || "moy") + 1) % order.length
              ];
            notes();
          });
      }
      function voirNotesMatiere(matiere) {
        var cont = document.getElementById("ed-content");
        if (!cont) return;
        vuePrec = "notes";
        var nbSur = parseFloat(sur) || 20;
        var convert = nbSur !== 20;
        var cv = function (v) {
          return convert ? (v / 20) * nbSur : v;
        };
        var notesMatiere = notesOrig.filter(function (n) {
          return n.libelleMatiere === matiere && n.codePeriode === triActuel;
        });
        var affichageTri =
          notesMatiere.length > 0 && tris[triActuel]
            ? tris[triActuel].nom
            : "Toutes les p\u00e9riodes";
        if (!notesMatiere.length)
          notesMatiere = notesOrig.filter(function (n) {
            return n.libelleMatiere === matiere;
          });
        var inTri = tris[triActuel] && tris[triActuel].matieres[matiere];
        var avg = inTri ? moyMatiereAvecSimu(matiere, triActuel) : null;
        var moyTri = tris[triActuel] ? moyTriAvecSimu(triActuel) : null;
        var band = ntBand(avg);
        var masques = cache[matiere] || [];
        var simGrades = simu[matiere] || [],
          enabSim = simuAct[matiere] || [];
        var coefTotal = 0;
        notesMatiere.forEach(function (g, i) {
          if (masques.indexOf(i) === -1 && noteNum(g) !== null)
            coefTotal += coefNote(g);
        });
        simGrades.forEach(function (s, i) {
          if (enabSim[i] !== false) coefTotal += parseFloat(s.coef) || 1;
        });
        var diff = avg !== null && moyTri !== null ? avg - moyTri : null;
        var q = ntEsc(matiere);

        var f2 = function (v) {
          return cv(v).toFixed(2).replace(".", ",");
        };
        var pct =
          avg === null ? 0 : Math.max(2, Math.min(100, (avg / 20) * 100));
        var gpct =
          moyTri === null ? null : Math.max(0, Math.min(100, (moyTri / 20) * 100));
        var nvCell = function (k, v, sub, tone) {
          return (
            '<div class="nv-cell"><span class="nv-cell-k">' +
            k +
            '</span><span class="nv-cell-v"' +
            (tone ? ' style="color:' + tone + '"' : "") +
            ">" +
            v +
            "</span>" +
            (sub ? '<span class="nv-cell-s">' + sub + "</span>" : "") +
            "</div>"
          );
        };
        var out = [];
        out.push('<div class="nv-page">');
        out.push(
          '<button class="nv-back" id="retour-notes">' +
            NT_ICO.back +
            "Notes</button>",
        );
        out.push(
          '<header class="nv-head"><div class="nv-head-main"><div class="nv-eyebrow">' +
            ntEsc(affichageTri) +
            "</div><h1>" +
            q +
            '</h1><p class="nv-sub">' +
            notesMatiere.length +
            " \u00e9valuation" +
            (notesMatiere.length > 1 ? "s" : "") +
            " \u00b7 coefficient total " +
            Math.round(coefTotal * 10) / 10 +
            "</p></div></header>",
        );

        out.push('<section class="nv-hero"><div class="nv-hero-v">');
        out.push('<span class="nv-hero-k">Moyenne de la mati\u00e8re</span>');
        out.push(
          '<div class="nv-hero-num">' +
            (avg === null ? "\u2014" : f2(avg)) +
            "<span>/" +
            nbSur +
            "</span></div>",
        );
        out.push(
          '<div class="nv-meter"><div class="nv-meter-fill" style="width:' +
            pct.toFixed(1) +
            '%"></div>' +
            (gpct !== null
              ? '<i class="nv-meter-mark" style="left:' +
                gpct.toFixed(1) +
                '%"></i>'
              : "") +
            "</div>",
        );
        out.push(
          '<div class="nv-meter-x"><span>0</span><span>10</span><span>' +
            nbSur +
            "</span></div>",
        );
        if (gpct !== null && moyTri !== null)
          out.push(
            '<div class="nv-hint"><i></i>Rep\u00e8re = moyenne g\u00e9n\u00e9rale ' +
              f2(moyTri) +
              "</div>",
          );
        out.push('</div><div class="nv-hero-grid">');
        out.push(
          nvCell(
            "\u00c9valuations",
            notesMatiere.length,
            "dans la moyenne",
          ),
        );
        out.push(nvCell("Coefficient total", Math.round(coefTotal * 10) / 10));
        out.push(
          nvCell(
            "Vs g\u00e9n\u00e9rale",
            diff === null
              ? "\u2014"
              : (diff > 0 ? "+" : "") + f2(diff),
            moyTri === null ? "" : "g\u00e9n\u00e9rale " + f2(moyTri),
            diff === null
              ? null
              : diff >= 0
                ? "var(--ed-success)"
                : "var(--ed-danger)",
          ),
        );
        out.push(
          nvCell("Notes simul\u00e9es", simGrades.length, "hors bulletin"),
        );
        out.push("</div></section>");

        out.push('<div class="nv-actions">');
        out.push(
          '<button class="nv-btn primary" id="ajoutSimuBtn">' +
            NT_ICO.plus +
            "Note simul\u00e9e</button>",
        );
        if (simGrades.length)
          out.push(
            '<button class="nv-btn danger" id="viderSimuBtn">' +
              NT_ICO.trash +
              "Effacer les simul\u00e9es</button>",
          );
        out.push("</div>");

        out.push(
          '<section class="nv-mod"><div class="nv-mod-h"><h2>\u00c9valuations</h2><span class="nv-mod-x">' +
            notesMatiere.length +
            "</span></div>",
        );
        if (notesMatiere.length === 0 && !simGrades.length) {
          out.push('<div class="nv-empty">Aucune note dans cette p\u00e9riode.</div>');
        } else {
          notesMatiere.forEach(function (grade, i) {
            var gv = grade.valeur,
              nn = noteNum(grade),
              isNS = nn === null,
              ns = nn ? nn.sur : parseFloat(grade.noteSur) || 20,
              ov = nn ? nn.v : NaN;
            var dateStr = grade.date || grade.dateSaisie,
              fd = dateStr
                ? new Date(dateStr).toLocaleDateString("fr-FR", {
                    day: "numeric",
                    month: "long",
                  })
                : "Date inconnue";
            var comment = decodeTexte(grade.commentaire || "");
            var dv = gv,
              dm = ns;
            if (convert && !isNS && !isNaN(ov)) {
              dv = ((ov / ns) * nbSur).toFixed(2).replace(".", ",");
              dm = nbSur;
            }
            var gb = ntBand(isNaN(ov) ? null : (ov / ns) * 20);
            var estMasque = masques.indexOf(i) !== -1;
            var prof = "";
            if (profNom && grade.professeurs && grade.professeurs.length > 0) {
              var pr = grade.professeurs[0];
              prof =
                " \u00b7 " +
                (pr.prenom ? pr.prenom.charAt(0) + ". " : "") +
                pr.nom;
            }
            out.push(
              '<div class="nv-grade' + (estMasque ? " mask" : "") + '">',
            );
            out.push(
              '<span class="nv-gbadge">' +
                ntHex(isNS ? "NS" : ntEsc(isNaN(ov) ? gv : dv), gb, "sm") +
                "</span>",
            );
            out.push(
              '<div class="nv-gm"><div class="nv-gv">' +
                (isNS
                  ? "(" + ntEsc(gv) + "/" + ns + ")"
                  : ntEsc(dv) + "<span>/" + dm + "</span>") +
                (estMasque ? '<span class="nt-tag">masqu\u00e9e</span>' : "") +
                '</div><div class="nv-gd">' +
                fd +
                ntEsc(prof) +
                "</div>",
            );
            if (comment) out.push('<div class="nv-gc">' + comment + "</div>");
            out.push(
              '</div><div class="nv-gr"><span class="nv-coef">\u00d7' +
                ntEsc(grade.coef || 1) +
                '</span><button class="nv-mini masquer-note-btn" data-subject="' +
                q +
                '" data-index="' +
                i +
                '">' +
                (estMasque
                  ? NT_ICO.eye + "D\u00e9masquer"
                  : NT_ICO.eyeoff + "Masquer") +
                "</button></div></div>",
            );
          });
          simGrades.forEach(function (sim, si2) {
            var sb = ntBand((parseFloat(sim.value) / parseFloat(sim.max)) * 20);
            var actif = enabSim[si2] !== false;
            out.push(
              '<div class="nv-grade sim' +
                (actif ? "" : " mask") +
                '" data-subject="' +
                q +
                '" data-simidx="' +
                si2 +
                '">',
            );
            out.push(
              '<span class="nv-gbadge">' +
                ntHex(ntEsc(sim.value), sb, "sm") +
                "</span>",
            );
            out.push(
              '<div class="nv-gm"><div class="nv-gv">' +
                ntEsc(sim.value) +
                "<span>/" +
                ntEsc(sim.max) +
                '</span><span class="nt-tag">simul\u00e9e</span></div><div class="nv-gd">coefficient ' +
                ntEsc(sim.coef) +
                "</div></div>",
            );
            out.push(
              '<div class="nv-gr"><label class="check" style="margin:0;"><input type="checkbox" class="sim-active-cb" data-subject="' +
                q +
                '" data-simidx="' +
                si2 +
                '" ' +
                (actif ? "checked" : "") +
                '><span class="box"><svg width="9" height="8" viewBox="0 0 10 8"><path d="M1 4l2.5 2.5L9 1" stroke="currentColor" stroke-width="1.6" fill="none"/></svg></span>Activer</label>',
            );
            out.push(
              '<button class="nv-mini sim-suppr-btn" data-subject="' +
                q +
                '" data-simidx="' +
                si2 +
                '">' +
                NT_ICO.trash +
                "Supprimer</button></div></div>",
            );
          });
        }
        out.push("</section></div>");
        cont.innerHTML = out.join("");
        document
          .getElementById("retour-notes")
          .addEventListener("click", function () {
            notes();
          });
        document
          .getElementById("ajoutSimuBtn")
          .addEventListener("click", function () {
            modalAjoutSimu(matiere);
          });
        document.querySelectorAll(".masquer-note-btn").forEach(function (btn) {
          btn.addEventListener("click", function (e) {
            e.stopPropagation();
            window.basculerMasque(
              this.getAttribute("data-subject"),
              parseInt(this.getAttribute("data-index")),
            );
          });
        });
        document.querySelectorAll(".sim-active-cb").forEach(function (cb) {
          cb.addEventListener("change", function () {
            var sn = this.getAttribute("data-subject");
            var idx = parseInt(this.getAttribute("data-simidx"));
            if (!simuAct[sn]) simuAct[sn] = [];
            simuAct[sn][idx] = this.checked;
            localStorage.setItem(
              "ed_enabledSimulated",
              JSON.stringify(simuAct),
            );
            voirNotesMatiere(sn);
          });
        });
        document.querySelectorAll(".sim-suppr-btn").forEach(function (btn) {
          btn.addEventListener("click", function (e) {
            e.stopPropagation();
            var sn = this.getAttribute("data-subject");
            var idx = parseInt(this.getAttribute("data-simidx"));
            if (confirm("Supprimer cette note simulee ?")) {
              if (!simu[sn]) return;
              simu[sn].splice(idx, 1);
              if (simuAct[sn]) simuAct[sn].splice(idx, 1);
              lsEcrire("ed_simulatedGrades", JSON.stringify(simu));
              localStorage.setItem(
                "ed_enabledSimulated",
                JSON.stringify(simuAct),
              );
              voirNotesMatiere(sn);
            }
          });
        });
        var viderBtn = document.getElementById("viderSimuBtn");
        if (viderBtn)
          viderBtn.addEventListener("click", function () {
            if (
              confirm("Effacer toutes les notes simulees pour cette matiere ?")
            ) {
              simu[matiere] = [];
              simuAct[matiere] = [];
              lsEcrire("ed_simulatedGrades", JSON.stringify(simu));
              localStorage.setItem(
                "ed_enabledSimulated",
                JSON.stringify(simuAct),
              );
              voirNotesMatiere(matiere);
            }
          });
      }
      function modalAjoutSimu(matiere) {
        var modal = document.createElement("div");
        modal.style.cssText =
          "position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(5,7,10,.55);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);z-index:10000001;display:flex;align-items:center;justify-content:center;";
        var contenu = document.createElement("div");
        contenu.style.cssText =
          "background:var(--ed-surface);border:1px solid var(--ed-line);border-radius:24px;padding:24px;max-width:380px;width:90%;box-shadow:0 30px 60px rgba(0,0,0,.5);font-family:'Inter',system-ui,sans-serif;color:var(--ed-text);";
        contenu.innerHTML = `<style>#simValeur,#simMax,#simCoef{width:100%;padding:11px 12px;border:1px solid rgba(255,255,255,.12);border-radius:12px;font:inherit;font-size:14px;background:var(--ed-surface-2);color:var(--ed-text);outline:none;box-sizing:border-box;}#simValeur:focus,#simMax:focus,#simCoef:focus{border-color:var(--ed-accent);background:var(--ed-surface-2);}.sim-lbl{display:block;margin-bottom:5px;font-size:12px;font-weight:600;color:var(--ed-muted);}</style>
<h2 style="font-size:19px;font-weight:800;color:var(--ed-text);margin:0 0 16px;">Note simul\u00e9e</h2>
<div style="margin-bottom:12px;"><label class="sim-lbl">Note obtenue</label><input type="number" id="simValeur" step="0.01" min="0"></div>
<div style="margin-bottom:12px;"><label class="sim-lbl">Note sur</label><input type="number" id="simMax" step="0.01" min="0" value="20"></div>
<div style="margin-bottom:12px;"><label class="sim-lbl">Coefficient</label><input type="number" id="simCoef" step="0.01" min="0" value="1"></div>
<div style="display:flex;gap:10px;margin-top:18px;"><div id="simSauve" class="nt-btn solid" style="flex:1;justify-content:center;">Ajouter</div><div id="simAnnule" class="nt-btn ghost" style="flex:1;justify-content:center;">Annuler</div></div>`;
        modal.appendChild(contenu);
        document.body.appendChild(modal);
        modal.onclick = function (e) {
          if (e.target === modal) modal.remove();
        };
        document
          .getElementById("simAnnule")
          .addEventListener("click", function () {
            modal.remove();
          });
        document
          .getElementById("simSauve")
          .addEventListener("click", function () {
            var val = parseFloat(document.getElementById("simValeur").value),
              max = parseFloat(document.getElementById("simMax").value),
              coef = parseFloat(document.getElementById("simCoef").value);
            if (isNaN(val) || isNaN(max) || isNaN(coef)) {
              alert("invalide");
              return;
            }
            if (val < 0 || max <= 0 || coef <= 0) {
              alert("faut pas abuser quand meme");
              return;
            }
            if (val > max) {
              alert("La note ne peut depasser le max");
              return;
            }
            if (!simu[matiere]) simu[matiere] = [];
            if (!simuAct[matiere]) simuAct[matiere] = [];
            simu[matiere].push({ value: val, max: max, coef: coef });
            simuAct[matiere].push(true);
            lsEcrire("ed_simulatedGrades", JSON.stringify(simu));
            localStorage.setItem(
              "ed_enabledSimulated",
              JSON.stringify(simuAct),
            );
            modal.remove();
            voirNotesMatiere(matiere);
          });
      }
      /* Devoirs : cahier de texte de la semaine, calendrier et détail. */
      function devoirs() {
        var cont = document.getElementById("ed-content");
        if (!cont) return;
        window.__cdt = window.__cdt || { month: null, selected: null };
        var S = window.__cdt;
        if (!S.jours) S.jours = {};
        var cdtJours = S.jours;
        if (!S.month) {
          S.month = new Date();
          S.month.setDate(1);
        }
        if (!S.selected) {
          var d0 = new Date();
          d0.setHours(0, 0, 0, 0);
          var dow = d0.getDay();
          if (dow === 5) d0.setDate(d0.getDate() + 3);
          else if (dow === 6) d0.setDate(d0.getDate() + 2);
          else d0.setDate(d0.getDate() + 1);
          S.selected = d0;
        }
        var cdtCurrentMonth = S.month;
        var cdtSelectedDate = S.selected;
        var overrides = {};
        try {
          overrides = JSON.parse(
            sessionStorage.getItem("ed_cdt_cache") || "{}",
          );
        } catch (e) {}
        (function () {
          for (var dk in cahier) {
            var arr = cahier[dk] || [];
            for (var i = 0; i < arr.length; i++) {
              var t = arr[i];
              var tid = String(t.idDevoir || t.id);
              if (overrides[tid] !== undefined) t.effectue = overrides[tid];
            }
          }
        })();
        function saveOverride(tid, fait) {
          overrides[tid] = fait;
          try {
            sessionStorage.setItem("ed_cdt_cache", JSON.stringify(overrides));
          } catch (e) {}
        }
        function pad(n) {
          return n < 10 ? "0" + n : "" + n;
        }
        function dateKey(d) {
          return (
            d.getFullYear() +
            "-" +
            pad(d.getMonth() + 1) +
            "-" +
            pad(d.getDate())
          );
        }
        function parseDateKey(k) {
          var p = k.split("-");
          return new Date(+p[0], +p[1] - 1, +p[2]);
        }
        function isSameDay(a, b) {
          return (
            a &&
            b &&
            a.getFullYear() === b.getFullYear() &&
            a.getMonth() === b.getMonth() &&
            a.getDate() === b.getDate()
          );
        }
        function moisFr(m) {
          return [
            "Janvier",
            "F\u00e9vrier",
            "Mars",
            "Avril",
            "Mai",
            "Juin",
            "Juillet",
            "Ao\u00fbt",
            "Septembre",
            "Octobre",
            "Novembre",
            "D\u00e9cembre",
          ][m];
        }
        function escH(s) {
          return String(s == null ? "" : s)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;");
        }
        function getWeekStats() {
          var now = new Date();
          var start = new Date(now);
          var day = start.getDay();
          var diff = start.getDate() - day + (day === 0 ? -6 : 1);
          start.setDate(diff);
          start.setHours(0, 0, 0, 0);
          var end = new Date(start);
          end.setDate(start.getDate() + 6);
          end.setHours(23, 59, 59, 999);
          var total = 0,
            fait = 0,
            maxParJour = 0,
            parJour = {};
          for (var i = 0; i < 7; i++) {
            var d = new Date(start);
            d.setDate(start.getDate() + i);
            parJour[dateKey(d)] = { total: 0, fait: 0 };
          }
          for (var k in cahier) {
            var d = parseDateKey(k);
            if (d >= start && d <= end) {
              var dk = dateKey(d);
              var arr = cahier[k] || [];
              for (var i = 0; i < arr.length; i++) {
                total++;
                parJour[dk].total++;
                if (arr[i].effectue === true) {
                  fait++;
                  parJour[dk].fait++;
                }
              }
            }
          }
          for (var k2 in parJour) {
            if (parJour[k2].total > maxParJour) maxParJour = parJour[k2].total;
          }
          return {
            total: total,
            fait: fait,
            reste: total - fait,
            pct: total ? Math.round((fait / total) * 100) : 0,
            maxParJour: maxParJour,
            parJour: parJour,
            start: start,
          };
        }
        function getTomorrowReste() {
          var d = new Date();
          d.setDate(d.getDate() + 1);
          var arr = cahier[dateKey(d)] || [];
          return arr.filter(function (t) {
            return t.effectue !== true;
          }).length;
        }
        function getTopMatieres() {
          var s = getWeekStats().start,
            e = new Date(s);
          e.setDate(s.getDate() + 6);
          var map = {};
          for (var k in cahier) {
            var d = parseDateKey(k);
            if (d < s || d > e) continue;
            var arr = cahier[k] || [];
            for (var i = 0; i < arr.length; i++) {
              var m = arr[i].matiere || "Autres";
              if (!map[m]) map[m] = { count: 0, fait: 0, jours: {} };
              map[m].count++;
              if (arr[i].effectue === true) map[m].fait++;
              map[m].jours[k] = 1;
            }
          }
          var arr2 = [];
          for (var nom in map) {
            arr2.push({
              nom: nom,
              count: map[nom].count,
              fait: map[nom].fait,
              jours: Object.keys(map[nom].jours).length,
            });
          }
          arr2.sort(function (a, b) {
            return b.count - a.count;
          });
          if (arr2.length > 3) {
            var rest = arr2.slice(3);
            arr2.length = 3;
            arr2.push({
              nom: "Autres",
              count: rest.reduce(function (s, x) {
                return s + x.count;
              }, 0),
              fait: rest.reduce(function (s, x) {
                return s + x.fait;
              }, 0),
              jours: rest.reduce(function (s, x) {
                return s + x.jours;
              }, 0),
            });
          }
          return arr2;
        }
        function buildWeekChart(stats) {
          var days = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];
          var now = new Date();
          now.setHours(0, 0, 0, 0);
          var todayK = dateKey(now);
          var max = Math.max(stats.maxParJour, 1);
          var h = '<div class="cv-week">';
          for (var i = 0; i < 7; i++) {
            var d = new Date(stats.start);
            d.setDate(stats.start.getDate() + i);
            var dk = dateKey(d);
            var st = stats.parJour[dk] || { total: 0, fait: 0 };
            var hpct = st.total
              ? Math.max(10, Math.round((st.total / max) * 100))
              : 0;
            var fpct = st.total ? Math.round((st.fait / st.total) * 100) : 0;
            h +=
              '<div class="cv-wd' +
              (st.total ? " has" : "") +
              (dk === todayK ? " today" : "") +
              (cdtSelectedDate && isSameDay(d, cdtSelectedDate)
                ? " sel"
                : "") +
              '" data-dk="' +
              dk +
              '"><span class="cv-wd-n">' +
              (st.total || "") +
              '</span><div class="cv-wd-track"><i style="height:' +
              hpct +
              '%"><b style="height:' +
              fpct +
              '%"></b></i></div><span class="cv-wd-d">' +
              days[i] +
              "</span></div>";
          }
          return h + "</div>";
        }
        function buildCalendar() {
          var y = cdtCurrentMonth.getFullYear(),
            m = cdtCurrentMonth.getMonth(),
            first = new Date(y, m, 1);
          var start = first.getDay();
          start = start === 0 ? 6 : start - 1;
          var days = new Date(y, m + 1, 0).getDate(),
            prev = new Date(y, m, 0).getDate(),
            today = new Date();
          today.setHours(0, 0, 0, 0);
          var h =
            '<div class="cdt-cal"><div class="cdt-cal-head"><button id="cdtPrev" style="display:flex;align-items:center;justify-content:center;"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg></button><span>' +
            moisFr(m) +
            " " +
            y +
            '</span><button id="cdtNext" style="display:flex;align-items:center;justify-content:center;"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg></button></div><div class="cdt-cal-grid">';
          ["L", "M", "Me", "J", "V", "S", "D"].forEach(function (x) {
            h += '<span class="cdt-dow">' + x + "</span>";
          });
          for (var i = start - 1; i >= 0; i--)
            h += '<span class="cdt-day dim">' + (prev - i) + "</span>";
          for (var d = 1; d <= days; d++) {
            var dt = new Date(y, m, d),
              dk = dateKey(dt),
              has = !!(cahier[dk] && cahier[dk].length),
              cls = "cdt-day";
            if (has) cls += " att";
            if (isSameDay(dt, today)) cls += " today";
            if (cdtSelectedDate && isSameDay(dt, cdtSelectedDate))
              cls += " selected";
            h +=
              '<span class="' + cls + '" data-dk="' + dk + '">' + d + "</span>";
          }
          var total = start + days,
            trail = (7 - (total % 7)) % 7;
          for (var i = 1; i <= trail; i++)
            h += '<span class="cdt-day dim">' + i + "</span>";
          return h + "</div></div>";
        }

        /* --- Chargement des jours --------------------------------------
           Un seul point d'entrée pour le cahier de texte quotidien :
           requêtes mutualisées, état par jour (chargement, erreur) et
           parallélisme limité pour ne pas saturer l'API. */
        var CDT_V = "4.98.0";
        var CDT_PARALLELE = 3;
        var cdtFile = [];
        var cdtActifs = 0;
        var cdtRequetes = {};

        function cdtUrl(dk) {
          return (
            "https://api.ecoledirecte.com/v3/Eleves/" +
            id +
            "/cahierdetexte/" +
            dk +
            ".awp?verbe=get&v=" +
            CDT_V
          );
        }

        /** Requête journalière mémorisée : le détail d'un devoir et le
           calendrier partagent la même réponse. */
        function cdtRequete(dk) {
          if (cdtRequetes[dk]) return cdtRequetes[dk];
          cdtRequetes[dk] = fetch(cdtUrl(dk), {
            method: "POST",
            headers: {
              "Content-Type": "application/x-www-form-urlencoded",
              "X-Token": tok,
            },
            body: "data=" + encodeURIComponent(JSON.stringify({})),
          })
            .then(function (r) {
              return r.json();
            })
            .catch(function () {
              return null;
            });
          return cdtRequetes[dk];
        }

        function cdtInjecter(dk, json) {
          var mats =
            json && json.data && Array.isArray(json.data.matieres)
              ? json.data.matieres
              : null;
          if (!mats) {
            /* Réponse inexploitable : on garde ce qu'on avait déjà au lieu
               d'effacer un jour correctement chargé. */
            var prec = cdtJours[dk];
            cdtJours[dk] = {
              taches: (prec && prec.taches) || cahier[dk] || [],
              attente: false,
              erreur: !(json && json.code === 200),
            };
            return;
          }
          var taches = [];
          mats.forEach(function (m) {
            var a = m.aFaire;
            if (!a) return;
            var t = {};
            for (var k in a) t[k] = a[k];
            t.matiere = m.matiere;
            t.codeMatiere = m.codeMatiere;
            t.interrogation = m.interrogation || false;
            if (m.nomProf) t.nomProf = m.nomProf;
            var tid = String(t.idDevoir || t.id);
            if (overrides[tid] !== undefined) t.effectue = overrides[tid];
            taches.push(t);
          });
          cahier[dk] = taches;
          cdtJours[dk] = { taches: taches, attente: false, erreur: false };
        }

        function cdtPomper() {
          while (cdtActifs < CDT_PARALLELE && cdtFile.length) {
            (function (dk) {
              cdtActifs++;
              var fin = function () {
                cdtActifs--;
                cdtPomper();
                planifierRafraichir();
              };
              cdtRequete(dk)
                .then(function (json) {
                  cdtInjecter(dk, json);
                })
                .then(fin);
            })(cdtFile.shift());
          }
        }

        /** Charge un jour une seule fois ; `force` relance après un échec. */
        function chargerJour(dk, force) {
          if (!dk) return;
          if (!force && cdtJours[dk]) return;
          if (!force && cahier[dk] && cahier[dk].length) {
            cdtJours[dk] = {
              taches: cahier[dk],
              attente: false,
              erreur: false,
            };
            return;
          }
          if (force) delete cdtRequetes[dk];
          cdtJours[dk] = {
            taches: (cahier[dk] || []).slice(),
            attente: true,
            erreur: false,
          };
          if (cdtFile.indexOf(dk) === -1) cdtFile.push(dk);
          cdtPomper();
        }

        var cdtRefreshTimer = null;
        function planifierRafraichir() {
          if (cdtRefreshTimer) return;
          cdtRefreshTimer = setTimeout(function () {
            cdtRefreshTimer = null;
            if (cdtActifs > 0 || cdtFile.length) return;
            rafraichir();
          }, 150);
        }
        function rafraichir() {
          var sc = document.querySelector("#ed-widget .m-container");
          var top = sc ? sc.scrollTop : 0;
          render();
          if (sc) sc.scrollTop = top;
        }
        /* Un mois n'est demandé qu'une fois : sans ce garde-fou, chaque
           rendu relançait une trentaine de requêtes. */
        var cdtMoisCharges = {};
        function assurerJours() {
          var st = getWeekStats().start;
          for (var i = 0; i < 7; i++) {
            var d = new Date(st);
            d.setDate(st.getDate() + i);
            chargerJour(dateKey(d));
          }
          if (cdtSelectedDate) chargerJour(dateKey(cdtSelectedDate));
          var y = cdtCurrentMonth.getFullYear(),
            m = cdtCurrentMonth.getMonth();
          var cle = y + "-" + pad(m + 1);
          if (cdtMoisCharges[cle]) return;
          cdtMoisCharges[cle] = true;
          var nb = new Date(y, m + 1, 0).getDate();
          for (var j = 1; j <= nb; j++) {
            var dd = new Date(y, m, j);
            if (dd.getMonth() !== m) continue;
            chargerJour(dateKey(dd));
          }
        }

        function cdtFetchDay(dk) {
          if (!dk) return Promise.resolve(null);
          return cdtRequete(dk).then(function (json) {
            if (json) cdtInjecter(dk, json);
            return json;
          });
        }

        function findTaskInCahier(tid) {
          for (var dk in cahier) {
            var arr = cahier[dk] || [];
            for (var i = 0; i < arr.length; i++) {
              if (String(arr[i].idDevoir || arr[i].id) === String(tid))
                return arr[i];
            }
          }
          return null;
        }

        /* --- Croisement emploi du temps <-> devoirs --------------------
           Les cours du jour sélectionné viennent de l'API EDT (une requête
           par jour, mise en cache) et sont rapprochés des devoirs à faire
           pour la même matière. */
        var coursJourCache = window.__cdtCours || (window.__cdtCours = {});
        var COURS_TTL = 30 * 60 * 1000;

        function coursDuJour(dk) {
          var c = coursJourCache[dk];
          if (c && c.prom) return c.prom;
          if (c && c.termine && Date.now() - c.time < COURS_TTL)
            return Promise.resolve(c.data);
          var ancien = c && Array.isArray(c.data) ? c.data : [];
          var pr = fetch(
            "https://api.ecoledirecte.com/v3/E/" +
              id +
              "/emploidutemps.awp?verbe=get&v=4.98.0",
            {
              method: "POST",
              headers: {
                "Content-Type": "application/x-www-form-urlencoded",
                "X-Token": tok,
              },
              body:
                "data=" +
                encodeURIComponent(
                  JSON.stringify({
                    dateDebut: dk,
                    dateFin: dk,
                    avecTrous: true,
                  }),
                ),
            },
          )
            .then(function (r) {
              return r.json();
            })
            .then(function (json) {
              var data =
                json && json.code === 200 && Array.isArray(json.data)
                  ? json.data
                  : [];
              coursJourCache[dk] = {
                data: data,
                time: Date.now(),
                termine: true,
              };
              return data;
            })
            .catch(function () {
              coursJourCache[dk] = {
                data: ancien,
                time: Date.now(),
                termine: true,
              };
              return ancien;
            });
          coursJourCache[dk] = {
            data: ancien,
            time: 0,
            termine: false,
            prom: pr,
          };
          return pr;
        }

        function minutesCours(str) {
          var p = String(str || "").split(" ");
          var t = (p[1] || "00:00").split(":");
          return (+t[0] || 0) * 60 + (+t[1] || 0);
        }
        function heureCourte(min) {
          var h2 = Math.floor(min / 60),
            mm = min % 60;
          return h2 + "h" + (mm < 10 ? "0" : "") + mm;
        }
        function normMat(str) {
          var t = String(str || "").toLowerCase();
          if (t.normalize) t = t.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
          return t.replace(/[^a-z0-9]+/g, " ").trim();
        }
        function memesMatieres(a, b) {
          var x = normMat(a),
            y = normMat(b);
          if (!x || !y) return false;
          return x.indexOf(y) !== -1 || y.indexOf(x) !== -1;
        }
        function devoirsParMatiere(tasks) {
          var map = {};
          (tasks || []).forEach(function (t) {
            var k = normMat(t.matiere);
            if (!k) return;
            if (!map[k]) map[k] = { nom: t.matiere, n: 0, reste: 0 };
            map[k].n++;
            if (t.effectue !== true) map[k].reste++;
          });
          return map;
        }
        function buildCoursDuJour(dk, tasks) {
          var c = coursJourCache[dk];
          if (!c || !c.termine) {
            coursDuJour(dk);
            var enCours = coursJourCache[dk];
            if (enCours && !enCours.ecoute) {
              enCours.ecoute = true;
              enCours.prom.then(function () {
                if (cdtSelectedDate && dateKey(cdtSelectedDate) === dk)
                  rafraichir();
              });
            }
            return "";
          }
          var cours = (c.data || [])
            .filter(function (x) {
              return (
                x &&
                x.start_date &&
                x.start_date.split(" ")[0] === dk &&
                x.isAnnule !== true
              );
            })
            .map(function (x) {
              return {
                s: minutesCours(x.start_date),
                e: minutesCours(x.end_date),
                titre: x.matiere || x.text || "",
                salle: x.salle || "",
              };
            })
            .sort(function (a, b) {
              return a.s - b.s;
            });
          if (!cours.length) return "";
          var map = devoirsParMatiere(tasks);
          var h =
            '<div class="cv-daycours"><div class="nv-mod-h"><h2>Cours du jour</h2><span class="nv-mod-x">croisé avec les devoirs</span></div><div class="cv-dc-list">';
          cours.forEach(function (x) {
            var dv = null,
              cle = null;
            for (var k in map) {
              if (memesMatieres(k, x.titre)) {
                dv = map[k];
                cle = k;
                break;
              }
            }
            if (cle) delete map[cle];
            h +=
              '<div class="cv-dc' +
              (dv && dv.reste ? " todo" : "") +
              '"><span class="cv-dc-h">' +
              heureCourte(x.s) +
              '</span><span class="cv-dc-n">' +
              escH(x.titre || "Cours") +
              (x.salle ? "<em>" + escH(x.salle) + "</em>" : "") +
              "</span>" +
              (dv
                ? '<span class="cv-dc-b">' +
                  dv.reste +
                  "/" +
                  dv.n +
                  " à faire</span>"
                : "") +
              "</div>";
          });
          Object.keys(map).forEach(function (k) {
            if (!map[k].reste) return;
            h +=
              '<div class="cv-dc hc"><span class="cv-dc-h">–</span><span class="cv-dc-n">' +
              escH(map[k].nom) +
              "<em>sans cours ce jour</em></span><span class=\"cv-dc-b\">" +
              map[k].reste +
              "/" +
              map[k].n +
              " à faire</span></div>";
          });
          return h + "</div></div>";
        }

        function buildSelectedList() {
          if (!cdtSelectedDate)
            return '<section class="nv-mod"><div class="nv-empty">Choisis un jour dans le calendrier.</div></section>';
          var dk = dateKey(cdtSelectedDate);
          var entry = cdtJours[dk];
          var attente = !entry || entry.attente === true;
          var erreur = !!(entry && entry.erreur);
          var tasks = cahier[dk] || [];
          var reste = tasks.filter(function (t) {
            return t.effectue !== true;
          }).length;
          var sousTitre =
            attente && !tasks.length
              ? "chargement\u2026"
              : tasks.length
                ? tasks.length +
                  " devoir" +
                  (tasks.length > 1 ? "s" : "") +
                  (reste
                    ? " \u00b7 " + reste + " \u00e0 faire"
                    : " \u00b7 tout est fait")
                : "journ\u00e9e libre";
          var h =
            '<section class="nv-mod"><div class="nv-mod-h"><div><h2>' +
            cdtSelectedDate.getDate() +
            " " +
            moisFr(cdtSelectedDate.getMonth()).toLowerCase() +
            '</h2><span class="nv-mod-x">' +
            sousTitre +
            "</span></div></div>";
          if (attente && !tasks.length)
            return (
              h +
              '<div class="nv-empty">Chargement des devoirs\u2026</div>' +
              buildCoursDuJour(dk, tasks) +
              "</section>"
            );
          if (erreur && !tasks.length)
            return (
              h +
              '<div class="nv-empty">Impossible de charger ce jour-l\u00e0. <button class="nv-btn" id="cdtRetry" data-dk="' +
              dk +
              '">R\u00e9essayer</button></div>' +
              buildCoursDuJour(dk, tasks) +
              "</section>"
            );
          if (!tasks.length)
            return (
              h +
              '<div class="nv-empty">Aucun devoir ce jour-l\u00e0.</div>' +
              buildCoursDuJour(dk, tasks) +
              "</section>"
            );
          h += '<div class="cv-list">';
          tasks.forEach(function (t) {
            var fait = t.effectue === true;
            var tid = String(t.idDevoir || t.id);
            var contenu = decodeTexte(
              typeof t.contenu === "string" ? t.contenu : "",
            );
            var type = t.interrogation ? "\u00c9valuation" : "Devoir";
            var icon = fait
              ? '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 5 5L20 7"/></svg>'
              : '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/></svg>';
            h +=
              '<div class="cv-item' +
              (fait ? " done" : "") +
              '" data-tid="' +
              escH(tid) +
              '" data-dk="' +
              escH(dk) +
              '">';
            h +=
              '<div class="cv-item-top"><span class="cv-dot"></span><div class="cv-item-m"><span class="cv-item-mat">' +
              escH(t.matiere || "Autre") +
              '</span><span class="cv-item-meta">' +
              type +
              " \u00b7 " +
              (fait ? "fait" : "\u00e0 faire") +
              (t.nomProf ? " \u00b7 " + escH(t.nomProf) : "") +
              '</span></div><button class="cv-mark" data-id="' +
              escH(tid) +
              '" data-done="' +
              fait +
              '" aria-label="' +
              (fait ? "Annuler" : "Marquer comme fait") +
              '">' +
              icon +
              "</button></div>";
            h +=
              '<div class="cdt-details-panel"><div class="cdt-details-content"><div class="cdt-details-text">' +
              (contenu ? escH(contenu) : "Aucun d\u00e9tail.") +
              "</div></div></div></div>";
          });
          return h + "</div>" + buildCoursDuJour(dk, tasks) + "</section>";
        }
        function nvCell(k, v, sub, tone) {
          return (
            '<div class="nv-cell"><span class="nv-cell-k">' +
            k +
            '</span><span class="nv-cell-v"' +
            (tone ? ' style="color:' + tone + '"' : "") +
            ">" +
            v +
            "</span>" +
            (sub ? '<span class="nv-cell-s">' + sub + "</span>" : "") +
            "</div>"
          );
        }
        function render() {
          var stats = getWeekStats();
          var tom = getTomorrowReste();
          var start = stats.start;
          var end = new Date(start);
          end.setDate(start.getDate() + 6);
          if (cont) cont.style.overflow = "hidden";
          var out = [];
          out.push('<div class="cv-page">');
          out.push(
            '<header class="nv-head"><div class="nv-head-main"><div class="nv-eyebrow">Cahier de texte</div><h1>Devoirs</h1><p class="nv-sub">' +
              tom +
              " devoir" +
              (tom > 1 ? "s" : "") +
              " restant" +
              (tom > 1 ? "s" : "") +
              " pour demain \u00b7 semaine du " +
              start.getDate() +
              " au " +
              end.getDate() +
              " " +
              moisFr(end.getMonth()).toLowerCase() +
              "</p></div></header>",
          );
          out.push('<section class="nv-hero"><div class="nv-hero-v">');
          out.push('<span class="nv-hero-k">Semaine termin\u00e9e</span>');
          out.push('<div class="nv-hero-num">' + stats.pct + "<span>%</span></div>");
          out.push(
            '<div class="nv-meter"><div class="nv-meter-fill" style="width:' +
              stats.pct +
              '%"></div></div>',
          );
          out.push(
            '<div class="nv-meter-x"><span>' +
              stats.fait +
              (stats.fait > 1 ? " faits" : " fait") +
              "</span><span>" +
              stats.reste +
              (stats.reste > 1 ? " restants" : " restant") +
              "</span></div>",
          );
          out.push('</div><div class="nv-hero-grid">');
          out.push(nvCell("Faites", stats.fait, "cette semaine"));
          out.push(nvCell("\u00c0 terminer", stats.reste, stats.total + " au total"));
          out.push(nvCell("Maximum par jour", stats.maxParJour, "devoirs"));
          out.push(
            nvCell(
              "Pour demain",
              tom,
              tom ? "encore \u00e0 faire" : "tout est fait",
              tom ? "var(--ed-warning)" : "var(--ed-success)",
            ),
          );
          out.push("</div></section>");
          out.push(
            '<section class="nv-mod"><div class="nv-mod-h"><h2>Charge de la semaine</h2><span class="nv-mod-x">devoirs par jour</span></div>' +
              buildWeekChart(stats) +
              "</section>",
          );
          out.push('<div class="cv-grid"><div><section class="nv-mod">');
          out.push(
            '<div class="nv-mod-h"><h2>Calendrier</h2><span class="nv-mod-x">' +
              cdtCurrentMonth.getFullYear() +
              "</span></div><div class=\"nv-mod-b\">" +
              buildCalendar() +
              "</div></section></div>",
          );
          out.push('<div id="cdtListe">' + buildSelectedList() + "</div></div>");
          out.push(
            '<section class="nv-mod"><div class="nv-mod-h"><h2>Mati\u00e8res de la semaine</h2><span class="nv-mod-x">les plus charg\u00e9es</span></div>' +
              buildTopMatieresHtml() +
              "</section>",
          );
          out.push("</div>");
          cont.innerHTML = out.join("");
          bind();
          assurerJours();
          if (cont)
            setTimeout(function () {
              cont.style.overflow = "";
            }, 0);
        }
        function buildTopMatieresHtml() {
          var arr = getTopMatieres();
          if (!arr.length)
            return '<div class="nv-empty">Aucun devoir cette semaine.</div>';
          var max = 1;
          arr.forEach(function (m) {
            if (m.count > max) max = m.count;
          });
          var h = '<div class="cv-mats">';
          arr.forEach(function (m) {
            var pct = Math.max(6, Math.round((m.count / max) * 100));
            h +=
              '<div class="cv-mat-row"><div class="cv-mat-l"><span class="cv-mat-n">' +
              escH(m.nom) +
              '</span><span class="cv-mat-s">' +
              m.jours +
              " jour" +
              (m.jours > 1 ? "s" : "") +
              " \u00b7 " +
              m.fait +
              "/" +
              m.count +
              ' faits</span></div><div class="cv-mat-t"><i style="width:' +
              pct +
              '%"></i></div><span class="cv-mat-v">' +
              m.count +
              "</span></div>";
          });
          return h + "</div>";
        }
        function bind() {
          var retry = document.getElementById("cdtRetry");
          if (retry)
            retry.addEventListener("click", function (e) {
              e.stopPropagation();
              chargerJour(this.getAttribute("data-dk"), true);
              render();
            });
          var prev = document.getElementById("cdtPrev"),
            next = document.getElementById("cdtNext");
          if (prev)
            prev.addEventListener("click", function (e) {
              e.stopPropagation();
              cdtCurrentMonth.setMonth(cdtCurrentMonth.getMonth() - 1);
              S.month = cdtCurrentMonth;
              render();
            });
          if (next)
            next.addEventListener("click", function (e) {
              e.stopPropagation();
              cdtCurrentMonth.setMonth(cdtCurrentMonth.getMonth() + 1);
              S.month = cdtCurrentMonth;
              render();
            });
          cont.querySelectorAll(".cdt-day[data-dk]").forEach(function (el) {
            el.addEventListener("click", function (e) {
              e.stopPropagation();
              cdtSelectedDate = parseDateKey(this.getAttribute("data-dk"));
              S.selected = cdtSelectedDate;
              render();
            });
          });
          cont.querySelectorAll(".cv-wd[data-dk]").forEach(function (el) {
            el.addEventListener("click", function () {
              cdtSelectedDate = parseDateKey(this.getAttribute("data-dk"));
              S.selected = cdtSelectedDate;
              cdtCurrentMonth = new Date(cdtSelectedDate);
              cdtCurrentMonth.setDate(1);
              S.month = cdtCurrentMonth;
              render();
            });
          });
          cont.querySelectorAll(".cv-item").forEach(function (item) {
            item.addEventListener("click", function (e) {
              if (e.target.closest(".cv-mark")) return;
              var p = item.querySelector(".cdt-details-panel");
              if (!p) return;
              var open = p.classList.contains("open");
              cont
                .querySelectorAll(".cdt-details-panel.open")
                .forEach(function (x) {
                  x.classList.remove("open");
                  var c = x.closest(".cv-item");
                  if (c) c.classList.remove("expanded");
                });
              if (open) return;
              p.classList.add("open");
              item.classList.add("expanded");

              var tid = item.getAttribute("data-tid");
              var dk = item.getAttribute("data-dk");
              var txtEl = p.querySelector(".cdt-details-text");
              if (!txtEl || !dk) return;
              var task = findTaskInCahier(tid);
              if (task && (task.contenu || task.contenuDeSeance)) {
                var h = "";
                if (task.contenu) h += decodeTexte(task.contenu);
                if (task.contenuDeSeance)
                  h += (h ? "<hr>" : "") + decodeTexte(task.contenuDeSeance);
                txtEl.innerHTML = h || "Aucun d\u00e9tail.";
                return;
              }
              txtEl.textContent = "Chargement\u2026";
              cdtFetchDay(dk).then(function () {
                var t2 = findTaskInCahier(tid);
                var h2 = "";
                if (t2 && t2.contenu) h2 += decodeTexte(t2.contenu);
                if (t2 && t2.contenuDeSeance)
                  h2 += (h2 ? "<hr>" : "") + decodeTexte(t2.contenuDeSeance);
                txtEl.innerHTML = h2 || "Aucun d\u00e9tail.";
              });
            });
          });
          cont.querySelectorAll(".cv-mark").forEach(function (btn) {
            btn.addEventListener("click", function (e) {
              e.stopPropagation();
              marquerOptimiste(
                this.getAttribute("data-id"),
                this.getAttribute("data-done") !== "true",
              );
            });
          });
        }
        function marquerOptimiste(tid, fait) {
          for (var dk in cahier) {
            var arr = cahier[dk] || [];
            for (var i = 0; i < arr.length; i++) {
              if (String(arr[i].idDevoir || arr[i].id) === String(tid)) {
                arr[i].effectue = fait;
                break;
              }
            }
          }
          saveOverride(tid, fait);
          var _sc = document.querySelector("#ed-widget .m-container");
          var _scTop = _sc ? _sc.scrollTop : 0;
          var _openIds = [];
          document
            .querySelectorAll(".cv-item.expanded")
            .forEach(function (x) {
              _openIds.push(x.getAttribute("data-tid"));
            });
          render();
          _openIds.forEach(function (t) {
            var it = document.querySelector(
              '.cv-item[data-tid="' + t + '"]',
            );
            if (it) it.click();
          });
          if (_sc) _sc.scrollTop = _scTop;
          majCountsSide();
          var bodyObj = fait
            ? { idDevoirsEffectues: [tid], idDevoirsNonEffectues: [] }
            : { idDevoirsEffectues: [], idDevoirsNonEffectues: [tid] };
          var formData = new URLSearchParams();
          formData.append("data", JSON.stringify(bodyObj));
          fetch(
            "https://api.ecoledirecte.com/v3/Eleves/" +
              id +
              "/cahierdetexte.awp?verbe=put&v=4.98.0",
            {
              method: "POST",
              headers: {
                "Content-Type": "application/x-www-form-urlencoded",
                "X-Token": tok,
              },
              body: formData.toString(),
            },
          ).catch(function (err) {
            console.error("sync erreur", err);
          });
        }
        render();
      }

      /* Carnet de correspondance = vue vie scolaire filtrée. */
      function carnet2() {
        viePage("carnet");
      }

      /* Emploi du temps + événements personnels (localStorage). */
      function edt() {
        var cont = document.getElementById("ed-content");
        if (!cont) return;
        var vue = "semaine";
        var dateChoisie = new Date();
        var moisCal = new Date(
          dateChoisie.getFullYear(),
          dateChoisie.getMonth(),
          1,
        );
        var filtre = "both";
        var events = lsJSON("ed_events", []);
        var ROW = 64,
          START = 8,
          END = 18;
        var MOIS = [
          "janvier",
          "fevrier",
          "mars",
          "avril",
          "mai",
          "juin",
          "juillet",
          "aout",
          "septembre",
          "octobre",
          "novembre",
          "decembre",
        ];
        var MOISC = [
          "janv",
          "fevr",
          "mars",
          "avr",
          "mai",
          "juin",
          "juil",
          "aout",
          "sept",
          "oct",
          "nov",
          "dec",
        ];
        var DOWS = ["LUN", "MAR", "MER", "JEU", "VEN", "SAM", "DIM"];
        var trashIc =
          '<svg width="11" height="11" viewBox="0 0 24 24"><path fill="currentColor" d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/></svg>';
        var chevIc =
          '<svg width="10" height="6" viewBox="0 0 10 6" fill="none"><path d="M1 1l4 4 4-4" stroke="currentColor"></path></svg>';

        function saveEvents() {
          lsEcrire("ed_events", JSON.stringify(events));
        }
        function pad(n) {
          return n < 10 ? "0" + n : "" + n;
        }
        function dkey(d) {
          return (
            d.getFullYear() +
            "-" +
            pad(d.getMonth() + 1) +
            "-" +
            pad(d.getDate())
          );
        }
        function pkey(k) {
          var p = k.split("-");
          return new Date(+p[0], +p[1] - 1, +p[2]);
        }
        function lundiDe(d) {
          var x = new Date(d);
          var j = x.getDay();
          x.setDate(x.getDate() - j + (j === 0 ? -6 : 1));
          x.setHours(0, 0, 0, 0);
          return x;
        }
        function minDe(str) {
          var p = str.split(" ");
          var t = p[1].split(":");
          return +t[0] * 60 + +t[1];
        }
        function fmtHeure(min) {
          return Math.floor(min / 60) + "h" + pad(min % 60);
        }
        function fmtDur(min) {
          if (min % 60 === 0) return min / 60 + "h";
          if (min < 60) return min + "min";
          return Math.floor(min / 60) + "h" + pad(min % 60);
        }
        function memeJour(a, b) {
          return (
            a.getFullYear() === b.getFullYear() &&
            a.getMonth() === b.getMonth() &&
            a.getDate() === b.getDate()
          );
        }

        var edtCache = window.__edEdtCache || (window.__edEdtCache = {});
        var EDT_CACHE_TTL = 10 * 60 * 1000;
        async function fetchEdt(debut, fin) {
          var cacheKey = dkey(debut) + "_" + dkey(fin);
          var now = Date.now();

          if (typeof window.__edEdtCache === "undefined")
            window.__edEdtCache = {};
          edtCache = window.__edEdtCache;

          if (typeof EDT_CACHE_TTL === "undefined")
            EDT_CACHE_TTL = 10 * 60 * 1000;

          if (
            edtCache[cacheKey] &&
            now - edtCache[cacheKey].time < EDT_CACHE_TTL
          ) {
            return edtCache[cacheKey].data;
          }

          try {
            var ls = lsLire("ed_edt_cache_" + cacheKey);
            if (ls) {
              var cached = JSON.parse(ls);
              if (cached && cached.data && now - cached.time < EDT_CACHE_TTL) {
                edtCache[cacheKey] = { data: cached.data, time: cached.time };
                return cached.data;
              }
            }
          } catch (e) {}

          try {
            var rep = await fetch(
              `https://api.ecoledirecte.com/v3/E/${id}/emploidutemps.awp?verbe=get&v=4.98.0`,
              {
                method: "POST",
                headers: {
                  "Content-Type": "application/x-www-form-urlencoded",
                  "X-Token": tok,
                },
                body:
                  "data=" +
                  encodeURIComponent(
                    JSON.stringify({
                      dateDebut: dkey(debut),
                      dateFin: dkey(fin),
                      avecTrous: true,
                    }),
                  ),
              },
            );
            var json = await rep.json();
            var data =
              json.code === 200 && Array.isArray(json.data) ? json.data : [];
            edtCache[cacheKey] = { data: data, time: Date.now() };
            try {
              localStorage.setItem(
                "ed_edt_cache_" + cacheKey,
                JSON.stringify(edtCache[cacheKey]),
              );
            } catch (e) {}
            return data;
          } catch (e) {
            return [];
          }
        }

        function itemsDuJour(cours, dk) {
          var out = [];
          if (filtre !== "events") {
            cours.forEach(function (c) {
              if (
                /permanence/i.test(
                  (c.salle || "") +
                    " " +
                    (c.text || "") +
                    " " +
                    (c.matiere || ""),
                )
              )
                return;
              if (c.start_date.split(" ")[0] === dk)
                out.push({
                  s: minDe(c.start_date),
                  e: minDe(c.end_date),
                  titre: c.text || c.matiere || "",
                  salle: c.salle || "",
                  ann: c.isAnnule === true,
                  type: "edt",
                });
            });
          }
          if (filtre !== "edt") {
            events.forEach(function (ev) {
              var match = false;
              if (ev.repeat === "always") {
                match = true;
              } else if (!isNaN(parseInt(ev.repeat))) {
                var daysDiff = Math.floor(
                  (new Date(dk) - new Date(ev.date)) / 86400000,
                );
                if (daysDiff >= 0 && daysDiff % parseInt(ev.repeat) === 0)
                  match = true;
              } else {
                if (ev.date === dk) match = true;
              }
              if (match)
                out.push({
                  s: ev.s,
                  e: ev.e,
                  titre: ev.title,
                  type: "event",
                  id: ev.id,
                });
            });
          }
          out.sort(function (a, b) {
            return a.s - b.s;
          });
          return out;
        }

        function titreDate() {
          if (vue === "jour")
            return (
              dateChoisie.getDate() +
              " " +
              MOIS[dateChoisie.getMonth()] +
              " " +
              dateChoisie.getFullYear()
            );
          var lun = lundiDe(dateChoisie),
            dim = new Date(lun);
          dim.setDate(lun.getDate() + 6);
          if (lun.getMonth() === dim.getMonth())
            return (
              lun.getDate() +
              " \u2013 " +
              dim.getDate() +
              " " +
              MOIS[dim.getMonth()] +
              " " +
              dim.getFullYear()
            );
          return (
            lun.getDate() +
            " " +
            MOISC[lun.getMonth()] +
            " \u2013 " +
            dim.getDate() +
            " " +
            MOIS[dim.getMonth()] +
            " " +
            dim.getFullYear()
          );
        }

        /* --- rendu : une grille unique pour le jour et la semaine --- */
        var PH = 54;
        var TT_PALETTE = [
          "#5b8def",
          "#9a6cf0",
          "#2fae9b",
          "#d99a3c",
          "#d4688a",
          "#4aa3c7",
          "#6ba85a",
          "#c47a5a",
        ];
        function esc(s) {
          return String(s == null ? "" : s)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;");
        }
        function teinte(nom) {
          var h = 0;
          for (var i = 0; i < nom.length; i++)
            h = (h * 31 + nom.charCodeAt(i)) % 9973;
          return TT_PALETTE[h % TT_PALETTE.length];
        }
        function joursAffiches() {
          var out = [],
            i,
            d;
          if (vue === "jour") return [new Date(dateChoisie)];
          var base = lundiDe(dateChoisie);
          for (i = 0; i < 7; i++) {
            d = new Date(base);
            d.setDate(base.getDate() + i);
            out.push(d);
          }
          return out;
        }
        /* Repartit en colonnes les cours qui se chevauchent. */
        function disposer(items) {
          var clusters = [],
            cur = [],
            fin = -1;
          items.forEach(function (t) {
            if (cur.length && t.s >= fin) {
              clusters.push(cur);
              cur = [];
              fin = -1;
            }
            cur.push(t);
            fin = Math.max(fin, t.e);
          });
          if (cur.length) clusters.push(cur);
          clusters.forEach(function (cl) {
            var lanes = [];
            cl.forEach(function (t) {
              var ok = false;
              for (var i = 0; i < lanes.length; i++)
                if (lanes[i] <= t.s) {
                  lanes[i] = t.e;
                  t._lane = i;
                  ok = true;
                  break;
                }
              if (!ok) {
                t._lane = lanes.length;
                lanes.push(t.e);
              }
            });
            cl.forEach(function (t) {
              t._lanes = lanes.length;
            });
          });
          return items;
        }

        function renderBoard(cours) {
          var days = joursAffiches();
          var H = (END - START + 1) * PH;
          var now = new Date();
          var nowMin = now.getHours() * 60 + now.getMinutes();
          var todayKey = dkey(now);
          var jour = vue === "jour";
          var nbCours = 0,
            minTot = 0,
            nbEv = 0;
          var h =
            '<div class="tt-grid' +
            (jour ? " tt-grid-day" : "") +
            '" style="--tt-n:' +
            days.length +
            '">';
          h += '<div class="tt-corner"></div>';
          days.forEach(function (d) {
            var auj = dkey(d) === todayKey;
            var nbDv = (cahier[dkey(d)] || []).filter(function (t) {
              return t.effectue !== true;
            }).length;
            h +=
              '<div class="tt-dayhead' +
              (auj ? " today" : "") +
              '" data-dk="' +
              dkey(d) +
              '"><span class="tt-dow">' +
              DOWS[(d.getDay() + 6) % 7] +
              '</span><b class="tt-dnum">' +
              d.getDate() +
              "</b>" +
              (nbDv
                ? '<span class="tt-dv" title="' +
                  nbDv +
                  " devoir" +
                  (nbDv > 1 ? "s" : "") +
                  ' à faire">' +
                  nbDv +
                  "</span>"
                : "") +
              (jour
                ? '<span class="tt-dmon">' +
                  MOIS[d.getMonth()] +
                  " " +
                  d.getFullYear() +
                  "</span>"
                : "") +
              "</div>";
          });
          h += '<div class="tt-gutter" style="height:' + H + 'px">';
          for (var hh = START; hh <= END; hh++)
            h +=
              '<span class="tt-h" style="top:' +
              ((hh - START) * PH + 3) +
              'px">' +
              pad(hh) +
              ":00</span>";
          h += "</div>";
          days.forEach(function (d) {
            var dk = dkey(d);
            var auj = dk === todayKey;
            var items = disposer(itemsDuJour(cours, dk));
            items.forEach(function (t) {
              if (t.type === "event") nbEv++;
              else {
                nbCours++;
                if (!t.ann) minTot += t.e - t.s;
              }
            });
            h +=
              '<div class="tt-col' +
              (auj ? " today" : "") +
              '" data-dk="' +
              dk +
              '" style="height:' +
              H +
              'px">';
            for (var h2 = START; h2 <= END; h2++)
              h +=
                '<i class="tt-line" style="top:' +
                ((h2 - START) * PH) +
                'px"></i>';
            if (auj && nowMin >= START * 60 && nowMin <= END * 60)
              h +=
                '<div class="tt-now" style="top:' +
                (((nowMin - START * 60) * PH) / 60).toFixed(1) +
                'px"><i></i></div>';
            if (!items.length && jour)
              h += '<div class="tt-free">aucun cours</div>';
            items.forEach(function (t) {
              var top = ((t.s - START * 60) * PH) / 60;
              var hgt = Math.max(24, ((t.e - t.s) * PH) / 60 - 3);
              var lane = t._lane || 0,
                lanes = t._lanes || 1;
              var w = 100 / lanes,
                left = lane * w;
              var short = hgt < 44;
              var c = t.type === "event" ? "var(--ed-warning)" : teinte(t.titre);
              h +=
                '<div class="tt-block' +
                (t.type === "event" ? " ev" : "") +
                (t.ann ? " ann" : "") +
                (short ? " short" : "") +
                '" style="--c:' +
                c +
                ";top:" +
                top.toFixed(1) +
                "px;height:" +
                hgt.toFixed(1) +
                "px;left:calc(" +
                left +
                "% + 2px);width:calc(" +
                w +
                '% - 4px)">';
              h +=
                '<span class="tt-b-t">' +
                esc(t.titre) +
                (t.ann ? " · annulé" : "") +
                "</span>";
              h +=
                '<span class="tt-b-m">' +
                fmtHeure(t.s) +
                (t.salle ? " · " + esc(t.salle) : "") +
                "</span>";
              if (t.type === "event" && !short)
                h +=
                  '<button class="tt-b-x" data-ev="' +
                  t.id +
                  '" aria-label="Supprimer">\u00d7</button>';
              h += "</div>";
            });
            h += "</div>";
          });
          h += "</div>";
          document.getElementById("ttBoard").innerHTML = h;
          var sub = document.getElementById("ttSub");
          if (sub)
            sub.textContent =
              nbCours +
              " cours" +
              (minTot ? " \u00b7 " + fmtDur(minTot) : "") +
              (nbEv
                ? " \u00b7 " + nbEv + " \u00e9v\u00e9nement" + (nbEv > 1 ? "s" : "")
                : "");
        }

        function renderCal() {
          var y = moisCal.getFullYear(),
            m = moisCal.getMonth();
          var lab = document.getElementById("ttCalLabel");
          if (lab) lab.textContent = MOIS[m] + " " + y;
          var h = '<div class="tt-cdows">';
          ["L", "M", "M", "J", "V", "S", "D"].forEach(function (d) {
            h += "<span>" + d + "</span>";
          });
          h += "</div><div class=\'tt-cgrid\'>";
          var off = new Date(y, m, 1).getDay();
          off = off === 0 ? 6 : off - 1;
          var prevDays = new Date(y, m, 0).getDate();
          for (var i = off - 1; i >= 0; i--)
            h += '<button class="tt-cday dim" disabled>' + (prevDays - i) + "</button>";
          var dim = new Date(y, m + 1, 0).getDate();
          var auj = new Date();
          for (var d = 1; d <= dim; d++) {
            var dt = new Date(y, m, d);
            h +=
              '<button class="tt-cday' +
              (memeJour(dt, dateChoisie) ? " sel" : "") +
              (memeJour(dt, auj) ? " today" : "") +
              '" data-dk="' +
              dkey(dt) +
              '">' +
              d +
              "</button>";
          }
          var tail = (7 - ((off + dim) % 7)) % 7;
          for (var n = 1; n <= tail; n++)
            h += '<button class="tt-cday dim" disabled>' + n + "</button>";
          h += "</div>";
          document.getElementById("ttCal").innerHTML = h;
        }

        function renderNow(cours) {
          var el = document.getElementById("ttNow");
          if (!el) return;
          var now = new Date();
          var nowMin = now.getHours() * 60 + now.getMinutes();
          var items = itemsDuJour(cours, dkey(now));
          var rows = items
            .filter(function (t) {
              return t.e > nowMin;
            })
            .slice(0, 3);
          if (!rows.length) {
            el.innerHTML =
              '<div class="tt-empty">' +
              (items.length
                ? "Journ\u00e9e termin\u00e9e."
                : "Rien de pr\u00e9vu aujourd'hui.") +
              "</div>";
            return;
          }
          var h = "";
          rows.forEach(function (t) {
            var live = t.s <= nowMin && t.e > nowMin;
            var pct = live ? ((nowMin - t.s) / (t.e - t.s)) * 100 : 0;
            h += '<div class="tt-up">';
            h +=
              '<div class="tt-up-top"><span class="tt-up-state' +
              (live ? " live" : "") +
              '">' +
              (live ? "En cours" : "Dans " + fmtDur(t.s - nowMin)) +
              '</span><span class="tt-up-time">' +
              fmtHeure(t.s) +
              "\u2013" +
              fmtHeure(t.e) +
              "</span></div>";
            h += '<div class="tt-up-name">' + esc(t.titre) + "</div>";
            h +=
              '<div class="tt-up-meta">' +
              (t.salle ? esc(t.salle) + " \u00b7 " : "") +
              fmtDur(t.e - t.s) +
              "</div>";
            if (live)
              h +=
                '<div class="tt-up-bar"><i style="width:' +
                pct.toFixed(1) +
                '%"></i></div>';
            h += "</div>";
          });
          el.innerHTML = h;
        }

        async function charger() {
          var ttl = document.getElementById("ttTitle");
          if (ttl) ttl.textContent = titreDate();
          document.querySelectorAll("#ttViewSeg button").forEach(function (b) {
            b.classList.toggle("on", b.getAttribute("data-view") === vue);
          });
          document.querySelectorAll("#ttFilter button").forEach(function (b) {
            b.classList.toggle("on", b.getAttribute("data-f") === filtre);
          });

          var grid = document.getElementById("ttGrid");
          if (grid && !grid.querySelector(".tt-grid"))
            grid.innerHTML =
              '<div class="tt-loading"><div class="skel-line title"></div><div class="skel-line"></div><div class="skel-line short"></div><div class="skel-block" style="height:220px;margin-top:16px"></div></div>';

          var auj = new Date();
          var lundi = lundiDe(dateChoisie);
          var cacheKey =
            vue === "jour"
              ? dkey(dateChoisie)
              : dkey(lundi) + "_" + dkey(new Date(lundi.getTime() + 6 * 86400000));
          var now = Date.now();

          var cachedData = null;
          if (edtCache[cacheKey] && now - edtCache[cacheKey].time < EDT_CACHE_TTL) {
            cachedData = edtCache[cacheKey].data;
          } else {
            try {
              var lsData = lsLire("ed_edt_cache_" + cacheKey);
              if (lsData) {
                var parsed = JSON.parse(lsData);
                if (now - parsed.time < 24 * 60 * 60 * 1000) {
                  cachedData = parsed.data;
                  edtCache[cacheKey] = { data: cachedData, time: now };
                }
              }
            } catch (e) {}
          }

          var donneesAuj = function (data) {
            if (vue === "jour")
              return memeJour(dateChoisie, auj)
                ? data
                : edtCache[dkey(auj)]
                  ? edtCache[dkey(auj)].data
                  : null;
            var lun = lundiDe(dateChoisie),
              dim = new Date(lun);
            dim.setDate(lun.getDate() + 6);
            if (auj >= lun && auj <= dim) return data;
            return edtCache[dkey(auj)] ? edtCache[dkey(auj)].data : null;
          };

          var peindre = function (data) {
            renderBoard(data);
            renderCal();
            var ca = donneesAuj(data);
            renderNow(ca || []);
          };

          if (cachedData) {
            peindre(cachedData);
            var age = now - (edtCache[cacheKey] ? edtCache[cacheKey].time : 0);
            if (age < 10000) return;
          }

          try {
            var fresh = [];
            if (vue === "jour") {
              fresh = await fetchEdt(dateChoisie, dateChoisie);
            } else {
              var lun2 = lundiDe(dateChoisie);
              fresh = await fetchEdt(
                lun2,
                new Date(lun2.getFullYear(), lun2.getMonth(), lun2.getDate() + 6),
              );
            }
            try {
              localStorage.setItem(
                "ed_edt_cache_" + cacheKey,
                JSON.stringify({ data: fresh, time: Date.now() }),
              );
            } catch (e) {}
            renderBoard(fresh);
            renderCal();
            var ca2 = donneesAuj(fresh);
            if (!ca2) {
              try {
                ca2 = await fetchEdt(auj, auj);
              } catch (e) {
                ca2 = [];
              }
            }
            renderNow(ca2 || []);
          } catch (e) {
            if (!cachedData && grid)
              grid.innerHTML =
                '<div class="tt-empty">Impossible de charger l\'emploi du temps.</div>';
          }
        }

        function modalEvent() {
          var modal = document.createElement("div");
          modal.className = "tt-sheet-wrap";
          var c = document.createElement("div");
          c.className = "tt-sheet";
          var optsH = "";
          for (var h = 7; h <= 19; h++)
            optsH += '<option value="' + h + '">' + h + "h00</option>";
          var optsR = "";
          for (var i = 1; i <= 30; i++)
            optsR +=
              '<option value="' + i + '">Toutes les ' + i + " jours</option>";
          c.innerHTML =
            '<div class="tt-sheet-h"><h2>Nouvel \u00e9v\u00e9nement</h2><button class="tt-sheet-x" id="evAnnule" aria-label="Fermer">\u00d7</button></div>' +
            '<div class="tt-form">' +
            '<label class="tt-f full"><span>Titre</span><input type="text" id="evTitre" placeholder="Entra\u00eenement, rendez-vous\u2026" autocomplete="off"></label>' +
            '<label class="tt-f full"><span>Date</span><input type="date" id="evDate" value="' +
            dkey(dateChoisie) +
            '"></label>' +
            '<label class="tt-f"><span>D\u00e9but</span><select id="evHeure">' +
            optsH +
            "</select></label>" +
            '<label class="tt-f"><span>Dur\u00e9e</span><select id="evDuree"><option value="30">30 min</option><option value="60" selected>1 h</option><option value="90">1 h 30</option><option value="120">2 h</option><option value="180">3 h</option></select></label>' +
            '<label class="tt-f full"><span>R\u00e9p\u00e9tition</span><select id="evRepeat"><option value="none">Aucune</option><option value="always">Tous les jours</option>' +
            optsR +
            "</select></label>" +
            "</div>" +
            '<div class="tt-sheet-f"><button class="tt-btn" id="evAnnule2">Annuler</button><button class="tt-btn primary" id="evSauve">Ajouter</button></div>';
          modal.appendChild(c);
          document.body.appendChild(modal);
          modal.onclick = function (e) {
            if (e.target === modal) modal.remove();
          };
          var fermer = function () {
            modal.remove();
          };
          document.getElementById("evAnnule").onclick = fermer;
          document.getElementById("evAnnule2").onclick = fermer;
          document.getElementById("evSauve").onclick = function () {
            var titre = document.getElementById("evTitre").value.trim();
            var dateV = document.getElementById("evDate").value;
            var heure = parseInt(document.getElementById("evHeure").value);
            var duree = parseInt(document.getElementById("evDuree").value);
            var repeatVal = document.getElementById("evRepeat").value;
            if (!titre || !dateV) {
              alert("Un titre et une date sont n\u00e9cessaires.");
              return;
            }
            events.push({
              id: Date.now(),
              date: dateV,
              s: heure * 60,
              e: heure * 60 + duree,
              title: titre,
              repeat: repeatVal,
            });
            saveEvents();
            modal.remove();
            charger();
          };
          setTimeout(function () {
            var f = document.getElementById("evTitre");
            if (f) f.focus();
          }, 40);
        }

        vue = window.innerWidth < 760 ? "jour" : "semaine";

        cont.innerHTML =
          '<div class="tt-page">' +
          '<header class="tt-head">' +
          '<div class="tt-head-main"><div class="tt-eyebrow">Emploi du temps</div><h1 id="ttTitle"></h1><p class="tt-sub" id="ttSub"></p></div>' +
          '<div class="tt-tools">' +
          '<div class="tt-seg" id="ttViewSeg"><button data-view="jour">Jour</button><button data-view="semaine">Semaine</button></div>' +
          '<div class="tt-nav"><button id="ttPrev" aria-label="P\u00e9riode pr\u00e9c\u00e9dente"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg></button><button id="ttToday">Aujourd\u2019hui</button><button id="ttNext" aria-label="P\u00e9riode suivante"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg></button></div>' +
          '<button class="tt-btn primary" id="ttAdd"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>\u00c9v\u00e9nement</button>' +
          "</div></header>" +
          '<div class="tt-body">' +
          '<section class="tt-board"><div class="tt-board-h"><h2>Planning</h2><span class="tt-hint">Touchez un jour pour l\u2019ouvrir</span></div><div class="tt-scroll" id="ttBoard"><div id="ttGrid"></div></div></section>' +
          '<aside class="tt-side">' +
          '<section class="tt-card"><div class="tt-card-h"><h2 id="ttCalLabel"></h2><div class="tt-cal-nav"><button id="calPrev" aria-label="Mois pr\u00e9c\u00e9dent">\u2039</button><button id="calNext" aria-label="Mois suivant">\u203a</button></div></div><div class="tt-cal" id="ttCal"></div></section>' +
          '<section class="tt-card"><div class="tt-card-h"><h2>\u00c0 venir</h2><span class="tt-live-dot">aujourd\u2019hui</span></div><div class="tt-nowlist" id="ttNow"></div></section>' +
          '<section class="tt-card"><div class="tt-card-h"><h2>Afficher</h2></div><div class="tt-seg tt-seg-list" id="ttFilter"><button data-f="both">Tout</button><button data-f="edt">Cours</button><button data-f="events">Perso</button></div></section>' +
          "</aside>" +
          "</div></div>";

        var root = cont.querySelector(".tt-page");
        var decaler = function (n) {
          dateChoisie.setDate(dateChoisie.getDate() + n);
          moisCal = new Date(
            dateChoisie.getFullYear(),
            dateChoisie.getMonth(),
            1,
          );
          charger();
        };
        document.getElementById("ttPrev").addEventListener("click", function () {
          decaler(vue === "jour" ? -1 : -7);
        });
        document.getElementById("ttNext").addEventListener("click", function () {
          decaler(vue === "jour" ? 1 : 7);
        });
        document.getElementById("ttToday").addEventListener("click", function () {
          dateChoisie = new Date();
          moisCal = new Date(
            dateChoisie.getFullYear(),
            dateChoisie.getMonth(),
            1,
          );
          charger();
        });
        document.querySelectorAll("#ttViewSeg button").forEach(function (b) {
          b.addEventListener("click", function () {
            vue = this.getAttribute("data-view");
            charger();
          });
        });
        document.querySelectorAll("#ttFilter button").forEach(function (b) {
          b.addEventListener("click", function () {
            filtre = this.getAttribute("data-f");
            charger();
          });
        });
        document.getElementById("ttAdd").addEventListener("click", modalEvent);
        root.addEventListener("click", function (e) {
          var tr = e.target.closest(".tt-b-x");
          if (tr) {
            e.stopPropagation();
            var idv = parseInt(tr.getAttribute("data-ev"));
            events = events.filter(function (x) {
              return x.id !== idv;
            });
            saveEvents();
            charger();
            return;
          }
          if (e.target.closest("#calPrev")) {
            moisCal.setMonth(moisCal.getMonth() - 1);
            renderCal();
            return;
          }
          if (e.target.closest("#calNext")) {
            moisCal.setMonth(moisCal.getMonth() + 1);
            renderCal();
            return;
          }
          var head = e.target.closest(".tt-dayhead[data-dk]");
          if (head && vue === "semaine") {
            dateChoisie = pkey(head.getAttribute("data-dk"));
            vue = "jour";
            charger();
            return;
          }
          var dj = e.target.closest(".tt-cday[data-dk]");
          if (dj) {
            dateChoisie = pkey(dj.getAttribute("data-dk"));
            moisCal = new Date(
              dateChoisie.getFullYear(),
              dateChoisie.getMonth(),
              1,
            );
            charger();
          }
        });
        charger();
      }
      /* Vie scolaire et carnet de correspondance (même vue filtrée). */
      function viePage(mode) {
        var cont = document.getElementById("ed-content");
        if (!cont) return;
        var filtre = "tout";
        var recherche = "";
        function pad(n) {
          return n < 10 ? "0" + n : "" + n;
        }
        function auteurNom(a) {
          if (!a) return "";
          var n = ((a.prenom || "") + " " + (a.nom || "")).trim();
          if (profNom && n) {
            var p = n.split(" ");
            if (p.length >= 2) n = p[0].charAt(0) + ". " + p[p.length - 1];
          }
          return n;
        }
        function estSigne(m) {
          if (!m.signature) return false;
          var s = Array.isArray(m.signature) ? m.signature : [m.signature];
          return s.some(function (x) {
            return x && (x.dateValidation || x.datevalidation);
          });
        }
        var IC = {
          correspondance:
            '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"></rect><path d="m22 7-8.99 5.73a2 2 0 0 1-2.02 0L2 7"></path></svg>',
          remarque:
            '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path><line x1="8" y1="9" x2="16" y2="9"></line><line x1="8" y1="13" x2="13" y2="13"></line></svg>',
          suivi:
            '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11l3 3L22 4"></path><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path></svg>',
          absence:
            '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line><line x1="10" y1="14" x2="14" y2="18"></line><line x1="14" y1="14" x2="10" y2="18"></line></svg>',
          retard:
            '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"></circle><polyline points="12 7 12 12 15 14"></polyline></svg>',
          cantine:
            '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"></path><path d="M7 2v20"></path><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3zm0 0v7"></path></svg>',
          punition:
            '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>',
          encouragement:
            '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>',
        };
        function fmtHD(str) {
          var d = new Date(str);
          if (isNaN(d)) return { h: "", d: "" };
          return {
            h: d.getHours() + "h" + pad(d.getMinutes()),
            d:
              pad(d.getDate()) +
              "/" +
              pad(d.getMonth() + 1) +
              "/" +
              d.getFullYear(),
          };
        }
        function badgeRecent(str) {
          var d = new Date(str);
          if (isNaN(d)) return "\u2014";
          var now = new Date();
          var today = new Date(
            now.getFullYear(),
            now.getMonth(),
            now.getDate(),
          );
          var day = new Date(d.getFullYear(), d.getMonth(), d.getDate());
          var diff = Math.round((today - day) / 86400000);
          if (diff <= 0) return d.getHours() + "h";
          if (diff === 1) return "hier";
          return "avant";
        }
        function previewTxt(s) {
          return (s || "")
            .replace(/<[^>]+>/g, " ")
            .replace(/\s+/g, " ")
            .trim();
        }
        /* Le carnet regroupe les correspondances, les remarques (travail /
           comportement) et les suivis. Ces entrées arrivent soit dans
           `correspondances` avec leur propre type, soit dans des tableaux
           séparés du même payload : on lit tout ce qui est présent. */
        function sourceCarnet() {
          if (window.__vsCarnet && typeof window.__vsCarnet === "object")
            return window.__vsCarnet;
          if (typeof carnet2 !== "undefined" && carnet2) return carnet2;
          return {};
        }
        function listeCarnet(nom) {
          var src = sourceCarnet();
          var l = src ? src[nom] : null;
          if (!Array.isArray(l) && nom === "suivis" && Array.isArray(src.suivi))
            l = src.suivi;
          return Array.isArray(l) ? l : [];
        }
        function libelleType(c) {
          var champs = [
            c.type,
            c.typeElement,
            c.typeCorrespondance,
            c.libelleType,
            c.categorie,
            c.categorieLibelle,
            c.nomType,
          ];
          for (var i = 0; i < champs.length; i++) {
            var v = champs[i];
            if (typeof v === "string" && v.trim()) return v.trim();
            if (v && typeof v === "object") {
              var s = v.libelle || v.nom || v.label || v.titre;
              if (s && String(s).trim()) return String(s).trim();
            }
          }
          return "";
        }
        function estRemarqueType(t) {
          return /remarque|observation/i.test(t || "");
        }
        function texteItem(c) {
          var b64 =
            c.contenu != null && c.contenu !== ""
              ? c.contenu
              : c.message != null && c.message !== ""
                ? c.message
                : c.texte != null && c.texte !== ""
                  ? c.texte
                  : "";
          if (typeof b64 === "string" && b64) return decodeTexte(b64);
          var brut =
            c.libelle != null && c.libelle !== ""
              ? c.libelle
              : c.motif != null && c.motif !== ""
                ? c.motif
                : c.commentaire != null
                  ? c.commentaire
                  : "";
          return typeof brut === "string" ? brut : "";
        }
        function auteurItem(c) {
          if (c.auteur && typeof c.auteur === "object")
            return auteurNom(c.auteur);
          var noms = [c.auteur, c.par, c.prof, c.enseignant, c.nomAuteur];
          for (var i = 0; i < noms.length; i++)
            if (typeof noms[i] === "string" && noms[i].trim())
              return noms[i].trim();
          return "";
        }
        function dateItem(c) {
          return (
            c.dateCreation ||
            c.date ||
            c.dateEnvoi ||
            c.dateSuivi ||
            c.dateSituation ||
            ""
          );
        }
        function tousEvents() {
          var evts = [];

          // --- Correspondances et remarques du carnet ---
          listeCarnet("correspondances").forEach(function (c) {
            var signe = false;
            if (c.signature) {
              var s = Array.isArray(c.signature) ? c.signature : [c.signature];
              signe = s.some(function (x) {
                return x && (x.dateValidation || x.datevalidation);
              });
            }
            var tl = libelleType(c);
            var rem = estRemarqueType(tl);
            evts.push({
              type: rem ? "remarque" : "correspondance",
              titre: (tl || "CORRESPONDANCE").toUpperCase(),
              libelle: tl,
              auteur: auteurItem(c),
              contenu: texteItem(c),
              date: dateItem(c),
              signe: signe,
              aSigner: c.isSignatureDemandee === true,
              carnet: true,
            });
          });
          listeCarnet("remarques").forEach(function (c) {
            var tl = libelleType(c);
            evts.push({
              type: "remarque",
              titre: (tl || "REMARQUE").toUpperCase(),
              libelle: tl || "Remarque",
              auteur: auteurItem(c),
              contenu: texteItem(c),
              date: dateItem(c),
              carnet: true,
            });
          });
          listeCarnet("suivis").forEach(function (c) {
            var tl = libelleType(c);
            var rem = estRemarqueType(tl);
            evts.push({
              type: rem ? "remarque" : "suivi",
              titre: (tl || "SUIVI").toUpperCase(),
              libelle: tl,
              auteur: auteurItem(c),
              contenu: texteItem(c),
              date: dateItem(c),
              carnet: true,
            });
          });

          // --- Absences / retards / cantine ---
          var ar =
            typeof vie !== "undefined" && vie && vie.absencesRetards
              ? vie.absencesRetards
              : [];
          ar.forEach(function (a) {
            var te = (a.typeElement || "").toLowerCase();
            var type = "absence";
            if (te.indexOf("retard") !== -1) type = "retard";
            else if (te.indexOf("repas") !== -1) type = "cantine";
            evts.push({
              type: type,
              titre:
                type === "retard"
                  ? "RETARD"
                  : type === "cantine"
                    ? "ABSENCE CANTINE"
                    : "ABSENCE",
              auteur: "",
              contenu: decodeTexte(a.libelle || a.motif || ""),
              date: a.date || a.displayDate || a.dateDebut || "",
              justifie: a.justifie,
            });
          });

          // --- Sanctions / encouragements ---
          var se =
            typeof vie !== "undefined" && vie && vie.sanctionsEncouragements
              ? vie.sanctionsEncouragements
              : [];
          se.forEach(function (s) {
            var te = (s.typeElement || "").toLowerCase();
            var tl = libelleType(s) || s.typeElement || "";
            var type = estRemarqueType(te)
              ? "remarque"
              : te.indexOf("encourag") !== -1
                ? "encouragement"
                : "punition";
            evts.push({
              type: type,
              titre:
                type === "remarque"
                  ? (tl || "REMARQUE").toUpperCase()
                  : type === "encouragement"
                    ? "ENCOURAGEMENT"
                    : "PUNITION",
              libelle: type === "remarque" ? tl : "",
              auteur: s.par || "",
              contenu: decodeTexte(s.libelle || s.motif || ""),
              date: s.date || s.dateSituation || "",
            });
          });

          evts.sort(function (a, b) {
            return new Date(b.date || 0) - new Date(a.date || 0);
          });
          return evts;
        }
        function filtrer(evts) {
          var q = recherche.toLowerCase();
          return evts.filter(function (ev) {
            var okF = true;
            if (mode === "vie")
              okF = filtre === "tout" ? ev.carnet !== true : ev.type === filtre;
            else
              okF =
                filtre === "tout"
                  ? ev.carnet === true
                  : filtre === "nonSignes"
                    ? ev.type === "correspondance" && ev.aSigner && !ev.signe
                    : filtre === "signes"
                      ? ev.type === "correspondance" && ev.signe
                      : true;
            var okQ =
              !q ||
              (ev.auteur || "").toLowerCase().indexOf(q) !== -1 ||
              (ev.contenu || "").toLowerCase().indexOf(q) !== -1 ||
              (ev.titre || "").toLowerCase().indexOf(q) !== -1;
            return okF && okQ;
          });
        }
        var SL_MOIS = [
          "janvier",
          "f\u00e9vrier",
          "mars",
          "avril",
          "mai",
          "juin",
          "juillet",
          "ao\u00fbt",
          "septembre",
          "octobre",
          "novembre",
          "d\u00e9cembre",
        ];
        var SL_MOISC = [
          "janv.",
          "f\u00e9vr.",
          "mars",
          "avr.",
          "mai",
          "juin",
          "juil.",
          "ao\u00fbt",
          "sept.",
          "oct.",
          "nov.",
          "d\u00e9c.",
        ];
        var SL_TYPE = {
          correspondance: "Correspondance",
          remarque: "Remarque",
          suivi: "Suivi",
          absence: "Absence",
          retard: "Retard",
          cantine: "Cantine",
          punition: "Sanction",
          encouragement: "Encouragement",
        };
        function renderList(evts) {
          var wrap = document.getElementById("vsList");
          if (!wrap) return;
          var items = filtrer(evts);
          if (!items.length) {
            wrap.innerHTML =
              '<div class="sl-empty"><b>Rien \u00e0 afficher</b><span>Aucun \u00e9v\u00e9nement ne correspond \u00e0 ce filtre.</span></div>';
            return;
          }
          var h = "",
            moisCourant = "";
          items.forEach(function (ev) {
            var d = new Date(ev.date);
            var ok = !isNaN(d.getTime());
            var mois = ok
              ? SL_MOIS[d.getMonth()] + " " + d.getFullYear()
              : "Date inconnue";
            if (mois !== moisCourant) {
              moisCourant = mois;
              h += '<div class="sl-month"><span>' + mois + "</span></div>";
            }
            var fd = fmtHD(ev.date);
            var prev = previewTxt(ev.contenu);
            var pill = "";
            if (ev.type === "correspondance") {
              if (ev.signe) pill = '<span class="sl-pill ok">Sign\u00e9</span>';
              else if (ev.aSigner)
                pill = '<span class="sl-pill warn">\u00c0 signer</span>';
            } else if (ev.justifie === true)
              pill = '<span class="sl-pill ok">Justifi\u00e9</span>';
            else if (ev.justifie === false)
              pill = '<span class="sl-pill">Non justifi\u00e9</span>';
            h +=
              '<div class="sl-row" data-type="' +
              ev.type +
              '"><div class="sl-date"><b>' +
              (ok ? pad(d.getDate()) : "\u2014") +
              "</b><span>" +
              (ok ? SL_MOISC[d.getMonth()] : "") +
              '</span></div><div class="sl-ic ' +
              ev.type +
              '">' +
              (IC[ev.type] || IC.correspondance) +
              '</div><div class="sl-rmain"><div class="sl-r1"><span class="sl-type">' +
              (ev.libelle || SL_TYPE[ev.type] || ev.titre) +
              "</span>" +
              pill +
              '</div><div class="sl-text">' +
              (ev.auteur ? "<b>" + ev.auteur + "</b> \u00b7 " : "") +
              (prev || "\u2014") +
              '</div><div class="sl-full">' +
              ev.contenu +
              "</div></div><div class=\"sl-time\">" +
              fd.h +
              "<span>" +
              fd.d +
              "</span></div></div>";
          });
          wrap.innerHTML = h;
        }
        function renderRight(evts) {
          var now = new Date();
          var c = { absence: 0, retard: 0, cantine: 0, correspondance: 0 };
          evts.forEach(function (ev) {
            var d = new Date(ev.date);
            var cle =
              ev.type === "remarque" || ev.type === "suivi"
                ? "correspondance"
                : ev.type;
            if (
              !isNaN(d.getTime()) &&
              d.getMonth() === now.getMonth() &&
              d.getFullYear() === now.getFullYear() &&
              c[cle] !== undefined
            )
              c[cle]++;
          });
          var aSigner = evts.filter(function (ev) {
            return ev.type === "correspondance" && ev.aSigner && !ev.signe;
          }).length;
          var nbCorr = evts.filter(function (ev) {
            return ev.carnet === true;
          }).length;
          var sub = document.getElementById("slSub");
          if (sub)
            sub.textContent =
              mode === "vie"
                ? c.absence +
                  " absence" +
                  (c.absence > 1 ? "s" : "") +
                  " \u00b7 " +
                  c.retard +
                  " retard" +
                  (c.retard > 1 ? "s" : "") +
                  " ce mois-ci"
                : nbCorr +
                  " correspondance" +
                  (nbCorr > 1 ? "s" : "") +
                  (aSigner
                    ? " \u00b7 " + aSigner + " en attente de signature"
                    : "");
          var el = document.getElementById("vsStats");
          if (el)
            el.innerHTML =
              '<div class="sl-stat"><span>Absences</span><b>' +
              c.absence +
              '</b></div><div class="sl-stat"><span>Retards</span><b>' +
              c.retard +
              '</b></div><div class="sl-stat"><span>Cantine</span><b>' +
              c.cantine +
              '</b></div><div class="sl-stat"><span>Correspondances</span><b>' +
              c.correspondance +
              "</b></div>";
          var warn = document.getElementById("slWarn");
          if (warn)
            warn.innerHTML = aSigner
              ? '<div class="sl-warn">' +
                aSigner +
                " document" +
                (aSigner > 1 ? "s" : "") +
                " \u00e0 signer</div>"
              : "";
          var rec = document.getElementById("vsRecents");
          if (rec) {
            var top = evts.slice(0, 4);
            if (!top.length)
              rec.innerHTML =
                '<div class="sl-empty sm"><span>Aucun \u00e9v\u00e9nement r\u00e9cent.</span></div>';
            else
              rec.innerHTML = top
                .map(function (ev) {
                  return (
                    '<div class="sl-recent"><i class="sl-dot ' +
                    ev.type +
                    '"></i><span class="sl-rname">' +
                    (ev.auteur || SL_TYPE[ev.type] || ev.titre) +
                    '</span><span class="sl-rdate">' +
                    badgeRecent(ev.date) +
                    "</span></div>"
                  );
                })
                .join("");
          }
        }
        var opts =
          mode === "vie"
            ? [
                ["tout", "Tout"],
                ["absence", "Absences"],
                ["retard", "Retards"],
                ["cantine", "Cantine"],
              ]
            : [
                ["tout", "Tout"],
                ["nonSignes", "\u00c0 signer"],
                ["signes", "Sign\u00e9s"],
              ];
        var titre = mode === "vie" ? "Vie scolaire" : "Carnet de correspondance";
        var sousTitre = mode === "vie" ? "Suivi de scolarit\u00e9" : "Lien famille";
        var icSearch =
          '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>';
        cont.innerHTML =
          '<div class="sl-page"><header class="sl-head"><div class="sl-headmain"><div class="sl-eyebrow">' +
          sousTitre +
          "</div><h1>" +
          titre +
          '</h1><p class="sl-sub" id="slSub"></p></div><label class="sl-search">' +
          icSearch +
          '<input id="vsSearch" placeholder="Rechercher"></label></header>' +
          '<div class="sl-seg" id="slFilter">' +
          opts
            .map(function (o) {
              return (
                '<button class="sl-f' +
                (o[0] === "tout" ? " on" : "") +
                '" data-f="' +
                o[0] +
                '">' +
                o[1] +
                "</button>"
              );
            })
            .join("") +
          "</div>" +
          '<div class="sl-body"><section class="sl-main"><div id="vsList">' +
          getSkeleton("list") +
          '</div></section><aside class="sl-side">' +
          '<section class="sl-card"><div class="sl-card-h"><h2>' +
          (mode === "vie" ? "Ce mois-ci" : "En bref") +
          '</h2></div><div class="sl-stats" id="vsStats"></div><div id="slWarn"></div></section>' +
          '<section class="sl-card"><div class="sl-card-h"><h2>Derniers \u00e9v\u00e9nements</h2></div><div id="vsRecents"></div></section>' +
          "</aside></div></div>";
        var _vsList = document.getElementById("vsList");
        if (_vsList) _vsList.innerHTML = sklVsList();
        var _vsStats = document.getElementById("vsStats");
        if (_vsStats) _vsStats.innerHTML = sklVsStats();
        var _vsRecents = document.getElementById("vsRecents");
        if (_vsRecents) _vsRecents.innerHTML = sklVsRecents();
        var root = cont.querySelector(".sl-page");
        function poserCarnet(data) {
          if (!data) return false;
          window.__vsCarnet = {
            correspondances: Array.isArray(data.correspondances)
              ? data.correspondances
              : [],
            remarques: Array.isArray(data.remarques) ? data.remarques : [],
            suivis: Array.isArray(data.suivis) ? data.suivis : [],
          };
          window.__vsCorresp = window.__vsCarnet.correspondances;
          return true;
        }
        async function charger() {
          // Données déjà récupérées au démarrage : on les affiche tout de suite.
          if (!window.__vsCarnet && typeof carnet2 !== "undefined" && carnet2)
            poserCarnet(carnet2);
          // Puis on rafraîchit, pour récupérer les remarques ajoutées depuis.
          try {
            var rep = await fetch(
              `https://api.ecoledirecte.com/v3/eleves/${id}/eleveCarnetCorrespondance.awp?verbe=get&v=4.98.0`,
              {
                method: "POST",
                headers: {
                  "Content-Type": "application/x-www-form-urlencoded",
                  "X-Token": tok,
                },
                body: "data=" + encodeURIComponent(JSON.stringify({})),
              },
            );
            var json = await rep.json();
            if (!json || json.code !== 200 || !poserCarnet(json.data)) {
              /* On garde les données précédentes plutôt que de vider la liste. */
            }
          } catch (e) {
            /* Idem : on ne remplace pas le carnet par une liste vide. */
          }
          if (!window.__vsCarnet)
            window.__vsCarnet = {
              correspondances: [],
              remarques: [],
              suivis: [],
            };
          var evts = tousEvents();
          renderList(evts);
          renderRight(evts);
        }
        document
          .getElementById("vsSearch")
          .addEventListener("input", function () {
            recherche = this.value;
            renderList(tousEvents());
          });
        document.querySelectorAll("#slFilter .sl-f").forEach(function (b) {
          b.addEventListener("click", function () {
            filtre = this.getAttribute("data-f");
            document
              .querySelectorAll("#slFilter .sl-f")
              .forEach(function (x) {
                x.classList.toggle(
                  "on",
                  x.getAttribute("data-f") === filtre,
                );
              });
            renderList(tousEvents());
          });
        });
        root.addEventListener("click", function (e) {
          var ev = e.target.closest(".sl-row");
          if (ev) ev.classList.toggle("open");
        });
        charger();
      }
      function vieScolaire() {
        viePage("vie");
      }
      /* Messagerie : dossiers, tags locaux, lecteur et pièces jointes. */
      function messagerie() {
        var cont = document.getElementById("ed-content");
        if (!cont) return;
        var muiShell = document.querySelector("#ed-widget .m-container");
        if (muiShell) muiShell.classList.add("mui-mode");
        cont.innerHTML =
          '<div class="light-wrap"><div class="ms-app">' +
          '<aside class="ms-side" id="muiSide"></aside>' +
          '<section class="ms-list" id="muiList">' +
          getSkeleton("list") +
          "</section>" +
          '<main class="ms-reader" id="muiReader"><div class="skel-wrap"><div class="skel-block" style="height:200px"></div></div></main>' +
          "</div></div>";
        var recus = [],
          envoyes = [],
          brouillons = [],
          archives = [];
        var dossierActuel = "recus",
          tagActif = null,
          recherche = "",
          msgActuel = null;
        var tags = lsJSON("ed_tags", []);
        var msgTags = lsJSON("ed_msgTags", {});
        var starred = lsJSON("ed_starredMsgs", []);
        var TAG_COLORS = [
          "#35c24e",
          "#2f6bff",
          "#a855f7",
          "#f59e0b",
          "#f43f5e",
          "#14b8a6",
        ];
        function saveTags() {
          lsEcrire("ed_tags", JSON.stringify(tags));
        }
        function saveMsgTags() {
          lsEcrire("ed_msgTags", JSON.stringify(msgTags));
        }
        function saveStarred() {
          lsEcrire("ed_starredMsgs", JSON.stringify(starred));
        }
        function fixEsc(s) {
          if (
            /&lt;\/?[a-z][^&]{0,200}?&gt;/i.test(s) &&
            !/<[a-z][^>]*>/i.test(s)
          ) {
            var t = document.createElement("textarea");
            t.innerHTML = s;
            return t.value;
          }
          return s;
        }
        function decodeBase64(str) {
          if (!str) return "";
          try {
            var b = atob(str),
              bytes = [];
            for (var i = 0; i < b.length; i++)
              bytes.push(b.charCodeAt(i) & 0xff);
            return fixEsc(
              new TextDecoder("utf-8").decode(new Uint8Array(bytes)),
            );
          } catch (e) {
            return str;
          }
        }
        function getExpediteur(msg) {
          if (envoyes.indexOf(msg) !== -1 && msg.to && msg.to[0])
            return (msg.to[0].prenom || "") + " " + (msg.to[0].nom || "");
          if (msg.from)
            return (msg.from.prenom || "") + " " + (msg.from.nom || "");
          return "";
        }
        function expediteurEstMasque(nom) {
          return expCache.indexOf(nom.trim()) !== -1;
        }
        function basculerMasqueExpediteur(nom) {
          nom = nom.trim();
          var idx = expCache.indexOf(nom);
          if (idx === -1) expCache.push(nom);
          else expCache.splice(idx, 1);
          lsEcrire("ed_maskedSenders", JSON.stringify(expCache));
        }
        function tousMsgs() {
          return [].concat(recus, envoyes, brouillons, archives);
        }
        function masquesCount() {
          return tousMsgs().filter(function (m) {
            return expediteurEstMasque(getExpediteur(m));
          }).length;
        }
        function tagCount(tid) {
          return tousMsgs().filter(function (m) {
            return (msgTags[m.id] || []).indexOf(tid) !== -1;
          }).length;
        }
        function dateCourte(d) {
          if (!d) return "";
          var dt = new Date(d);
          var mois = [
            "Jan",
            "Feb",
            "Mar",
            "Apr",
            "May",
            "Jun",
            "Jul",
            "Aug",
            "Sep",
            "Oct",
            "Nov",
            "Dec",
          ];
          return mois[dt.getMonth()] + " " + dt.getDate();
        }
        function avatarColor(nom) {
          var hsh = 0;
          for (var i = 0; i < nom.length; i++)
            hsh = (hsh * 31 + nom.charCodeAt(i)) % 360;
          return "hsl(" + hsh + ",45%,45%)";
        }
        function initials(nom) {
          var p = nom.trim().split(/\s+/);
          var s = (p[0] || "?").charAt(0) + ((p[1] || "").charAt(0) || "");
          return s.toUpperCase();
        }
        function modeDe(m) {
          if (envoyes.indexOf(m) !== -1) return "expediteur";
          if (brouillons.indexOf(m) !== -1) return "brouillon";
          return "destinataire";
        }
        function getMsgs() {
          var msgs;
          if (tagActif !== null) {
            msgs = tousMsgs().filter(function (m) {
              return (msgTags[m.id] || []).indexOf(tagActif) !== -1;
            });
          } else if (dossierActuel === "recus") msgs = recus.slice();
          else if (dossierActuel === "envoyes") msgs = envoyes.slice();
          else if (dossierActuel === "brouillons") msgs = brouillons.slice();
          else if (dossierActuel === "archives") msgs = archives.slice();
          else if (dossierActuel === "masques")
            msgs = tousMsgs().filter(function (m) {
              return expediteurEstMasque(getExpediteur(m));
            });
          else msgs = [];
          if (dossierActuel !== "masques")
            msgs = msgs.filter(function (m) {
              return !expediteurEstMasque(getExpediteur(m));
            });
          if (recherche) {
            var q = recherche.toLowerCase();
            msgs = msgs.filter(function (m) {
              return (
                getExpediteur(m).toLowerCase().indexOf(q) !== -1 ||
                (m.subject || "").toLowerCase().indexOf(q) !== -1
              );
            });
          }
          return msgs.sort(function (a, b) {
            return new Date(b.date || 0) - new Date(a.date || 0);
          });
        }
        function renderSide() {
          var el = document.getElementById("muiSide");
          if (!el) return;
          var folders = [
            ["recus", "inbox", "R\u00e9ception", recus.length],
            ["envoyes", "send", "Envoy\u00e9s", envoyes.length],
            ["brouillons", "file", "Brouillons", brouillons.length],
            ["masques", "eyeoff", "Masqu\u00e9s", masquesCount()],
            ["spam", "spam", "Spam", 0],
            ["archives", "trash", "Archives", archives.length],
          ];
          var h =
            '<div class="ms-sideh"><span class="ms-brand">Messages</span></div><nav class="ms-nav">';
          folders.forEach(function (f) {
            h +=
              '<button class="ms-folder' +
              (tagActif === null && dossierActuel === f[0] ? " active" : "") +
              '" data-folder="' +
              f[0] +
              '">' +
              ic(f[1]) +
              "<span>" +
              f[2] +
              "</span>" +
              (f[3] ? "<b>" + f[3] + "</b>" : "") +
              "</button>";
          });
          h += "</nav>";
          h +=
            '<div class="ms-sideh"><span class="ms-brand">Tags</span><button class="ms-mini" id="muiNewTag" aria-label="Nouveau tag">' +
            ic("plus", "sm") +
            "</button></div><div class=\"ms-tags\">";
          tags.forEach(function (tg) {
            h +=
              '<button class="ms-folder' +
              (tagActif === tg.id ? " active" : "") +
              '" data-tag="' +
              tg.id +
              '"><i class="ms-dot" style="background:' +
              tg.color +
              '"></i><span>' +
              tg.name +
              "</span><b>" +
              tagCount(tg.id) +
              '</b><span class="ms-deltag" data-deltag-side="' +
              tg.id +
              '">' +
              ic("trash", "sm") +
              "</span></button>";
          });
          if (!tags.length)
            h += '<p class="ms-note">Aucun tag pour le moment.</p>';
          h += "</div>";
          el.innerHTML = h;
          el.querySelectorAll("[data-folder]").forEach(function (b) {
            b.addEventListener("click", function () {
              dossierActuel = this.getAttribute("data-folder");
              tagActif = null;
              msgActuel = null;
              renderSide();
              renderList();
              renderReader();
            });
          });
          el.querySelectorAll("[data-tag]").forEach(function (b) {
            b.addEventListener("click", function () {
              var tid = parseInt(this.getAttribute("data-tag"));
              tagActif = tagActif === tid ? null : tid;
              msgActuel = null;
              renderSide();
              renderList();
              renderReader();
            });
          });
          var nt = document.getElementById("muiNewTag");
          if (nt)
            nt.addEventListener("click", function () {
              modalNouveauTag();
            });
          el.querySelectorAll(".ms-deltag").forEach(function (b) {
            b.addEventListener("click", function (e) {
              e.stopPropagation();
              e.preventDefault();
              var tid = parseInt(this.getAttribute("data-deltag-side"));
              if (confirm("Supprimer ce tag definitivement ?")) {
                tags = tags.filter(function (t) {
                  return t.id !== tid;
                });
                for (var mid in msgTags) {
                  msgTags[mid] = msgTags[mid].filter(function (x) {
                    return x !== tid;
                  });
                }
                saveTags();
                saveMsgTags();
                renderSide();
                refreshItems();
                renderReader();
              }
            });
          });
        }
        function itemHtml(m) {
          var exp = getExpediteur(m);
          var masque = expediteurEstMasque(exp);
          var sel = msgActuel && String(msgActuel.id) === String(m.id);
          var nom = masque ? "Exp\u00e9diteur masqu\u00e9" : exp || "(Sans nom)";
          var h =
            '<div class="ms-row' +
            (sel ? " selected" : "") +
            '" data-id="' +
            m.id +
            '"><span class="ms-av" style="background:' +
            (masque ? "var(--ed-surface-3)" : avatarColor(exp)) +
            '">' +
            (masque ? "?" : initials(exp)) +
            '</span><span class="ms-rowmain">';
          h +=
            '<span class="ms-r1"><b>' +
            nom +
            "</b><time>" +
            dateCourte(m.date) +
            "</time></span>";
          h +=
            '<span class="ms-subj">' + (m.subject || "(Sans objet)") + "</span>";
          var preview = m.content
            ? decodeBase64(m.content)
                .replace(/<[^>]+>/g, " ")
                .replace(/\s+/g, " ")
                .trim()
                .slice(0, 140)
            : "";
          if (preview) h += '<span class="ms-prev">' + preview + "</span>";
          var tgs = msgTags[m.id] || [];
          h += '<span class="ms-rowfoot">';
          for (var g = 0; g < tgs.length; g++) {
            var tg = tags.filter(function (t) {
              return t.id === tgs[g];
            })[0];
            if (tg)
              h +=
                '<span class="ms-tagchip"><i style="background:' +
                tg.color +
                '"></i>' +
                tg.name +
                "</span>";
          }
          if (Array.isArray(m.files) && m.files.length)
            h +=
              '<span class="ms-tagchip ghost">' +
              ic("file", "sm") +
              (m.files.length > 1 ? m.files.length : m.files[0].libelle) +
              "</span>";
          h +=
            '<button class="ms-tagbtn" data-tagmsg="' +
            m.id +
            '" title="Ajouter un tag">' +
            ic("plus", "sm") +
            "</button></span></span></div>";
          return h;
        }
        function bindItems(wrap) {
          wrap.querySelectorAll(".ms-row").forEach(function (d) {
            d.addEventListener("click", function (e) {
              if (e.target.closest(".ms-tagbtn")) return;
              ouvrirMessage(this.getAttribute("data-id"));
            });
          });
          wrap.querySelectorAll(".ms-tagbtn").forEach(function (b) {
            b.addEventListener("click", function (e) {
              e.stopPropagation();
              modalTagsMessage(this.getAttribute("data-tagmsg"));
            });
          });
        }
        function refreshItems() {
          var wrap = document.getElementById("muiMailList");
          if (!wrap) return;
          var msgs = getMsgs();
          var cnt = document.getElementById("muiCountLabel");
          if (cnt)
            cnt.textContent =
              msgs.length + " message" + (msgs.length > 1 ? "s" : "");
          if (!msgs.length) {
            wrap.innerHTML =
              '<div class="ms-empty"><b>Aucun message</b><span>Cette bo\u00eete est vide.</span></div>';
            return;
          }
          var h = "";
          for (var i = 0; i < msgs.length; i++) {
            try {
              h += itemHtml(msgs[i]);
            } catch (err) {
              console.warn(
                "messagerie: ligne illisible",
                msgs[i] && msgs[i].id,
                err,
              );
              h +=
                '<div class="ms-row" data-id="' +
                (msgs[i] && msgs[i].id) +
                '"><span class="ms-rowmain"><span class="ms-r1"><b>' +
                ((msgs[i] && msgs[i].subject) || "(Sans objet)") +
                "</b></span></span></div>";
            }
          }
          wrap.innerHTML = h;
          bindItems(wrap);
        }
        function renderList() {
          var el = document.getElementById("muiList");
          if (!el) return;
          var label;
          if (tagActif !== null) {
            var tg = tags.filter(function (t) {
              return t.id === tagActif;
            })[0];
            label = tg ? tg.name : "Tag";
          } else
            label = {
              recus: "R\u00e9ception",
              envoyes: "Envoy\u00e9s",
              brouillons: "Brouillons",
              masques: "Masqu\u00e9s",
              spam: "Spam",
              archives: "Archives",
            }[dossierActuel];
          var fOpts = [
            ["recus", "R\u00e9ception"],
            ["envoyes", "Envoy\u00e9s"],
            ["brouillons", "Brouillons"],
            ["masques", "Masqu\u00e9s"],
            ["archives", "Archives"],
          ];
          var h = '<div class="ms-listhead">';
          h +=
            '<div class="ms-listtop"><h1>' +
            label +
            '</h1><p class="ms-count" id="muiCountLabel"></p></div>';
          h +=
            '<label class="ms-search">' +
            ic("search") +
            '<input type="text" id="muiSearch" placeholder="Rechercher un message" value="' +
            recherche.replace(/"/g, "&quot;") +
            '"></label>';
          h += '<div class="ms-fchips">';
          fOpts.forEach(function (f) {
            h +=
              '<button class="ms-fchip' +
              (tagActif === null && dossierActuel === f[0] ? " on" : "") +
              '" data-folder="' +
              f[0] +
              '">' +
              f[1] +
              "</button>";
          });
          h += '</div></div><div class="ms-rows" id="muiMailList"></div>';
          el.innerHTML = h;
          var si = document.getElementById("muiSearch");
          if (si)
            si.addEventListener("input", function () {
              recherche = this.value;
              refreshItems();
            });
          el.querySelectorAll(".ms-fchip").forEach(function (b) {
            b.addEventListener("click", function () {
              dossierActuel = this.getAttribute("data-folder");
              tagActif = null;
              msgActuel = null;
              renderSide();
              renderList();
              renderReader();
            });
          });
          refreshItems();
        }
        function renderReader() {
          var el = document.getElementById("muiReader");
          if (!el) return;
          var _app = el.closest(".ms-app");
          if (_app) _app.classList.toggle("reading", !!msgActuel);
          if (!msgActuel) {
            el.innerHTML =
              '<div class="ms-empty"><b>Aucun message ouvert</b><span>S\u00e9lectionnez un message dans la liste pour le lire.</span></div>';
            return;
          }
          var m = msgActuel;
          var exp = getExpediteur(m);
          var masque = expediteurEstMasque(exp);
          var nom = masque ? "Exp\u00e9diteur masqu\u00e9" : exp || "(Sans nom)";
          var h =
            '<div class="ms-read"><div class="ms-readbar"><button class="ms-back" id="muiBack"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>Retour</button><button class="ms-mini' +
            (masque ? " on" : "") +
            '" id="muiEye" title="Masquer / d\u00e9masquer l\u2019exp\u00e9diteur">' +
            ic(masque ? "eyeoff" : "eye") +
            "</button></div>";
          h +=
            '<header class="ms-readhead"><h2 class="ms-subject">' +
            (m.subject || "(Sans objet)") +
            '</h2><div class="ms-who"><span class="ms-av" style="background:' +
            (masque ? "var(--ed-surface-3)" : avatarColor(exp)) +
            '">' +
            (masque ? "?" : initials(exp)) +
            '</span><div class="ms-whotxt"><b>' +
            nom +
            "</b><span>" +
            (m.date || "").replace(/-/g, "/").substring(0, 16) +
            " \u00b7 \u00e0 moi</span></div></div></header>";
          h +=
            '<div class="ms-body">' + decodeBase64(m.content || "") + "</div>";
          var tgs = msgTags[m.id] || [];
          h +=
            '<div class="ms-readsec"><div class="ms-readsec-h"><span>Tags</span></div><div class="ms-tagrow">';
          for (var g = 0; g < tgs.length; g++) {
            var tg = tags.filter(function (t) {
              return t.id === tgs[g];
            })[0];
            if (tg)
              h +=
                '<span class="ms-tagchip"><i style="background:' +
                tg.color +
                '"></i>' +
                tg.name +
                '<button class="ms-deltag" data-deltag="' +
                tg.id +
                '" title="Retirer ce tag">' +
                ic("trash", "sm") +
                "</button></span>";
          }
          h +=
            '<button class="ms-tagbtn add" id="muiReaderAddTag" title="Ajouter un tag">' +
            ic("plus", "sm") +
            "Tag</button></div></div>";
          if (m.files && m.files.length) {
            h +=
              '<div class="ms-readsec"><div class="ms-readsec-h"><span>Pi\u00e8ces jointes \u00b7 ' +
              m.files.length +
              '</span></div><div class="ms-attachlist">';
            for (var f = 0; f < m.files.length; f++)
              h +=
                '<button class="ms-attach" data-file="' +
                f +
                '"><span class="ms-fileic">' +
                ic("file") +
                "</span><span class=\"ms-filetxt\"><b>" +
                m.files[f].libelle +
                "</b><em>Pi\u00e8ce jointe</em></span></button>";
            h += "</div></div>";
          }
          h += "</div>";
          el.innerHTML = h;
          var _bk = document.getElementById("muiBack");
          if (_bk)
            _bk.addEventListener("click", function () {
              msgActuel = null;
              refreshItems();
              renderReader();
            });
          document
            .getElementById("muiEye")
            .addEventListener("click", function () {
              basculerMasqueExpediteur(exp);
              renderSide();
              refreshItems();
              renderReader();
            });
          var ra = document.getElementById("muiReaderAddTag");
          if (ra)
            ra.addEventListener("click", function () {
              modalTagsMessage(String(m.id));
            });
          el.querySelectorAll(".ms-deltag").forEach(function (b) {
            b.addEventListener("click", function (e) {
              e.stopPropagation();
              var tid = parseInt(this.getAttribute("data-deltag"));
              var arr = msgTags[m.id] || [];
              var i = arr.indexOf(tid);
              if (i !== -1) {
                arr.splice(i, 1);
                saveMsgTags();
                renderSide();
                refreshItems();
                renderReader();
              }
            });
          });
          el.querySelectorAll(".ms-attach").forEach(function (b) {
            b.addEventListener("click", function () {
              var f = m.files[parseInt(this.getAttribute("data-file"))];
              window.voirPieceJointe(f.id, f.libelle);
            });
          });
        }
        function ouvrirMessage(mid) {
          var m = tousMsgs().filter(function (x) {
            return String(x.id) === String(mid);
          })[0];
          if (!m) return;
          msgActuel = m;
          refreshItems();
          renderReader();
          fetch(
            `https://api.ecoledirecte.com/v3/eleves/${id}/messages/${mid}.awp?verbe=get&mode=${modeDe(m)}&v=4.98.0`,
            {
              method: "POST",
              headers: {
                "Content-Type": "application/x-www-form-urlencoded",
                "X-Token": tok,
              },
              body: "data=" + encodeURIComponent(JSON.stringify({})),
            },
          )
            .then(function (r) {
              return r.json();
            })
            .then(function (json) {
              if (
                json.data &&
                msgActuel &&
                String(msgActuel.id) === String(mid)
              ) {
                msgActuel = Object.assign({}, msgActuel, json.data);
                renderReader();
              }
            })
            .catch(function () {});
        }
        function modalNouveauTag() {
          var modal = document.createElement("div");
          modal.style.cssText =
            "position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(5,7,10,.55);backdrop-filter:blur(8px);z-index:10000001;display:flex;align-items:center;justify-content:center;";
          var c = document.createElement("div");
          c.style.cssText =
            "background:var(--ed-surface);border:1px solid var(--ed-line);border-radius:16px;padding:22px;max-width:340px;width:90%;color:var(--ed-text);font-family:Inter,system-ui,sans-serif;box-shadow:0 30px 60px rgba(0,0,0,.5);";
          var h =
            '<h2 style="font-size:16px;font-weight:700;margin-bottom:14px;">Nouveau tag</h2>';
          h +=
            '<label style="font-size:12px;color:var(--ed-muted);display:block;margin-bottom:6px;">Nom</label>';
          h +=
            '<input id="tagNameInput" type="text" style="width:100%;padding:10px 12px;border:1px solid var(--ed-line-strong);border-radius:10px;font:inherit;font-size:13px;outline:none;margin-bottom:12px;">';
          h +=
            '<div style="display:flex;gap:8px;margin-bottom:16px;align-items:center;">';
          for (var i = 0; i < TAG_COLORS.length; i++)
            h +=
              '<button class="tagcol" data-c="' +
              TAG_COLORS[i] +
              '" style="width:26px;height:26px;border-radius:50%;background:' +
              TAG_COLORS[i] +
              ';border:2px solid transparent;cursor:pointer;"></button>';
          h +=
            '<input type="color" id="tagColorPicker" value="#35c24e" style="width:32px;height:32px;border:none;border-radius:50%;cursor:pointer;padding:0;background:none;">';
          h += "</div>";
          h +=
            '<div style="display:flex;gap:10px;"><button id="tagSave" style="flex:1;padding:11px;border:none;border-radius:10px;background:var(--ed-accent);color:#fff;font-weight:600;font-size:13px;cursor:pointer;">Creer</button><button id="tagCancel" style="flex:1;padding:11px;border:1px solid var(--ed-line);border-radius:10px;background:var(--ed-surface-2);color:var(--ed-text);font-size:13px;cursor:pointer;">Annuler</button></div>';
          c.innerHTML = h;
          modal.appendChild(c);
          document.body.appendChild(modal);
          var chosen = TAG_COLORS[0];
          c.querySelectorAll(".tagcol")[0].style.borderColor =
            "var(--ed-accent)";
          c.querySelectorAll(".tagcol").forEach(function (b) {
            b.addEventListener("click", function () {
              chosen = this.getAttribute("data-c");
              c.querySelectorAll(".tagcol").forEach(function (x) {
                x.style.borderColor = "transparent";
              });
              this.style.borderColor = "var(--ed-accent)";
              document.getElementById("tagColorPicker").value = chosen;
            });
          });
          document
            .getElementById("tagColorPicker")
            .addEventListener("input", function () {
              chosen = this.value;
              c.querySelectorAll(".tagcol").forEach(function (x) {
                x.style.borderColor = "transparent";
              });
            });
          modal.onclick = function (e) {
            if (e.target === modal) modal.remove();
          };
          document.getElementById("tagCancel").onclick = function () {
            modal.remove();
          };
          document.getElementById("tagSave").onclick = function () {
            var name = document.getElementById("tagNameInput").value.trim();
            if (!name) return;
            tags.push({ id: Date.now(), name: name, color: chosen });
            saveTags();
            modal.remove();
            renderSide();
            refreshItems();
            renderReader();
          };
        }
        function modalTagsMessage(msgId) {
          var modal = document.createElement("div");
          modal.style.cssText =
            "position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(5,7,10,.55);backdrop-filter:blur(8px);z-index:10000001;display:flex;align-items:center;justify-content:center;";
          var c = document.createElement("div");
          c.style.cssText =
            "background:var(--ed-surface);border:1px solid var(--ed-line);border-radius:16px;padding:22px;max-width:340px;width:90%;color:var(--ed-text);font-family:Inter,system-ui,sans-serif;box-shadow:0 30px 60px rgba(0,0,0,.5);";
          var assigned = msgTags[msgId] || [];
          var h =
            '<h2 style="font-size:16px;font-weight:700;margin-bottom:14px;">Tags du message</h2>';
          if (!tags.length)
            h +=
              '<p style="font-size:12px;color:var(--ed-muted);margin-bottom:12px;">Aucun tag pour l\'instant. Cree-en un.</p>';
          for (var i = 0; i < tags.length; i++) {
            var tg = tags[i];
            h +=
              '<label style="display:flex;align-items:center;gap:10px;padding:8px 0;font-size:13px;color:var(--ed-text-2);cursor:pointer;"><input type="checkbox" class="mtag-cb" data-id="' +
              tg.id +
              '" ' +
              (assigned.indexOf(tg.id) !== -1 ? "checked" : "") +
              ' style="accent-color:' +
              tg.color +
              ';width:15px;height:15px;"><i class="mui-dot" style="background:' +
              tg.color +
              '"></i>' +
              tg.name +
              "</label>";
          }
          h +=
            '<div style="display:flex;gap:10px;margin-top:14px;"><button id="mtagDone" style="flex:1;padding:11px;border:none;border-radius:10px;background:var(--ed-accent);color:#fff;font-weight:600;font-size:13px;cursor:pointer;">OK</button><button id="mtagNew" style="flex:1;padding:11px;border:1px solid var(--ed-line);border-radius:10px;background:var(--ed-surface-2);color:var(--ed-text);font-size:13px;cursor:pointer;">+ nouveau tag</button></div>';
          c.innerHTML = h;
          modal.appendChild(c);
          document.body.appendChild(modal);
          modal.onclick = function (e) {
            if (e.target === modal) modal.remove();
          };
          c.querySelectorAll(".mtag-cb").forEach(function (cb) {
            cb.addEventListener("change", function () {
              var tid = parseInt(this.getAttribute("data-id"));
              if (!msgTags[msgId]) msgTags[msgId] = [];
              var i = msgTags[msgId].indexOf(tid);
              if (this.checked && i === -1) msgTags[msgId].push(tid);
              if (!this.checked && i !== -1) msgTags[msgId].splice(i, 1);
              saveMsgTags();
            });
          });
          document.getElementById("mtagDone").onclick = function () {
            modal.remove();
            renderSide();
            refreshItems();
            renderReader();
          };
          document.getElementById("mtagNew").onclick = function () {
            modal.remove();
            modalNouveauTag();
          };
        }
        var msgTempCache = null;
        var MSG_CACHE_TTL = 3 * 60 * 1000;
        function chargerTousMessages() {
          var now = Date.now();
          if (msgTempCache && now - msgTempCache.time < MSG_CACHE_TTL) {
            recus = msgTempCache.recus;
            envoyes = msgTempCache.envoyes;
            brouillons = msgTempCache.brouillons;
            archives = msgTempCache.archives;
            renderSide();
            renderList();
            renderReader();
            majCountsSide();
            return;
          }
          var cached = lsLire("ed_msgs_cache");
          if (cached) {
            try {
              var p = JSON.parse(cached);
              recus = p.recus || [];
              envoyes = p.envoyes || [];
              brouillons = p.brouillons || [];
              archives = p.archives || [];
              renderSide();
              renderList();
              renderReader();
              majCountsSide();
            } catch (e) {}
          }
          Promise.all([
            fetch(
              `https://api.ecoledirecte.com/v3/eleves/${id}/messages.awp?force=false&typeRecuperation=received&idClasseur=0&orderBy=date&order=desc&query=&onlyRead=&page=0&itemsPerPage=1000&getAll=0&verbe=get&v=4.98.0`,
              {
                method: "POST",
                headers: {
                  "Content-Type": "application/x-www-form-urlencoded",
                  "X-Token": tok,
                },
                body: "data=" + encodeURIComponent(JSON.stringify({})),
              },
            ).then((r) => r.json()),
            fetch(
              `https://api.ecoledirecte.com/v3/eleves/${id}/messages.awp?force=false&typeRecuperation=sent&idClasseur=0&orderBy=date&order=desc&query=&onlyRead=&page=0&itemsPerPage=1000&getAll=0&verbe=get&v=4.98.0`,
              {
                method: "POST",
                headers: {
                  "Content-Type": "application/x-www-form-urlencoded",
                  "X-Token": tok,
                },
                body: "data=" + encodeURIComponent(JSON.stringify({})),
              },
            ).then((r) => r.json()),
            fetch(
              `https://api.ecoledirecte.com/v3/eleves/${id}/messages.awp?force=false&typeRecuperation=draft&idClasseur=0&orderBy=date&order=desc&query=&onlyRead=&page=0&itemsPerPage=1000&getAll=0&verbe=get&v=4.98.0`,
              {
                method: "POST",
                headers: {
                  "Content-Type": "application/x-www-form-urlencoded",
                  "X-Token": tok,
                },
                body: "data=" + encodeURIComponent(JSON.stringify({})),
              },
            ).then((r) => r.json()),
            fetch(
              `https://api.ecoledirecte.com/v3/eleves/${id}/messages.awp?force=false&typeRecuperation=archived&idClasseur=0&orderBy=date&order=desc&query=&onlyRead=&page=0&itemsPerPage=1000&getAll=0&verbe=get&v=4.98.0`,
              {
                method: "POST",
                headers: {
                  "Content-Type": "application/x-www-form-urlencoded",
                  "X-Token": tok,
                },
                body: "data=" + encodeURIComponent(JSON.stringify({})),
              },
            ).then((r) => r.json()),
          ])
            .then(function (resultats) {
              if (resultats[0].code === 200)
                recus = resultats[0].data.messages.received || [];
              if (resultats[1].code === 200)
                envoyes = resultats[1].data.messages.sent || [];
              if (resultats[2].code === 200)
                brouillons = resultats[2].data.messages.draft || [];
              if (resultats[3].code === 200)
                archives = resultats[3].data.messages.archived || [];
              msgTempCache = {
                recus: recus,
                envoyes: envoyes,
                brouillons: brouillons,
                archives: archives,
                time: Date.now(),
              };
              try {
                localStorage.setItem(
                  "ed_msgs_cache",
                  JSON.stringify({
                    recus: recus,
                    envoyes: envoyes,
                    brouillons: brouillons,
                    archives: archives,
                  }),
                );
              } catch (e) {}
              renderSide();
              renderList();
              renderReader();
              majCountsSide();
            })
            .catch(function () {
              renderSide();
              renderList();
              renderReader();
            });
        }
        chargerTousMessages();
      }
      /* Journal des appels API (mode debug). */
      function apiLog() {
        var cont = document.getElementById("ed-content");
        if (!cont) return;
        var html = '<div class="light-wrap"><div class="pg">';
        html +=
          '<header class="pg-head"><div><p class="pg-eyebrow">Mode debug</p>' +
          '<h1 class="pg-title">Journal API</h1><p class="pg-sub">' +
          (logs.length ? logs.length + " appels enregistrés" : "Aucun appel") +
          "</p></div></header>";
        html +=
          '<article class="pg-card"><div class="pg-card-head"><h2>Requêtes</h2>' +
          '<span class="pg-meta">' +
          logs.length +
          "</span></div>";
        if (!logs.length) {
          html +=
            '<div class="pg-empty">Active le mode debug pour enregistrer les appels.</div>';
        } else {
          html += '<ul class="pg-list">';
          for (var i = 0; i < logs.length; i++) {
            var l = logs[i];
            var court = l.url.length > 64 ? l.url.slice(0, 64) + "..." : l.url;
            html +=
              '<li class="pg-row"><span class="pg-row-main"><b>' +
              court +
              "</b><small>" +
              l.heure +
              "</small></span>";
            html +=
              '<span class="pg-tag' +
              (l.code === 200 ? " ok" : "") +
              '">' +
              l.code +
              "</span>";
            html += '<span class="pg-meta">' + l.duree + "</span></li>";
          }
          html += "</ul>";
        }
        html += "</article></div></div>";
        cont.innerHTML = html;
      }

      /* Tableau blanc : notes déplaçables, liens et zoom (localStorage). */
      function board() {
        var cont = document.getElementById("ed-content");
        if (!cont) return;
        var data;
        try {
          data = lsJSON("ed_board", null);
        } catch (e) {
          data = null;
        }
        if (!data || !data.notes)
          data = { notes: [], links: [], view: { x: 80, y: 60, s: 1 } };
        if (!data.view) data.view = { x: 80, y: 60, s: 1 };
        function save() {
          try {
            lsEcrire("ed_board", JSON.stringify(data));
          } catch (e) {}
        }
        function esc(s) {
          return (s || "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;");
        }
        var linkingFrom = null,
          selLink = null,
          linkStyle = "line";
        var mode = null,
          st = null,
          pointers = {};
        cont.innerHTML =
          '<div class="wb-app">' +
          '<div class="wb-top"><h1>Tableau blanc</h1>' +
          '<button class="wb-btn" id="wbAdd">+ note</button>' +
          '<div class="wb-linkbar" id="wbLinkBar"><label>lien:</label>' +
          '<button class="wb-btn" id="wbStLine">\u2014</button>' +
          '<button class="wb-btn" id="wbStArrow">\u2192</button>' +
          '<button class="wb-btn" id="wbStDash">- - -</button>' +
          '<input type="color" id="wbLinkColor" value="#f0d63c" title="couleur du lien">' +
          '<button class="wb-btn" id="wbDelLink" title="supprimer le lien">\u2715</button></div>' +
          '<span class="wb-sep"></span>' +
          '<button class="wb-btn" id="wbZoomOut">\u2212</button><span id="wbZoomLbl" style="color:var(--ed-muted);font-size:11px;">100%</span><button class="wb-btn" id="wbZoomIn">+</button>' +
          '<button class="wb-btn" id="wbReset" title="recentrer la vue">\u2302</button>' +
          '<button class="wb-btn" id="wbClear">tout effacer</button>' +
          "</div>" +
          '<div class="wb-canvas" id="wbCanvas"><div class="wb-world" id="wbWorld"><svg class="wb-svg" id="wbSvg"></svg></div></div>' +
          "</div>";
        var canvas = document.getElementById("wbCanvas");
        var world = document.getElementById("wbWorld");
        var svg = document.getElementById("wbSvg");
        function applyView() {
          world.style.transform =
            "translate(" +
            data.view.x +
            "px," +
            data.view.y +
            "px) scale(" +
            data.view.s +
            ")";
          document.getElementById("wbZoomLbl").textContent =
            Math.round(data.view.s * 100) + "%";
        }
        function noteById(id) {
          for (var i = 0; i < data.notes.length; i++)
            if (data.notes[i].id === id) return data.notes[i];
          return null;
        }
        function center(n) {
          return { x: n.x + n.w / 2, y: n.y + n.h / 2 };
        }
        function edgePoint(n, from) {
          var c = center(n);
          var dx = from.x - c.x,
            dy = from.y - c.y;
          if (dx === 0 && dy === 0) return c;
          var hw = n.w / 2 + 4,
            hh = n.h / 2 + 4;
          var t = Math.min(
            dx !== 0 ? hw / Math.abs(dx) : 99999,
            dy !== 0 ? hh / Math.abs(dy) : 99999,
          );
          if (t > 1) t = 1;
          return { x: c.x + dx * t, y: c.y + dy * t };
        }
        function drawLinks() {
          var h = "";
          for (var i = 0; i < data.links.length; i++) {
            var L = data.links[i];
            var a = noteById(L.a),
              b = noteById(L.b);
            if (!a || !b) continue;
            var ca = center(a),
              cb = center(b);
            var p1 = edgePoint(a, cb),
              p2 = edgePoint(b, ca);
            var selc = selLink === L.id ? " sel" : "";
            var dash = L.style === "dash" ? ' stroke-dasharray="9 9"' : "";
            h +=
              '<line x1="' +
              p1.x +
              '" y1="' +
              p1.y +
              '" x2="' +
              p2.x +
              '" y2="' +
              p2.y +
              '" stroke="transparent" stroke-width="18" class="wb-hit" data-link="' +
              L.id +
              '"/>';
            h +=
              '<line x1="' +
              p1.x +
              '" y1="' +
              p1.y +
              '" x2="' +
              p2.x +
              '" y2="' +
              p2.y +
              '" stroke="' +
              L.color +
              '" stroke-width="3"' +
              dash +
              ' class="wb-vis' +
              selc +
              '"/>';
            if (L.style === "arrow") {
              var ang = Math.atan2(p2.y - p1.y, p2.x - p1.x);
              var x1 = p2.x - 16 * Math.cos(ang - 0.42),
                y1 = p2.y - 16 * Math.sin(ang - 0.42);
              var x2 = p2.x - 16 * Math.cos(ang + 0.42),
                y2 = p2.y - 16 * Math.sin(ang + 0.42);
              h +=
                '<polygon points="' +
                p2.x +
                "," +
                p2.y +
                " " +
                x1 +
                "," +
                y1 +
                " " +
                x2 +
                "," +
                y2 +
                '" fill="' +
                L.color +
                '" class="wb-vis' +
                selc +
                '"/>';
            }
          }
          svg.innerHTML = h;
        }
        function updateLinkBar() {
          var bar = document.getElementById("wbLinkBar");
          if (!bar) return;
          var L = null;
          if (selLink !== null)
            L =
              data.links.filter(function (x) {
                return x.id === selLink;
              })[0] || null;
          bar.style.display = L ? "flex" : "none";
          if (L) {
            linkStyle = L.style;
            document.getElementById("wbLinkColor").value = L.color;
          }
          var map = { line: "wbStLine", arrow: "wbStArrow", dash: "wbStDash" };
          ["wbStLine", "wbStArrow", "wbStDash"].forEach(function (b) {
            document.getElementById(b).classList.remove("sel");
          });
          document.getElementById(map[linkStyle]).classList.add("sel");
        }
        function renderNotes() {
          var olds = world.querySelectorAll(".wb-note");
          for (var o = 0; o < olds.length; o++) olds[o].remove();
          for (var i = 0; i < data.notes.length; i++) {
            var n = data.notes[i];
            var el = document.createElement("div");
            el.className = "wb-note" + (linkingFrom === n.id ? " linking" : "");
            el.setAttribute("data-id", n.id);
            el.style.left = n.x + "px";
            el.style.top = n.y + "px";
            el.style.width = n.w + "px";
            el.style.height = n.h + "px";
            el.style.background = n.color;
            el.style.transform = "rotate(" + (n.rot || 0) + "deg)";
            el.innerHTML =
              '<div class="wb-bar">' +
              '<button data-act="edit" title="ecrire">\u270e</button>' +
              '<button data-act="rotL" title="pivoter">\u27f2</button>' +
              '<button data-act="rotR" title="pivoter">\u27f3</button>' +
              '<button data-act="link" title="relier">\u26d3</button>' +
              '<input type="color" value="' +
              n.color +
              '" title="couleur de la note">' +
              '<button data-act="del" title="supprimer">\u2715</button>' +
              "</div>" +
              '<div class="wb-txt" spellcheck="false">' +
              esc(n.text) +
              "</div>" +
              '<div class="wb-rz"></div>';
            world.appendChild(el);
          }
        }
        canvas.addEventListener("contextmenu", function (e) {
          e.preventDefault();
        });
        canvas.addEventListener("pointerdown", function (e) {
          pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
          var ids = Object.keys(pointers);
          if (ids.length === 2) {
            var p1 = pointers[ids[0]],
              p2 = pointers[ids[1]];
            mode = "pinch";
            st = {
              d: Math.hypot(p2.x - p1.x, p2.y - p1.y) || 1,
              s: data.view.s,
              x: data.view.x,
              y: data.view.y,
              mx: (p1.x + p2.x) / 2,
              my: (p1.y + p2.y) / 2,
            };
            return;
          }
          if (ids.length > 2) return;
          var noteEl = e.target.closest(".wb-note");
          if (!noteEl) {
            mode = "pan";
            st = { x: e.clientX - data.view.x, y: e.clientY - data.view.y };
            if (selLink !== null) {
              selLink = null;
              drawLinks();
              updateLinkBar();
            }
            e.preventDefault();
            return;
          }
          var id = parseInt(noteEl.getAttribute("data-id"));
          var n = noteById(id);
          if (!n) return;
          world.querySelectorAll(".wb-note.showbar").forEach(function (x) {
            x.classList.remove("showbar");
          });
          noteEl.classList.add("showbar");
          if (e.target.closest(".wb-rz")) {
            mode = "rez";
            st = { id: id, sx: e.clientX, sy: e.clientY, w: n.w, h: n.h };
            e.preventDefault();
            return;
          }
          if (e.target.closest(".wb-bar")) return;
          if (
            e.target.classList.contains("wb-txt") &&
            e.target.isContentEditable
          )
            return;
          if (linkingFrom !== null) {
            if (linkingFrom !== id) {
              data.links.push({
                id: Date.now(),
                a: linkingFrom,
                b: id,
                style: linkStyle,
                color: document.getElementById("wbLinkColor").value,
              });
              save();
            }
            linkingFrom = null;
            renderNotes();
            drawLinks();
            return;
          }
          mode = "drag";
          st = { id: id, sx: e.clientX, sy: e.clientY, x: n.x, y: n.y };
          e.preventDefault();
        });
        window.__wbMove = function (e) {
          if (pointers[e.pointerId])
            pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
          if (mode === "pinch") {
            var ids = Object.keys(pointers);
            if (ids.length < 2) return;
            var p1 = pointers[ids[0]],
              p2 = pointers[ids[1]];
            var d = Math.hypot(p2.x - p1.x, p2.y - p1.y) || 1;
            var ns = Math.min(3, Math.max(0.25, st.s * (d / st.d)));
            var r = canvas.getBoundingClientRect();
            var mx = st.mx - r.left,
              my = st.my - r.top;
            data.view.x = mx - (mx - st.x) * (ns / st.s);
            data.view.y = my - (my - st.y) * (ns / st.s);
            data.view.s = ns;
            applyView();
          } else if (mode === "pan" && st) {
            data.view.x = e.clientX - st.x;
            data.view.y = e.clientY - st.y;
            applyView();
          } else if (mode === "drag" && st) {
            var n = noteById(st.id);
            if (!n) return;
            n.x = st.x + (e.clientX - st.sx) / data.view.s;
            n.y = st.y + (e.clientY - st.sy) / data.view.s;
            var el = world.querySelector('.wb-note[data-id="' + n.id + '"]');
            if (el) {
              el.style.left = n.x + "px";
              el.style.top = n.y + "px";
            }
            drawLinks();
          } else if (mode === "rez" && st) {
            var m = noteById(st.id);
            if (!m) return;
            m.w = Math.max(90, st.w + (e.clientX - st.sx) / data.view.s);
            m.h = Math.max(60, st.h + (e.clientY - st.sy) / data.view.s);
            var el2 = world.querySelector('.wb-note[data-id="' + m.id + '"]');
            if (el2) {
              el2.style.width = m.w + "px";
              el2.style.height = m.h + "px";
            }
            drawLinks();
          }
        };
        window.__wbUp = function (e) {
          delete pointers[e.pointerId];
          var left = Object.keys(pointers).length;
          if (left === 0) {
            if (mode) save();
            mode = null;
            st = null;
          } else if (left === 1 && mode === "pinch") {
            var p = pointers[Object.keys(pointers)[0]];
            mode = "pan";
            st = { x: p.x - data.view.x, y: p.y - data.view.y };
          }
        };
        if (!window.__wbBound) {
          window.__wbBound = true;
          document.addEventListener("pointermove", function (e) {
            if (window.__wbMove) window.__wbMove(e);
          });
          document.addEventListener("pointerup", function (e) {
            if (window.__wbUp) window.__wbUp(e);
          });
          document.addEventListener("pointercancel", function (e) {
            if (window.__wbUp) window.__wbUp(e);
          });
        }
        canvas.addEventListener(
          "wheel",
          function (e) {
            e.preventDefault();
            var f = e.deltaY < 0 ? 1.1 : 0.9;
            var ns = Math.min(3, Math.max(0.25, data.view.s * f));
            var r = canvas.getBoundingClientRect();
            var mx = e.clientX - r.left,
              my = e.clientY - r.top;
            data.view.x = mx - (mx - data.view.x) * (ns / data.view.s);
            data.view.y = my - (my - data.view.y) * (ns / data.view.s);
            data.view.s = ns;
            applyView();
            save();
          },
          { passive: false },
        );
        world.addEventListener("click", function (e) {
          var btn = e.target.closest(".wb-bar [data-act]");
          if (!btn) return;
          var noteEl = e.target.closest(".wb-note");
          var id = parseInt(noteEl.getAttribute("data-id"));
          var n = noteById(id);
          var act = btn.getAttribute("data-act");
          if (act === "del") {
            data.notes = data.notes.filter(function (x) {
              return x.id !== id;
            });
            data.links = data.links.filter(function (L) {
              return L.a !== id && L.b !== id;
            });
            save();
            renderNotes();
            drawLinks();
          } else if (act === "rotL") {
            n.rot = (n.rot || 0) - 15;
            save();
            renderNotes();
          } else if (act === "rotR") {
            n.rot = (n.rot || 0) + 15;
            save();
            renderNotes();
          } else if (act === "link") {
            linkingFrom = linkingFrom === id ? null : id;
            renderNotes();
          } else if (act === "edit") {
            var t = noteEl.querySelector(".wb-txt");
            if (t) {
              t.contentEditable = "true";
              t.focus();
            }
          }
        });
        world.addEventListener("input", function (e) {
          if (e.target.matches('.wb-bar input[type="color"]')) {
            var noteEl = e.target.closest(".wb-note");
            var n = noteById(parseInt(noteEl.getAttribute("data-id")));
            if (n) {
              n.color = e.target.value;
              noteEl.style.background = n.color;
              save();
            }
          }
          if (
            e.target.classList.contains("wb-txt") &&
            e.target.isContentEditable
          ) {
            var ne = e.target.closest(".wb-note");
            var nn = noteById(parseInt(ne.getAttribute("data-id")));
            if (nn) {
              nn.text = e.target.innerText;
              save();
            }
          }
        });
        world.addEventListener("dblclick", function (e) {
          var t = e.target.closest(".wb-txt");
          if (t) {
            t.contentEditable = "true";
            t.focus();
          }
        });
        world.addEventListener("focusout", function (e) {
          if (e.target.classList && e.target.classList.contains("wb-txt"))
            e.target.contentEditable = "false";
        });
        svg.addEventListener("click", function (e) {
          var el = e.target.closest("[data-link]");
          if (el) {
            selLink = parseInt(el.getAttribute("data-link"));
            drawLinks();
            updateLinkBar();
          }
        });
        function setStyle(sty, btnEl) {
          linkStyle = sty;
          ["wbStLine", "wbStArrow", "wbStDash"].forEach(function (b) {
            document.getElementById(b).classList.remove("sel");
          });
          btnEl.classList.add("sel");
          if (selLink !== null) {
            var L = data.links.filter(function (x) {
              return x.id === selLink;
            })[0];
            if (L) {
              L.style = sty;
              save();
              drawLinks();
            }
          }
        }
        document
          .getElementById("wbStLine")
          .addEventListener("click", function () {
            setStyle("line", this);
          });
        document
          .getElementById("wbStArrow")
          .addEventListener("click", function () {
            setStyle("arrow", this);
          });
        document
          .getElementById("wbStDash")
          .addEventListener("click", function () {
            setStyle("dash", this);
          });
        document
          .getElementById("wbLinkColor")
          .addEventListener("input", function () {
            if (selLink !== null) {
              var L = data.links.filter(function (x) {
                return x.id === selLink;
              })[0];
              if (L) {
                L.color = this.value;
                save();
                drawLinks();
              }
            }
          });
        document
          .getElementById("wbDelLink")
          .addEventListener("click", function () {
            if (selLink !== null) {
              data.links = data.links.filter(function (x) {
                return x.id !== selLink;
              });
              selLink = null;
              save();
              drawLinks();
              updateLinkBar();
            }
          });
        document.getElementById("wbAdd").addEventListener("click", function () {
          var r = canvas.getBoundingClientRect();
          var cx = (r.width / 2 - data.view.x) / data.view.s;
          var cy = (r.height / 2 - data.view.y) / data.view.s;
          var colors = [
            "#f0d63c",
            "#f28bab",
            "#8bd3dd",
            "#a6e3a1",
            "#fab387",
            "#c6a9f0",
            "#e9ecf2",
          ];
          data.notes.push({
            id: Date.now(),
            x: cx - 90,
            y: cy - 70,
            w: 180,
            h: 140,
            rot: 0,
            color: colors[data.notes.length % colors.length],
            text: "",
          });
          save();
          renderNotes();
        });
        function zoomBy(f) {
          var ns = Math.min(3, Math.max(0.25, data.view.s * f));
          var r = canvas.getBoundingClientRect();
          var mx = r.width / 2,
            my = r.height / 2;
          data.view.x = mx - (mx - data.view.x) * (ns / data.view.s);
          data.view.y = my - (my - data.view.y) * (ns / data.view.s);
          data.view.s = ns;
          applyView();
          save();
        }
        document
          .getElementById("wbZoomIn")
          .addEventListener("click", function () {
            zoomBy(1.15);
          });
        document
          .getElementById("wbZoomOut")
          .addEventListener("click", function () {
            zoomBy(0.87);
          });
        document
          .getElementById("wbReset")
          .addEventListener("click", function () {
            data.view = { x: 80, y: 60, s: 1 };
            applyView();
            save();
          });
        document
          .getElementById("wbClear")
          .addEventListener("click", function () {
            if (confirm("Tout effacer sur le tableau ?")) {
              data.notes = [];
              data.links = [];
              selLink = null;
              save();
              renderNotes();
              drawLinks();
              updateLinkBar();
            }
          });
        applyView();
        renderNotes();
        drawLinks();
        updateLinkBar();
      }

      /* Apps, espaces de travail et manuels (fonctions bêta). */
      function mesApplis() {
        var cont = document.getElementById("ed-content");
        if (!cont) return;
        cont.innerHTML =
          '<div class="ma-app"><div class="ma-main"><div class="ma-topbar"><h1>Mes applis</h1><p class="ma-sub">INFO: un js ne peux pas recuperer le token CAS dans les cookies, a cause de ca tu ne peux pas ouvrir les applis avec ton compte.</p></div><section class="ma-panel"><div id="maList">' +
          getSkeleton("grid") +
          "</div></section></div></div>";
        fetch(
          "https://api.ecoledirecte.com/v3/E/" +
            id +
            "/connecteurs.awp?verbe=get&v=4.101.3",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/x-www-form-urlencoded",
              "X-Token": tok,
            },
            body: "data=" + encodeURIComponent(JSON.stringify({})),
          },
        )
          .then(function (r) {
            return r.json();
          })
          .then(function (json) {
            var apps =
              json && json.code === 200 && Array.isArray(json.data)
                ? json.data
                : [];
            var wrap = document.getElementById("maList");
            if (!wrap) return;
            if (!apps.length) {
              wrap.innerHTML =
                '<div class="ma-empty">Aucune appli disponible.</div>';
              return;
            }
            var h = "";
            for (var i = 0; i < apps.length; i++) {
              var a = apps[i];
              var url = "";
              if (a.portails && a.portails[0] && a.portails[0].url)
                url = a.portails[0].url;
              else if (a.urlSiteConnecteur) url = a.urlSiteConnecteur;
              try {
                url = decodeURIComponent(url);
              } catch (e) {}
              if (url.indexOf("//") === 0) url = "https:" + url;
              var icon = a.urlIcone || "";
              if (icon.indexOf("//") === 0) icon = "https:" + icon;
              var desc = (a.description || "").replace(/\s+/g, " ").trim();
              if (desc.length > 160) desc = desc.slice(0, 160) + "...";
              h +=
                '<div class="ma-card' +
                (url ? "" : " ma-off") +
                '"' +
                (url ? ' data-url="' + url.replace(/"/g, "&quot;") + '"' : "") +
                ">";
              h += '<div class="ma-card-top">';
              h +=
                '<div class="ma-icon">' +
                (icon
                  ? '<img src="' +
                    icon.replace(/"/g, "&quot;") +
                    '" alt="" onerror="this.style.display=\'none\'">'
                  : "") +
                "</div>";
              h +=
                '<div class="ma-info"><div class="ma-name">' +
                (a.libelle || a.code || "Sans nom").replace(/</g, "&lt;") +
                "</div>";
              if (desc)
                h +=
                  '<div class="ma-desc">' +
                  desc.replace(/</g, "&lt;") +
                  "</div>";
              h += "</div></div>";
              if (url) h += '<div class="ma-open">Ouvrir \u2192</div>';
              else h += '<div class="ma-open ma-nolink">Pas de lien</div>';
              h += "</div>";
            }
            wrap.innerHTML = h;
            wrap.querySelectorAll(".ma-card[data-url]").forEach(function (c) {
              c.addEventListener("click", function () {
                window.open(
                  this.getAttribute("data-url"),
                  "_blank",
                  "noopener",
                );
              });
            });
          })
          .catch(function (e) {
            var wrap = document.getElementById("maList");
            if (wrap)
              wrap.innerHTML =
                '<div class="ma-empty">Erreur: ' + e.message + "</div>";
          });
      }

      function espaces() {
        var cont = document.getElementById("ed-content");
        if (!cont) return;
        var H = {
          "Content-Type": "application/x-www-form-urlencoded",
          "X-Token": tok,
        };
        var makeBody = function (obj) {
          return "data=" + JSON.stringify(obj, null, 4);
        };
        var esc = function (s) {
          return String(s == null ? "" : s)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;");
        };
        var fmtSize = function (b) {
          return !b
            ? ""
            : b > 1073741824
              ? (b / 1073741824).toFixed(1) + " Go"
              : b > 1048576
                ? (b / 1048576).toFixed(1) + " Mo"
                : b > 1024
                  ? (b / 1024).toFixed(0) + " Ko"
                  : b + " o";
        };
        var decodeB64 = function (s) {
          if (!s) return "";
          try {
            return new TextDecoder("utf-8").decode(
              Uint8Array.from(atob(s), function (c) {
                return c.charCodeAt(0);
              }),
            );
          } catch (e) {
            return s;
          }
        };
        var folderCache = {};

        if (!document.getElementById("et-carnet-css")) {
          var style = document.createElement("style");
          style.id = "et-carnet-css";
          style.textContent = `
#ed-widget .et-app{display:flex;width:100%;min-height:calc(100vh - 48px);margin:-24px -28px;background:var(--ed-bg);color:var(--ed-text);}
#ed-widget .et-side{width:238px;flex-shrink:0;display:flex;flex-direction:column;padding:12px 8px 16px;background:var(--ed-surface);border-right:1px solid var(--ed-line);overflow-y:auto;}
#ed-widget .et-sidehead{padding:4px 6px 12px;margin-bottom:8px;border-bottom:1px solid var(--ed-line);}
#ed-widget .et-back{appearance:none;-webkit-appearance:none;display:inline-flex;align-items:center;gap:5px;width:100%;height:30px;padding:0 8px;border:1px solid var(--ed-line) !important;border-radius:8px !important;background:transparent !important;color:var(--ed-text-2);font:inherit;font-size:12px;font-weight:550;cursor:pointer;}
#ed-widget .et-back:hover{background:var(--ed-surface-2) !important;color:var(--ed-text);}
#ed-widget .et-wsname{margin-top:10px;font-size:10.5px;font-weight:600;letter-spacing:.07em;text-transform:uppercase;color:var(--ed-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
#ed-widget .et-navsec{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 8px 4px;font-size:10px;font-weight:600;letter-spacing:.07em;text-transform:uppercase;color:var(--ed-muted);}
#ed-widget .et-navsec b{font-size:10px;font-weight:600;color:var(--ed-faint);}
#ed-widget .et-nav{display:flex;flex-direction:column;gap:1px;margin-bottom:4px;}
#ed-widget .et-navitem{display:flex;align-items:center;gap:8px;width:100%;height:30px;padding:0 8px;border:0 !important;border-radius:7px !important;background:transparent !important;color:var(--ed-text-2);font:inherit;font-size:12.5px;text-align:left;cursor:pointer;}
#ed-widget .et-navitem svg{flex-shrink:0;opacity:.5;}
#ed-widget .et-navitem span{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
#ed-widget .et-navitem:hover{background:var(--ed-surface-2) !important;color:var(--ed-text);}
#ed-widget .et-navempty{margin:0;padding:2px 8px 6px;font-size:11px;color:var(--ed-faint);}
#ed-widget .et-main{flex:1;min-width:0;display:flex;flex-direction:column;}
#ed-widget .et-top{padding:22px 28px 14px;border-bottom:1px solid var(--ed-line);}
#ed-widget .et-crumb{display:flex;align-items:center;gap:6px;margin-bottom:8px;font-size:11px;color:var(--ed-muted);white-space:nowrap;overflow:hidden;}
#ed-widget .et-crumb span,#ed-widget .et-crumb b{max-width:45%;overflow:hidden;text-overflow:ellipsis;font-weight:500;}
#ed-widget .et-crumb b{color:var(--ed-text-2);}
#ed-widget .et-top h1{margin:0;font-size:24px;line-height:1.1;font-weight:650;letter-spacing:-.03em;color:var(--ed-text);}
#ed-widget .et-sub{margin:6px 0 0;font-size:12px;color:var(--ed-muted);}
#ed-widget .et-panel{flex:1;min-height:0;padding:18px 28px 44px;overflow-y:auto;}
#ed-widget .et-sec{margin:4px 0 10px;font-size:10.5px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:var(--ed-muted);}
#ed-widget .et-tiles,#ed-widget .et-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(238px,1fr));gap:10px;margin-bottom:24px;}
#ed-widget .et-tile,#ed-widget .et-card{display:flex;align-items:center;gap:11px;padding:12px 14px;background:var(--ed-surface);border:1px solid var(--ed-line);border-radius:12px;cursor:pointer;transition:background .15s,border-color .15s;min-width:0;}
#ed-widget .et-tile:hover,#ed-widget .et-card:hover{background:var(--ed-surface-2);border-color:var(--ed-line-strong);}
#ed-widget .et-tile-ic,#ed-widget .et-card-icon{width:34px;height:34px;flex-shrink:0;display:grid;place-items:center;border-radius:9px;background:var(--ed-surface-2);color:var(--ed-muted);overflow:hidden;}
#ed-widget .et-tile-ic img,#ed-widget .et-card-icon img{max-width:100%;max-height:100%;object-fit:contain;}
#ed-widget .et-tile-b,#ed-widget .et-card-body{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px;}
#ed-widget .et-tile-b b,#ed-widget .et-card-title{font-size:12.5px;font-weight:600;color:var(--ed-text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
#ed-widget .et-tile-b em,#ed-widget .et-card-desc{font-style:normal;font-size:11px;line-height:1.4;color:var(--ed-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
#ed-widget .et-card-desc{display:block;white-space:normal;}
#ed-widget .et-card-meta{display:flex;gap:6px;margin-top:2px;font-size:10px;color:var(--ed-faint);}
#ed-widget .et-tile-go,#ed-widget .et-card-arrow{flex-shrink:0;display:flex;color:var(--ed-faint);font-size:15px;}
#ed-widget .et-badge{flex-shrink:0;padding:2px 6px;border-radius:5px;background:var(--ed-accent-bg);font-size:9.5px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;color:var(--ed-accent-2);}
#ed-widget .et-files{background:var(--ed-surface);border:1px solid var(--ed-line);border-radius:12px;overflow:hidden;margin-bottom:24px;}
#ed-widget .et-file{display:flex;align-items:center;gap:11px;padding:11px 14px;border-bottom:1px solid var(--ed-line);cursor:pointer;transition:background .15s;}
#ed-widget .et-file:last-child{border-bottom:0;}
#ed-widget .et-file:hover{background:var(--ed-surface-2);}
#ed-widget .et-fic{width:30px;height:30px;flex-shrink:0;display:grid;place-items:center;border-radius:8px;background:var(--ed-surface-2);color:var(--ed-muted);}
#ed-widget .et-fb{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px;}
#ed-widget .et-fb b{font-size:12.5px;font-weight:550;color:var(--ed-text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
#ed-widget .et-fb em{font-style:normal;font-size:10.5px;color:var(--ed-faint);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
#ed-widget .et-dl{width:28px;height:28px;flex-shrink:0;display:grid;place-items:center;padding:0;border:1px solid var(--ed-line) !important;border-radius:8px !important;background:transparent !important;color:var(--ed-text-2);cursor:pointer;}
#ed-widget .et-dl:hover{background:var(--ed-surface-3) !important;color:var(--ed-text);}
#ed-widget .et-empty{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;padding:56px 20px;text-align:center;}
#ed-widget .et-empty b{font-size:13px;font-weight:600;color:var(--ed-text-2);}
#ed-widget .et-empty span{font-size:12px;color:var(--ed-muted);}
#ed-widget .et-skel-line{height:10px;border-radius:5px;background:var(--ed-surface-2);margin-bottom:7px;}
@media(max-width:900px){
  #ed-widget .et-side{width:196px;}
  #ed-widget .et-top{padding:18px 18px 12px;}
  #ed-widget .et-panel{padding:16px 18px 40px;}
}
@media(max-width:768px){
  #ed-widget .et-app{margin:-70px -14px -14px;min-height:calc(100vh - 48px);}
  #ed-widget .et-side{display:none;}
}
`;
          document.head.appendChild(style);
        }

        function render(html) {
          cont.innerHTML = html;
        }
        function skelCard() {
          return (
            '<div class="et-card" style="cursor:default;"><div class="et-card-icon">' +
            skl("d", "22px", "22px", "0", "6px") +
            '</div><div class="et-card-body">' +
            skl("d", "65%", "13px", "8px", "6px") +
            skl("d", "88%", "10px", "0", "6px") +
            '</div><div class="et-card-arrow">\u203a</div></div>'
          );
        }
        function skelGrid(n) {
          var h = "";
          for (var i = 0; i < n; i++) h += skelCard();
          return h;
        }

        function downloadFile(fileId, fileName) {
          var u = "https";
          fetch(u, { method: "POST", headers: H, body: makeBody({}) })
            .then(function (r) {
              if (!r.ok) throw new Error("HTTP " + r.status);
              return r.blob();
            })
            .then(function (blob) {
              var a = document.createElement("a");
              a.href = URL.createObjectURL(blob);
              a.download = fileName;
              document.body.appendChild(a);
              a.click();
              document.body.removeChild(a);
              URL.revokeObjectURL(a.href);
            })
            .catch(function (e) {
              alert("Erreur: " + e.message);
            });
        }

        function fetchFolder(workspaceId, folderObj) {
          var cacheKey =
            workspaceId + ":" + (folderObj ? folderObj.id : "root");
          if (folderCache[cacheKey])
            return Promise.resolve(folderCache[cacheKey]);
          if (folderObj && folderObj.isLoaded === true) {
            folderCache[cacheKey] = folderObj.children || [];
            return Promise.resolve(folderCache[cacheKey]);
          }
          var url = "https";
          var bodyData = {};
          if (folderObj) {
            var prefix = "\\0351502T\\W\\" + workspaceId;
            var relPath =
              folderObj.id.indexOf(prefix) === 0
                ? folderObj.id.substring(prefix.length)
                : folderObj.id;
            url += "&idFolder=" + encodeURIComponent(relPath);
            bodyData = { profondeur: 3 };
          }
          return fetch(url, {
            method: "POST",
            headers: H,
            body: makeBody(bodyData),
          })
            .then(function (r) {
              return r.json();
            })
            .then(function (json) {
              if (
                json &&
                json.code === 200 &&
                Array.isArray(json.data) &&
                json.data[0]
              ) {
                folderCache[cacheKey] = json.data[0].children || [];
                return folderCache[cacheKey];
              }
              return [];
            });
        }

        var ET_ICO = {
          back: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>',
          folder:
            '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
          file: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/></svg>',
          dl: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11"/><path d="m7 11 5 5 5-5"/><path d="M5 20h14"/></svg>',
          chev: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>',
        };
        function etTileFolder(f, idx) {
          return (
            '<div class="et-tile et-tile-folder et-card-folder" data-idx="' +
            idx +
            '"><span class="et-tile-ic">' +
            ET_ICO.folder +
            '</span><span class="et-tile-b"><b>' +
            esc(f.libelle) +
            "</b><em>" +
            ((f.date || "").slice(0, 10) || "Dossier") +
            (f.taille ? " \u00b7 " + fmtSize(f.taille) : "") +
            "</em></span>" +
            '<span class="et-tile-go">' +
            ET_ICO.chev +
            "</span></div>"
          );
        }
        function etFileRow(fi, idx) {
          var ext = (fi.libelle || "").split(".").pop().toUpperCase();
          var owner = fi.proprietaire
            ? ((fi.proprietaire.prenom || "") +
                " " +
                (fi.proprietaire.nom || "")).trim()
            : "";
          var meta = [];
          if (ext) meta.push(esc(ext));
          if (fi.date) meta.push((fi.date || "").slice(0, 10));
          if (fi.taille) meta.push(fmtSize(fi.taille));
          if (owner) meta.push(esc(owner));
          return (
            '<div class="et-file et-card-file" data-fidx="' +
            idx +
            '"><span class="et-fic">' +
            ET_ICO.file +
            '</span><span class="et-fb"><b>' +
            esc(fi.libelle) +
            "</b><em>" +
            meta.join(" \u00b7 ") +
            '</em></span><button class="et-dl" data-fileid="' +
            esc(fi.id) +
            '" data-filename="' +
            esc(fi.libelle) +
            '" title="T\u00e9l\u00e9charger">' +
            ET_ICO.dl +
            "</button></div>"
          );
        }
        function renderItems(items, workspaceId, backFn, title, workspaceTitle) {
          var folders = items
            .filter(function (i) {
              return i.type === "folder";
            })
            .sort(function (a, b) {
              return (a.libelle || "").localeCompare(b.libelle || "", "fr");
            });
          var files = items
            .filter(function (i) {
              return i.type === "file";
            })
            .sort(function (a, b) {
              return (a.libelle || "").localeCompare(b.libelle || "", "fr");
            });
          var h = '<div class="et-app">';
          h +=
            '<aside class="et-side"><div class="et-sidehead"><button id="et-back" class="et-back">' +
            ET_ICO.back +
            "Retour</button><div class=\"et-wsname\">" +
            esc(workspaceTitle || "Espace") +
            '</div></div><div class="et-navsec">Dossiers <b>' +
            folders.length +
            '</b></div><nav class="et-nav">';
          folders.forEach(function (f, idx) {
            h +=
              '<button class="et-navitem et-nav-folder" data-idx="' +
              idx +
              '">' +
              ET_ICO.folder +
              "<span>" +
              esc(f.libelle) +
              "</span></button>";
          });
          if (!folders.length) h += '<p class="et-navempty">Aucun dossier</p>';
          h +=
            '</nav><div class="et-navsec">Fichiers <b>' +
            files.length +
            '</b></div><nav class="et-nav">';
          files.forEach(function (fi, idx) {
            h +=
              '<button class="et-navitem et-nav-file" data-fidx="' +
              idx +
              '">' +
              ET_ICO.file +
              "<span>" +
              esc(fi.libelle) +
              "</span></button>";
          });
          if (!files.length) h += '<p class="et-navempty">Aucun fichier</p>';
          h += "</nav></aside>";
          h +=
            '<div class="et-main"><div class="et-top"><div class="et-crumb"><span>' +
            esc(workspaceTitle || "Espace") +
            "</span><i>/</i><b>" +
            esc(title) +
            "</b></div><h1>" +
            esc(title) +
            '</h1><p class="et-sub">' +
            (items.length
              ? items.length + " \u00e9l\u00e9ment" + (items.length > 1 ? "s" : "")
              : "Dossier vide") +
            '</p></div><section class="et-panel">';
          if (!items.length) {
            h +=
              '<div class="et-empty"><b>Dossier vide</b><span>Aucun fichier ni dossier ici.</span></div>';
          } else {
            if (folders.length) {
              h += '<div class="et-sec">Dossiers</div><div class="et-tiles">';
              folders.forEach(function (f, idx) {
                h += etTileFolder(f, idx);
              });
              h += "</div>";
            }
            if (files.length) {
              h += '<div class="et-sec">Fichiers</div><div class="et-files">';
              files.forEach(function (fi, idx) {
                h += etFileRow(fi, idx);
              });
              h += "</div>";
            }
          }
          h += "</section></div></div>";
          render(h);
          var backBtn = document.getElementById("et-back");
          if (backBtn && backFn) backBtn.onclick = backFn;
          cont
            .querySelectorAll(".et-card-folder, .et-nav-folder")
            .forEach(function (el) {
              el.onclick = function () {
                var folderObj = folders[parseInt(el.getAttribute("data-idx"))];
                openFolderObj(
                  workspaceId,
                  folderObj,
                  function () {
                    renderItems(
                      items,
                      workspaceId,
                      backFn,
                      title,
                      workspaceTitle,
                    );
                  },
                  workspaceTitle,
                );
              };
            });
          cont.querySelectorAll(".et-card-file").forEach(function (el) {
            el.onclick = function (e) {
              if (e.target.closest(".et-dl")) return;
              var fi = files[parseInt(el.getAttribute("data-fidx"))];
              downloadFile(fi.id, fi.libelle);
            };
          });
          cont.querySelectorAll(".et-dl").forEach(function (el) {
            el.onclick = function (e) {
              e.stopPropagation();
              downloadFile(
                el.getAttribute("data-fileid"),
                el.getAttribute("data-filename"),
              );
            };
          });
          cont.querySelectorAll(".et-nav-file").forEach(function (el) {
            el.onclick = function () {
              var fi = files[parseInt(el.getAttribute("data-fidx"))];
              downloadFile(fi.id, fi.libelle);
            };
          });
        }
        function openFolderObj(workspaceId, folderObj, backFn, workspaceTitle) {
          if (
            folderObj.isLoaded &&
            folderObj.children &&
            folderObj.children.length
          ) {
            renderItems(
              folderObj.children,
              workspaceId,
              backFn,
              folderObj.libelle,
              workspaceTitle,
            );
          } else {
            render(
              '<div class="et-app"><div class="et-main"><div class="et-top"><div class="et-crumb"><span>' +
                esc(workspaceTitle || "Espace") +
                "</span><i>/</i><b>" +
                esc(folderObj.libelle) +
                '</b></div><h1>' +
                esc(folderObj.libelle) +
                '</h1><p class="et-sub">Chargement\u2026</p></div><section class="et-panel"><div class="et-tiles" id="et-skel-target">' +
                skelGrid(4) +
                "</div></section></div></div>",
            );
            fetchFolder(workspaceId, folderObj)
              .then(function (items) {
                renderItems(
                  items,
                  workspaceId,
                  backFn,
                  folderObj.libelle,
                  workspaceTitle,
                );
              })
              .catch(function (e) {
                var target = document.getElementById("et-skel-target");
                if (target)
                  target.innerHTML =
                    '<div class="et-empty"><b>Erreur</b><span>' +
                    esc(e.message) +
                    "</span></div>";
              });
          }
        }

        function openWorkspace(workspaceId, wTitle, backFn) {
          render(
            '<div class="et-app"><div class="et-main"><div class="et-top"><div class="et-crumb"><span>Espaces</span><i>/</i><b>' +
              esc(wTitle || "Espace de travail") +
              '</b></div><h1>' +
              esc(wTitle || "Espace de travail") +
              '</h1><p class="et-sub">Chargement\u2026</p></div><section class="et-panel"><div class="et-tiles" id="et-skel-target">' +
              skelGrid(6) +
              "</div></section></div></div>",
          );
          fetchFolder(workspaceId, null)
            .then(function (items) {
              var root = items[0] || { children: [] };
              renderItems(
                root.children || [],
                workspaceId,
                backFn,
                wTitle || "Espace de travail",
                wTitle,
              );
            })
            .catch(function (e) {
              var target = document.getElementById("et-skel-target");
              if (target)
                target.innerHTML =
                  '<div class="et-empty"><b>Erreur</b><span>' +
                  esc(e.message) +
                  "</span></div>";
            });
        }

        function showWorkspaces() {
          render(
            '<div class="et-app"><div class="et-main"><div class="et-top"><div class="et-crumb"><span>Espaces</span></div><h1>Espaces de travail</h1><p class="et-sub">Chargement\u2026</p></div><section class="et-panel"><div class="et-tiles" id="et-skel-target">' +
              skelGrid(6) +
              "</div></section></div></div>",
          );
          fetch(
            "https://api.ecoledirecte.com/v3/E/" +
              id +
              "/espacestravail.awp?verbe=get&typeModule=espaceTravail&v=4.101.3",
            { method: "POST", headers: H, body: makeBody({}) },
          )
            .then(function (r) {
              return r.json();
            })
            .then(function (json) {
              var spaces =
                json && json.code === 200 && Array.isArray(json.data)
                  ? json.data
                  : [];
              var mine = spaces
                .filter(function (w) {
                  return w.estMembre;
                })
                .sort(function (a, b) {
                  return (a.titre || "").localeCompare(b.titre || "", "fr");
                });
              var others = spaces
                .filter(function (w) {
                  return !w.estMembre;
                })
                .sort(function (a, b) {
                  return (a.titre || "").localeCompare(b.titre || "", "fr");
                });
              var tile = function (w) {
                var desc = decodeB64(w.resume || "");
                return (
                  '<div class="et-tile et-card-ws" data-wid="' +
                  w.id +
                  '" data-wtitle="' +
                  esc(w.titre) +
                  '"><span class="et-tile-ic">' +
                  ET_ICO.folder +
                  '</span><span class="et-tile-b"><b>' +
                  esc(w.titre || "Sans titre") +
                  "</b>" +
                  (desc
                    ? "<em>" +
                      esc(desc.slice(0, 110)) +
                      (desc.length > 110 ? "\u2026" : "") +
                      "</em>"
                    : "") +
                  "</span>" +
                  (w.ouvert ? '<span class="et-badge">Ouvert</span>' : "") +
                  '<span class="et-tile-go">' +
                  ET_ICO.chev +
                  "</span></div>"
                );
              };
              var h =
                '<div class="et-app"><div class="et-main"><div class="et-top"><div class="et-crumb"><span>Espaces</span></div><h1>Espaces de travail</h1><p class="et-sub">' +
                spaces.length +
                " espace" +
                (spaces.length > 1 ? "s" : "") +
                '</p></div><section class="et-panel">';
              if (!spaces.length) {
                h +=
                  '<div class="et-empty"><b>Aucun espace</b><span>Tu n\u2019as pas encore acc\u00e8s \u00e0 un espace de travail.</span></div>';
              } else {
                if (mine.length) {
                  h += '<div class="et-sec">Tes espaces</div><div class="et-tiles">';
                  mine.forEach(function (w) {
                    h += tile(w);
                  });
                  h += "</div>";
                }
                if (others.length) {
                  h +=
                    '<div class="et-sec">Autres espaces</div><div class="et-tiles">';
                  others.forEach(function (w) {
                    h += tile(w);
                  });
                  h += "</div>";
                }
              }
              h += "</section></div></div>";
              render(h);
              cont.querySelectorAll(".et-card-ws").forEach(function (el) {
                el.onclick = function () {
                  openWorkspace(
                    parseInt(el.getAttribute("data-wid")),
                    el.getAttribute("data-wtitle"),
                    showWorkspaces,
                  );
                };
              });
            })
            .catch(function (e) {
              var target = document.getElementById("et-skel-target");
              if (target)
                target.innerHTML =
                  '<div class="et-empty"><b>Erreur</b><span>' +
                  esc(e.message) +
                  "</span></div>";
            });
        }
        showWorkspaces();
      }

      /** Manuels numériques (API Eleves/manuelsNumeriques.awp). */
      function manuels() {
        var cont = document.getElementById("ed-content");
        if (!cont) return;
        var twoFA =
          cpt && cpt.payload && cpt.payload.twoFAToken
            ? cpt.payload.twoFAToken
            : "";
        if (!twoFA) {
          try {
            var idt2 = JSON.parse(sessionStorage.getItem("credentials"));
            if (idt2 && idt2.payload && idt2.payload.twoFAToken)
              twoFA = idt2.payload.twoFAToken;
          } catch (e) {}
        }
        var H2 = {
          "Content-Type": "application/x-www-form-urlencoded",
          "X-Token": tok,
        };
        if (twoFA) H2["2FA-Token"] = twoFA;
        cont.innerHTML =
          '<div class="ma-app"><div class="ma-main"><div class="ma-topbar"><h1>Manuels numeriques</h1><p class="ma-sub">Tes manuels scolaires et ressources numeriques</p></div><section class="ma-panel"><div id="mnList">' +
          getSkeleton("grid") +
          "</div></section></div></div>";
        fetch(
          "https://api.ecoledirecte.com/v3/Eleves/" +
            id +
            "/manuelsNumeriques.awp?verbe=get&v=4.101.4",
          {
            method: "POST",
            headers: H2,
            body: "data=" + encodeURIComponent(JSON.stringify({})),
          },
        )
          .then(function (r) {
            return r.json();
          })
          .then(function (json) {
            var books =
              json && json.code === 200 && Array.isArray(json.data)
                ? json.data
                : [];
            var wrap = document.getElementById("mnList");
            if (!wrap) return;
            if (!books.length) {
              wrap.innerHTML =
                '<div class="ma-empty">Aucun manuel disponible.</div>';
              return;
            }
            books.sort(function (a, b) {
              return (a.libelle || "").localeCompare(b.libelle || "", "fr");
            });
            var h = "";
            for (var i = 0; i < books.length; i++) {
              var b = books[i];
              var url = b.url || "";
              try {
                url = decodeURIComponent(url);
              } catch (e) {}
              if (url.indexOf("//") === 0) url = "https:" + url;
              var cover = b.urlCouverture || "";
              if (cover.indexOf("//") === 0) cover = "https:" + cover;
              var editeur = b.editeur || "";
              h +=
                '<div class="ma-card' +
                (url ? "" : " ma-off") +
                '"' +
                (url ? ' data-url="' + url.replace(/"/g, "&quot;") + '"' : "") +
                ">";
              h += '<div class="ma-card-top">';
              h +=
                '<div class="ma-icon">' +
                (cover
                  ? '<img src="' +
                    cover.replace(/"/g, "&quot;") +
                    '" alt="" onerror="this.style.display=\'none\'">'
                  : "") +
                "</div>";
              h +=
                '<div class="ma-info"><div class="ma-name">' +
                (b.libelle || "Sans titre").replace(/</g, "&lt;") +
                "</div>";
              if (editeur)
                h +=
                  '<div class="ma-desc">' +
                  editeur.replace(/</g, "&lt;") +
                  "</div>";
              h += "</div></div>";
              if (url) h += '<div class="ma-open">Ouvrir \u2192</div>';
              else h += '<div class="ma-open ma-nolink">Pas de lien</div>';
              h += "</div>";
            }
            wrap.innerHTML = h;
            wrap.querySelectorAll(".ma-card[data-url]").forEach(function (c) {
              c.addEventListener("click", function () {
                window.open(
                  this.getAttribute("data-url"),
                  "_blank",
                  "noopener",
                );
              });
            });
          })
          .catch(function (e) {
            var wrap = document.getElementById("mnList");
            if (wrap)
              wrap.innerHTML =
                '<div class="ma-empty">Erreur: ' + e.message + "</div>";
          });
      }

      /* Réglages : apparence (thème, accent, densité, animations), notes,
         noms des profs, arrondi, reset. */
      function param() {
        var cont = document.getElementById("ed-content");
        if (!cont) return;
        var saveSur = lsLire("ed_notesSur") || "20";
        var saveProf = lsLire("ed_showProfName") === "true";
        var saveRond = parseInt(lsLire("ed_roundness", "12"), 10);
        if (!isFinite(saveRond) || saveRond < 0 || saveRond > 50) saveRond = 12;
        var saveTheme = lsLire("ed_theme") || "dark";
        var saveAccent = lsLire("ed_accent") || "blue";
        var saveDensity = lsLire("ed_density") || "confort";
        var saveMotion = lsLire("ed_motion") !== "0";

        var html = '<div class="st-page">';
        html +=
          '<header class="st-head"><div class="st-headmain"><div class="st-eyebrow">R\u00e9glages</div><h1>Param\u00e8tres</h1><p class="st-sub">Apparence, notes et donn\u00e9es locales de l\u2019overlay.</p></div></header>';
        html += '<div class="st-wrap">';

        /* --- Apparence --- */
        html +=
          '<section class="st-mod"><div class="st-mod-h"><h2>Apparence</h2><span class="st-mod-x">Th\u00e8me, accent, densit\u00e9</span></div>';
        html +=
          '<div class="st-row"><div class="st-lbl"><b>Th\u00e8me</b><span>Sombre, clair, ou selon le syst\u00e8me.</span></div><div class="st-seg" id="themeChoices">';
        [
          ["dark", "Sombre"],
          ["light", "Clair"],
          ["auto", "Auto"],
        ].forEach(function (t) {
          html +=
            '<button type="button" class="st-seg-btn' +
            (saveTheme === t[0] ? " on" : "") +
            '" data-theme="' +
            t[0] +
            '">' +
            t[1] +
            "</button>";
        });
        html += "</div></div>";

        html +=
          '<div class="st-row"><div class="st-lbl"><b>Couleur d\u2019accent</b><span>Navigation, boutons et s\u00e9lections.</span></div><div class="st-swatches" id="accentSwatches">';
        [
          ["blue", "#5b8cff", "Bleu"],
          ["violet", "#8b7cf6", "Violet"],
          ["emerald", "#2fbf8f", "\u00c9meraude"],
          ["amber", "#e6a53c", "Ambre"],
          ["rose", "#ef6b8a", "Rose"],
        ].forEach(function (a) {
          html +=
            '<button type="button" class="st-swatch' +
            (saveAccent === a[0] ? " on" : "") +
            '" data-accent="' +
            a[0] +
            '" style="background:' +
            a[1] +
            '" aria-label="' +
            a[2] +
            '" title="' +
            a[2] +
            '"></button>';
        });
        html += "</div></div>";

        html +=
          '<div class="st-row"><div class="st-lbl"><b>Densit\u00e9</b><span>Compact resserre les cartes et les listes.</span></div><div class="st-seg" id="densityChoices">';
        [
          ["confort", "Confort"],
          ["compact", "Compact"],
        ].forEach(function (d) {
          html +=
            '<button type="button" class="st-seg-btn' +
            (saveDensity === d[0] ? " on" : "") +
            '" data-density="' +
            d[0] +
            '">' +
            d[1] +
            "</button>";
        });
        html += "</div></div>";

        html +=
          '<div class="st-row"><div class="st-lbl"><b>Animations</b><span>Transitions et mouvements de l\u2019interface.</span></div><label class="st-switch"><input type="checkbox" id="motionToggle" ' +
          (saveMotion ? "checked" : "") +
          '><span class="st-sl"></span></label></div></section>';

        /* --- Notes et affichage --- */
        html +=
          '<section class="st-mod"><div class="st-mod-h"><h2>Notes et affichage</h2></div>';
        html +=
          '<div class="st-row"><div class="st-lbl"><b>Masquer les noms des professeurs</b><span>Affiche la mati\u00e8re \u00e0 la place du nom.</span></div><label class="st-switch"><input type="checkbox" id="profToggle" ' +
          (saveProf ? "checked" : "") +
          '><span class="st-sl"></span></label></div>';
        html +=
          '<div class="st-row"><div class="st-lbl"><b>Tableau dans le menu</b><span>Ajoute l\u2019onglet tableau blanc \u00e0 la navigation.</span></div><label class="st-switch"><input type="checkbox" id="tableauToggle" ' +
          (lsLire("ed_showTableau") === "true" ? "checked" : "") +
          '><span class="st-sl"></span></label></div>';
        html +=
          '<div class="st-row"><div class="st-lbl"><b>Notes sur</b><span>Bar\u00e8me utilis\u00e9 pour les moyennes.</span></div><input type="number" id="notesSurInput" class="st-num" value="' +
          saveSur +
          '" step="1" min="0" max="20"></div>';
        html +=
          '<div class="st-row"><div class="st-lbl"><b>Arrondi des surfaces</b><span>Rayon des cartes et des contr\u00f4les.</span></div><span class="st-val" id="rondValLabel">' +
          saveRond +
          'px</span></div><div class="st-slider"><input type="range" id="rondSlider" class="st-range" min="0" max="50" value="' +
          saveRond +
          '"></div></section>';

        /* --- Donnees --- */
        html +=
          '<section class="st-mod"><div class="st-mod-h"><h2>Donn\u00e9es</h2></div>';
        html +=
          '<div class="st-row"><div class="st-lbl"><b>R\u00e9initialiser</b><span>Efface les r\u00e9glages et les donn\u00e9es locales.</span></div><button id="confirmReset" class="st-danger">R\u00e9initialiser</button></div>';
        html +=
          '<div class="st-row"><div class="st-lbl"><b>Informations client</b><span>Navigateur, \u00e9cran et appareil.</span></div><button id="clientInfoBtn" class="st-ghost">client info</button></div>';
        html +=
          '<div id="clientInfoText" style="display:none"></div></section>';

        html += "</div></div>";
        cont.innerHTML = html;

        /* Bascule thème / accent / densité / animations. */
        function edSyncChoix(conteneur, attribut, valeur) {
          if (!conteneur) return;
          var boutons = conteneur.querySelectorAll("[" + attribut + "]");
          for (var i = 0; i < boutons.length; i++) {
            boutons[i].classList.toggle(
              "on",
              boutons[i].getAttribute(attribut) === valeur,
            );
          }
        }
        var themeChoices = document.getElementById("themeChoices");
        if (themeChoices)
          themeChoices.addEventListener("click", function (e) {
            var cible = e.target.closest
              ? e.target.closest("[data-theme]")
              : null;
            if (!cible) return;
            var valeur = cible.getAttribute("data-theme");
            lsEcrire("ed_theme", valeur);
            edAppliquerApparence();
            edSyncChoix(themeChoices, "data-theme", valeur);
          });
        var accentSwatches = document.getElementById("accentSwatches");
        if (accentSwatches)
          accentSwatches.addEventListener("click", function (e) {
            var cible = e.target.closest
              ? e.target.closest("[data-accent]")
              : null;
            if (!cible) return;
            var valeur = cible.getAttribute("data-accent");
            lsEcrire("ed_accent", valeur);
            edAppliquerApparence();
            edSyncChoix(accentSwatches, "data-accent", valeur);
          });
        var densityChoices = document.getElementById("densityChoices");
        if (densityChoices)
          densityChoices.addEventListener("click", function (e) {
            var cible = e.target.closest
              ? e.target.closest("[data-density]")
              : null;
            if (!cible) return;
            var valeur = cible.getAttribute("data-density");
            lsEcrire("ed_density", valeur);
            edAppliquerApparence();
            edSyncChoix(densityChoices, "data-density", valeur);
          });
        var motionToggle = document.getElementById("motionToggle");
        if (motionToggle)
          motionToggle.addEventListener("change", function () {
            lsEcrire("ed_motion", this.checked ? "1" : "0");
            edAppliquerApparence();
          });

        var ciBtn = document.getElementById("clientInfoBtn");
        var ciText = document.getElementById("clientInfoText");
        if (ciBtn && ciText) {
          ciBtn.addEventListener("click", function () {
            if (ciText.style.display === "none") {
              ciText.style.display = "block";
              ciBtn.textContent = "hide client info";
            } else {
              ciText.style.display = "none";
              ciBtn.textContent = "client info";
            }
          });
          function _getOS() {
            var ua = navigator.userAgent;
            if (/Windows NT 10/.test(ua)) return "Windows 10/11";
            if (/Windows NT 6\.3/.test(ua)) return "Windows 8.1";
            if (/Windows NT 6\.2/.test(ua)) return "Windows 8";
            if (/Windows NT 6\.1/.test(ua)) return "Windows 7";
            var mac = ua.match(/Mac OS X ([\d_]+)/);
            if (mac) return "macOS " + mac[1].replace(/_/g, ".");
            var and = ua.match(/Android ([\d.]+)/);
            if (and) return "Android " + and[1];
            if (/iPhone|iPad|iPod/.test(ua)) {
              var m = ua.match(/OS ([\d_]+)/);
              return "iOS " + (m ? m[1].replace(/_/g, ".") : "");
            }
            if (/Linux/.test(ua)) return "Linux";
            return "Unknown";
          }
          function _getBrowser() {
            var ua = navigator.userAgent,
              m;
            if ((m = ua.match(/Edg\/([\d.]+)/))) return "Edge " + m[1];
            if ((m = ua.match(/OPR\/([\d.]+)/))) return "Opera " + m[1];
            if ((m = ua.match(/Chrome\/([\d.]+)/))) return "Chrome " + m[1];
            if ((m = ua.match(/Firefox\/([\d.]+)/))) return "Firefox " + m[1];
            if ((m = ua.match(/Version\/([\d.]+).*Safari/)))
              return "Safari " + m[1];
            return "Unknown";
          }
          function _getGPU() {
            try {
              var c = document.createElement("canvas");
              var gl =
                c.getContext("webgl") || c.getContext("experimental-webgl");
              if (!gl) return "N/A";
              var dbg = gl.getExtension("WEBGL_debug_renderer_info");
              return dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : "N/A";
            } catch (e) {
              return "N/A";
            }
          }

          var lines = [];
          lines.push("OS: " + _getOS());
          lines.push("Browser: " + _getBrowser());
          lines.push("Platform: " + navigator.platform);
          lines.push("Language: " + navigator.language);
          lines.push("Languages: " + (navigator.languages || []).join(", "));
          lines.push("CPU Cores: " + (navigator.hardwareConcurrency || "N/A"));
          lines.push(
            "Device Memory: " +
              (navigator.deviceMemory ? navigator.deviceMemory + " GB" : "N/A"),
          );
          lines.push("Screen: " + screen.width + "x" + screen.height);
          lines.push(
            "Available Screen: " + screen.availWidth + "x" + screen.availHeight,
          );
          lines.push("Viewport: " + innerWidth + "x" + innerHeight);
          lines.push("Pixel Ratio: " + devicePixelRatio);
          lines.push("Color Depth: " + screen.colorDepth + "-bit");
          lines.push(
            "Orientation: " +
              (screen.orientation ? screen.orientation.type : "N/A"),
          );
          lines.push(
            "Touch Support: " + ("ontouchstart" in window ? "Yes" : "No"),
          );
          lines.push(
            "Cookies Enabled: " + (navigator.cookieEnabled ? "Yes" : "No"),
          );
          lines.push("Online: " + (navigator.onLine ? "Yes" : "No"));
          lines.push(
            "Timezone: " + Intl.DateTimeFormat().resolvedOptions().timeZone,
          );
          lines.push(
            "UTC Offset: UTC" +
              (-new Date().getTimezoneOffset() / 60 >= 0 ? "+" : "") +
              -new Date().getTimezoneOffset() / 60,
          );
          lines.push("GPU: " + _getGPU());
          lines.push(
            'IP Address: <span id="ciIpValue" style="color:var(--ed-accent);">***.***.***.***</span> <span id="ciIpEye" style="cursor:pointer;user-select:none;margin-left:6px;display:inline-block;vertical-align:middle;" title="Afficher / masquer IP"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:middle;"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg></span>',
          );
          lines.push('Battery: <span id="ciBattery">Loading...</span>');
          lines.push("User Agent: " + navigator.userAgent);

          ciText.innerHTML = lines.join("<br>");

          if (navigator.getBattery) {
            navigator
              .getBattery()
              .then(function (b) {
                var el = document.getElementById("ciBattery");
                if (el)
                  el.textContent =
                    Math.round(b.level * 100) +
                    "%" +
                    (b.charging ? " (Charging)" : "");
              })
              .catch(function () {
                var el = document.getElementById("ciBattery");
                if (el) el.textContent = "N/A";
              });
          } else {
            var elB = document.getElementById("ciBattery");
            if (elB) elB.textContent = "N/A";
          }

          var ipEye = document.getElementById("ciIpEye");
          var ipVal = document.getElementById("ciIpValue");
          var ipFetched = null,
            ipShown = false;
          var bullet = "***.***.***.***";
          if (ipEye && ipVal) {
            ipEye.addEventListener("click", function () {
              if (ipShown) {
                ipVal.textContent = bullet;
                ipShown = false;
                return;
              }
              if (ipFetched) {
                ipVal.textContent = ipFetched;
                ipShown = true;
                return;
              }
              ipVal.textContent = "...";
              fetch("https://api.ipify.org?format=json")
                .then(function (r) {
                  return r.json();
                })
                .then(function (d) {
                  ipFetched = d.ip;
                  ipVal.textContent = ipFetched;
                  ipShown = true;
                })
                .catch(function () {
                  ipVal.textContent = "N/A";
                });
            });
          }
        }
        function appliquerParams() {
          var inpSur = document.getElementById("notesSurInput");
          var toggleProf = document.getElementById("profToggle");
          if (inpSur) {
            lsEcrire("ed_notesSur", inpSur.value);
            sur = inpSur.value;
          }
          if (toggleProf) {
            lsEcrire("ed_showProfName", toggleProf.checked);
            profNom = toggleProf.checked;
          }
          var tableauTab = document.getElementById("tableauToggle");
          if (tableauTab) {
            lsEcrire("ed_showTableau", tableauTab.checked);
            applyTabVisibility();
          }
          var betaT = document.getElementById("betaToggle");
          if (betaT) {
            window.__edBetaActive = betaT.checked;
          }

          applyTabVisibility();
          if (onglet === "notes") notes();
          else if (onglet === "accueil") accueil();
          else if (onglet === "carnet2") carnet2();
          else if (onglet === "devoirs") devoirs();
        }
        ["aiTabToggle", "profToggle", "tableauToggle"].forEach(function (i) {
          var el = document.getElementById(i);
          if (el) el.addEventListener("change", appliquerParams);
        });
        var betaEl = document.getElementById("betaToggle");
        if (betaEl)
          betaEl.addEventListener("change", function () {
            window.__edBetaActive = this.checked;
            updateBetaVisibility();
          });
        var surEl = document.getElementById("notesSurInput");
        if (surEl) surEl.addEventListener("change", appliquerParams);
        var slRond = document.getElementById("rondSlider");
        var lbRond = document.getElementById("rondValLabel");
        if (slRond)
          slRond.addEventListener("input", function () {
            lbRond.textContent = this.value + "px";
            appliquerRond(parseInt(this.value));
          });
        var btnConf = document.getElementById("confirmReset");
        var arme = false,
          timerConf = null;
        if (btnConf)
          btnConf.addEventListener("click", function () {
            if (!arme) {
              arme = true;
              btnConf.classList.add("armed");
              btnConf.textContent =
                "Confirmer ? Cette action est irréversible.";
              timerConf = setTimeout(function () {
                arme = false;
                btnConf.classList.remove("armed");
                btnConf.textContent = "Réinitialiser";
              }, 3000);
            } else {
              clearTimeout(timerConf);
              var keys = [];
              for (var i = 0; i < localStorage.length; i++) {
                var k = localStorage.key(i);
                if (k && k.startsWith("ed_")) keys.push(k);
              }
              keys.forEach(function (k) {
                localStorage.removeItem(k);
              });
              sessionStorage.removeItem("credentials");
              sessionStorage.removeItem("accounts");
              location.reload();
            }
          });
      }
      /* Rafraîchissement manuel des notes et visibilité des onglets. */
      async function rafraichirNotes() {
        var fab = document.getElementById("refreshFab");
        if (fab) {
          fab.style.opacity = "0.5";
          fab.style.pointerEvents = "none";
        }
        var cont = document.getElementById("ed-content");
        if (cont && onglet === "notes") cont.innerHTML = getSkeleton("grid");
        try {
          var rep = await fetchTime(
            `https://api.ecoledirecte.com/v3/eleves/${id}/notes.awp?verbe=get&v=6.17.0`,
            {
              method: "POST",
              headers: {
                "Content-Type": "application/x-www-form-urlencoded",
                "X-Token": tok,
              },
              body:
                "data=" +
                encodeURIComponent(JSON.stringify({ anneeScolaire: "" })),
            },
            5000,
          );
          var json = await rep.json(),
            nouvData = json.data || {},
            nouvNotes = nouvData.notes || [];
          for (var t in tris) tris[t].matieres = {};
          nouvNotes.forEach(function (n) {
            var cp = n.codePeriode;
            if (tris[cp]) {
              var nn = noteNum(n);
              if (nn) {
                var vo = nn.v20,
                  sub = n.libelleMatiere,
                  co = coefNote(n);
                if (!tris[cp].matieres[sub])
                  tris[cp].matieres[sub] = { somme: 0, sommeCoef: 0, nb: 0 };
                tris[cp].matieres[sub].somme += vo * co;
                tris[cp].matieres[sub].sommeCoef += co;
                tris[cp].matieres[sub].nb++;
              }
            }
          });
          for (var t in tris) {
            for (var m in tris[t].matieres) {
              var mat = tris[t].matieres[m];
              mat.moy = mat.sommeCoef > 0 ? mat.somme / mat.sommeCoef : null;
            }
          }
          notesOrig = nouvNotes;
          if (onglet === "notes") notes();
          else if (onglet === "accueil") accueil();
          majCountsSide();
          if (fab) {
            fab.style.opacity = "1";
            fab.style.pointerEvents = "auto";
          }
        } catch (e) {
          if (fab) {
            fab.style.opacity = "1";
            fab.style.pointerEvents = "auto";
          }
          alert("Erreur: " + e.message);
        }
      }
      window.rafraichirNotes = rafraichirNotes;
      var refreshFab = document.createElement("button");
      refreshFab.id = "refreshFab";
      refreshFab.className = "btn-ed primary";
      refreshFab.style.cssText +=
        "position:fixed;bottom:24px;right:24px;width:48px;height:48px;border-radius:50%;font-size:20px;z-index:100000;display:flex;align-items:center;justify-content:center;opacity:0;transform:scale(0.8);transition:opacity .25s ease,transform .25s ease;pointer-events:none;padding:0;";
      refreshFab.innerHTML = "\u21bb";
      refreshFab.onclick = function () {
        window.rafraichirNotes();
      };
      document.body.appendChild(refreshFab);
      window.montrerRefresh = function (show) {
        var fab = document.getElementById("refreshFab");
        if (fab) {
          if (show) {
            fab.style.opacity = "1";
            fab.style.transform = "scale(1)";
            fab.style.pointerEvents = "auto";
          } else {
            fab.style.opacity = "0";
            fab.style.transform = "scale(0.8)";
            fab.style.pointerEvents = "none";
          }
        }
      };
      function updateBetaVisibility() {
        var show = window.__edBetaActive === true;
        ["manuels", "espaces", "mesapplis"].forEach(function (tab) {
          document
            .querySelectorAll('.tab-btn[data-tab="' + tab + '"]')
            .forEach(function (btn) {
              btn.style.display = show ? "flex" : "none";
            });
        });
      }

      /** Affiche ou masque les onglets optionnels (tableau, beta). */
      function applyTabVisibility() {
        var betaOn = window.__edBetaActive === true;
        var tableauOn = lsLire("ed_showTableau") === "true";
        document.querySelectorAll("#ed-widget .tab-btn").forEach(function (b) {
          var t = b.getAttribute("data-tab");
          if (t === "manuels" || t === "espaces" || t === "mesapplis")
            b.style.display = betaOn ? "" : "none";
          if (t === "board") b.style.display = tableauOn ? "" : "none";
        });
      }
      function afficherContenu() {
        sauvegarderScroll();

        if (onglet === "accueil") {
          accueil();
          window.montrerRefresh(true);
        } else if (onglet === "notes") {
          notes();
          window.montrerRefresh(true);
        } else if (onglet === "devoirs") {
          try {
            devoirs();
          } catch (e) {
            console.error("Devoirs error:", e);
          }
          window.montrerRefresh(false);
        } else if (onglet === "carnet2") {
          carnet2();
          window.montrerRefresh(false);
        } else if (onglet === "viescolaire") {
          vieScolaire();
          window.montrerRefresh(false);
        } else if (onglet === "messagerie") {
          messagerie();
          window.montrerRefresh(false);
        } else if (onglet === "board") {
          board();
          window.montrerRefresh(false);
        } else if (onglet === "apilog") {
          apiLog();
          window.montrerRefresh(false);
        } else if (onglet === "settings") {
          param();
          window.montrerRefresh(false);
        } else if (onglet === "edt") {
          edt();
          window.montrerRefresh(false);
        }
        restaurerScroll();
      }
      /* Icônes (data URI) de la barre latérale. */
      var iconeAccueil =
        "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIyNCIgaGVpZ2h0PSIyNCIgdmlld0JveD0iMCAwIDI0IDI0IiBmaWxsPSJub25lIiBzdHJva2U9IiNmZmZmZmYiIHN0cm9rZS13aWR0aD0iMiIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIiBzdHJva2UtbGluZWpvaW49InJvdW5kIj48cGF0aCBkPSJNMTUgMjF2LThhMSAxIDAgMCAwLTEtMWgtNGExIDEgMCAwIDAtMSAxdjgiLz48cGF0aCBkPSJNMyAxMGEyIDIgMCAwIDEgLjcwOS0xLjUyOGw3LTZhMiAyIDAgMCAxIDIuNTgyIDBsNyA2QTIgMiAwIDAgMSAyMSAxMHY5YTIgMiAwIDAgMS0yIDJINWEyIDIgMCAwIDEtMi0yeiIvPjwvc3ZnPg==";
      var iconeNotes =
        "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIyNCIgaGVpZ2h0PSIyNCIgdmlld0JveD0iMCAwIDI0IDI0IiBmaWxsPSJub25lIiBzdHJva2U9IiNmZmZmZmYiIHN0cm9rZS13aWR0aD0iMiIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIiBzdHJva2UtbGluZWpvaW49InJvdW5kIj48cGF0aCBkPSJNMTEgNWgxMCIvPjxwYXRoIGQ9Ik0xMSAxMmgxMCIvPjxwYXRoIGQ9Ik0xMSAxOWgxMCIvPjxwYXRoIGQ9Ik00IDRoMXY1Ii8+PHBhdGggZD0iTTQgOWgyIi8+PHBhdGggZD0iTTYuNSAyMEgzLjRjMC0xIDIuNi0xLjkyNSAyLjYtMy41YTEuNSAxLjUgMCAwIDAtMi42LTEuMDIiLz48L3N2Zz4=";
      var iconeDevoirs =
        "data:image/svg+xml;utf8," +
        encodeURIComponent(
          '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>',
        );
      var iconeEdt =
        "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIyNCIgaGVpZ2h0PSIyNCIgdmlld0JveD0iMCAwIDI0IDI0IiBmaWxsPSJub25lIiBzdHJva2U9IiNmZmZmZmYiIHN0cm9rZS13aWR0aD0iMiIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIiBzdHJva2UtbGluZWpvaW49InJvdW5kIj48cGF0aCBkPSJNMTYgMTR2Mi4ybDEuNiAxIi8+PHBhdGggZD0iTTE2IDJ2NCIvPjxwYXRoIGQ9Ik0yMSA3LjVWNmEyIDIgMCAwIDAtMi0ySDVhMiAyIDAgMCAwLTIgMnYxNGEyIDIgMCAwIDAgMiAyaDMuNSIvPjxwYXRoIGQ9Ik0zIDEwaDUiLz48cGF0aCBkPSJNOCAydjQiLz48Y2lyY2xlIGN4PSIxNiIgY3k9IjE2IiByPSI2Ii8+PC9zdmc+";
      var iconeCarnet2 =
        "data:image/svg+xml;utf8," +
        encodeURIComponent(
          '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M9 8h7"/><path d="M8 12h6"/><path d="M11 16h5"/></svg>',
        );
      var iconeVie =
        "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIyNCIgaGVpZ2h0PSIyNCIgdmlld0JveD0iMCAwIDI0IDI0IiBmaWxsPSJub25lIiBzdHJva2U9IiNmZmZmZmYiIHN0cm9rZS13aWR0aD0iMiIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIiBzdHJva2UtbGluZWpvaW49InJvdW5kIj48cGF0aCBkPSJNMiA2aDQiLz48cGF0aCBkPSJNMiAxMGg0Ii8+PHBhdGggZD0iTTIgMTRoNCIvPjxwYXRoIGQ9Ik0yIDE4aDQiLz48cmVjdCB3aWR0aD0iMTYiIGhlaWdodD0iMjAiIHg9IjQiIHk9IjIiIHJ4PSIyIi8+PHBhdGggZD0iTTE1IDJ2MjAiLz48cGF0aCBkPSJNMTUgN2g1Ii8+PHBhdGggZD0iTTE1IDEyaDUiLz48cGF0aCBkPSJNMTUgMTdoNSIvPjwvc3ZnPg==";
      var iconeMessages =
        "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIyNCIgaGVpZ2h0PSIyNCIgdmlld0JveD0iMCAwIDI0IDI0IiBmaWxsPSJub25lIiBzdHJva2U9IiNmZmZmZmYiIHN0cm9rZS13aWR0aD0iMiIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIiBzdHJva2UtbGluZWpvaW49InJvdW5kIj48cGF0aCBkPSJtMjIgNy04Ljk5MSA1LjcyN2EyIDIgMCAwIDEtMi4wMDkgMEwyIDciLz48cmVjdCB4PSIyIiB5PSI0IiB3aWR0aD0iMjAiIGhlaWdodD0iMTYiIHJ4PSIyIi8+PC9zdmc+";
      var iconeBoard =
        "data:image/svg+xml;utf8," +
        encodeURIComponent(
          '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="9" height="9" rx="2"/><rect x="14" y="14" width="7" height="7" rx="1.5"/><path d="M12 8h5a2 2 0 0 1 2 2v4"/><path d="M8 12v5a2 2 0 0 0 2 2h4"/></svg>',
        );
      var iconeEspaces =
        "data:image/svg+xml;utf8," +
        encodeURIComponent(
          '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="16" y="16" width="6" height="6" rx="1"/><rect x="2" y="16" width="6" height="6" rx="1"/><rect x="9" y="2" width="6" height="6" rx="1"/><path d="M5 16v-3a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v3"/><path d="M12 12V8"/></svg>',
        );
      var iconeMesApplis =
        "data:image/svg+xml;utf8," +
        encodeURIComponent(
          '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="7" height="18" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/></svg>',
        );
      var iconeManuels =
        "data:image/svg+xml;utf8," +
        encodeURIComponent(
          '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>',
        );
      var iconeParam =
        "data:image/svg+xml;utf8," +
        encodeURIComponent(
          '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/></svg>',
        );
      /* 07. Feuille de style globale + coquille HTML de l'overlay.
         Le thème unifié se trouve en fin de <style>. */
      widget.innerHTML = `
<style>
@import url('https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&family=Inter:wght@400;500;600;700&family=Manrope:wght@400;500;600;700;800&display=swap');
* { margin:0; padding:0; box-sizing:border-box; }
body { font-family: 'Space Grotesk', system-ui, sans-serif; }
#ed-widget { background-color:var(--bg); color:var(--text); font-family: 'Space Grotesk', system-ui, sans-serif; -webkit-font-smoothing: antialiased; }
.m-container { padding:24px 28px; margin-left:260px; transition:margin-left 0.3s cubic-bezier(.15,.83,.66,1); position:relative; z-index:1; }
#ed-side-nav { position:fixed; left:0; top:0; bottom:0; width:260px; background:var(--surface); display:flex; flex-direction:column; z-index:260; overflow:hidden; border-right:1px solid var(--line); transition:width 0.3s cubic-bezier(.15,.83,.66,1), transform 0.32s cubic-bezier(.15,.83,.66,1); }
.side-head { display:flex; align-items:center; justify-content:space-between; padding:14px 12px; gap:8px; }
.side-toggle { width:36px; height:36px; border-radius:50%; background:var(--surface-2); border:1px solid var(--line); color:var(--muted); display:flex; align-items:center; justify-content:center; cursor:pointer; flex-shrink:0; transition:background 0.2s; padding:0; }
.side-toggle:hover { background:var(--surface-2); }
#ed-side-nav .tab-bar { flex-direction:column; align-items:stretch; background:transparent !important; margin:0; padding:8px; gap:2px; border:none !important; border-radius:0 !important; flex:1; overflow-y:auto; display:flex; }
#ed-side-nav .tab-btn { justify-content:flex-start; color:var(--text-2); font-size:13.5px; font-weight:500; padding:10px 12px; border-radius:10px; border:none; background:transparent; width:100%; display:flex; align-items:center; gap:11px; cursor:pointer; transition:background 0.2s; white-space:nowrap; font-family:'Inter',system-ui,sans-serif; }
#ed-side-nav .tab-btn:hover { background:var(--surface); }
#ed-side-nav .tab-btn.active { background:var(--surface-2); color:var(--accent-2); font-weight:600; }
#ed-side-nav .tab-btn img { filter:brightness(0); opacity:0.5; flex-shrink:0; }
#ed-side-nav .tab-btn.active img { opacity:1; }
.btn-label { white-space:nowrap; overflow:hidden; }
.side-count { margin-left:auto; font-size:10.5px; font-weight:500; color:var(--muted); }
#ed-side-nav .tab-btn.active .side-count { color:var(--accent-2); }
.side-user { display:flex; align-items:center; gap:10px; padding:14px 12px; border-top:1px solid var(--line); cursor:pointer; transition:background 0.2s; }
.side-user:hover { background:var(--surface); }
.side-avatar { width:34px; height:34px; border-radius:50%; background:var(--surface-2); border:1px solid var(--accent-border); color:var(--accent-2); display:flex; align-items:center; justify-content:center; font-weight:700; font-size:13px; flex-shrink:0; margin-left:6px; }
.side-user-name { color:var(--text); font-size:14px; font-weight:600; white-space:nowrap; overflow:hidden; }
#ed-menu-fab { position:fixed; top:14px; left:14px; width:44px; height:44px; border-radius:50%; background:var(--hover); border:1px solid var(--line); display:none; align-items:center; justify-content:center; cursor:pointer; z-index:300; color:var(--text); padding:0; }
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
#ed-widget.nav-collapsed .side-avatar { margin:0; }}
#ed-widget .mi{width:16px;height:16px;stroke:currentColor;fill:none;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round;flex-shrink:0}
#ed-widget .mi.sm{width:12px;height:12px}
.light-wrap{margin:-24px -28px;min-height:calc(100vh - 48px);padding:24px 28px;background:var(--bg);font-family:'Inter',system-ui,sans-serif;color:var(--text);}
@media(max-width:768px){.light-wrap{margin:-70px -14px -14px;padding:70px 14px 14px;}}
.mui-dot{width:8px;height:8px;border-radius:50%;flex-shrink:0;display:inline-block;}
.selector-container { margin-bottom:20px; }
.trimester-selector { background:var(--surface); border-radius:14px; padding:6px; display:flex; gap:6px; border:1px solid var(--line); }
.trimester-option { flex:1; padding:12px; text-align:center; font-size:13px; font-weight:500; color:var(--muted); background:transparent; border:none; border-radius:7px; cursor:pointer; transition: all 0.25s cubic-bezier(.15,.83,.66,1); }
.trimester-option.active { background:var(--hover); color:var(--text); border:1px solid var(--line-strong); }
.eyebrow { font-size:10.5px; letter-spacing:0.14em; text-transform:uppercase; color:var(--muted); margin-bottom:6px; font-family: 'JetBrains Mono', monospace; }








.card-title { color:var(--muted); font-size:10.5px; margin-bottom:12px; text-transform:uppercase; letter-spacing:0.14em; font-family: 'JetBrains Mono', monospace; }

.task-card { background:var(--surface); border-radius:14px; padding:14px; margin-bottom:10px; border:1px solid var(--line); }

.empty-state { text-align:center; padding:48px 20px; background:var(--surface); border-radius:14px; border:1px solid var(--line); }
.empty-state p { color:var(--muted); font-size:15px; }












.check{display:flex;align-items:center;gap:8px;font-size:13px;color:var(--muted);cursor:pointer;position:relative; margin-bottom:12px;}
.check input{position:absolute;opacity:0}
.check .box{width:16px;height:16px;border-radius:4px;border:1px solid var(--line-strong);background:var(--bg-deep);display:grid;place-items:center;color:var(--text);transition:all .25s cubic-bezier(.15,.83,.66,1)}
.check .box svg{opacity:0;transform:scale(.4);transition:all .25s cubic-bezier(.15,.83,.66,1)}
.check input:checked ~ .box{background:var(--surface-2);border-color:var(--hover);}
.check input:checked ~ .box svg{opacity:1;transform:scale(1)}
.check:hover{color:var(--text)}
.btn-ed { position:relative; display:inline-flex; align-items:center; gap:8px; cursor:pointer; font:500 13px/1 'Space Grotesk', sans-serif; color:var(--text); padding:11px 16px; border-radius:7px; border:1px solid var(--line-strong); background:var(--hover); transition:border-color 0.25s, background 0.25s; }
.btn-ed:hover { border-color:var(--hover); background:var(--hover); }
.btn-ed.primary { background:var(--accent); color:#fff; }
.btn-ed.ghost { background:var(--hover); border-color:var(--line); }
.btn-ed.sm { padding:8px 12px; font-size:12px; }
.btn-ed.danger { color:var(--text); border-color:var(--line-strong); }


@media(max-width:768px){
.m-container { margin-left:0 !important; padding:70px 14px 14px; }
#ed-menu-fab { display:flex; }
#ed-widget.nav-open #ed-menu-fab { display:none; }
#ed-side-nav { width:280px; transform:translateX(-100%); }
#ed-side-nav.open { transform:translateX(0); }}
.cdt-cal-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;padding:0 6px;}
.cdt-cal-head span{font-size:14px;font-weight:600;color:var(--text-2);}
.cdt-cal-head button{background:none;border:none;cursor:pointer;color:var(--text-2);display:flex;padding:4px;}
.cdt-cal-grid{display:grid;grid-template-columns:repeat(7,1fr);row-gap:10px;text-align:center;}
.cdt-dow{font-size:11px;font-weight:600;color:var(--accent-2);}
.cdt-day{font-size:13px;color:var(--text-2);width:32px;height:32px;display:flex;align-items:center;justify-content:center;margin:0 auto;border-radius:50%;cursor:pointer;transition:.2s;}
.cdt-day.dim{color:var(--muted);cursor:default;}
.cdt-day.att{color:var(--accent-2);font-weight:600;}
.cdt-day.today{background:var(--accent);color:#fff;font-weight:600;}
.cdt-day.selected{background:var(--surface-3);color:var(--text);font-weight:600;}
.cdt-day:not(.dim):hover{background:var(--accent-bg);}
#edtDayBody{position:relative;}
.vs-event{display:flex;gap:14px;background:var(--bg);border:1px solid var(--line-strong);border-radius:12px;padding:16px;margin-bottom:12px;cursor:pointer;transition:.2s;}
.vs-event:hover{border-color:var(--line-strong);}
.vs-ev-icon{width:38px;height:38px;border-radius:10px;background:var(--surface-2);color:var(--accent-2);display:grid;place-items:center;flex-shrink:0;}
.vs-ev-mid{flex:1;min-width:0;}
.vs-event.open .vs-ev-preview{display:none;}
.vs-event.open .vs-ev-full{display:block;}
.vs-ev-right{text-align:right;flex-shrink:0;}
.vs-ev-right b{font-size:12.5px;color:var(--text);}
.vs-ev-right span{display:block;font-size:10.5px;color:var(--muted);margin-top:3px;}
.cdt-details-text img{max-width:100%;height:auto;max-height:300px;border-radius:8px;}
.cdt-details-text{word-wrap:break-word;overflow-wrap:break-word;}
#ed-side-nav{background:var(--bg-deep) !important;border-right:1px solid var(--line-strong) !important;}
.side-head{justify-content:flex-end !important;}
.side-toggle{background:var(--line) !important;border-color:var(--line-strong) !important;color:var(--text-2) !important;}
#ed-side-nav .tab-btn{color:var(--muted) !important;}
#ed-side-nav .tab-btn:hover{background:var(--bg) !important;}
#ed-side-nav .tab-btn.active{background:var(--surface-2) !important;color:#fff !important;}
#ed-side-nav .tab-btn img{filter:brightness(0) invert(1) !important;opacity:0.7 !important;order:2;margin-left:auto;}
#ed-side-nav .tab-btn.active img{opacity:1 !important;}
#ed-side-nav .tab-btn .btn-label{order:1;}
#ed-side-nav .tab-btn .side-count{order:1;margin-left:8px;margin-right:auto;}
#ed-widget.nav-collapsed .tab-btn img{margin-left:0;order:0;}
.side-user{cursor:default !important;}
.side-user:hover{background:transparent !important;}
.side-avatar{background:var(--surface-2) !important;border-color:var(--line-strong) !important;color:var(--accent-2) !important;}
.side-user-name{color:var(--text-2) !important;}
.wb-app{margin:-24px -28px;min-height:calc(100vh - 48px);display:flex;flex-direction:column;background:var(--bg-deep);}
.wb-top{display:flex;align-items:center;gap:8px;padding:10px 14px;background:var(--surface);border-bottom:1px solid var(--line);flex-wrap:wrap;}
.wb-top h1{font-size:15px;font-weight:700;color:var(--text);margin-right:8px;}
.wb-top label{font-size:11px;color:var(--muted);}
.wb-btn{background:var(--surface-3);border:1px solid var(--line-strong);color:var(--text);border-radius:8px;padding:6px 10px;font-size:12px;cursor:pointer;font-family:inherit;}
.wb-btn:hover{background:var(--surface-2);}
.wb-btn.sel{background:var(--accent);border-color:var(--accent);color:#fff;}
.wb-sep{width:1px;height:20px;background:var(--line-strong);margin:0 4px;}
.wb-linkbar{display:none;align-items:center;gap:6px;background:var(--surface-3);border:1px solid var(--line-strong);border-radius:10px;padding:4px 8px;}
.wb-linkbar input[type="color"]{width:26px;height:22px;border:none;background:none;cursor:pointer;padding:0;}
.wb-canvas{flex:1;position:relative;overflow:hidden;background-color:var(--bg);background-image:radial-gradient(var(--line) 1px, transparent 1px);background-size:24px 24px;cursor:grab;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;}
.wb-canvas:active{cursor:grabbing;}
.wb-world{position:absolute;left:0;top:0;transform-origin:0 0;}
.wb-svg{position:absolute;left:0;top:0;width:1px;height:1px;overflow:visible;pointer-events:none;}
.wb-hit{pointer-events:stroke;cursor:pointer;}
.wb-vis{pointer-events:none;}
.wb-vis.sel{filter:drop-shadow(0 0 4px #fff);}
.wb-note{position:absolute;border-radius:6px;cursor:grab;user-select:none;-webkit-user-select:none;touch-action:none;}
.wb-note.linking{outline:3px dashed var(--accent);}
.wb-txt{width:100%;height:100%;padding:10px;font-size:14px;color:var(--text);outline:none;overflow:hidden;white-space:pre-wrap;word-break:break-word;cursor:inherit;}
.wb-txt:empty:before{content:"\u270e pour ecrire";color:var(--faint);font-size:11px;}
.wb-bar{position:absolute;top:-30px;left:0;display:none;gap:4px;align-items:center;background:var(--surface);border:1px solid var(--line-strong);border-radius:8px;padding:3px 5px;z-index:5;}
.wb-note:hover .wb-bar, .wb-note.showbar .wb-bar{display:flex;}
.wb-bar button{background:none;border:none;color:var(--text);font-size:12px;cursor:pointer;padding:2px 4px;}
.wb-bar input[type="color"]{width:22px;height:20px;border:none;background:none;cursor:pointer;padding:0;}
.wb-rz{position:absolute;right:0;bottom:0;width:18px;height:18px;cursor:nwse-resize;background:linear-gradient(135deg,transparent 50%, rgba(0,0,0,0.4) 50%);}
@media(max-width:768px){.wb-app{margin:-70px -14px -14px;}}

.ma-app{display:flex;min-height:calc(100vh - 48px);margin:-24px -28px;background:var(--bg);font-family:'Manrope','Inter',system-ui,sans-serif;color:var(--text);}
.ma-main{flex:1;display:flex;flex-direction:column;min-width:0;padding:16px 18px;}
.ma-topbar{padding:4px 4px 18px;}
.ma-topbar h1{font-size:18px;font-weight:700;}
.ma-sub{font-size:12.5px;color:var(--muted);margin-top:6px;}
.ma-panel{flex:1;background:var(--bg);border-radius:14px;padding:18px;overflow-y:auto;}
#maList{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:14px;align-content:start;}
.ma-card{background:var(--bg);border:1px solid var(--line-strong);border-radius:12px;padding:16px;cursor:pointer;transition:.2s;display:flex;flex-direction:column;gap:12px;}
.ma-card:hover{border-color:var(--line-strong);background:var(--surface-2);}
.ma-card.ma-off{opacity:.5;cursor:default;}
.ma-card.ma-off:hover{border-color:var(--line-strong);background:var(--bg);}
.ma-card-top{display:flex;gap:14px;align-items:flex-start;}
.ma-icon{width:52px;height:52px;border-radius:10px;background:var(--surface-2);display:flex;align-items:center;justify-content:center;flex-shrink:0;overflow:hidden;}
.ma-icon img{max-width:100%;max-height:100%;object-fit:contain;}
.ma-info{flex:1;min-width:0;}
.ma-name{font-size:14px;font-weight:700;color:var(--text);line-height:1.3;margin-bottom:6px;}
.ma-desc{font-size:11.5px;color:var(--muted);line-height:1.5;overflow:hidden;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;}
.ma-open{font-size:12px;font-weight:600;color:var(--accent-2);text-align:right;}
.ma-open.ma-nolink{color:var(--muted);}
.ma-empty{text-align:center;color:var(--muted);font-size:13px;padding:40px 10px;grid-column:1/-1;}
@keyframes edSkl{0%{background-position:200% 0}100%{background-position:-200% 0}}
.ed-skl{background-size:200% 100%;animation:edSkl 1.3s linear infinite;border-radius:8px;}

@media(max-width:768px){.ma-app{margin:-70px -14px -14px;}#maList{grid-template-columns:1fr;}}

@keyframes shimmer { 0% { background-position: -200% 0; } 100% { background-position: 200% 0; } }
.skel-wrap { padding: 20px; }
.skel-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 16px; }
.skel-card { background: var(--surface); border-radius: 14px; padding: 20px; border: 1px solid var(--hover); }
.skel-line { height: 12px; background: linear-gradient(90deg, var(--surface-2) 25%, var(--surface-2) 50%, var(--surface-2) 75%); background-size: 200% 100%; animation: shimmer 1.5s infinite; border-radius: 6px; margin-bottom: 12px; }
.skel-line.title { height: 20px; width: 60%; margin-bottom: 16px; }
.skel-line.short { width: 40%; }
.skel-line.tiny { width: 20%; height: 8px; }
.skel-block { height: 120px; background: linear-gradient(90deg, var(--surface-2) 25%, var(--surface-2) 50%, var(--surface-2) 75%); background-size: 200% 100%; animation: shimmer 1.5s infinite; border-radius: 8px; margin-bottom: 12px; }
/* EDT Specific Skeleton */
.edt-skel-week { display: grid; grid-template-columns: repeat(7, 1fr); gap: 8px; height: 100%; min-height: 400px; }
@media(max-width: 900px) { .edt-skel-week { grid-template-columns: repeat(7, minmax(80px, 1fr)); overflow-x: auto; }}
.cdt-details-panel{max-height:0;overflow:hidden;opacity:0;transition:max-height .3s,opacity .2s,margin-top .3s;padding:0;}
.cdt-details-panel.open{max-height:350px;opacity:1;margin-top:12px;padding:12px 0 2px;}
.cdt-details-content{background:var(--surface-2);border-radius:10px;padding:13px 14px;color:var(--text-2);font-size:12px;line-height:1.6;display:flex;align-items:flex-start;gap:10px;}
.cdt-details-content strong{color:var(--text-2);flex-shrink:0;}
.cdt-details-text{flex:1;white-space:pre-line;}
.nt-hex{width:46px;height:50px;display:grid;place-items:center;clip-path:polygon(50% 0,94% 25%,94% 75%,50% 100%,6% 75%,6% 25%);background:var(--nt-lvl,var(--muted));color:#fff;position:relative;}
.nt-hex::after{content:'';position:absolute;top:3px;right:3px;bottom:3px;left:3px;clip-path:polygon(50% 0,94% 25%,94% 75%,50% 100%,6% 75%,6% 25%);background:var(--line-strong);}
.nt-hex b{position:relative;z-index:1;font-size:10.5px;font-weight:800;letter-spacing:-.02em;}
.nt-hex.sm{width:38px;height:42px;}
.nt-hex.sm b{font-size:9.5px;}
.nt-hex.lg{width:70px;height:77px;}
.nt-hex.lg b{font-size:16px;}
/* Échelle de notes : quatre paliers, uniquement des jetons du thème. */
.nt-lvl-0{--nt-lvl:var(--muted);}
.nt-lvl-1{--nt-lvl:var(--success);}
.nt-lvl-2{--nt-lvl:var(--accent);}
.nt-lvl-3{--nt-lvl:var(--warning);}
.nt-lvl-4{--nt-lvl:var(--danger);}
.nt-chip{display:inline-flex;align-items:center;gap:5px;padding:4px 9px;border-radius:999px;background:var(--surface);border:1px solid var(--line);font-size:11.5px;font-weight:600;color:var(--text-2);}
.nt-chip i{width:7px;height:7px;border-radius:50%;display:inline-block;background:var(--nt-lvl,var(--muted));}
.nt-chip small{font-size:9.5px;color:var(--muted);font-weight:500;}
.nt-chip.sim{border-style:dashed;background:var(--surface);}
.nt-chip.more{background:var(--surface-2);border-color:transparent;color:var(--accent-2);}
.nt-chip.off{opacity:.4;text-decoration:line-through;}
.nt-bt{position:relative;height:16px;border-radius:9px;background:var(--surface-2);}
.nt-btn{display:inline-flex;align-items:center;gap:7px;cursor:pointer;padding:10px 16px;border-radius:12px;border:1.5px solid var(--accent-border);color:var(--accent-2);background:var(--surface);font:600 12.5px/1 'Inter',system-ui,sans-serif;user-select:none;transition:.2s;-webkit-tap-highlight-color:transparent;}
.nt-btn:hover{background:var(--surface-2);}
.nt-btn.solid{background:var(--accent);color:#fff;border-color:transparent;}
.nt-btn.danger{border-color:rgba(255,107,107,.40);color:var(--danger);}
.nt-btn.danger:hover{background:rgba(255,107,107,.14);}
.nt-btn.ghost{border-color:var(--line-strong);color:var(--muted);}
.nt-gv span.nt-tag{margin-left:8px;}
.nt-tag{font-size:9.5px;font-weight:700;background:var(--surface-2);color:var(--muted);padding:2px 7px;border-radius:999px;vertical-align:middle;}
#ed-widget{--sw:min(72vw,300px);}
#ed-side-nav{background:var(--bg-deep) !important;border-right:none !important;border-radius:0 !important;z-index:1 !important;}
#ed-side-nav .side-user{border-top:none !important;}
#ed-widget #ed-side-nav .tab-btn{border-radius:12px !important;}
#ed-widget #ed-side-nav .side-toggle{border-radius:50% !important;}
.m-container{position:absolute !important;top:10px;right:10px;bottom:10px;left:270px;margin:0 !important;overflow:auto;border-radius:28px;background:var(--bg);z-index:2;-webkit-overflow-scrolling:touch;transition:left .3s cubic-bezier(.15,.83,.66,1),transform .38s cubic-bezier(.2,.8,.2,1),top .38s cubic-bezier(.2,.8,.2,1),bottom .38s cubic-bezier(.2,.8,.2,1),border-radius .38s;}
#ed-widget.nav-collapsed .m-container{left:74px !important;}
@media(max-width:768px){
#ed-side-nav{width:var(--sw) !important;transform:none !important;}
.m-container{left:0 !important;right:0;top:0;bottom:0;border-radius:0;}
#ed-widget.nav-open .m-container{transform:translateX(var(--sw));top:12px;bottom:12px;border-radius:28px;}
#ed-side-overlay{display:block;left:var(--sw);background:rgba(0,0,0,.28);backdrop-filter:none;-webkit-backdrop-filter:none;z-index:3;}}
@media(max-width:700px){}
.cdt-details-text img { max-width: 100%; height: auto; max-height: 300px; object-fit: contain; border-radius: 8px; }
.cdt-details-text { word-wrap: break-word; overflow-wrap: break-word; }
/* messagerie full */
.m-container.mui-mode{padding:0 !important;overflow:hidden;}
.m-container.mui-mode #ed-content{height:100%;}
.m-container.mui-mode .light-wrap{margin:0;padding:0;min-height:0;height:100%;background:var(--surface);}
@media(max-width:768px){.m-container.mui-mode{padding-top:64px !important;}}
/* centered sidebar icons */
#ed-widget.nav-collapsed .side-head{justify-content:center !important;padding:14px 0;}
#cdtListe{margin:0;min-width:0;}
.cdt-details-panel{flex:0 0 100%;width:100%;}
@media(max-width:1280px){#cdtListe{grid-column:1/-1;}}

/* ============================================================================
   REFONTE VISUELLE — système de design unifié
   ----------------------------------------------------------------------------
   Objectif : une interface sobre, moderne et homogène.
   - un seul fond quasi noir (#0b0d10), des surfaces discrètes et des bordures
     de 1 px : plus aucun dégradé décoratif ni ombre portée lumineuse ;
   - un accent bleu unique, utilisé avec parcimonie (navigation active,
     boutons principaux, sélection, focus) ;
   - une échelle typographique et des rayons communs à toutes les vues.
   Cette couche se contente de surcharger le style ; la mise en page et la
   logique des vues restent inchangées.
   ========================================================================== */
/* Jetons de thème posés sur <html> : les modales ajoutées hors du widget
   (document.body) profitent ainsi des mêmes couleurs. */
:root{
  --ed-bg:#0b0d10;
  --ed-bg-deep:#08090c;
  --ed-surface:#14171d;
  --ed-surface-2:#1a1e26;
  --ed-surface-3:#22272f;
  --ed-line:rgba(255,255,255,.08);
  --ed-line-strong:rgba(255,255,255,.15);
  --ed-hover:rgba(255,255,255,.045);
  --ed-text:#e9ecf1;
  --ed-text-2:#b0b8c4;
  --ed-muted:#828b99;
  --ed-faint:#5f6875;
  --ed-accent:#5b8cff;
  --ed-accent-2:#9db4ff;
  --ed-accent-bg:rgba(91,140,255,.13);
  --ed-accent-border:rgba(91,140,255,.38);
  --ed-success:#3ecf8e;
  --ed-warning:#e2b05e;
  --ed-danger:#f07f87;
  --ed-r-lg:16px;
  --ed-r:12px;
  --ed-r-sm:9px;
  --ed-card-shadow:none;
  --ed-font:'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',system-ui,sans-serif;
}
:root[data-ed-theme="light"]{
  --ed-bg:#f5f6f8;
  --ed-bg-deep:#eceef2;
  --ed-surface:#ffffff;
  --ed-surface-2:#f3f5f8;
  --ed-surface-3:#e9edf2;
  --ed-line:rgba(17,24,39,.09);
  --ed-line-strong:rgba(17,24,39,.16);
  --ed-hover:rgba(17,24,39,.045);
  --ed-text:#141922;
  --ed-text-2:#3f4855;
  --ed-muted:#68717f;
  --ed-faint:#98a1ad;
  --ed-accent:#3e63dd;
  --ed-accent-2:#2f52c4;
  --ed-accent-bg:rgba(62,99,221,.10);
  --ed-accent-border:rgba(62,99,221,.35);
  --ed-success:#14855a;
  --ed-warning:#a76b12;
  --ed-danger:#c43b46;
  --ed-card-shadow:0 1px 2px rgba(16,24,40,.04), 0 1px 3px rgba(16,24,40,.05);
}
#ed-widget{
  --bg:var(--ed-bg);
  --bg-deep:var(--ed-bg-deep);
  --surface:var(--ed-surface);
  --surface-2:var(--ed-surface-2);
  --surface-3:var(--ed-surface-3);
  --line:var(--ed-line);
  --line-strong:var(--ed-line-strong);
  --hover:var(--ed-hover);
  --text:var(--ed-text);
  --text-2:var(--ed-text-2);
  --muted:var(--ed-muted);
  --faint:var(--ed-faint);
  --accent:var(--ed-accent);
  --accent-2:var(--ed-accent-2);
  --accent-bg:var(--ed-accent-bg);
  --accent-border:var(--ed-accent-border);
  --success:var(--ed-success);
  --warning:var(--ed-warning);
  --danger:var(--ed-danger);
  --r-xl:calc(var(--ed-r-lg) + 4px);
  --r-lg:var(--ed-r-lg);
  --r:var(--ed-r);
  --r-sm:var(--ed-r-sm);
  --card-shadow:var(--ed-card-shadow);
  --font:var(--ed-font);
  background:var(--bg) !important;
  color:var(--text);
  font-family:var(--font);
  font-size:14px;
  -webkit-font-smoothing:antialiased;
  text-rendering:optimizeLegibility;
}
/* Une seule famille typographique dans toute l'interface. */
#ed-widget,#ed-widget *{font-family:var(--font) !important;}
/* Icônes de la barre latérale : blanches sur fond sombre, noires sur fond clair. */
:root[data-ed-theme="light"] #ed-widget #ed-side-nav .tab-btn img{filter:brightness(0) !important;opacity:.55 !important;}
:root[data-ed-theme="light"] #ed-widget #ed-side-nav .tab-btn:hover img{opacity:.8 !important;}
:root[data-ed-theme="light"] #ed-widget #ed-side-nav .tab-btn.active img{opacity:1 !important;}

/* Plus aucune ombre ni halo, nulle part. */
#ed-widget,
#ed-widget *,
#ed-widget *::before,
#ed-widget *::after{
  box-shadow:none !important;
  text-shadow:none !important;
}
#ed-widget *{box-sizing:border-box;}
#ed-widget ::selection{background:var(--accent-bg);color:var(--text);}
#ed-widget ::-webkit-scrollbar{width:8px;height:8px;}
#ed-widget ::-webkit-scrollbar-track{background:transparent;}
#ed-widget ::-webkit-scrollbar-thumb{background:rgba(255,255,255,.10);border-radius:999px;}
#ed-widget ::-webkit-scrollbar-thumb:hover{background:rgba(255,255,255,.18);}
#ed-widget :focus-visible{outline:2px solid var(--accent);outline-offset:2px;}.light-wrap,.ma-app,.wb-app,.m-container{
  background:var(--bg) !important;
  background-image:none !important;
  color:var(--text);
}.btn-ed.primary{
  background-image:none !important;
  background-color:var(--accent) !important;
}

/* --------------------------------------------------------------------------
   Barre latérale
   -------------------------------------------------------------------------- */
#ed-side-nav{background:var(--bg) !important;border-right:1px solid var(--line) !important;}
#ed-side-nav .side-head{padding:16px 14px 8px;}
#ed-side-nav .tab-bar{padding:6px 10px 12px;gap:2px;}
#ed-widget #ed-side-nav .tab-btn{
  position:relative;
  color:var(--text-2) !important;
  font-size:13px;
  font-weight:500;
  padding:9px 11px;
  border-radius:var(--r-sm) !important;
  gap:10px;
  transition:background .15s ease,color .15s ease;
}
#ed-widget #ed-side-nav .tab-btn.active::before{
  content:"";
  position:absolute;
  left:-10px;
  top:50%;
  width:2px;
  height:16px;
  transform:translateY(-50%);
  border-radius:2px;
  background:var(--accent);
}
#ed-widget #ed-side-nav .tab-btn:hover{background:rgba(255,255,255,.04) !important;color:var(--text) !important;}
#ed-widget #ed-side-nav .tab-btn.active{background:rgba(255,255,255,.06) !important;color:var(--text) !important;font-weight:600;}
#ed-widget #ed-side-nav .tab-btn img{
  order:0 !important;
  margin-left:0 !important;
  margin-right:0 !important;
  width:17px;
  height:17px;
  filter:brightness(0) invert(1) !important;
  opacity:.5 !important;
  transition:opacity .15s ease;
}
#ed-widget #ed-side-nav .tab-btn:hover img{opacity:.75 !important;}
#ed-widget #ed-side-nav .tab-btn.active img{opacity:1 !important;}
#ed-side-nav .side-count{margin-left:auto;font-size:11px;font-weight:500;color:var(--muted);}
#ed-side-nav .tab-btn.active .side-count{color:var(--accent-2);}
#ed-side-nav .side-user{padding:12px 14px;border-top:1px solid var(--line);}
#ed-side-nav .side-user:hover{background:rgba(255,255,255,.03);}
#ed-side-nav .side-avatar{
  width:32px;height:32px;margin-left:0;
  background:var(--surface-2);border:1px solid var(--line-strong);
  color:var(--accent-2);font-size:12px;font-weight:600;
}
#ed-side-nav .side-user-name{font-size:13px;font-weight:500;color:var(--text-2);}
#ed-menu-fab{
  background:var(--surface-2) !important;
  border:1px solid var(--line) !important;
  border-radius:var(--r) !important;
  color:var(--text) !important;
}
#ed-side-overlay{background:rgba(5,7,10,.6);}

/* --------------------------------------------------------------------------
   Coquille et conteneur de contenu
   -------------------------------------------------------------------------- */
.m-container{
  border:1px solid var(--line);
  border-radius:var(--r-xl) !important;
}
.m-container.mui-mode .light-wrap{background:var(--bg) !important;}

/* --------------------------------------------------------------------------
   Typographie et en-têtes de page
   -------------------------------------------------------------------------- */
#ed-widget h1,#ed-widget h2,#ed-widget h3{color:var(--text);}.ma-topbar h1{font-size:18px !important;font-weight:600;letter-spacing:-.01em;color:var(--text) !important;}
.wb-top h1{font-size:14px;font-weight:600;color:var(--text) !important;}.eyebrow,.card-title{
  color:var(--muted) !important;
}
.cdt-details-panel,.ma-card,.ma-panel,.task-card,.wb-top{
  background:var(--surface) !important;
  border:1px solid var(--line) !important;
  border-radius:var(--r-lg) !important;
}.ma-card{margin-bottom:14px;}

/* --------------------------------------------------------------------------
   Boutons : plats, un seul accent
   -------------------------------------------------------------------------- */
.nt-btn,
.wb-btn,.ma-open{
  background:var(--surface-2) !important;
  border:1px solid var(--line) !important;
  color:var(--text-2) !important;
  border-radius:var(--r-sm) !important;
  font-weight:500 !important;
  transition:background .15s ease,border-color .15s ease,color .15s ease !important;
}
.nt-btn:hover,.wb-btn:hover,.ma-open:hover{
  background:var(--surface-3) !important;
  border-color:var(--line-strong) !important;
  color:var(--text) !important;
}
.nt-btn.solid,.nt-btn.solid:hover,
.wb-btn.sel,
.cdt-day.today,.cdt-day.sel{
  background:var(--accent) !important;
  border-color:var(--accent) !important;
  color:#fff !important;
}
.nt-btn.ghost{background:transparent !important;border-color:var(--line-strong) !important;color:var(--text-2) !important;}
.nt-btn.danger{border-color:rgba(240,127,135,.35) !important;color:var(--danger) !important;background:transparent !important;}
.nt-btn.danger:hover{background:rgba(240,127,135,.10) !important;}

/* --------------------------------------------------------------------------
   Champs, pilules, étiquettes
   -------------------------------------------------------------------------- */
#ed-widget input[type=text],#ed-widget input[type=number],#ed-widget input[type=search],
#ed-widget input[type=email],#ed-widget textarea,#ed-widget select{
  background:var(--surface-2) !important;
  border:1px solid var(--line) !important;
  border-radius:var(--r-sm) !important;
  color:var(--text) !important;
}
#ed-widget input::placeholder,#ed-widget textarea::placeholder{color:var(--faint);}
#ed-widget input:focus,#ed-widget textarea:focus,#ed-widget select:focus{
  border-color:var(--accent) !important;
  outline:none !important;
}
.nt-tag,.nt-chip{
  background:var(--surface-2) !important;
  border:1px solid var(--line) !important;
  color:var(--text-2) !important;
  border-radius:999px !important;
  font-weight:500 !important;
}
.mui-dot{width:8px;height:8px;border-radius:999px;}

/* --------------------------------------------------------------------------
   Listes,.vs-event{
  border-radius:var(--r-sm) !important;
  transition:background .15s ease,border-color .15s ease !important;
}.vs-event{
  background:var(--surface-2) !important;
  border:1px solid var(--line) !important;
}.vs-event:hover,.ma-card:hover{
  background:var(--surface-3) !important;
  border-color:var(--line-strong) !important;
}
.nt-btn.solid{background:var(--accent) !important;}
.cdt-day{color:var(--text-2) !important;}
.cdt-day:hover{background:var(--surface-3) !important;}
.cdt-day.today,.cdt-day.sel{background:var(--accent) !important;color:#fff !important;}
.cdt-dow{color:var(--muted) !important;}
.vs-event{border-radius:var(--r) !important;}
.vs-ev-icon{background:var(--surface-2) !important;color:var(--accent-2) !important;}.vs-ev-mid,.vs-ev-right{color:var(--muted) !important;}

/* --------------------------------------------------------------------------
   Tableau blanc et applis
   -------------------------------------------------------------------------- */
.wb-top{background:var(--surface) !important;border-bottom:1px solid var(--line) !important;border-radius:0 !important;}
.wb-canvas{background-color:var(--bg) !important;}
.wb-note{border:1px solid var(--line-strong);}
.wb-linkbar{background:var(--surface-2) !important;border:1px solid var(--line) !important;border-radius:var(--r-sm) !important;}
.ma-app{background:var(--bg) !important;}
.ma-topbar{border-bottom:1px solid var(--line);padding-bottom:14px;}
.ma-card{border-radius:var(--r) !important;}
.ma-icon{background:var(--surface-2) !important;border-radius:var(--r-sm);}
.ma-name{color:var(--text) !important;}
.ma-desc,.ma-sub{color:var(--muted) !important;}
.ma-open{color:var(--accent-2) !important;background:transparent !important;border:none !important;}

/* --------------------------------------------------------------------------
   Squelettes de chargement : blocs plats, sans balayage lumineux
   -------------------------------------------------------------------------- */
.ed-skl,.skel-line,.skel-block{
  background:var(--surface-2) !important;
  background-image:none !important;
  animation:none !important;
}.ma-empty,.empty-state,.pg-empty{
  color:var(--muted) !important;background:var(--surface) !important;
  border:1px dashed var(--line-strong) !important;border-radius:var(--r) !important;
}

/* ==========================================================================
   APPARENCE — accents, densité, animations, réglages
   --------------------------------------------------------------------------
   Le thème (clair/sombre) est porté par :root[data-ed-theme]. Ces règles
   ajoutent les accents choisis dans les réglages, la densité compacte et la
   désactivation des animations. Aucune ne touche à la mise en page.
   ========================================================================== */

/* Accents — valeurs sombres par défaut, surchargées en clair plus bas. */
:root[data-ed-accent="violet"]{
  --ed-accent:#8b7cf6;--ed-accent-2:#b7a9ff;
  --ed-accent-bg:rgba(139,124,246,.15);--ed-accent-border:rgba(139,124,246,.42);
}
:root[data-ed-accent="emerald"]{
  --ed-accent:#2fbf8f;--ed-accent-2:#6fe3bb;
  --ed-accent-bg:rgba(47,191,143,.15);--ed-accent-border:rgba(47,191,143,.42);
}
:root[data-ed-accent="amber"]{
  --ed-accent:#e6a53c;--ed-accent-2:#f6cd82;
  --ed-accent-bg:rgba(230,165,60,.16);--ed-accent-border:rgba(230,165,60,.44);
}
:root[data-ed-accent="rose"]{
  --ed-accent:#ef6b8a;--ed-accent-2:#ffa7b9;
  --ed-accent-bg:rgba(239,107,138,.15);--ed-accent-border:rgba(239,107,138,.42);
}
/* Variantes claires : accents plus denses pour rester lisibles sur blanc. */
:root[data-ed-theme="light"][data-ed-accent="violet"]{
  --ed-accent:#6d4bf0;--ed-accent-2:#5433d6;
  --ed-accent-bg:rgba(109,75,240,.10);--ed-accent-border:rgba(109,75,240,.34);
}
:root[data-ed-theme="light"][data-ed-accent="emerald"]{
  --ed-accent:#0f9d6e;--ed-accent-2:#0b7f59;
  --ed-accent-bg:rgba(15,157,110,.10);--ed-accent-border:rgba(15,157,110,.32);
}
:root[data-ed-theme="light"][data-ed-accent="amber"]{
  --ed-accent:#b8790a;--ed-accent-2:#8f5c05;
  --ed-accent-bg:rgba(184,121,10,.11);--ed-accent-border:rgba(184,121,10,.34);
}
:root[data-ed-theme="light"][data-ed-accent="rose"]{
  --ed-accent:#d33a5c;--ed-accent-2:#b02b49;
  --ed-accent-bg:rgba(211,58,92,.10);--ed-accent-border:rgba(211,58,92,.32);
}

/* Densité compacte : on resserre les paddings,
:root[data-ed-density="compact"] #ed-widget .ma-card,
:root[data-ed-density="compact"] #ed-widget .task-card{
  padding:12px 14px !important;
}
:root[data-ed-density="compact"] #ed-widget .vs-event{
  padding-top:8px !important;padding-bottom:8px !important;
}

/* Animations coupées : plus aucune transition ni keyframe. */
:root[data-ed-motion="off"] #ed-widget *,
:root[data-ed-motion="off"] #ed-widget *::before,
:root[data-ed-motion="off"] #ed-widget *::after{
  transition:none !important;
  animation:none !important;
  scroll-behavior:auto !important;
}

/* Correctifs du thème clair. */
:root[data-ed-theme="light"] #ed-widget ::selection{background:var(--ed-accent-bg);color:var(--ed-text);}
:root[data-ed-theme="light"] #ed-widget ::-webkit-scrollbar-thumb{background:rgba(17,24,39,.16);}
:root[data-ed-theme="light"] #ed-widget ::-webkit-scrollbar-thumb:hover{background:rgba(17,24,39,.26);}
:root[data-ed-theme="light"] #ed-widget .side-avatar{color:#fff;}

/* Lignes de vie scolaire : de vraies cartes, séparées du fond. */
#ed-widget .vs-event{
  background:var(--surface) !important;
  border:1px solid var(--line) !important;
}
#ed-widget .vs-event:hover{border-color:var(--accent-border) !important;}

/* ==========================================================================
   SYSTÈME DE PAGE — primitives partagées par les vues hors application
   (accueil, journal API). Toutes les couleurs viennent des jetons ; aucune
   ombre, aucun dégradé, aucune valeur codée en dur.
   ========================================================================== */
.pg{max-width:1180px;margin:0 auto;padding:2px 0 44px;}
.pg-head{display:flex;align-items:flex-end;justify-content:space-between;gap:16px;flex-wrap:wrap;margin:2px 0 20px;}
.pg-eyebrow{font-size:11px;font-weight:600;letter-spacing:.09em;text-transform:uppercase;color:var(--muted);margin-bottom:7px;}
.pg-title{font-size:26px;font-weight:600;letter-spacing:-.025em;color:var(--text);line-height:1.2;}
.pg-sub{font-size:13px;color:var(--muted);margin-top:7px;line-height:1.5;}
.pg-action{appearance:none;font:500 12.5px/1 var(--font);color:var(--text-2);background:var(--surface);border:1px solid var(--line);border-radius:var(--r-sm);padding:9px 14px;cursor:pointer;transition:background .15s ease,border-color .15s ease,color .15s ease;}
.pg-action:hover{background:var(--surface-2);border-color:var(--line-strong);color:var(--text);}
.pg-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin-bottom:16px;}
.pg-card{background:var(--surface);border:1px solid var(--line);border-radius:var(--r-lg);padding:18px;}
.pg-kpi{display:flex;flex-direction:column;gap:5px;}
.pg-kpi-label{font-size:10.5px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:var(--muted);}
.pg-kpi-value{font-size:30px;font-weight:600;letter-spacing:-.03em;color:var(--text);line-height:1.15;}
.pg-kpi-hint{font-size:11.5px;color:var(--muted);line-height:1.45;}
.pg-kpi-hint.up{color:var(--success);}
.pg-kpi-hint.down{color:var(--danger);}
.pg-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:16px;}
.pg-card-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:14px;}
.pg-card-head h2{font-size:15px;font-weight:600;color:var(--text);letter-spacing:-.01em;}
.pg-meta{font-size:11.5px;font-weight:500;color:var(--muted);white-space:nowrap;}
.pg-card-link{cursor:pointer;transition:background .15s ease,border-color .15s ease;}
.pg-card-link:hover{background:var(--surface-2);border-color:var(--line-strong);}
.pg-bars{list-style:none;display:flex;flex-direction:column;gap:12px;}
.pg-bar-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px 12px;align-items:center;}
.pg-bar-label{font-size:12.5px;color:var(--text-2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.pg-bar-value{font-size:12px;font-weight:600;color:var(--text);}
.pg-bar-track{grid-column:1/-1;height:6px;border-radius:999px;background:var(--surface-2);overflow:hidden;}
.pg-bar-fill{display:block;height:100%;border-radius:999px;background:var(--accent);}
.pg-legend{list-style:none;display:flex;flex-direction:column;}
.pg-legend li{display:flex;align-items:center;gap:9px;font-size:12.5px;color:var(--text-2);padding:9px 0;border-bottom:1px solid var(--line);}
.pg-legend li:last-child{border-bottom:none;padding-bottom:0;}
.pg-legend i{width:7px;height:7px;border-radius:999px;flex-shrink:0;}
.pg-legend i.ok{background:var(--success);}
.pg-legend i.mid{background:var(--accent);}
.pg-legend i.low{background:var(--warning);}
.pg-legend b{margin-left:auto;font-size:13px;font-weight:600;color:var(--text);}
.pg-list{list-style:none;display:flex;flex-direction:column;}
.pg-row{display:flex;align-items:center;gap:12px;padding:10px 0;border-bottom:1px solid var(--line);font-size:12.5px;}
.pg-row:last-child{border-bottom:none;padding-bottom:0;}
.pg-row-main{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px;}
.pg-row-main b{font-weight:500;color:var(--text-2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.pg-row-main small{font-size:11px;color:var(--muted);}
.pg-tag{font-size:11px;font-weight:600;color:var(--muted);background:var(--surface-2);border:1px solid var(--line);border-radius:999px;padding:2px 8px;}
.pg-tag.ok{color:var(--success);}
.pg-empty{display:flex;align-items:center;justify-content:center;min-height:96px;padding:18px 10px;text-align:center;font-size:12.5px;color:var(--muted);border:1px dashed var(--line-strong);border-radius:var(--r);}
@media(max-width:900px){.pg-kpis{grid-template-columns:repeat(2,minmax(0,1fr));}}
@media(max-width:560px){.pg-head{align-items:flex-start;}.pg-title{font-size:22px;}.pg-kpi-value{font-size:26px;}.pg-grid{grid-template-columns:1fr;}}

/* --------------------------------------------------------------------------
   Boutons hérités (devoirs, pièces jointes) et bouton d'actualisation flottant.
   Les jetons --ed-* sont sur :root : ils fonctionnent aussi hors du widget.
   -------------------------------------------------------------------------- */
.btn-ed{
  background:var(--ed-surface-2) !important;
  border:1px solid var(--ed-line) !important;
  color:var(--ed-text-2) !important;
  border-radius:var(--ed-r-sm) !important;
  font-family:var(--ed-font) !important;
  font-size:12.5px !important;
  font-weight:500 !important;
  transition:background .15s ease,border-color .15s ease,color .15s ease !important;
}
.btn-ed:hover{background:var(--ed-surface-3) !important;border-color:var(--ed-line-strong) !important;color:var(--ed-text) !important;}
.btn-ed.primary,.btn-ed.primary:hover{background:var(--ed-accent) !important;border-color:var(--ed-accent) !important;color:#fff !important;}
.btn-ed.ghost{background:transparent !important;}
.btn-ed.ghost:hover{background:var(--ed-surface-2) !important;}
#refreshFab{background:var(--ed-accent) !important;border:1px solid var(--ed-accent) !important;color:#fff !important;font-family:var(--ed-font) !important;}
#refreshFab:hover{opacity:.88 !important;}

/* ==========================================================================
   NATIVE — habillage unifié de tous les espaces
   --------------------------------------------------------------------------
   Même langage que le tableau de bord, appliqué aux notes, devoirs, emploi du
   temps, vie scolaire, messagerie, applis, espaces, tableau blanc et réglages :
   - une seule échelle typographique (titre 26, titre de carte 15, corps 13) ;
   - des listes groupées : une carte, des lignes séparées par un filet ;
   - des contrôles segmentés à la place des boutons isolés ;
   - appui net (fond qui s'assombrit), plus aucune ombre ni dégradé ;
   - mêmes rayons, mêmes espacements, mêmes couleurs partout.
   Aucune mise en page n'est modifiée : couleurs, filets, rayons et typographie.
   ========================================================================== */

/* --- 1. Interaction ------------------------------------------------------ */
#ed-widget button,#ed-widget a,#ed-widget [role="button"],#ed-widget .tab-btn,
#ed-widget .nt-row,#ed-widget .cdt-sched-item,#ed-widget .mui-mail,
#ed-widget .vs-event,#ed-widget .ma-card,#ed-widget .et-card,
#ed-widget .et-file-row,#ed-widget .pg-card-link{-webkit-tap-highlight-color:transparent;}#ed-widget .vs-event:active,
#ed-widget .ma-card:active,#ed-widget .et-card:active,#ed-widget .pg-card-link:active{background:var(--surface-3) !important;}

/* --- 2. Barre latérale --------------------------------------------------- */
#ed-widget #ed-side-nav .tab-btn{height:38px;padding:0 11px !important;border-radius:10px !important;}
#ed-widget #ed-side-nav .tab-btn.active{background:var(--accent-bg) !important;color:var(--text) !important;}
#ed-widget #ed-side-nav .tab-btn.active .side-count{color:var(--accent-2);}
#ed-widget #ed-side-nav .side-user{padding:10px 14px;}
#ed-widget #ed-side-nav .side-avatar{width:30px;height:30px;font-size:11.5px;}

/* --- 3. Coquilles : même rythme partout --------------------------------- */
@media(min-width:769px){#ed-widget .light-wrap{padding-top:22px !important;}}
#ed-widget .ma-app .ma-topbar{margin-bottom:18px;}

/* Barres de titre des vues « application » : 20 px / 600. */
#ed-widget .ma-topbar h1{font-size:20px !important;font-weight:600 !important;letter-spacing:-.015em !important;}
#ed-widget .ma-sub{font-size:12.5px !important;color:var(--muted) !important;margin-top:5px !important;}#ed-widget .ma-topbar{padding-bottom:14px !important;border-bottom:1px solid var(--line) !important;}
#ed-widget .nt-row .nt-hex{width:36px !important;height:40px !important;}
#ed-widget .nt-chip{font-size:11px !important;padding:3px 8px !important;}
/* La liste des devoirs du jour : une carte, des lignes. */
#ed-widget #cdtListe{background:var(--surface) !important;border:1px solid var(--line) !important;border-radius:var(--r-lg) !important;overflow:hidden;}
#ed-widget .cdt-day{width:30px;height:30px;font-size:12.5px;}
#ed-widget .cdt-day.today,#ed-widget .cdt-day.sel{background:var(--accent) !important;color:#fff !important;}
#ed-widget .vs-event{background:transparent !important;border:0 !important;border-bottom:1px solid var(--line) !important;border-radius:0 !important;padding:14px 0 !important;margin:0 !important;}
#ed-widget .vs-event:last-child{border-bottom:0 !important;padding-bottom:0 !important;}
#ed-widget .vs-event:hover{background:var(--surface-2) !important;}
#ed-widget .vs-event.open{background:var(--surface-2) !important;border-radius:10px !important;padding:14px 12px !important;}
#ed-widget .vs-ev-icon{width:34px !important;height:34px !important;border-radius:10px !important;background:var(--accent-bg) !important;color:var(--accent-2) !important;}

/* --- 9. Applis, manuels, espaces ---------------------------------------- */
#ed-widget #maList,#ed-widget #mnList{display:flex !important;flex-direction:column !important;gap:0 !important;background:var(--surface) !important;border:1px solid var(--line) !important;border-radius:var(--r-lg) !important;overflow:hidden;}
#ed-widget #maList .ma-card,#ed-widget #mnList .ma-card{border:0 !important;border-bottom:1px solid var(--line) !important;border-radius:0 !important;background:transparent !important;padding:12px 16px !important;flex-direction:row !important;align-items:center;gap:14px !important;}
#ed-widget #maList .ma-card-top,#ed-widget #mnList .ma-card-top{flex:1;min-width:0;}
#ed-widget #maList .ma-open,#ed-widget #mnList .ma-open{margin-left:auto;}
#ed-widget #maList .ma-card:last-child,#ed-widget #mnList .ma-card:last-child{border-bottom:0 !important;}
#ed-widget .ma-card:hover{background:var(--surface-2) !important;}
#ed-widget .ma-icon{width:40px !important;height:40px !important;border-radius:10px !important;}
#ed-widget .ma-name{font-size:13.5px !important;margin-bottom:3px !important;}
#ed-widget .ma-desc{font-size:11.5px !important;-webkit-line-clamp:1 !important;}
#ed-widget .ma-open{font-size:11.5px !important;}
#ed-widget .ma-empty{background:transparent !important;border:0 !important;}
#ed-widget .et-side{background:var(--surface) !important;border-right:1px solid var(--line) !important;}
#ed-widget .et-grid{display:flex !important;flex-direction:column !important;gap:0 !important;background:var(--surface) !important;border:1px solid var(--line) !important;border-radius:var(--r-lg) !important;overflow:hidden;}
#ed-widget .et-card{border:0 !important;border-bottom:1px solid var(--line) !important;border-radius:0 !important;background:transparent !important;padding:12px 16px !important;}
#ed-widget .et-card:last-child{border-bottom:0 !important;}
#ed-widget .et-card:hover{background:var(--surface-2) !important;}

/* --- 10. Tableau blanc --------------------------------------------------- */
#ed-widget .wb-top{background:var(--surface) !important;border-bottom:1px solid var(--line) !important;padding:8px 12px !important;gap:6px !important;}
#ed-widget .wb-top h1{font-size:14px !important;font-weight:600 !important;}
#ed-widget .wb-btn{height:30px;padding:0 10px !important;border-radius:8px !important;font-size:12px !important;}
#ed-widget .wb-note{border-radius:10px !important;}

/* --- 12. Champs et pastilles communs ------------------------------------
   Tous les contrôles partagent la même hauteur, le même rayon et la même
   typographie : c'est ce qui donne l'impression d'un seul système. */
#ed-widget input[type="text"],#ed-widget input[type="number"],#ed-widget input[type="search"],
#ed-widget textarea,#ed-widget select{font-family:var(--font) !important;font-size:13px !important;min-height:36px;}#ed-widget .nt-chip,#ed-widget .nt-tag,#ed-widget .pg-tag{border-radius:999px !important;font-family:var(--font) !important;}

/* ============================================================
   MODULES — Notes & Cahier de texte
   ============================================================ */
#ed-widget .nv-page,#ed-widget .cv-page{display:block;width:100%;max-width:1120px;margin:0 auto;padding:26px 30px 60px;box-sizing:border-box;}

/* --- entete de page --- */
#ed-widget .nv-head{display:flex;align-items:flex-end;justify-content:space-between;gap:18px;flex-wrap:wrap;margin-bottom:18px;}
#ed-widget .nv-head-main{min-width:0;}
#ed-widget .nv-eyebrow{font-size:11px;font-weight:600;letter-spacing:.09em;text-transform:uppercase;color:var(--ed-muted);margin-bottom:8px;}
#ed-widget .nv-head h1{margin:0;font-size:26px;line-height:1.08;font-weight:650;letter-spacing:-.03em;color:var(--ed-text);}
#ed-widget .nv-sub{margin:8px 0 0;font-size:12.5px;line-height:1.4;color:var(--ed-muted);}
#ed-widget .nv-tools{display:flex;align-items:center;gap:8px;flex-wrap:wrap;}

#ed-widget .nv-seg{display:inline-flex;align-items:center;gap:2px;padding:3px;border-radius:11px;background:var(--ed-surface-2);border:1px solid var(--ed-line);}
#ed-widget .nv-tools .nv-seg .nv-seg-btn,button.nv-seg-btn{appearance:none;-webkit-appearance:none;border:0 !important;background:transparent !important;color:var(--ed-muted);font:inherit;font-size:12px;font-weight:550;line-height:1;height:26px;padding:0 11px;border-radius:8px !important;cursor:pointer;white-space:nowrap;transition:background .15s,color .15s;}
#ed-widget .nv-tools .nv-seg .nv-seg-btn:hover{color:var(--ed-text-2);background:transparent !important;}
#ed-widget .nv-tools .nv-seg .nv-seg-btn.on{background:var(--ed-surface) !important;color:var(--ed-text);border:0 !important;}

#ed-widget .nv-tools .nv-ghost,button.nv-ghost{appearance:none;-webkit-appearance:none;display:inline-flex;align-items:center;gap:7px;height:33px;padding:0 12px;border:1px solid var(--ed-line) !important;border-radius:9px !important;background:transparent !important;color:var(--ed-text-2);font:inherit;font-size:12px;font-weight:550;cursor:pointer;transition:background .15s,color .15s;}
#ed-widget .nv-tools .nv-ghost:hover{background:var(--ed-surface-2) !important;color:var(--ed-text);}
#ed-widget .nv-tools .nv-ghost svg{opacity:.7;}

/* --- bloc principal : chiffre + grille --- */
#ed-widget .nv-hero{display:grid;grid-template-columns:minmax(0,320px) minmax(0,1fr);gap:1px;background:var(--ed-line);border:1px solid var(--ed-line);border-radius:var(--ed-r-lg);overflow:hidden;margin-bottom:16px;}
#ed-widget .nv-hero-v{display:flex;flex-direction:column;gap:9px;padding:20px 22px 18px;background:var(--ed-surface);min-width:0;}
#ed-widget .nv-hero-k{font-size:10.5px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:var(--ed-muted);}
#ed-widget .nv-hero-num{font-size:42px;line-height:.95;font-weight:650;letter-spacing:-.05em;color:var(--ed-text);font-variant-numeric:tabular-nums;}
#ed-widget .nv-hero-num span{margin-left:3px;font-size:14px;font-weight:500;letter-spacing:0;color:var(--ed-faint);}
#ed-widget .nv-meter{position:relative;height:7px;margin-top:3px;border-radius:999px;background:var(--ed-surface-3);}
#ed-widget .nv-meter-fill{position:absolute;top:0;bottom:0;left:0;border-radius:999px;background:var(--ed-accent);transition:width .4s ease;}
#ed-widget .nv-meter-mark{position:absolute;top:-3px;bottom:-3px;width:2px;border-radius:2px;background:var(--ed-faint);transform:translateX(-1px);}
#ed-widget .nv-hint{display:flex;align-items:center;gap:6px;margin-top:1px;font-size:10.5px;color:var(--ed-faint);}
#ed-widget .nv-hint i{width:2px;height:9px;border-radius:1px;background:var(--ed-faint);}
#ed-widget .nv-meter-x{display:flex;justify-content:space-between;gap:8px;font-size:10px;font-variant-numeric:tabular-nums;color:var(--ed-faint);}

#ed-widget .nv-hero-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1px;background:var(--ed-line);}
#ed-widget .nv-cell{display:flex;flex-direction:column;gap:3px;padding:15px 18px;background:var(--ed-surface);min-width:0;}
#ed-widget .nv-cell-k{font-size:11px;line-height:1.3;color:var(--ed-muted);}
#ed-widget .nv-cell-v{font-size:19px;line-height:1.15;font-weight:650;letter-spacing:-.03em;color:var(--ed-text);font-variant-numeric:tabular-nums;}
#ed-widget .nv-cell-s{font-size:11px;color:var(--ed-faint);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}

/* --- cartes --- */
#ed-widget .nv-mod{margin:0 0 16px;background:var(--ed-surface);border:1px solid var(--ed-line);border-radius:var(--ed-r-lg);overflow:hidden;}
#ed-widget .nv-mod-h{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px 18px;border-bottom:1px solid var(--ed-line);}
#ed-widget .nv-mod-h>div{display:flex;flex-direction:column;gap:2px;min-width:0;}
#ed-widget .nv-mod-h h2{margin:0;padding:0;border:0;font-size:13px;font-weight:600;letter-spacing:-.01em;color:var(--ed-text);text-transform:none;}
#ed-widget .nv-mod-x{font-size:11.5px;color:var(--ed-muted);white-space:nowrap;}
#ed-widget .nv-mod-b{padding:14px 16px 16px;}
#ed-widget .nv-empty{padding:22px 18px;font-size:12.5px;color:var(--ed-muted);text-align:center;}
#ed-widget .nv-none{font-size:12px;color:var(--ed-faint);}

/* --- barres de moyennes --- */
/* --- moyenne generale + barre par matiere --- */
#ed-widget .nv-genbar{padding:13px 18px 14px;border-bottom:1px solid var(--ed-line);}
#ed-widget .nv-genbar-l{display:flex;align-items:baseline;justify-content:space-between;gap:10px;margin-bottom:8px;}
#ed-widget .nv-genbar-l span{font-size:10.5px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:var(--ed-muted);}
#ed-widget .nv-genbar-l b{font-size:16px;font-weight:650;letter-spacing:-.02em;color:var(--ed-text);font-variant-numeric:tabular-nums;}
#ed-widget .nv-genbar-t{position:relative;height:9px;border-radius:999px;background:var(--ed-surface-2);overflow:hidden;}
#ed-widget .nv-genbar-t>div{position:absolute;top:0;bottom:0;left:0;border-radius:999px;background:var(--ed-accent);}
#ed-widget .nv-genbar-x{display:flex;justify-content:space-between;margin-top:5px;font-size:10px;color:var(--ed-faint);font-variant-numeric:tabular-nums;}
#ed-widget .nv-sbar{position:relative;height:5px;margin:8px 0 4px;border-radius:999px;background:var(--ed-surface-2);overflow:visible;}
#ed-widget .nv-sbar>i{position:absolute;top:0;bottom:0;left:0;min-width:3px;border-radius:999px;background:var(--nt-lvl,var(--ed-accent));}
#ed-widget .nv-sbar>i.nv-sbar-avg{top:-3px;bottom:-3px;left:0;min-width:0;width:0;border-radius:0;border-left:1px dashed var(--ed-muted);background:none;opacity:.85;pointer-events:none;}
#ed-widget .nv-hero-note{display:flex;align-items:center;gap:6px;margin-top:2px;font-size:11px;color:var(--ed-success);}
#ed-widget .nv-hero-note:before{content:"";width:5px;height:5px;border-radius:50%;background:currentColor;}
#ed-widget .nv-hero-note.low{color:var(--ed-danger);}

/* --- colonnes --- */
#ed-widget .nv-cols{display:grid;grid-template-columns:minmax(0,1fr) 316px;gap:16px;align-items:start;}
#ed-widget .nv-side{display:flex;flex-direction:column;}
#ed-widget .nv-side .nv-mod{margin-bottom:16px;}

/* --- matieres --- */
#ed-widget .nv-subj{display:flex;align-items:center;gap:13px;padding:11px 18px;border-bottom:1px solid var(--ed-line);cursor:pointer;transition:background .15s;}
#ed-widget .nv-subj:last-child{border-bottom:0;}
#ed-widget .nv-subj:hover{background:var(--ed-surface-2);}
#ed-widget .nv-subj:active{background:var(--ed-surface-3);}
#ed-widget .nv-sbadge{flex-shrink:0;display:flex;}
#ed-widget .nv-subj-m{flex:1;min-width:0;}
#ed-widget .nv-subj-n{font-size:13.5px;font-weight:550;letter-spacing:-.01em;color:var(--ed-text);}
#ed-widget .nv-subj-s{margin-top:2px;font-size:11.5px;color:var(--ed-muted);}
#ed-widget .nv-chips{display:flex;flex-wrap:wrap;gap:4px;margin-top:7px;}
#ed-widget .nv-d{flex-shrink:0;align-self:flex-start;font-size:11.5px;font-weight:600;font-variant-numeric:tabular-nums;}
#ed-widget .nv-d.up{color:var(--ed-success);}
#ed-widget .nv-d.down{color:var(--ed-danger);}
#ed-widget .nv-d.eq{color:var(--ed-muted);}

/* --- repartition / dernieres notes --- */
#ed-widget .nv-dist{display:flex;height:9px;border-radius:999px;overflow:hidden;background:var(--ed-surface-2);}
#ed-widget .nv-dist span{height:100%;}
#ed-widget .nv-legend{display:flex;flex-direction:column;gap:8px;margin-top:15px;}
#ed-widget .nv-legend>div{display:flex;align-items:center;gap:8px;font-size:11.5px;color:var(--ed-text-2);}
#ed-widget .nv-legend i{width:7px;height:7px;border-radius:2px;flex-shrink:0;}
#ed-widget .nv-legend b{margin-left:auto;font-weight:600;color:var(--ed-text);font-variant-numeric:tabular-nums;}
#ed-widget .nv-rec{display:flex;align-items:center;gap:10px;padding:9px 18px;border-bottom:1px solid var(--ed-line);}
#ed-widget .nv-rec:last-child{border-bottom:0;}
#ed-widget .nv-rec-n{flex:1;min-width:0;font-size:12.5px;color:var(--ed-text-2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
#ed-widget .nv-rec-d{flex-shrink:0;font-size:10.5px;color:var(--ed-faint);}
#ed-widget .nv-rec-v{flex-shrink:0;font-size:12.5px;font-weight:650;color:var(--ed-text);font-variant-numeric:tabular-nums;}

/* --- retour / actions --- */
#ed-widget .nv-back{appearance:none;-webkit-appearance:none;display:inline-flex;align-items:center;gap:5px;height:28px;margin:0 0 14px;padding:0 9px 0 4px;border:0 !important;border-radius:8px !important;background:transparent !important;color:var(--ed-muted);font:inherit;font-size:12.5px;font-weight:550;cursor:pointer;}
#ed-widget .nv-back:hover{background:var(--ed-surface-2) !important;color:var(--ed-text);}
#ed-widget .nv-back svg{opacity:.8;}
#ed-widget .nv-actions{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 16px;}
#ed-widget .nv-actions .nv-btn,button.nv-btn{appearance:none;-webkit-appearance:none;display:inline-flex;align-items:center;gap:7px;height:34px;padding:0 13px;border:1px solid var(--ed-line) !important;border-radius:9px !important;background:var(--ed-surface) !important;color:var(--ed-text-2);font:inherit;font-size:12px;font-weight:550;cursor:pointer;transition:background .15s,color .15s;}
#ed-widget .nv-actions .nv-btn:hover{background:var(--ed-surface-2) !important;color:var(--ed-text);}
#ed-widget .nv-actions .nv-btn.primary{background:var(--ed-accent-bg) !important;border-color:var(--ed-accent-border) !important;color:var(--ed-accent-2);}
#ed-widget .nv-actions .nv-btn.primary:hover{background:var(--ed-accent-bg) !important;color:var(--ed-accent);}
#ed-widget .nv-actions .nv-btn.danger{color:var(--ed-danger);}

/* --- evaluations --- */
#ed-widget .nv-grade{display:flex;align-items:flex-start;gap:13px;padding:13px 18px;border-bottom:1px solid var(--ed-line);}
#ed-widget .nv-grade:last-child{border-bottom:0;}
#ed-widget .nv-grade.mask{opacity:.42;}
#ed-widget .nv-gbadge{flex-shrink:0;display:flex;}
#ed-widget .nv-gm{flex:1;min-width:0;}
#ed-widget .nv-gv{font-size:15px;font-weight:600;letter-spacing:-.02em;color:var(--ed-text);font-variant-numeric:tabular-nums;}
#ed-widget .nv-gv span{font-size:11.5px;font-weight:500;color:var(--ed-faint);letter-spacing:0;}
#ed-widget .nv-gv .nt-tag{margin-left:7px;}
#ed-widget .nv-gd{margin-top:3px;font-size:11.5px;color:var(--ed-muted);}
#ed-widget .nv-gc{margin-top:8px;padding:8px 10px;border-radius:8px;background:var(--ed-surface-2);font-size:12px;line-height:1.5;color:var(--ed-text-2);}
#ed-widget .nv-gr{display:flex;flex-direction:column;align-items:flex-end;gap:7px;flex-shrink:0;}
#ed-widget .nv-coef{font-size:10.5px;font-weight:600;color:var(--ed-faint);font-variant-numeric:tabular-nums;}
#ed-widget .nv-mini{appearance:none;-webkit-appearance:none;display:inline-flex;align-items:center;gap:5px;height:26px;padding:0 8px;border:1px solid var(--ed-line) !important;border-radius:7px !important;background:transparent !important;color:var(--ed-muted);font:inherit;font-size:11px;font-weight:500;cursor:pointer;transition:background .15s,color .15s;}
#ed-widget .nv-mini:hover{background:var(--ed-surface-2) !important;color:var(--ed-text-2);}

/* --- cahier de texte : semaine --- */
#ed-widget .cv-week{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px;padding:18px 18px 16px;}
#ed-widget .cv-wd{display:flex;flex-direction:column;align-items:center;gap:8px;padding:6px 2px 4px;border-radius:9px;cursor:pointer;transition:background .15s;}
#ed-widget .cv-wd:hover{background:var(--ed-surface-2);}
#ed-widget .cv-wd.sel{background:var(--ed-accent-bg);}
#ed-widget .cv-wd-n{height:13px;font-size:10.5px;font-weight:600;color:var(--ed-muted);font-variant-numeric:tabular-nums;}
#ed-widget .cv-wd-track{display:flex;align-items:flex-end;width:100%;max-width:26px;height:78px;border-radius:6px;background:var(--ed-surface-2);overflow:hidden;}
#ed-widget .cv-wd-track i{display:flex;flex-direction:column;justify-content:flex-end;width:100%;border-radius:5px;background:var(--ed-accent-bg);overflow:hidden;}
#ed-widget .cv-wd-track b{display:block;width:100%;background:var(--ed-accent);border-radius:5px 5px 0 0;}
#ed-widget .cv-wd-d{font-size:10.5px;font-weight:550;color:var(--ed-muted);}
#ed-widget .cv-wd.today .cv-wd-d{color:var(--ed-accent);font-weight:650;}
#ed-widget .cv-wd.has .cv-wd-n{color:var(--ed-text-2);}
#ed-widget .cv-wd:not(.has) .cv-wd-track{background:var(--ed-surface-2);opacity:.55;}

/* --- cahier de texte : grille --- */
#ed-widget .cv-grid{display:grid;grid-template-columns:308px minmax(0,1fr);gap:16px;align-items:start;margin-bottom:0;}
#ed-widget .cv-grid #cdtListe{display:block;}

/* --- cahier de texte : lignes de devoirs --- */
#ed-widget .cv-list{display:block;}
#ed-widget .cv-item{border-bottom:1px solid var(--ed-line);cursor:pointer;transition:background .15s;}
#ed-widget .cv-daycours{margin-top:14px;background:var(--surface);border:1px solid var(--line);border-radius:var(--r-lg);overflow:hidden;}
#ed-widget .cv-dc-list{display:flex;flex-direction:column;}
#ed-widget .cv-dc{display:flex;align-items:center;gap:10px;padding:9px 14px;border-top:1px solid var(--line);font-size:12.5px;}
#ed-widget .cv-dc:first-child{border-top:0;}
#ed-widget .cv-dc-h{min-width:44px;font-variant-numeric:tabular-nums;color:var(--text-2);font-weight:600;}
#ed-widget .cv-dc-n{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px;color:var(--text);}
#ed-widget .cv-dc-n em{font-style:normal;font-size:11px;color:var(--muted);}
#ed-widget .cv-dc-b{font-size:11px;color:var(--muted);white-space:nowrap;}
#ed-widget .cv-dc.todo .cv-dc-b{color:var(--ed-warning);}
#ed-widget .cv-dc.hc{background:rgba(226,176,94,.07);}
#ed-widget .cv-item:last-child{border-bottom:0;}
#ed-widget .cv-item:hover{background:var(--ed-surface-2);}
#ed-widget .cv-item-top{display:flex;align-items:center;gap:12px;padding:13px 18px;}
#ed-widget .cv-dot{flex-shrink:0;width:8px;height:8px;border-radius:50%;background:var(--ed-warning);}
#ed-widget .cv-item.done .cv-dot{background:var(--ed-success);}
#ed-widget .cv-item-m{flex:1;min-width:0;}
#ed-widget .cv-item-mat{display:block;font-size:13.5px;font-weight:550;letter-spacing:-.01em;color:var(--ed-text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
#ed-widget .cv-item.done .cv-item-mat{color:var(--ed-text-2);}
#ed-widget .cv-item-meta{display:block;margin-top:2px;font-size:11.5px;color:var(--ed-muted);}
#ed-widget .cv-item .cv-mark{appearance:none;-webkit-appearance:none;flex-shrink:0;display:flex;align-items:center;justify-content:center;width:30px;height:30px;padding:0;border:1px solid var(--ed-line-strong) !important;border-radius:50% !important;background:transparent !important;color:var(--ed-muted);cursor:pointer;transition:background .15s,color .15s,border-color .15s;}
#ed-widget .cv-item .cv-mark:hover{border-color:var(--ed-success) !important;color:var(--ed-success);}
#ed-widget .cv-item.done .cv-mark{background:var(--ed-success) !important;border-color:var(--ed-success) !important;color:#fff;opacity:.9;}
#ed-widget .cv-item .cdt-details-panel.open{margin-top:0;padding:0;}
#ed-widget .cv-item .cdt-details-content{margin:0 18px 14px 38px;border-radius:9px;background:var(--ed-surface-2);padding:11px 13px;}
#ed-widget .cv-item .cdt-details-text{font-size:12.5px;line-height:1.55;color:var(--ed-text-2);}

/* --- cahier de texte : matieres --- */
#ed-widget .cv-mats{display:flex;flex-direction:column;gap:12px;padding:16px 18px;}
#ed-widget .cv-mat-row{display:grid;grid-template-columns:minmax(0,180px) minmax(0,1fr) 22px;align-items:center;gap:14px;}
#ed-widget .cv-mat-l{min-width:0;}
#ed-widget .cv-mat-n{display:block;font-size:12.5px;font-weight:550;color:var(--ed-text-2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
#ed-widget .cv-mat-s{display:block;margin-top:1px;font-size:10.5px;color:var(--ed-faint);}
#ed-widget .cv-mat-t{height:7px;border-radius:999px;background:var(--ed-surface-2);overflow:hidden;}
#ed-widget .cv-mat-t i{display:block;height:100%;border-radius:999px;background:var(--ed-accent);}
#ed-widget .cv-mat-v{font-size:11.5px;font-weight:600;text-align:right;color:var(--ed-muted);font-variant-numeric:tabular-nums;}

/* --- calendrier dans une carte --- */
#ed-widget .nv-mod .cdt-cal-head{margin-bottom:12px;padding:0 2px;}
#ed-widget .nv-mod .cdt-cal-head span{font-size:12.5px;}
#ed-widget .nv-mod .cdt-cal-head button{padding:3px;border-radius:7px;}
#ed-widget .nv-mod .cdt-cal-head button:hover{background:var(--ed-surface-2);}
#ed-widget .nv-mod .cdt-day{width:30px;height:30px;font-size:12px;}
#ed-widget .nv-mod .cdt-dow{font-size:10.5px;font-weight:600;color:var(--ed-muted);text-transform:uppercase;letter-spacing:.04em;}
#ed-widget .nv-mod .cdt-day.att{color:var(--ed-accent-2);font-weight:650;}
#ed-widget .nv-mod .cdt-day.selected{background:var(--ed-surface-3);color:var(--ed-text);}
#ed-widget .nv-mod .cdt-day.today{background:var(--ed-accent) !important;color:#fff !important;}

@media(max-width:1000px){
  #ed-widget .nv-cols{grid-template-columns:1fr;}
  #ed-widget .nv-side{flex-direction:row;flex-wrap:wrap;gap:16px;}
  #ed-widget .nv-side .nv-mod{flex:1;min-width:250px;margin-bottom:0;}
  #ed-widget .cv-grid{grid-template-columns:1fr;}}
@media(max-width:768px){
  #ed-widget .nv-page,#ed-widget .cv-page{padding:70px 16px 96px;}
  #ed-widget .nv-head h1{font-size:23px;}
  #ed-widget .nv-hero{grid-template-columns:1fr;}
  #ed-widget .nv-hero-v{padding:18px 18px 16px;}
  #ed-widget .nv-hero-num{font-size:38px;}
  #ed-widget .nv-side{flex-direction:column;}
  #ed-widget .nv-side .nv-mod{width:100%;}
  #ed-widget .cv-week{gap:3px;padding:16px 12px 14px;}
  #ed-widget .cv-wd-track{max-width:20px;height:64px;}
  #ed-widget .cv-mat-row{grid-template-columns:minmax(0,120px) minmax(0,1fr) 20px;gap:10px;}
  #ed-widget .nv-grade{padding:12px 14px;gap:10px;}
  #ed-widget .nv-subj{padding:11px 14px;gap:10px;}
  #ed-widget .cv-item-top{padding:12px 14px;}
  #ed-widget .nv-mod-h{padding:13px 14px;}}
@media(max-width:430px){
  #ed-widget .nv-hero-num{font-size:34px;}
  #ed-widget .nv-tools{width:100%;}
  #ed-widget .nv-seg{flex:1;}
  #ed-widget .nv-tools .nv-seg .nv-seg-btn{flex:1;}}
/* ============================================================
   MODULES — Emploi du temps
   ============================================================ */
#ed-widget .tt-page{display:block;width:100%;max-width:1240px;margin:0 auto;padding:26px 30px 60px;box-sizing:border-box;}

/* --- entete --- */
#ed-widget .tt-head{display:flex;align-items:flex-end;justify-content:space-between;gap:18px;flex-wrap:wrap;margin-bottom:18px;}
#ed-widget .tt-head-main{min-width:0;}
#ed-widget .tt-eyebrow{font-size:11px;font-weight:600;letter-spacing:.09em;text-transform:uppercase;color:var(--ed-muted);margin-bottom:8px;}
#ed-widget .tt-head h1{margin:0;font-size:26px;line-height:1.08;font-weight:650;letter-spacing:-.03em;color:var(--ed-text);}
#ed-widget .tt-sub{margin:8px 0 0;font-size:12.5px;line-height:1.4;color:var(--ed-muted);min-height:17px;}
#ed-widget .tt-tools{display:flex;align-items:center;gap:8px;flex-wrap:wrap;}

#ed-widget .tt-seg{display:inline-flex;align-items:center;gap:2px;padding:3px;border-radius:11px;background:var(--ed-surface-2);border:1px solid var(--ed-line);}
#ed-widget .tt-seg button{appearance:none;-webkit-appearance:none;border:0 !important;background:transparent !important;color:var(--ed-muted);font:inherit;font-size:12px;font-weight:550;line-height:1;height:26px;padding:0 12px;border-radius:8px !important;cursor:pointer;white-space:nowrap;transition:background .15s,color .15s;}
#ed-widget .tt-seg button:hover{color:var(--ed-text-2);}
#ed-widget .tt-seg button.on{background:var(--ed-surface) !important;color:var(--ed-text);}

#ed-widget .tt-nav{display:inline-flex;align-items:center;gap:2px;height:33px;padding:0 2px;border:1px solid var(--ed-line);border-radius:9px;background:var(--ed-surface);}
#ed-widget .tt-nav button{appearance:none;-webkit-appearance:none;display:inline-grid;place-items:center;height:27px;min-width:27px;padding:0 8px;border:0 !important;border-radius:7px !important;background:transparent !important;color:var(--ed-text-2);font:inherit;font-size:12px;font-weight:550;cursor:pointer;transition:background .15s,color .15s;}
#ed-widget .tt-nav button:hover{background:var(--ed-surface-2) !important;color:var(--ed-text);}

#ed-widget .tt-btn{appearance:none;-webkit-appearance:none;display:inline-flex;align-items:center;justify-content:center;gap:6px;height:33px;padding:0 12px;border:1px solid var(--ed-line) !important;border-radius:9px !important;background:var(--ed-surface) !important;color:var(--ed-text-2);font:inherit;font-size:12px;font-weight:550;cursor:pointer;transition:background .15s,color .15s,border-color .15s;}
#ed-widget .tt-btn:hover{background:var(--ed-surface-2) !important;color:var(--ed-text);}
#ed-widget .tt-btn.primary{background:var(--ed-accent) !important;border-color:var(--ed-accent) !important;color:#fff !important;}
#ed-widget .tt-btn.primary:hover{filter:brightness(1.06);}

/* --- corps --- */
#ed-widget .tt-body{display:grid;grid-template-columns:minmax(0,1fr) 278px;gap:16px;align-items:start;}

#ed-widget .tt-board{background:var(--ed-surface);border:1px solid var(--ed-line);border-radius:var(--ed-r-lg);overflow:hidden;min-width:0;}
#ed-widget .tt-board-h{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 16px;border-bottom:1px solid var(--ed-line);}
#ed-widget .tt-board-h h2{margin:0;font-size:13px;font-weight:600;letter-spacing:-.01em;color:var(--ed-text);}
#ed-widget .tt-hint{font-size:11px;color:var(--ed-faint);}
#ed-widget .tt-scroll{overflow-x:auto;overflow-y:hidden;-webkit-overflow-scrolling:touch;}

/* --- grille --- */
#ed-widget .tt-grid{display:grid;grid-template-columns:54px repeat(var(--tt-n,7),minmax(0,1fr));grid-template-rows:44px auto;min-width:680px;}
#ed-widget .tt-grid-day{min-width:0;grid-template-columns:54px minmax(0,1fr);}
#ed-widget .tt-corner{border-bottom:1px solid var(--ed-line);border-right:1px solid var(--ed-line);background:var(--ed-surface);}
#ed-widget .tt-dayhead{display:flex;align-items:center;justify-content:center;gap:7px;height:44px;padding:0 4px;border-bottom:1px solid var(--ed-line);border-right:1px solid var(--ed-line);cursor:pointer;transition:background .15s;min-width:0;}
#ed-widget .tt-dayhead:last-of-type{border-right:0;}
#ed-widget .tt-dayhead:hover{background:var(--ed-surface-2);}
#ed-widget .tt-dow{font-size:10px;font-weight:600;letter-spacing:.07em;color:var(--ed-muted);}
#ed-widget .tt-dnum{font-size:14px;font-weight:600;color:var(--ed-text);font-variant-numeric:tabular-nums;min-width:23px;height:23px;display:inline-grid;place-items:center;border-radius:7px;}
#ed-widget .tt-dv{font-size:10px;font-weight:600;line-height:1;padding:3px 5px;border-radius:6px;background:var(--ed-warning);color:#1a1205;font-variant-numeric:tabular-nums;}
#ed-widget .tt-dayhead.today .tt-dow{color:var(--ed-accent-2);}
#ed-widget .tt-dayhead.today .tt-dnum{background:var(--ed-accent);color:#fff;}
#ed-widget .tt-dmon{font-size:11px;color:var(--ed-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
#ed-widget .tt-grid-day .tt-dayhead{justify-content:flex-start;gap:9px;padding:0 16px;cursor:default;}

#ed-widget .tt-gutter{position:relative;border-right:1px solid var(--ed-line);background:var(--ed-surface);}
#ed-widget .tt-h{position:absolute;right:9px;font-size:10px;font-variant-numeric:tabular-nums;color:var(--ed-faint);white-space:nowrap;}
#ed-widget .tt-col{position:relative;border-right:1px solid var(--ed-line);background:var(--ed-surface);min-width:0;}
#ed-widget .tt-col:last-child{border-right:0;}
#ed-widget .tt-col.today{background:var(--ed-surface-2);}
#ed-widget .tt-line{position:absolute;left:0;right:0;height:1px;background:var(--ed-line);opacity:.7;}
#ed-widget .tt-free{position:absolute;top:14px;left:0;right:0;text-align:center;font-size:11px;color:var(--ed-faint);}

#ed-widget .tt-now{position:absolute;left:0;right:0;height:0;border-top:2px solid var(--ed-accent);z-index:3;pointer-events:none;}
#ed-widget .tt-now i{position:absolute;left:-4px;top:-5px;width:8px;height:8px;border-radius:50%;background:var(--ed-accent);}

/* --- cours --- */
#ed-widget .tt-block{position:absolute;box-sizing:border-box;z-index:2;display:flex;flex-direction:column;gap:2px;padding:6px 8px;border:1px solid var(--ed-line);border-left:3px solid var(--c,var(--ed-accent));border-radius:8px;background:var(--ed-surface-2);overflow:hidden;transition:background .15s;}
#ed-widget .tt-col.today .tt-block{background:var(--ed-surface);}
#ed-widget .tt-block:hover{background:var(--ed-surface-3);}
#ed-widget .tt-b-t{display:block;font-size:11.5px;font-weight:600;line-height:1.25;letter-spacing:-.01em;color:var(--ed-text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding-right:2px;}
#ed-widget .tt-b-m{display:block;font-size:10.5px;line-height:1.2;color:var(--ed-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-variant-numeric:tabular-nums;}
#ed-widget .tt-block.short{padding:4px 7px;justify-content:center;}
#ed-widget .tt-block.short .tt-b-m{display:none;}
#ed-widget .tt-block.short .tt-b-t{font-size:10.5px;}
#ed-widget .tt-block.ev{border-left-color:var(--ed-warning);}
#ed-widget .tt-block.ev .tt-b-t{padding-right:16px;}
#ed-widget .tt-block.ann{opacity:.5;}
#ed-widget .tt-block.ann .tt-b-t{text-decoration:line-through;}
#ed-widget .tt-b-x{position:absolute;top:3px;right:3px;width:18px;height:18px;display:grid;place-items:center;padding:0;border:0 !important;border-radius:5px !important;background:transparent !important;color:var(--ed-muted);font-size:13px;line-height:1;cursor:pointer;}
#ed-widget .tt-b-x:hover{background:var(--ed-surface-3) !important;color:var(--ed-text);}

/* --- rail --- */
#ed-widget .tt-side{min-width:0;display:flex;flex-direction:column;}
#ed-widget .tt-card{background:var(--ed-surface);border:1px solid var(--ed-line);border-radius:var(--ed-r-lg);overflow:hidden;margin-bottom:14px;}
#ed-widget .tt-side .tt-card:last-child{margin-bottom:0;}
#ed-widget .tt-card-h{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:11px 14px;border-bottom:1px solid var(--ed-line);}
#ed-widget .tt-card-h h2{margin:0;font-size:12.5px;font-weight:600;letter-spacing:-.01em;color:var(--ed-text);text-transform:capitalize;}
#ed-widget .tt-live-dot{display:inline-flex;align-items:center;gap:5px;font-size:10.5px;color:var(--ed-faint);}
#ed-widget .tt-live-dot:before{content:"";width:5px;height:5px;border-radius:50%;background:var(--ed-success);}

#ed-widget .tt-cal{padding:10px 12px 12px;}
#ed-widget .tt-cdows{display:grid;grid-template-columns:repeat(7,1fr);gap:2px;margin-bottom:4px;}
#ed-widget .tt-cdows span{text-align:center;font-size:9.5px;font-weight:600;letter-spacing:.06em;color:var(--ed-faint);}
#ed-widget .tt-cgrid{display:grid;grid-template-columns:repeat(7,1fr);gap:2px;}
#ed-widget .tt-cday{appearance:none;-webkit-appearance:none;height:29px;padding:0;border:0 !important;border-radius:7px !important;background:transparent !important;color:var(--ed-text-2);font:inherit;font-size:11.5px;font-weight:500;cursor:pointer;font-variant-numeric:tabular-nums;transition:background .12s,color .12s;}
#ed-widget .tt-cday:hover{background:var(--ed-surface-2) !important;color:var(--ed-text);}
#ed-widget .tt-cday.dim{color:var(--ed-faint);cursor:default;opacity:.45;}
#ed-widget .tt-cday.today{color:var(--ed-accent-2);font-weight:650;}
#ed-widget .tt-cday.sel{background:var(--ed-surface-3) !important;color:var(--ed-text);font-weight:600;}
#ed-widget .tt-cday.today.sel{background:var(--ed-accent) !important;color:#fff;}
#ed-widget .tt-cal-nav{display:flex;align-items:center;gap:2px;}
#ed-widget .tt-cal-nav button{appearance:none;-webkit-appearance:none;width:24px;height:24px;display:grid;place-items:center;padding:0;border:0 !important;border-radius:6px !important;background:transparent !important;color:var(--ed-muted);font:inherit;font-size:15px;line-height:1;cursor:pointer;}
#ed-widget .tt-cal-nav button:hover{background:var(--ed-surface-2) !important;color:var(--ed-text);}

#ed-widget .tt-nowlist{display:block;}
#ed-widget .tt-up{padding:11px 14px;border-bottom:1px solid var(--ed-line);}
#ed-widget .tt-up:last-child{border-bottom:0;}
#ed-widget .tt-up-top{display:flex;align-items:baseline;justify-content:space-between;gap:8px;margin-bottom:3px;}
#ed-widget .tt-up-state{font-size:10px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:var(--ed-muted);}
#ed-widget .tt-up-state.live{color:var(--ed-accent-2);}
#ed-widget .tt-up-time{font-size:10.5px;color:var(--ed-faint);font-variant-numeric:tabular-nums;white-space:nowrap;}
#ed-widget .tt-up-name{font-size:12.5px;font-weight:550;color:var(--ed-text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
#ed-widget .tt-up-meta{margin-top:1px;font-size:11px;color:var(--ed-muted);}
#ed-widget .tt-up-bar{position:relative;height:3px;margin-top:7px;border-radius:999px;background:var(--ed-surface-3);overflow:hidden;}
#ed-widget .tt-up-bar i{position:absolute;top:0;bottom:0;left:0;background:var(--ed-accent);border-radius:999px;}
#ed-widget .tt-empty{padding:16px 14px;font-size:11.5px;line-height:1.5;color:var(--ed-muted);}

#ed-widget .tt-seg.tt-seg-list{display:grid;grid-template-columns:repeat(3,1fr);gap:2px;margin:10px 12px 12px;border:0;background:var(--ed-surface-2);}
#ed-widget .tt-seg.tt-seg-list button{height:27px;padding:0 6px;}

#ed-widget .tt-loading{padding:18px 16px;}

/* --- feuille evenement --- */
.tt-sheet-wrap{position:fixed;inset:0;z-index:10000001;display:flex;align-items:center;justify-content:center;padding:18px;background:rgba(6,8,11,.55);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);font-family:'Inter',system-ui,sans-serif;}
.tt-sheet{width:100%;max-width:420px;background:var(--ed-surface);border:1px solid var(--ed-line);border-radius:18px;overflow:hidden;color:var(--ed-text);}
.tt-sheet-h{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:16px 18px;border-bottom:1px solid var(--ed-line);}
.tt-sheet-h h2{margin:0;font-size:15px;font-weight:600;letter-spacing:-.01em;}
.tt-sheet-x{width:26px;height:26px;display:grid;place-items:center;padding:0;border:0;border-radius:7px;background:transparent;color:var(--ed-muted);font-size:17px;line-height:1;cursor:pointer;}
.tt-sheet-x:hover{background:var(--ed-surface-2);color:var(--ed-text);}
.tt-form{display:grid;grid-template-columns:1fr 1fr;gap:12px;padding:16px 18px;}
.tt-f{display:flex;flex-direction:column;gap:5px;min-width:0;}
.tt-f.full{grid-column:1 / -1;}
.tt-f span{font-size:11px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;color:var(--ed-muted);}
.tt-f input,.tt-f select{width:100%;box-sizing:border-box;height:36px;padding:0 10px;border:1px solid var(--ed-line);border-radius:9px;background:var(--ed-surface-2);color:var(--ed-text);font:inherit;font-size:13px;outline:none;-webkit-appearance:none;appearance:none;}
.tt-f input:focus,.tt-f select:focus{border-color:var(--ed-accent);}
.tt-sheet-f{display:flex;justify-content:flex-end;gap:8px;padding:14px 18px 18px;border-top:1px solid var(--ed-line);}
.tt-sheet-f .tt-btn{height:34px;padding:0 14px;}

@media(max-width:1120px){
  #ed-widget .tt-body{grid-template-columns:minmax(0,1fr);}
  #ed-widget .tt-side{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:16px;}
  #ed-widget .tt-card{margin-bottom:0;}
  #ed-widget .tt-side .tt-card:nth-child(3){grid-column:1 / -1;}}
@media(max-width:768px){
  #ed-widget .tt-page{padding:70px 14px 96px;}
  #ed-widget .tt-head h1{font-size:22px;}
  #ed-widget .tt-tools{width:100%;}
  #ed-widget .tt-nav{flex:1;justify-content:space-between;}
  #ed-widget .tt-side{grid-template-columns:minmax(0,1fr);}
  #ed-widget .tt-side .tt-card:nth-child(3){grid-column:auto;}}
@media(max-width:480px){
  #ed-widget .tt-head{margin-bottom:14px;}
  #ed-widget .tt-seg{order:2;}
  #ed-widget .tt-btn.primary{flex:1;}
  #ed-widget .tt-hint{display:none;}}
/* ============================================================
   MODULES — Messagerie
   ============================================================ */
#ed-widget .ms-app{display:grid;grid-template-columns:212px 336px minmax(0,1fr);height:100%;min-height:0;background:var(--ed-bg);}
#ed-widget .ms-side{display:flex;flex-direction:column;min-height:0;overflow-y:auto;padding:12px 8px 16px;border-right:1px solid var(--ed-line);background:var(--ed-surface);}
#ed-widget .ms-sideh{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px 6px;}
#ed-widget .ms-brand{font-size:10.5px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:var(--ed-muted);}
#ed-widget .ms-nav{display:flex;flex-direction:column;gap:1px;margin-bottom:6px;}
#ed-widget .ms-tags{display:flex;flex-direction:column;gap:1px;}
#ed-widget .ms-folder{appearance:none;-webkit-appearance:none;display:flex;align-items:center;gap:9px;width:100%;height:32px;padding:0 10px;border:0 !important;border-radius:8px !important;background:transparent !important;color:var(--ed-text-2);font:inherit;font-size:12.5px;font-weight:500;text-align:left;cursor:pointer;transition:background .14s,color .14s;}
#ed-widget .ms-folder svg{flex-shrink:0;opacity:.55;}
#ed-widget .ms-folder span{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
#ed-widget .ms-folder b{font-size:10.5px;font-weight:600;color:var(--ed-muted);font-variant-numeric:tabular-nums;}
#ed-widget .ms-folder:hover{background:var(--ed-surface-2) !important;color:var(--ed-text);}
#ed-widget .ms-folder.active{background:var(--ed-accent-bg) !important;color:var(--ed-accent-2);}
#ed-widget .ms-folder.active svg{opacity:1;}
#ed-widget .ms-folder.active b{color:var(--ed-accent-2);opacity:.8;}
#ed-widget .ms-dot{width:7px;height:7px;border-radius:50%;flex-shrink:0;}
#ed-widget .ms-deltag{display:none;flex-shrink:0;opacity:.6;line-height:0;}
#ed-widget .ms-folder:hover .ms-deltag{display:block;}
#ed-widget .ms-note{padding:4px 10px 8px;font-size:11px;color:var(--ed-faint);}
#ed-widget .ms-mini{appearance:none;-webkit-appearance:none;width:24px;height:24px;display:grid;place-items:center;padding:0;border:0 !important;border-radius:6px !important;background:transparent !important;color:var(--ed-muted);cursor:pointer;line-height:0;}
#ed-widget .ms-mini:hover{background:var(--ed-surface-2) !important;color:var(--ed-text);}
#ed-widget .ms-mini.on{color:var(--ed-accent-2);}

#ed-widget .ms-list{display:flex;flex-direction:column;min-height:0;min-width:0;border-right:1px solid var(--ed-line);background:var(--ed-bg);}
#ed-widget .ms-listhead{flex-shrink:0;padding:16px 14px 0;background:var(--ed-bg);}
#ed-widget .ms-listtop{display:flex;align-items:baseline;justify-content:space-between;gap:10px;margin-bottom:10px;}
#ed-widget .ms-listtop h1{margin:0;font-size:19px;font-weight:650;letter-spacing:-.025em;color:var(--ed-text);}
#ed-widget .ms-count{margin:0;font-size:11px;color:var(--ed-muted);font-variant-numeric:tabular-nums;white-space:nowrap;}
#ed-widget .ms-search{display:flex;align-items:center;gap:8px;height:34px;padding:0 10px;border:1px solid var(--ed-line);border-radius:9px;background:var(--ed-surface);color:var(--ed-muted);}
#ed-widget .ms-search input{flex:1;min-width:0;border:0;background:none;outline:none;color:var(--ed-text);font:inherit;font-size:12.5px;}
#ed-widget .ms-search input::placeholder{color:var(--ed-faint);}
#ed-widget .ms-fchips{display:none;gap:6px;margin:12px -14px 0;padding:0 14px 10px;overflow-x:auto;border-bottom:1px solid var(--ed-line);}
#ed-widget .ms-fchip{appearance:none;-webkit-appearance:none;flex-shrink:0;height:26px;padding:0 10px;border:1px solid var(--ed-line) !important;border-radius:999px !important;background:transparent !important;color:var(--ed-muted);font:inherit;font-size:11.5px;font-weight:550;cursor:pointer;}
#ed-widget .ms-fchip.on{background:var(--ed-accent-bg) !important;border-color:var(--ed-accent-border) !important;color:var(--ed-accent-2);}
#ed-widget .ms-rows{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;}
#ed-widget .ms-row{display:flex;gap:11px;padding:12px 14px;border-bottom:1px solid var(--ed-line);cursor:pointer;transition:background .14s;}
#ed-widget .ms-row:hover{background:var(--ed-surface-2);}
#ed-widget .ms-row.selected{background:var(--ed-accent-bg);}
#ed-widget .ms-av{flex-shrink:0;width:34px;height:34px;border-radius:50%;display:grid;place-items:center;font-size:11px;font-weight:650;letter-spacing:.02em;color:#fff;background:var(--ed-surface-3);}
#ed-widget .ms-rowmain{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px;}
#ed-widget .ms-r1{display:flex;align-items:baseline;justify-content:space-between;gap:8px;}
#ed-widget .ms-r1 b{font-size:12.5px;font-weight:600;color:var(--ed-text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
#ed-widget .ms-r1 time{flex-shrink:0;font-size:10.5px;color:var(--ed-faint);font-variant-numeric:tabular-nums;}
#ed-widget .ms-subj{font-size:12px;font-weight:550;color:var(--ed-text-2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
#ed-widget .ms-prev{font-size:11.5px;line-height:1.35;color:var(--ed-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
#ed-widget .ms-rowfoot{display:flex;align-items:center;gap:5px;flex-wrap:wrap;margin-top:4px;}
#ed-widget .ms-tagchip{display:inline-flex;align-items:center;gap:5px;max-width:150px;height:19px;padding:0 7px;border-radius:999px;background:var(--ed-surface-2);font-size:10px;font-weight:550;color:var(--ed-text-2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
#ed-widget .ms-tagchip i{width:5px;height:5px;border-radius:50%;flex-shrink:0;}
#ed-widget .ms-tagchip.ghost{background:transparent;border:1px solid var(--ed-line);color:var(--ed-muted);}
#ed-widget .ms-tagchip svg{flex-shrink:0;opacity:.6;}
#ed-widget .ms-tagbtn{appearance:none;-webkit-appearance:none;display:inline-flex;align-items:center;justify-content:center;gap:4px;height:19px;min-width:19px;padding:0 5px;border:0 !important;border-radius:6px !important;background:transparent !important;color:var(--ed-faint);font:inherit;font-size:10.5px;cursor:pointer;line-height:0;}
#ed-widget .ms-tagbtn:hover{background:var(--ed-surface-3) !important;color:var(--ed-text);}
#ed-widget .ms-tagbtn.add{height:24px;padding:0 9px;border:1px dashed var(--ed-line) !important;font-size:11px;line-height:1;}

#ed-widget .ms-reader{min-width:0;min-height:0;overflow:hidden;background:var(--ed-bg);}
#ed-widget .ms-read{height:100%;overflow-y:auto;padding:0 0 40px;}
#ed-widget .ms-readbar{position:sticky;top:0;z-index:2;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 16px;border-bottom:1px solid var(--ed-line);background:var(--ed-bg);}
#ed-widget .ms-back{appearance:none;-webkit-appearance:none;display:inline-flex;align-items:center;gap:5px;height:28px;padding:0 9px 0 6px;border:0 !important;border-radius:7px !important;background:transparent !important;color:var(--ed-text-2);font:inherit;font-size:12px;font-weight:550;cursor:pointer;}
#ed-widget .ms-back:hover{background:var(--ed-surface-2) !important;color:var(--ed-text);}
#ed-widget .ms-readhead{padding:22px 24px 16px;border-bottom:1px solid var(--ed-line);}
#ed-widget .ms-subject{margin:0 0 14px;font-size:21px;line-height:1.25;font-weight:650;letter-spacing:-.025em;color:var(--ed-text);}
#ed-widget .ms-who{display:flex;align-items:center;gap:10px;}
#ed-widget .ms-whotxt{display:flex;flex-direction:column;gap:1px;min-width:0;}
#ed-widget .ms-whotxt b{font-size:12.5px;font-weight:600;color:var(--ed-text);}
#ed-widget .ms-whotxt span{font-size:11px;color:var(--ed-muted);}
#ed-widget .ms-body{padding:20px 24px 8px;font-size:13.5px;line-height:1.65;color:var(--ed-text-2);overflow-wrap:anywhere;}
#ed-widget .ms-body *{max-width:100%;}
#ed-widget .ms-body a{color:var(--ed-accent-2);}
#ed-widget .ms-body img{height:auto;}
#ed-widget .ms-readsec{padding:16px 24px 0;}
#ed-widget .ms-readsec-h{margin-bottom:9px;font-size:10.5px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:var(--ed-muted);}
#ed-widget .ms-tagrow{display:flex;align-items:center;gap:6px;flex-wrap:wrap;}
#ed-widget .ms-tagrow .ms-deltag{display:inline-flex;align-items:center;justify-content:center;width:14px;height:14px;border:0;background:transparent;color:var(--ed-muted);cursor:pointer;line-height:0;opacity:.7;}
#ed-widget .ms-tagrow .ms-deltag:hover{color:var(--ed-danger);opacity:1;}
#ed-widget .ms-attachlist{display:flex;flex-direction:column;gap:6px;}
#ed-widget .ms-attach{appearance:none;-webkit-appearance:none;display:flex;align-items:center;gap:10px;width:100%;padding:10px 12px;border:1px solid var(--ed-line) !important;border-radius:10px !important;background:var(--ed-surface) !important;color:var(--ed-text);font:inherit;text-align:left;cursor:pointer;}
#ed-widget .ms-attach:hover{background:var(--ed-surface-2) !important;}
#ed-widget .ms-fileic{flex-shrink:0;width:30px;height:30px;display:grid;place-items:center;border-radius:8px;background:var(--ed-surface-2);color:var(--ed-muted);}
#ed-widget .ms-filetxt{display:flex;flex-direction:column;gap:1px;min-width:0;}
#ed-widget .ms-filetxt b{font-size:12.5px;font-weight:550;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
#ed-widget .ms-filetxt em{font-size:10.5px;font-style:normal;color:var(--ed-muted);}
#ed-widget .ms-empty{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;height:100%;min-height:220px;padding:24px;text-align:center;}
#ed-widget .ms-empty b{font-size:13px;font-weight:600;color:var(--ed-text-2);}
#ed-widget .ms-empty span{font-size:12px;line-height:1.5;color:var(--ed-muted);max-width:240px;}

@media(max-width:1180px){
  #ed-widget .ms-app{grid-template-columns:336px minmax(0,1fr);}
  #ed-widget .ms-side{display:none;}
  #ed-widget .ms-fchips{display:flex;}}
@media(max-width:860px){
  #ed-widget .ms-app{grid-template-columns:minmax(0,1fr);}
  #ed-widget .ms-list{border-right:0;}
  #ed-widget .ms-reader{display:none;}
  #ed-widget .ms-app.reading .ms-list{display:none;}
  #ed-widget .ms-app.reading .ms-reader{display:block;}}
@media(max-width:768px){
  #ed-widget .ms-listhead{padding-top:70px;}}
/* ============================================================
   MODULES — Vie scolaire & carnet
   ============================================================ */
#ed-widget .sl-page{display:block;width:100%;max-width:1120px;margin:0 auto;padding:26px 30px 60px;box-sizing:border-box;}
#ed-widget .sl-head{display:flex;align-items:flex-end;justify-content:space-between;gap:18px;flex-wrap:wrap;margin-bottom:16px;}
#ed-widget .sl-headmain{min-width:0;}
#ed-widget .sl-eyebrow{font-size:11px;font-weight:600;letter-spacing:.09em;text-transform:uppercase;color:var(--ed-muted);margin-bottom:8px;}
#ed-widget .sl-head h1{margin:0;font-size:26px;line-height:1.08;font-weight:650;letter-spacing:-.03em;color:var(--ed-text);}
#ed-widget .sl-sub{margin:8px 0 0;font-size:12.5px;line-height:1.4;color:var(--ed-muted);min-height:17px;}
#ed-widget .sl-search{display:flex;align-items:center;gap:8px;width:250px;max-width:100%;height:34px;padding:0 10px;border:1px solid var(--ed-line);border-radius:9px;background:var(--ed-surface);color:var(--ed-muted);}
#ed-widget .sl-search input{flex:1;min-width:0;border:0;background:none;outline:none;color:var(--ed-text);font:inherit;font-size:12.5px;}
#ed-widget .sl-search input::placeholder{color:var(--ed-faint);}

#ed-widget .sl-seg{display:inline-flex;align-items:center;gap:2px;padding:3px;margin-bottom:16px;border-radius:11px;background:var(--ed-surface-2);border:1px solid var(--ed-line);}
#ed-widget .sl-f{appearance:none;-webkit-appearance:none;height:26px;padding:0 12px;border:0 !important;border-radius:8px !important;background:transparent !important;color:var(--ed-muted);font:inherit;font-size:12px;font-weight:550;cursor:pointer;white-space:nowrap;transition:background .15s,color .15s;}
#ed-widget .sl-f:hover{color:var(--ed-text-2);}
#ed-widget .sl-f.on{background:var(--ed-surface) !important;color:var(--ed-text);}

#ed-widget .sl-body{display:grid;grid-template-columns:minmax(0,1fr) 282px;gap:16px;align-items:start;}
#ed-widget .sl-main{background:var(--ed-surface);border:1px solid var(--ed-line);border-radius:var(--ed-r-lg);overflow:hidden;min-width:0;}
#ed-widget .sl-month{padding:9px 16px;background:var(--ed-surface-2);border-bottom:1px solid var(--ed-line);}
#ed-widget .sl-month span{font-size:10.5px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:var(--ed-muted);}

#ed-widget .sl-row{display:grid;grid-template-columns:40px 32px minmax(0,1fr) auto;align-items:start;gap:12px;padding:13px 16px;border-bottom:1px solid var(--ed-line);cursor:pointer;transition:background .15s;}
#ed-widget .sl-row:last-child{border-bottom:0;}
#ed-widget .sl-row:hover{background:var(--ed-surface-2);}
#ed-widget .sl-date{display:flex;flex-direction:column;align-items:center;gap:1px;padding-top:1px;}
#ed-widget .sl-date b{font-size:15px;font-weight:650;letter-spacing:-.02em;color:var(--ed-text);font-variant-numeric:tabular-nums;}
#ed-widget .sl-date span{font-size:9.5px;font-weight:600;letter-spacing:.05em;text-transform:uppercase;color:var(--ed-faint);}
#ed-widget .sl-ic{width:32px;height:32px;display:grid;place-items:center;border-radius:9px;background:var(--ed-surface-2);color:var(--ed-muted);}
#ed-widget .sl-ic.absence,.sl-ic.punition{color:var(--ed-danger);}
#ed-widget .sl-ic.retard{color:var(--ed-warning);}
#ed-widget .sl-ic.correspondance{color:var(--ed-accent-2);}
#ed-widget .sl-ic.remarque{color:var(--ed-accent-2);}
#ed-widget .sl-ic.suivi{color:var(--ed-muted);}
#ed-widget .sl-ic.encouragement{color:var(--ed-success);}
#ed-widget .sl-rmain{min-width:0;}
#ed-widget .sl-r1{display:flex;align-items:center;gap:7px;margin-bottom:3px;flex-wrap:wrap;}
#ed-widget .sl-type{font-size:10px;font-weight:600;letter-spacing:.07em;text-transform:uppercase;color:var(--ed-muted);}
#ed-widget .sl-pill{display:inline-flex;align-items:center;height:17px;padding:0 6px;border-radius:5px;background:var(--ed-surface-2);font-size:9.5px;font-weight:600;letter-spacing:.03em;color:var(--ed-muted);}
#ed-widget .sl-pill.ok{background:var(--ed-accent-bg);color:var(--ed-success);}
#ed-widget .sl-pill.warn{background:var(--ed-surface-2);color:var(--ed-warning);}
#ed-widget .sl-text{font-size:12.5px;line-height:1.45;color:var(--ed-text-2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
#ed-widget .sl-text b{font-weight:600;color:var(--ed-text);}
#ed-widget .sl-full{display:none;margin-top:9px;padding-top:9px;border-top:1px solid var(--ed-line);font-size:12.5px;line-height:1.6;color:var(--ed-text-2);overflow-wrap:anywhere;}
#ed-widget .sl-full *{max-width:100%;}
#ed-widget .sl-row.open .sl-text{white-space:normal;}
#ed-widget .sl-row.open .sl-full{display:block;}
#ed-widget .sl-time{display:flex;flex-direction:column;align-items:flex-end;gap:1px;font-size:11.5px;font-weight:550;color:var(--ed-text-2);font-variant-numeric:tabular-nums;}
#ed-widget .sl-time span{font-size:9.5px;font-weight:500;color:var(--ed-faint);}

#ed-widget .sl-side{display:flex;flex-direction:column;gap:14px;min-width:0;}
#ed-widget .sl-card{background:var(--ed-surface);border:1px solid var(--ed-line);border-radius:var(--ed-r-lg);overflow:hidden;}
#ed-widget .sl-card-h{padding:11px 14px;border-bottom:1px solid var(--ed-line);}
#ed-widget .sl-card-h h2{margin:0;font-size:12.5px;font-weight:600;letter-spacing:-.01em;color:var(--ed-text);}
#ed-widget .sl-stats{display:grid;grid-template-columns:1fr 1fr;gap:1px;background:var(--ed-line);}
#ed-widget .sl-stat{display:flex;flex-direction:column;gap:2px;padding:12px 14px;background:var(--ed-surface);}
#ed-widget .sl-stat span{font-size:10.5px;color:var(--ed-muted);}
#ed-widget .sl-stat b{font-size:19px;font-weight:650;letter-spacing:-.03em;color:var(--ed-text);font-variant-numeric:tabular-nums;}
#ed-widget .sl-warn{padding:10px 14px;border-top:1px solid var(--ed-line);font-size:11.5px;font-weight:550;color:var(--ed-warning);}
#ed-widget .sl-recent{display:flex;align-items:center;gap:8px;padding:10px 14px;border-bottom:1px solid var(--ed-line);}
#ed-widget .sl-recent:last-child{border-bottom:0;}
#ed-widget .sl-dot{width:6px;height:6px;border-radius:50%;flex-shrink:0;background:var(--ed-muted);}
#ed-widget .sl-dot.absence,.sl-dot.punition{background:var(--ed-danger);}
#ed-widget .sl-dot.retard{background:var(--ed-warning);}
#ed-widget .sl-dot.correspondance{background:var(--ed-accent);}
#ed-widget .sl-dot.remarque{background:var(--ed-accent-2);}
#ed-widget .sl-dot.suivi{background:var(--ed-muted);}
#ed-widget .sl-dot.encouragement{background:var(--ed-success);}
#ed-widget .sl-rname{flex:1;min-width:0;font-size:12px;color:var(--ed-text-2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
#ed-widget .sl-rdate{flex-shrink:0;font-size:10px;color:var(--ed-faint);}
#ed-widget .sl-empty{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;padding:44px 20px;text-align:center;}
#ed-widget .sl-empty b{font-size:13px;font-weight:600;color:var(--ed-text-2);}
#ed-widget .sl-empty span{font-size:12px;color:var(--ed-muted);}
#ed-widget .sl-empty.sm{padding:20px 14px;}

@media(max-width:1000px){
  #ed-widget .sl-body{grid-template-columns:minmax(0,1fr);}
  #ed-widget .sl-side{display:grid;grid-template-columns:1fr 1fr;gap:14px;}}
@media(max-width:768px){
  #ed-widget .sl-page{padding:70px 14px 96px;}
  #ed-widget .sl-head h1{font-size:22px;}
  #ed-widget .sl-search{width:100%;}
  #ed-widget .sl-side{grid-template-columns:minmax(0,1fr);}
  #ed-widget .sl-row{grid-template-columns:34px 30px minmax(0,1fr);gap:10px;padding:12px 14px;}
  #ed-widget .sl-time{display:none;}}
/* ============================================================
   MODULES — Parametres
   ============================================================ */
#ed-widget .st-page{display:block;width:100%;max-width:900px;margin:0 auto;padding:26px 30px 60px;box-sizing:border-box;}
#ed-widget .st-head{margin-bottom:18px;}
#ed-widget .st-eyebrow{font-size:11px;font-weight:600;letter-spacing:.09em;text-transform:uppercase;color:var(--ed-muted);margin-bottom:8px;}
#ed-widget .st-head h1{margin:0;font-size:26px;line-height:1.08;font-weight:650;letter-spacing:-.03em;color:var(--ed-text);}
#ed-widget .st-sub{margin:8px 0 0;font-size:12.5px;line-height:1.4;color:var(--ed-muted);}

#ed-widget .st-mod{margin-bottom:16px;background:var(--ed-surface);border:1px solid var(--ed-line);border-radius:var(--ed-r-lg);overflow:hidden;}
#ed-widget .st-mod-h{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px 18px;border-bottom:1px solid var(--ed-line);}
#ed-widget .st-mod-h h2{margin:0;font-size:13px;font-weight:600;letter-spacing:-.01em;color:var(--ed-text);}
#ed-widget .st-mod-x{font-size:11.5px;color:var(--ed-muted);white-space:nowrap;}
#ed-widget .st-row{display:flex;align-items:center;justify-content:space-between;gap:20px;padding:13px 18px;border-bottom:1px solid var(--ed-line);}
#ed-widget .st-row:last-of-type{border-bottom:0;}
#ed-widget .st-lbl{min-width:0;max-width:64%;}
#ed-widget .st-lbl b{display:block;font-size:13px;font-weight:550;letter-spacing:-.01em;color:var(--ed-text);}
#ed-widget .st-lbl span{display:block;margin-top:2px;font-size:11.5px;line-height:1.35;color:var(--ed-muted);}
#ed-widget .st-val{flex-shrink:0;font-size:12px;font-weight:600;color:var(--ed-text-2);font-variant-numeric:tabular-nums;}

#ed-widget .st-seg{flex-shrink:0;display:inline-flex;align-items:center;gap:2px;padding:3px;border-radius:10px;background:var(--ed-surface-2);border:1px solid var(--ed-line);}
#ed-widget .st-seg-btn{appearance:none;-webkit-appearance:none;border:0 !important;background:transparent !important;color:var(--ed-muted);font:inherit;font-size:12px;font-weight:550;line-height:1;height:26px;padding:0 11px;border-radius:8px !important;cursor:pointer;white-space:nowrap;}
#ed-widget .st-seg-btn:hover{color:var(--ed-text-2);}
#ed-widget .st-seg-btn.on{background:var(--ed-surface) !important;color:var(--ed-text);}

#ed-widget .st-swatches{flex-shrink:0;display:flex;align-items:center;gap:9px;}
#ed-widget .st-swatch{appearance:none;-webkit-appearance:none;width:23px;height:23px;padding:0;border:2px solid transparent !important;border-radius:50% !important;cursor:pointer;transition:border-color .15s;}
#ed-widget .st-swatch.on{border-color:var(--ed-text) !important;}

#ed-widget .st-switch{position:relative;flex-shrink:0;display:inline-flex;cursor:pointer;}
#ed-widget .st-switch input{position:absolute;opacity:0;width:0;height:0;}
#ed-widget .st-sl{position:relative;display:block;width:38px;height:22px;border-radius:999px;background:var(--ed-surface-3);border:1px solid var(--ed-line);transition:background .18s,border-color .18s;}
#ed-widget .st-sl:after{content:"";position:absolute;top:2px;left:2px;width:16px;height:16px;border-radius:50%;background:var(--ed-text-2);transition:transform .18s,background .18s;}
#ed-widget .st-switch input:checked + .st-sl{background:var(--ed-accent);border-color:var(--ed-accent);}
#ed-widget .st-switch input:checked + .st-sl:after{transform:translateX(16px);background:#fff;}

#ed-widget .st-num{flex-shrink:0;width:64px;height:32px;padding:0 8px;border:1px solid var(--ed-line) !important;border-radius:8px !important;background:var(--ed-surface-2) !important;color:var(--ed-text);font:inherit;font-size:13px;text-align:center;outline:none;}
#ed-widget .st-num:focus{border-color:var(--ed-accent) !important;}
#ed-widget .st-slider{padding:0 18px 16px;}
#ed-widget .st-range{-webkit-appearance:none;appearance:none;width:100%;height:4px;border-radius:999px;background:var(--ed-surface-3);outline:none;}
#ed-widget .st-range::-webkit-slider-thumb{-webkit-appearance:none;width:16px;height:16px;border-radius:50%;background:var(--ed-accent);border:2px solid var(--ed-surface);cursor:pointer;}
#ed-widget .st-range::-moz-range-thumb{width:14px;height:14px;border:2px solid var(--ed-surface);border-radius:50%;background:var(--ed-accent);cursor:pointer;}

#ed-widget .st-ghost,#ed-widget .st-danger{appearance:none;-webkit-appearance:none;flex-shrink:0;height:32px;padding:0 12px;border:1px solid var(--ed-line) !important;border-radius:8px !important;background:transparent !important;color:var(--ed-text-2);font:inherit;font-size:12px;font-weight:550;cursor:pointer;transition:background .15s,color .15s,border-color .15s;}
#ed-widget .st-ghost:hover{background:var(--ed-surface-2) !important;color:var(--ed-text);}
#ed-widget .st-danger{color:var(--ed-danger);border-color:var(--ed-line) !important;}
#ed-widget .st-danger:hover{background:var(--ed-surface-2) !important;}
#ed-widget .st-danger.armed{background:var(--ed-danger) !important;border-color:var(--ed-danger) !important;color:#fff !important;}
#ed-widget #clientInfoText{padding:0 18px 16px;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11px;line-height:1.8;color:var(--ed-muted);white-space:pre-wrap;overflow-wrap:anywhere;}

@media(max-width:768px){
  #ed-widget .st-page{padding:70px 14px 96px;}
  #ed-widget .st-head h1{font-size:23px;}
  #ed-widget .st-row{flex-wrap:wrap;gap:10px;}
  #ed-widget .st-lbl{max-width:100%;}}</style>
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
<button class="tab-btn" data-tab="settings"><img src="${iconeParam}" width="18" height="18"><span class="btn-label">Paramètres</span></button>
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
      var menuFab = document.getElementById("ed-menu-fab");
      if (menuFab)
        menuFab.addEventListener("click", function (e) {
          e.stopPropagation();
          ouvrirSideNav();
        });
      var sideOverlay = document.getElementById("ed-side-overlay");
      if (sideOverlay)
        sideOverlay.addEventListener("click", function () {
          fermerSideNav();
        });
      var sideToggle = document.getElementById("side-toggle");
      if (sideToggle)
        sideToggle.addEventListener("click", function (e) {
          e.stopPropagation();
          basculerSideToggle();
        });
      window.retour = function () {
        if (vuePrec === "devoirs") devoirs();
        else if (vuePrec === "notes") notes();
        else devoirs();
      };
      /* 08. Démarrage : navigation, trimestre, premier rendu. */
      /** (Re)branche les clics de la barre laterale apres un rendu. */
      function brancherBtns() {
        document
          .querySelectorAll("#ed-widget .tab-btn")
          .forEach(function (btn) {
            btn.replaceWith(btn.cloneNode(true));
          });
        document
          .querySelectorAll("#ed-widget .tab-btn")
          .forEach(function (btn) {
            btn.addEventListener("click", function () {
              changerOnglet(this.getAttribute("data-tab"));
            });
          });
      }
      brancherBtns();
      applyTabVisibility();
      setTimeout(applyTabVisibility, 60);
      /** Change de vue, memorise le scroll et relance le rendu. */
      function changerOnglet(tab) {
        onglet = tab;
        var muiShell = document.querySelector("#ed-widget .m-container");
        if (muiShell) muiShell.classList.toggle("mui-mode", tab === "messagerie");
        if (tab === "messagerie" && !msgsOpened) {
          msgsOpened = true;
          lsEcrire("ed_msgs_opened", "true");
          majCountsSide();
        }
        if (tab === "notes") {
          markNotesAsSeen();
        }
        document
          .querySelectorAll("#ed-widget .tab-btn")
          .forEach(function (btn) {
            btn.classList.remove("active");
          });
        document
          .querySelectorAll('#ed-widget .tab-btn[data-tab="' + tab + '"]')
          .forEach(function (btn) {
            btn.classList.add("active");
          });
        var sel = document.querySelector("#ed-widget .selector-container");
        if (sel) sel.style.display = "none";
        if (window.innerWidth <= 768) fermerSideNav();
        afficherContenu();
      }
      window.changerOnglet = changerOnglet;
      document
        .querySelectorAll('#ed-widget .tab-btn[data-tab="accueil"]')
        .forEach(function (b) {
          b.classList.add("active");
        });
      var selTri = document.createElement("div");
      selTri.className = "selector-container";
      selTri.innerHTML =
        '<div class="trimester-selector"><button class="trimester-option" data-tri="A001">1er Trimestre</button><button class="trimester-option" data-tri="A002">2eme Trimestre</button><button class="trimester-option" data-tri="A003">3eme Trimestre</button></div>';
      var contDiv = document.getElementById("ed-content");
      contDiv.parentNode.insertBefore(selTri, contDiv);
      selTri.style.display = "none";
      afficherContenu();
      majCountsSide();
      document
        .querySelectorAll("#ed-widget .trimester-option")
        .forEach(function (btn) {
          btn.addEventListener("click", function () {
            triActuel = this.getAttribute("data-tri");
            document
              .querySelectorAll("#ed-widget .trimester-option")
              .forEach(function (b) {
                b.classList.remove("active");
              });
            this.classList.add("active");
            if (onglet === "notes") notes();
          });
        });
      var actifTri = document.querySelector(
        '#ed-widget .trimester-option[data-tri="' + triActuel + '"]',
      );
      if (actifTri) actifTri.classList.add("active");
      completion("Charger");
    }, 50);
  } catch (erreur) {
    var dbg = document.createElement("div");
    dbg.style.cssText =
      "position:fixed;top:0;left:0;right:0;z-index:99999999;background:#400;color:#fff;font:12px monospace;padding:10px;white-space:pre-wrap;";
    dbg.textContent =
      "ED WIDGET ERROR: " + (erreur && erreur.stack ? erreur.stack : erreur);
    document.body.appendChild(dbg);
    console.error(erreur);
  }
})();
