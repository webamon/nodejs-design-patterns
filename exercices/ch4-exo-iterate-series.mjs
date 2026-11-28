// Chapitre 4 — p. 114-115 : exercice du livre "iterateSeries"
// Lancer : node ch4-exo-iterate-series.mjs
//
// ─────────────────────────────────────────────────────────────
// Objectif
// ─────────────────────────────────────────────────────────────
// Généraliser le pattern Sequential Iterator dans une fonction réutilisable :
//
//   iterateSeries(collection, iteratorCallback, finalCallback)
//
//   - collection       : le tableau à parcourir
//   - iteratorCallback : (item, done) => { ... }
//                        fonction CPS appelée pour chaque élément ;
//                        elle appelle done(err) quand elle a fini
//   - finalCallback    : (err) => { ... }
//                        appelé UNE FOIS : quand tout est traité, ou à la 1re erreur
//
// Règles (tout ce qu'on a vu depuis le ch. 3) :
//   1. les éléments sont traités UN PAR UN, dans l'ordre
//   2. à la première erreur : on s'arrête, finalCallback(err), on ne traite plus rien
//   3. finalCallback est appelé exactement une fois
//   4. pas de Zalgo : finalCallback toujours asynchrone, même si collection est vide
//
// Écris ta fonction ci-dessous, puis lance le fichier : les tests te disent où ça casse.



export function iterateSeries(collection, iteratorCallback, finalCallback) {
  // TODO

  if(collection.length === 0){
    return process.nextTick(finalCallback)
  }

  function iterate(index){
    if(index === collection.length){
        return finalCallback()
    }

    iteratorCallback(collection[index], (err)=> {
       

      if (err) return finalCallback(err)
      
      const nextIndex = index + 1

      setImmediate(iterate,nextIndex)

    })
  }

  iterate(0)


}

// ═════════════════════════════════════════════════════════════
// Tests — ne pas modifier (sauf pour ajouter les tiens)
// ═════════════════════════════════════════════════════════════

// Simule une écriture en BDD : async, durée aléatoire
function saveReading(reading, done) {
  setTimeout(() => {
    if (reading.temp === null) {
      return done(new Error(`Mesure invalide pour ${reading.sensor}`))
    }
    log.push(`saved ${reading.sensor}`)
    done(null)
  }, Math.random() * 20)
}

let log = []
const results = []

function check(name, condition, detail = '') {
  results.push(condition)
  console.log(`${condition ? '✅' : '❌'} ${name}${condition ? '' : `  → ${detail}`}`)
}

const tests = [
  // Test 1 — ordre séquentiel malgré les durées aléatoires
  next => {
    log = []
    const readings = [
      { sensor: 'esp-01', temp: 21 },
      { sensor: 'esp-02', temp: 22 },
      { sensor: 'esp-03', temp: 23 },
      { sensor: 'esp-04', temp: 24 },
    ]
    iterateSeries(readings, saveReading, err => {
      const expected = 'saved esp-01,saved esp-02,saved esp-03,saved esp-04'
      check('1. traite dans l\'ordre, un par un', !err && log.join() === expected, `log = [${log}] err = ${err}`)
      next()
    })
  },

  // Test 2 — arrêt à la première erreur, finalCallback appelé une seule fois
  next => {
    log = []
    let calls = 0
    const readings = [
      { sensor: 'esp-01', temp: 21 },
      { sensor: 'esp-02', temp: null },   // ← erreur
      { sensor: 'esp-03', temp: 23 },     // ne doit jamais être sauvée
    ]
    iterateSeries(readings, saveReading, err => {
      calls++
      setTimeout(() => {
        check('2a. finalCallback reçoit l\'erreur', err instanceof Error, `err = ${err}`)
        check('2b. s\'arrête après l\'erreur', log.join() === 'saved esp-01', `log = [${log}]`)
        check('2c. finalCallback appelé exactement 1 fois', calls === 1, `appelé ${calls} fois`)
        next()
      }, 100)
    })
  },

  // Test 3 — collection vide : pas de Zalgo
  next => {
    const order = []
    iterateSeries([], saveReading, () => {
      order.push('final')
    })
    order.push('après l\'appel')
    setTimeout(() => {
      check('3. collection vide : finalCallback async', order.join() === 'après l\'appel,final', `ordre = [${order}]`)
      next()
    }, 10)
  },

  // Test 4 — 100 000 éléments traités en synchrone : la pile ne doit pas exploser
  next => {
    const many = Array.from({ length: 100_000 }, (_, i) => i)
    let count = 0
    try {
      iterateSeries(many, (item, done) => { count++; done(null) }, err => {
        check('4. 100 000 tâches synchrones sans RangeError', !err && count === 100_000, `count = ${count}, err = ${err}`)
        next()
      })
    } catch (e) {
      check('4. 100 000 tâches synchrones sans RangeError', false, e.message)
      next()
    }
  },
]

function runTests(index) {
  if (index === tests.length) {
    const ok = results.filter(Boolean).length
    return console.log(`\n${ok}/${results.length} vérifications OK`)
  }
  // Garde-fou : si finalCallback n'est jamais appelé, on le signale au lieu de rester muet
  let finished = false
  const watchdog = setTimeout(() => {
    finished = true
    check(`test ${index + 1}`, false, 'finalCallback jamais appelé (timeout 3 s)')
    runTests(index + 1)
  }, 3000)
  tests[index](() => {
    if (finished) return
    finished = true
    clearTimeout(watchdog)
    runTests(index + 1)
  })
}

runTests(0)

// Indices (à lire seulement si tu bloques) :
//   - pars du pattern p. 114 : iterate(index) / finish()
//   - test 3 : qu'est-ce qu'on a utilisé dans spiderLinks pour les cas "rien à faire" ?
//   - test 4 : (bonus, le plus dur) revois le tableau "synchrone / nextTick / setImmediate"
//     du fichier de contexte — quelle relance repart d'une pile vide ?
