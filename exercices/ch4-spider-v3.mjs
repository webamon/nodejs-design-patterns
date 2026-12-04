/**
 * Ch. 4 — p. 110-121 — Web spider v3 (code du livre, pour lecture / comparaison avec le v4)
 * =========================================================================================
 *
 * Ce fichier n'est PAS exécutable seul : utils.js (urlToFilename, exists, getPageLinks…) n'est
 * pas fourni. À lire à côté de ch4-spider-v4-spiderTask.mjs.
 *
 * Assemblé à partir de :
 *   - spider()       : p. 110-111 (version v2, inchangée en v3)
 *   - spidering      : p. 121 (correction de la race condition)
 *   - spiderLinks()  : p. 117-118 (version CONCURRENTE, compteur + hasErrors)
 *   - spider-cli.js  : p. 113
 *
 * 🔑 Ce qu'il faut regarder pour la question du v4 :
 *   Ici, spider() ne rappelle son `cb` qu'APRÈS spiderLinks(…, cb), qui ne rappelle `cb`
 *   qu'une fois TOUS les enfants finis (compteur `completed`). Les enfants rappellent leur cb
 *   seulement quand LEURS enfants ont fini, etc.
 *   → la fin de tout le parcours remonte de callback en callback jusqu'au CLI (lignes ⬆️).
 *
 * (Rappel : le `done` du livre a un bug — 2 erreurs → cb appelé 2 fois. Correctif : `if (err && !hasErrors)`.
 *  On garde ici le code du livre tel quel.)
 */

import { readFile } from 'node:fs'
// download(url, filename, cb(err, content)) et saveFile() sont définies dans ce même fichier
// dans le livre (p. 107-108) : voir ch4-spider.mjs, non recopiées ici.
import { exists, getPageLinks, urlToFilename } from './utils.js'

// ============================================================================
// Correction de la race condition (p. 121) : un Set au niveau du MODULE
// ============================================================================
const spidering = new Set()

// ============================================================================
// spider() (p. 110-111 + p. 121)
// ============================================================================
export function spider(url, maxDepth, cb) {
  if (spidering.has(url)) {                    // URL déjà en cours / déjà faite → on sort
    return process.nextTick(cb)                // async → pas de Zalgo
  }
  spidering.add(url)                           // réservation AVANT toute opération async

  const filename = urlToFilename(url)
  exists(filename, (err, alreadyExists) => {
    if (err) {
      // erreur en vérifiant le fichier
      return cb(err)
    }
    if (alreadyExists) {
      if (!filename.endsWith('.html')) {
        // on ignore les ressources non HTML
        return cb()
      }
      // Page déjà téléchargée : on relit son contenu et on parcourt ses liens
      return readFile(filename, 'utf8', (err, fileContent) => {
        if (err) {
          // erreur en lisant le fichier
          return cb(err)
        }
        return spiderLinks(url, fileContent, maxDepth, cb)     // ⬆️ on PASSE cb : il sera appelé
      })                                                       //    quand TOUS les enfants auront fini
    }
    // Le fichier n'existe pas : on le télécharge
    download(url, filename, (err, fileContent) => {
      if (err) {
        // erreur en téléchargeant le fichier
        return cb(err)
      }
      // si c'est un fichier HTML, on le parcourt
      if (filename.endsWith('.html')) {
        return spiderLinks(url, fileContent.toString('utf8'), maxDepth, cb)  // ⬆️ idem
      }
      // sinon, on s'arrête là
      return cb()
    })
  })
}

// ============================================================================
// spiderLinks() — version CONCURRENTE (p. 117-118)
// ============================================================================
function spiderLinks(currentUrl, body, maxDepth, cb) {
  if (maxDepth === 0) {
    return process.nextTick(cb)
  }

  const links = getPageLinks(currentUrl, body)
  if (links.length === 0) {
    return process.nextTick(cb)
  }

  let completed = 0
  let hasErrors = false                        // (3)

  function done(err) {                         // (2) callback spécial passé à chaque spider() enfant
    if (err) {
      hasErrors = true
      return cb(err)
    }
    if (++completed === links.length && !hasErrors) {
      return cb()                              // ⬆️ tous les enfants ont fini → on prévient le parent
    }
  }

  for (const link of links) {                  // (1) tous les spider() lancés d'un coup (SANS limite)
    spider(link, maxDepth - 1, done)
  }
}

// ============================================================================
// spider-cli.js (p. 113)
// Usage : node spider-cli.js https://www.nodejsdesignpatterns.com/ 2
// ============================================================================
//
// import { spider } from './spider.js'
//
// const url = process.argv[2]
// const maxDepth = Number.parseInt(process.argv[3], 10) || 1
//
// spider(url, maxDepth, err => {             // ⬆️ ce callback n'est appelé qu'à la TOUTE fin,
//   if (err) {                               //    quand toute l'arborescence est remontée
//     console.error(err)
//     process.exit(1)
//   }
//   console.log('Downloaded complete')
// })
