/**
 * Ch. 4 — p. 127-130 — Web spider v4 complet (code du livre, pour lecture)
 * ==========================================================================
 *
 * Ce fichier n'est PAS exécutable seul : c'est juste le code du livre, à lire dans l'éditeur.
 *
 * Changements par rapport au spider v3 (repères (1) et (2) du livre) :
 *   (1) spider() est renommée spiderTask() et reçoit un paramètre de plus : `queue`
 *       (l'instance de TaskQueue, qu'on transporte pour pouvoir y ajouter des tâches)
 *   (2) spiderLinks() reçoit `queue` et n'a PLUS de callback :
 *       on l'appelle, puis on fait `return cb()` juste derrière.
 *
 * La TaskQueue (pushTask / next / 'empty' / 'error') est dans ch4-taskqueue-events-retry.mjs, partie 1.
 *
 * ✅ Réponse à la question (trouvée ensemble) : c'est la FILE qui sait que tout est fini
 *    (running === 0 && queue.length === 0 → 'empty'). Le cb() de spiderTask veut juste dire
 *    « MA page est finie » → libère une place. Les enfants sont déjà dans la file.
 *
 * (ancienne question :)
 *    Dans le spider v3, spiderLinks(url, body, maxDepth, cb) avait un callback : la page n'était
 *    « finie » qu'une fois TOUS ses liens enfants téléchargés.
 *    Ici, aux deux lignes marquées ⚠️, on appelle cb() tout de suite après spiderLinks(),
 *    alors qu'aucun lien enfant n'est encore téléchargé.
 *
 *    → Pourquoi est-ce que ce n'est plus un problème ?
 *      Indice 1 : regarde en bas du fichier ce que fait cb() côté TaskQueue (running--).
 *      Indice 2 : QUI sait maintenant que tout le parcours est terminé ?
 */

// ============================================================================
// spiderTask (p. 127-128)
// ============================================================================

function spiderTask(url, maxDepth, queue, cb) { // (1)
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
      return readFile(filename, 'utf8', (err, fileContent) => {
        if (err) {
          // erreur en lisant le fichier
          return cb(err)
        }
        spiderLinks(url, fileContent, maxDepth, queue) // (2)
        return cb()                                     // ← ⚠️ appelé tout de suite
      })
    }
    // Le fichier n'existe pas : on le télécharge
    download(url, filename, (err, fileContent) => {
      if (err) {
        // erreur en téléchargeant le fichier
        return cb(err)
      }
      // si c'est un fichier HTML, on le parcourt
      if (filename.endsWith('.html')) {
        spiderLinks(url, fileContent.toString('utf8'), maxDepth, queue) // (2)
        return cb()                                                     // ← ⚠️ appelé tout de suite
      }
      // sinon, on s'arrête là
      return cb()
    })
  })
}

// ============================================================================
// spiderLinks() — version v4 (p. 128-129) : SYNCHRONE, plus de cb, plus de compteur
// ============================================================================
function spiderLinks(currentUrl, body, maxDepth, queue) {
  if (maxDepth === 0) {
    return
  }
  const links = getPageLinks(currentUrl, body)
  if (links.length === 0) {
    return
  }
  for (const link of links) {
    spider(link, maxDepth - 1, queue)          // ne fait que POUSSER une tâche, ne télécharge rien
  }
}

// ============================================================================
// spider() — version v4 (p. 129) : point d'entrée + ajout de chaque URL à la file
// ============================================================================
const spidering = new Set()                    // (1) URL déjà visitées / en cours

export function spider(url, maxDepth, queue) {
  if (spidering.has(url)) {
    return
  }
  spidering.add(url)
  queue.pushTask(done => {                     // (2) la tâche : quand la file la lance,
    spiderTask(url, maxDepth, queue, done)     //     elle appelle spiderTask avec `done` comme cb
  })
}

// ============================================================================
// spider-cli.js — version v4 (p. 129-130)
// Usage : node spider-cli.js https://loige.co 1 4   (url, profondeur, concurrence)
// ============================================================================
//
// import { spider } from './spider.js'
// import { TaskQueue } from './TaskQueue.js'
//
// const url = process.argv[2]                                        // (1)
// const maxDepth = Number.parseInt(process.argv[3], 10) || 1
// const concurrency = Number.parseInt(process.argv[4], 10) || 2
//
// const spiderQueue = new TaskQueue(concurrency)                     // (2)
// spiderQueue.on('error', console.error)
// spiderQueue.on('empty', () => console.log('Download complete'))
//
// spider(url, maxDepth, spiderQueue)                                 // (3)
