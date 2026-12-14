/* EcoleDirecte — service worker / page d'arriere-plan.
   L'extension ne fait rien tant que l'utilisateur ne clique pas sur l'icone.
   - premier clic sur ecoledirecte.com : ed.js est injecte dans la page ;
   - second clic : la page est rechargee, donc l'overlay disparait ;
   - un rechargement ou une navigation remet l'onglet a l'etat inactif.
   Aucun content script permanent, aucun acces reseau. */
"use strict";

var DOMAINE = "ecoledirecte.com";
var CLE = "ed_onglets_actifs";

function estEcoleDirecte(url) {
  try {
    var u = new URL(url);
    if (u.protocol !== "https:" && u.protocol !== "http:") return false;
    return u.hostname === DOMAINE || u.hostname.slice(-(DOMAINE.length + 1)) === "." + DOMAINE;
  } catch (e) {
    return false;
  }
}

async function lireActifs() {
  try {
    var r = await chrome.storage.session.get(CLE);
    var v = r && r[CLE];
    return v && typeof v === "object" ? v : {};
  } catch (e) {
    return {};
  }
}

async function ecrireActifs(actifs) {
  try {
    await chrome.storage.session.set({ [CLE]: actifs });
  } catch (e) {
    /* stockage de session indisponible : l'onglet sera juste reactive */
  }
}

async function poserBadge(tabId, actif) {
  try {
    await chrome.action.setBadgeBackgroundColor({ tabId: tabId, color: "#3e63dd" });
    await chrome.action.setBadgeText({ tabId: tabId, text: actif ? "ON" : "" });
  } catch (e) {}
}

async function oublier(tabId) {
  var actifs = await lireActifs();
  var id = String(tabId);
  if (!actifs[id]) return;
  delete actifs[id];
  await ecrireActifs(actifs);
  await poserBadge(tabId, false);
}

async function basculer(tab) {
  if (!tab || typeof tab.id !== "number" || tab.id < 0) return;
  if (!estEcoleDirecte(tab.url)) return;
  var id = String(tab.id);
  var actifs = await lireActifs();

  if (actifs[id]) {
    delete actifs[id];
    await ecrireActifs(actifs);
    await poserBadge(tab.id, false);
    try {
      await chrome.tabs.reload(tab.id);
    } catch (e) {}
    return;
  }

  /* On reserve l'onglet avant l'injection : un double clic rapide ne peut
     pas lancer ed.js deux fois. */
  actifs[id] = true;
  await ecrireActifs(actifs);
  try {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      world: "MAIN",
      files: ["ed.js"],
    });
    await poserBadge(tab.id, true);
  } catch (e) {
    delete actifs[id];
    await ecrireActifs(actifs);
    await poserBadge(tab.id, false);
    console.error("[ED] injection impossible :", e);
  }
}

chrome.action.onClicked.addListener(function (tab) {
  return basculer(tab);
});

chrome.tabs.onUpdated.addListener(function (tabId, changeInfo) {
  if (!changeInfo || changeInfo.status !== "loading") return;
  return oublier(tabId);
});

chrome.tabs.onRemoved.addListener(function (tabId) {
  return oublier(tabId);
});
