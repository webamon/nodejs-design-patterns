/**
 * Ch. 4 — p. 125-126 — TaskQueue en EventEmitter ('error', 'empty') + question du retry
 * ======================================================================================
 *
 * Lancer :  node ch4-taskqueue-events-retry.mjs
 *
 * Ce fichier contient :
 *   1. La TaskQueue du livre (version EventEmitter, p. 125-126), commentée
 *   2. Un faux `download(url, cb)` qui simule 3 cas :
 *        - une page OK
 *        - une page 404          → erreur DÉFINITIVE  (logger et continuer)
 *        - une page ECONNREFUSED → erreur PASSAGÈRE   (échoue 2 fois, puis marche à la 3e tentative)
 *   3. L'utilisation de la file, comme dans le spider
 *
 * Version 2 (avec retry) : le retry est placé DANS LA TÂCHE (downloadWithRetry), pas dans le
 * listener 'error' de la file. La tâche connaît l'URL, et le nombre de tentatives restantes
 * est un simple paramètre. Le listener 'error' ne sert plus qu'à logger les échecs définitifs.
 *
 * Comparer avec l'idée de Nico : emit('error', err, task) + queue.pushTask(task) dans le listener
 * → marche, mais boucle à l'infini si le serveur est en panne pour de bon (jamais d'événement 'empty'),
 *   et une fonction `task` n'a nulle part où ranger son nombre de tentatives.
 */

import { EventEmitter } from 'node:events'

// ============================================================================
// 1. La TaskQueue du livre (p. 125-126)
// ============================================================================

class TaskQueue extends EventEmitter {
  constructor(concurrency) {
    super()
    this.concurrency = concurrency
    this.running = 0
    this.queue = []
  }

  pushTask(task) {
    this.queue.push(task)
    process.nextTick(this.next.bind(this))   // toujours async → pas de Zalgo
    return this
  }

  next() {
    // (1) file vide ET plus rien en cours → c'est fini
    if (this.running === 0 && this.queue.length === 0) {
      return this.emit('empty')
    }

    while (this.running < this.concurrency && this.queue.length) {
      const task = this.queue.shift()
      task(err => {                              // (2) le callback de fin peut recevoir une erreur
        if (err) {
          this.emit('error', err)                // ⚠️ SEUL `err` part vers les listeners
        }                                        //    (ni la tâche, ni l'URL)
        this.running--
        process.nextTick(this.next.bind(this))
      })
      this.running++
    }
  }
}

// ============================================================================
// 2. Faux téléchargement (simule le réseau)
// ============================================================================

const attempts = {}   // combien de fois chaque URL a été tentée

function download(url, cb) {
  attempts[url] = (attempts[url] ?? 0) + 1
  console.log(`  ⬇️  ${url}  (tentative n°${attempts[url]})`)

  setTimeout(() => {
    if (url.endsWith('old-page.html')) {
      const err = new Error(`404 Not Found : ${url}`)
      err.code = 'E404'
      return cb(err)
    }
    if (url.endsWith('busy.html') && attempts[url] < 3) {
      // le serveur refuse les 2 premières fois, accepte à la 3e
      const err = new Error(`connect ECONNREFUSED : ${url}`)
      err.code = 'ECONNREFUSED'
      return cb(err)
    }
    cb(null)
  }, 100)
}

// ============================================================================
// 3. Utilisation (comme dans le spider)
// ============================================================================

const queue = new TaskQueue(2)

const downloaded = []

// ----------------------------------------------------------------------------
// ✅ SOLUTION : le retry vit DANS LA TÂCHE, là où on connaît l'URL
// ----------------------------------------------------------------------------
// Le nombre de tentatives restantes est un simple PARAMÈTRE (attemptsLeft) :
// chaque nouvel appel reçoit attemptsLeft - 1. Pas besoin de le stocker ailleurs.
function downloadWithRetry(url, attemptsLeft, cb) {
  download(url, err => {
    if (err && err.code === 'ECONNREFUSED' && attemptsLeft > 1) {
      const delay = 200 * 2 ** (3 - attemptsLeft)   // 200 ms, puis 400 ms… (backoff exponentiel)
      console.log(`  ⏳ ${url} : ECONNREFUSED, on réessaie dans ${delay} ms (encore ${attemptsLeft - 1} tentative(s))`)
      return setTimeout(() => downloadWithRetry(url, attemptsLeft - 1, cb), delay)
    }
    cb(err)   // succès, erreur définitive (404) ou plus de tentatives → on rend la main
  })
}

function pushDownload(url) {
  queue.pushTask(done => {
    downloadWithRetry(url, 3, err => {     // 3 tentatives max
      if (err) return done(err)            // → la file émet 'error' (une seule fois, à la fin)
      downloaded.push(url)
      done()
    })
  })
}

// Le listener 'error' n'a plus qu'un rôle : LOGGER ce qui a définitivement échoué.
queue.on('error', err => {
  console.log(`  📝 échec définitif, on logue et on continue : ${err.message}`)
})
// ----------------------------------------------------------------------------

queue.on('empty', () => {
  console.log('\n✅ File vide (événement "empty")')
  console.log(`   Téléchargées : ${downloaded.join(', ') || '(aucune)'}`)
})

console.log('Démarrage (concurrence 2)\n')
pushDownload('https://site.com/index.html')
pushDownload('https://site.com/old-page.html')
pushDownload('https://site.com/busy.html')
pushDownload('https://site.com/contact.html')
