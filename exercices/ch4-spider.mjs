// Chapitre 4 — p. 101-103 : le web spider (ta version avec early return)
// Fichier de lecture uniquement : utils.js n'est pas fourni ici
// (il est dans Node.js-Design-Patterns-Fourth-Edition-main).

// ─────────────────────────────────────────────────────────────
// spider.js
// ─────────────────────────────────────────────────────────────
import { writeFile } from 'node:fs'
import { dirname } from 'node:path'
import { exists, get, recursiveMkdir, urlToFilename } from './utils.js'

// exists         : callback (err, alreadyExists: boolean)
// get            : callback (err, content: Buffer)
// recursiveMkdir : callback (err)
// urlToFilename  : SYNCHRONE → retourne directement un chemin

export function spider(url, cb) {
  const filename = urlToFilename(url)

  exists(filename, (err, alreadyExists) => {          // 1 — le fichier est-il déjà sur le disque ?
    if (err) {                                         // 1.1 — erreur d'accès au disque
      return cb(err)
    }
    if (alreadyExists) {                               // 1.2 — déjà téléchargé
      return cb(null, filename, false)                 //       false = "je ne l'ai pas téléchargé"
    }
                                                       // 1.3 — pas encore téléchargé
    console.log(`Downloading ${url} into ${filename}`)

    get(url, (err, content) => {                       // 2 — téléchargement HTTP
      if (err) {
        return cb(err)
      }
      recursiveMkdir(dirname(filename), err => {       // 3 — création du dossier de destination
        if (err) {
          return cb(err)
        }
        writeFile(filename, content, err => {          // 4 — écriture sur le disque
          if (err) {
            return cb(err)
          }
          cb(null, filename, true)                     // 5 — succès : true = "je l'ai téléchargé"
        })
      })
    })
  })
}

// ─────────────────────────────────────────────────────────────
// spider-cli.js
// Usage : node spider-cli.js https://www.nodejsdesignpatterns.com/
// ─────────────────────────────────────────────────────────────
// import { spider } from './spider.js'
//
// spider(process.argv[2], (err, filename, downloaded) => {
//   if (err) {
//     console.error(err)
//     process.exit(1)
//   }
//   if (downloaded) {
//     console.log(`Completed the download of "${filename}"`)
//   } else {
//     console.log(`"${filename}" was already downloaded`)
//   }
// })

// ═════════════════════════════════════════════════════════════
// Version du livre après "callback discipline" (p. 107-108)
// early return + découpage en saveFile() / download()
// ═════════════════════════════════════════════════════════════

// Écrit content dans filename, en créant le dossier si besoin
function saveFile(filename, content, cb) {
  recursiveMkdir(dirname(filename), err => {
    if (err) {
      return cb(err)
    }
    writeFile(filename, content, cb)        // ← cb passé tel quel à writeFile
  })
}

// Télécharge url dans filename
function download(url, filename, cb) {
  console.log(`Downloading ${url} into ${filename}`)
  get(url, (err, content) => {
    if (err) {
      return cb(err)
    }
    saveFile(filename, content, err => {
      if (err) {
        return cb(err)
      }
      cb(null, content)
    })
  })
}

// Même interface qu'avant, mais 3 niveaux max
export function spiderV2(url, cb) {
  const filename = urlToFilename(url)
  exists(filename, (err, alreadyExists) => {
    if (err) {
      return cb(err)
    }
    if (alreadyExists) {
      return cb(null, filename, false)
    }
    download(url, filename, err => {
      if (err) {
        return cb(err)
      }
      cb(null, filename, true)
    })
  })
}
