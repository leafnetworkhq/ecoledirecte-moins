/* Assemble les deux extensions dans dist/ :
     dist/chrome/   -> Chrome, Edge, Brave (service worker)
     dist/firefox/  -> Firefox 128+ (page d'arriere-plan)
   ed.js est copie tel quel : le fichier injecte est celui du depot.
   Aucun telechargement : l'icone vient de extension/icons/. */
import { cp, mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";

const racine = path.resolve(import.meta.dirname, "..");
const source = path.join(racine, "extension");
const dist = path.join(racine, "dist");
const ed = path.join(racine, "ed.js");

const cibles = [
  { nom: "chrome", manifeste: "manifest.chrome.json" },
  { nom: "firefox", manifeste: "manifest.firefox.json" },
];

async function principal() {
  await stat(ed).catch(() => {
    throw new Error("ed.js introuvable a la racine du depot");
  });
  const codeEd = await readFile(ed, "utf8");
  if (!codeEd.trim()) throw new Error("ed.js est vide");

  await rm(dist, { recursive: true, force: true });

  for (const cible of cibles) {
    const sortie = path.join(dist, cible.nom);
    await mkdir(sortie, { recursive: true });
    await cp(ed, path.join(sortie, "ed.js"));
    await cp(path.join(source, "background.js"), path.join(sortie, "background.js"));
    await cp(path.join(source, "icons"), path.join(sortie, "icons"), { recursive: true });

    const brut = await readFile(path.join(source, cible.manifeste), "utf8");
    const manifeste = JSON.parse(brut);
    if (manifeste.manifest_version !== 3) throw new Error(cible.nom + " : manifest_version doit valoir 3");
    await writeFile(path.join(sortie, "manifest.json"), JSON.stringify(manifeste, null, 2) + "\n");

    console.log(
      "dist/" + cible.nom + " : " + manifeste.name + " " + manifeste.version + " (ed.js " + codeEd.length + " octets)",
    );
  }
}

principal().catch((erreur) => {
  console.error("Echec du build :", erreur.message);
  process.exit(1);
});
