// Chapitre 4 — p. 117-118 : spiderLinks en exécution CONCURRENTE (spider v3)
// Lancer : node ch4-exo-spider-links-concurrent.mjs
//
// ─────────────────────────────────────────────────────────────
// Comportement attendu
// ─────────────────────────────────────────────────────────────
//   spiderLinks(links, maxDepth, cb)
//
//   1. Tous les spider(link, ...) sont lancés TOUT DE SUITE (pas un par un)
//      → 5 liens de 100 ms chacun = ~100 ms au total, pas 500 ms
//   2. Tout réussit → cb() appelé UNE fois, quand le DERNIER spider a fini
//   3. Une erreur → cb(err) appelé IMMÉDIATEMENT avec la 1re erreur reçue
//      (on n'attend pas que les autres spider aient fini)
//   4. Après ça, plus jamais d'appel à cb : ni cb(err) pour une 2e erreur,
//      ni cb() quand le compteur arrive à 0
//      → règle d'or : cb appelé EXACTEMENT une fois, quoi qu'il arrive
//   5. Pas de Zalgo : maxDepth === 0 ou liste vide → cb() asynchrone
//
//   Remarque : les spider déjà lancés continuent leur téléchargement après
//   l'erreur (on ne sait pas les annuler) ; on ignore juste leurs résultats.
//
// Point de départ : ton code actuel. Les tests te disent où ça casse.

let spider // remplacé par un faux spider dans chaque test

export function spiderLinks(links, maxDepth, cb) {
  if (maxDepth === 0) {
    return process.nextTick(cb)
  }
  if (links.length === 0) {
    return process.nextTick(cb)
  }

  let count = links.length
  let error = null// TODO

  links.forEach(link => {
    spider(link, maxDepth - 1, err => {
      count--

      if (err) {
        if (error === null) {
          error = err
          cb(err)
        }
        return
      }

      if (count === 0 && error === null) {
        cb()
      }
    })
  })
}

// ═════════════════════════════════════════════════════════════
// Tests — ne pas modifier (sauf pour ajouter les tiens)
// ═════════════════════════════════════════════════════════════

// Fabrique un faux spider : pour chaque lien, un délai (ms) et une erreur éventuelle
function fakeSpider(plan) {
  return (link, maxDepth, done) => {
    const { ms, err } = plan[link]
    setTimeout(() => done(err ? new Error(err) : null), ms)
  }
}

const results = []
function check(name, condition, detail = '') {
  results.push(condition)
  console.log(`${condition ? '✅' : '❌'} ${name}${condition ? '' : `  → ${detail}`}`)
}

// Lance spiderLinks, enregistre chaque appel à cb, et rend la main après `wait` ms
function run(links, maxDepth, wait, next) {
  const calls = []
  const start = Date.now()
  spiderLinks(links, maxDepth, err => {
    calls.push({ err: err ? err.message : null, at: Date.now() - start })
  })
  setTimeout(() => next(calls), wait)
}

const fmt = calls => JSON.stringify(calls)

const tests = [
  // Test 1 — tout réussit, et en concurrence
  next => {
    spider = fakeSpider({ a: { ms: 100 }, b: { ms: 100 }, c: { ms: 100 }, d: { ms: 100 }, e: { ms: 100 } })
    run(['a', 'b', 'c', 'd', 'e'], 2, 700, calls => {
      check('1a. tout réussit : cb() appelé une seule fois, sans erreur',
        calls.length === 1 && calls[0].err === null, `appels = ${fmt(calls)}`)
      check('1b. concurrent : ~100 ms au total (pas 500 ms)',
        calls.length >= 1 && calls[0].at < 250, `appels = ${fmt(calls)}`)
      next()
    })
  },

  // Test 2 — le scénario du tableau : B échoue, A échoue, C réussit
  next => {
    spider = fakeSpider({ a: { ms: 40, err: 'timeout' }, b: { ms: 20, err: '404' }, c: { ms: 60 } })
    run(['a', 'b', 'c'], 2, 200, calls => {
      check('2a. cb appelé exactement 1 fois', calls.length === 1, `appels = ${fmt(calls)}`)
      check('2b. avec la 1re erreur reçue ("404")', calls[0]?.err === '404', `appels = ${fmt(calls)}`)
      check('2c. immédiatement (sans attendre A et C)', calls[0]?.at < 35, `appels = ${fmt(calls)}`)
      next()
    })
  },

  // Test 3 — l'erreur arrive en dernier
  next => {
    spider = fakeSpider({ a: { ms: 10 }, b: { ms: 20 }, c: { ms: 30, err: '500' } })
    run(['a', 'b', 'c'], 2, 150, calls => {
      check('3. erreur en dernier : un seul appel, cb(err)',
        calls.length === 1 && calls[0].err === '500', `appels = ${fmt(calls)}`)
      next()
    })
  },

  // Test 4 — pas de Zalgo
  next => {
    const order = []
    spiderLinks([], 2, () => order.push('cb liste vide'))
    spiderLinks(['a'], 0, () => order.push('cb maxDepth 0'))
    order.push('après les appels')
    setTimeout(() => {
      check('4. cas "rien à faire" : cb asynchrone',
        order[0] === 'après les appels' && order.length === 3, `ordre = [${order}]`)
      next()
    }, 20)
  },
]

function runTests(index) {
  if (index === tests.length) {
    const ok = results.filter(Boolean).length
    return console.log(`\n${ok}/${results.length} vérifications OK`)
  }
  tests[index](() => runTests(index + 1))
}

runTests(0)

// Indices (à lire seulement si tu bloques) :
//   - count est partagé par tous les callbacks grâce à la closure :
//     une 2e variable partagée peut retenir "cb a déjà été appelé"
//   - où la tester ? au tout début du callback de spider, avant de toucher à quoi que ce soit
