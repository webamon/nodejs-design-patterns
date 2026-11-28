/**
 * Démo ch. 4 — Les limites de la pile d'appels (call stack), de tes propres yeux
 * ==============================================================================
 *
 * Lancer :  node ch4-demo-call-stack.mjs
 *
 * Rien à coder : lis chaque scénario, DEVINE le résultat avant de lancer, puis compare.
 *
 * PARTIE 1 — Quelle est la taille de la pile ?
 *   Une fonction qui s'appelle elle-même en synchrone, jusqu'à ce que Node refuse.
 *
 * PARTIE 2 — Une mini TaskQueue (même structure que celle du livre, p. 124-125),
 *   avec 20 000 tâches. On fait varier 2 choses :
 *     - comment la TÂCHE appelle son cb : tout de suite (cb()) ou plus tard (nextTick / setImmediate)
 *     - comment la QUEUE relance next() : direct, process.nextTick(next) ou setImmediate(next)
 *
 *   Pour voir si les I/O passent : au démarrage, on lance aussi une vraie I/O (lecture de ce
 *   fichier sur le disque). On note combien de tâches étaient déjà finies quand son callback
 *   a enfin pu s'exécuter. Dans un serveur, cette I/O, ce serait une requête HTTP ou un
 *   message WebSocket qui attend.
 */

import { readFile } from 'node:fs'

// ----------------------------------------------------------------------------
// PARTIE 1 — Profondeur max de la pile
// ----------------------------------------------------------------------------

function measureStackDepth() {
  let depth = 0
  function dive() {
    depth++
    dive()            // s'appelle elle-même SANS jamais se terminer → chaque appel ajoute un étage
  }
  try {
    dive()
  } catch (err) {
    return { depth, error: `${err.name}: ${err.message}` }
  }
}

// ----------------------------------------------------------------------------
// PARTIE 2 — Mini TaskQueue (version fonctionnelle de celle du livre)
// ----------------------------------------------------------------------------

function createTaskQueue(concurrency, relaunch) {
  let running = 0
  const queue = []

  // instrumentation
  let depth = 0          // combien d'appels à next() sont empilés en ce moment
  let maxDepth = 0
  let launchingCalls = 0 // combien d'appels à next() ont réellement lancé au moins une tâche

  function scheduleNext() {
    if (relaunch === 'direct') next()
    else if (relaunch === 'nextTick') process.nextTick(next)
    else setImmediate(next)
  }

  function next() {
    depth++
    maxDepth = Math.max(maxDepth, depth)
    let launched = 0
    try {
      while (running < concurrency && queue.length > 0) {
        const task = queue.shift()
        task(() => {
          running--
          scheduleNext()          // ← relance de next() à la fin de chaque tâche
        })
        running++                 // (comme le livre : incrémenté APRÈS l'appel à task)
        launched++
      }
    } finally {
      if (launched > 0) launchingCalls++
      depth--
    }
  }

  return {
    pushTask(task) { queue.push(task) },
    start: next,
    stats: () => ({ maxDepth, launchingCalls }),
  }
}

const taskStyles = {
  'cb() tout de suite':      cb => cb(),                    // tâche synchrone (ex. trouvée en cache, Zalgo)
  'process.nextTick(cb)':    cb => process.nextTick(cb),    // cache "sans Zalgo" façon ch. 3
  'setImmediate(cb)':        cb => setImmediate(cb),
}

function runScenario({ label, taskStyle, relaunch, N, guess }, done) {
  let completed = 0
  let completedWhenIoArrived = null
  const t0 = Date.now()
  const q = createTaskQueue(2, relaunch)
  const finishTask = taskStyles[taskStyle]

  for (let i = 0; i < N; i++) {
    q.pushTask(cb => {
      completed++
      if (completed === N) setTimeout(report, 50)   // on laisse à l'I/O une dernière chance d'arriver
      finishTask(cb)
    })
  }

  readFile(new URL(import.meta.url), () => { completedWhenIoArrived = completed })

  console.log(`\n${label}`)
  console.log(`  tâche : ${taskStyle}   |   relance : ${relaunch === 'direct' ? 'next() direct' : relaunch + '(next)'}`)
  console.log(`  (devine d'abord : ${guess})`)

  function report() {
    const { maxDepth, launchingCalls } = q.stats()
    console.log(`  ✅ terminé : ${completed}/${N} tâches en ${Date.now() - t0} ms`)
    console.log(`     appels à next() empilés au maximum : ${maxDepth}`)
    console.log(`     appels à next() qui ont lancé des tâches : ${launchingCalls}`)
    if (completedWhenIoArrived === N)
      console.log(`     I/O disque : callback exécuté seulement APRÈS les ${N} tâches → les I/O ont attendu tout du long`)
    else
      console.log(`     I/O disque : callback exécuté alors que ${completedWhenIoArrived}/${N} tâches étaient finies → les I/O passent`)
    done()
  }

  try {
    q.start()
  } catch (err) {
    console.log(`  💥 PLANTAGE après ${completed} tâches : ${err.name}: ${err.message}`)
    console.log(`     appels à next() empilés au maximum : ${q.stats().maxDepth}`)
    done()
  }
}

// ----------------------------------------------------------------------------
// Exécution
// ----------------------------------------------------------------------------

console.log('PARTIE 1 — Taille de la pile')
const r = measureStackDepth()
console.log(`  La pile a débordé au bout de ${r.depth} appels imbriqués → ${r.error}`)
console.log('  (le nombre exact dépend de la version de Node et de la taille de chaque "étage")')

const N = 20_000
console.log(`\nPARTIE 2 — Mini TaskQueue, ${N} tâches, concurrence 2`)

const scenarios = [
  { label: '1. Tâche synchrone + next() direct',
    taskStyle: 'cb() tout de suite', relaunch: 'direct',
    guess: 'la pile tient-elle ?' },
  { label: '2. Tâche synchrone + process.nextTick(next)  ← le code du livre',
    taskStyle: 'cb() tout de suite', relaunch: 'nextTick',
    guess: 'la pile tient-elle ? les I/O passent-elles ?' },
  { label: '3. Tâche en process.nextTick(cb) + process.nextTick(next)',
    taskStyle: 'process.nextTick(cb)', relaunch: 'nextTick',
    guess: 'les I/O passent-elles ?' },
  { label: '4. Tâche en setImmediate(cb) + setImmediate(next)',
    taskStyle: 'setImmediate(cb)', relaunch: 'setImmediate',
    guess: 'les I/O passent-elles ?' },
]

function runAll(i) {
  if (i === scenarios.length) {
    console.log('\nÀ retenir : voir les explications dans le chat 🙂')
    return
  }
  runScenario({ ...scenarios[i], N }, () => setImmediate(runAll, i + 1))
}
runAll(0)
