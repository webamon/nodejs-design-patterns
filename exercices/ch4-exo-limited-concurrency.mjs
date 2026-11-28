/**
 * Exo ch. 4 — Exécution concurrente LIMITÉE (p. 121-122, figure 4.5)
 * ====================================================================
 *
 * Écris runLimited(tasks, concurrency, finish).
 *
 *   - tasks       : tableau de fonctions task(cb). Chaque tâche appelle cb() quand elle a fini
 *                   (toujours en async, et sans erreur : on ne gère PAS les erreurs dans cet exo).
 *   - concurrency : nombre maximum de tâches en cours en même temps.
 *   - finish      : appelé quand TOUTES les tâches sont terminées.
 *
 * Comportement attendu :
 *   1. Au départ, lancer autant de tâches que possible sans dépasser `concurrency`.
 *   2. Dès qu'une tâche se termine, lancer la suivante dans la file (toujours dans la limite).
 *   3. Les tâches démarrent dans l'ordre du tableau (task1, task2, task3…).
 *   4. Jamais plus de `concurrency` tâches en cours en même temps.
 *   5. finish() est appelé EXACTEMENT une fois, quand la file est vide ET qu'il n'y a plus rien en cours.
 *   6. Tableau vide → finish() quand même appelé, mais en asynchrone (pas de Zalgo !).
 *
 * Tes variables partagées (trouvées ensemble) :
 *   - queue   : les tâches qui attendent leur tour      → queue.shift() donne la suivante
 *   - running : combien de tâches sont en cours          → on lance seulement si running < concurrency
 *   - fin     : queue.length === 0 && running === 0
 *
 * Indice : il te faut une fonction (par ex. next()) qui lance des tâches tant qu'il y a de la place,
 * et qu'on rappelle à chaque fin de tâche.
 *
 * Lancer les tests :  node ch4-exo-limited-concurrency.mjs
 */




export function runLimited(tasks, concurrency, finish) {
  let running = 0;
  // ← ton code ici
  if(tasks.length === 0 ){return process.nextTick(finish)}

  const queue = [...tasks];

  const firstBatch = queue.splice(0, concurrency)
  running = firstBatch.length

  firstBatch.forEach((task)=>{
    task(()=>{
      running --;
      next()
    })
  })


  function next(){
    if(queue.length === 0 && running === 0){return finish()}

    if(queue.length !== 0){

      const task = queue.shift();
      running++;

      task(()=>{
        running --;
        next()
      })
    }
  }
}

// ============================================================================
// TESTS — ne pas modifier
// ============================================================================

function makeTask(name, ms, log, stats) {
  return cb => {
    log.push(`start ${name}`)
    stats.running++
    stats.max = Math.max(stats.max, stats.running)
    setTimeout(() => {
      stats.running--
      log.push(`end ${name}`)
      cb()
    }, ms)
  }
}

function run(tasks, concurrency, waitAfterMs = 100) {
  return new Promise(resolve => {
    let finishCalls = 0
    let syncReturn = true
    const t0 = Date.now()
    let duration = null
    runLimited(tasks, concurrency, () => {
      finishCalls++
      if (duration === null) duration = Date.now() - t0
    })
    const finishedSync = finishCalls > 0
    syncReturn = false
    // on attend largement pour voir si finish est rappelé une 2e fois
    const check = () => {
      if (finishCalls > 0) setTimeout(() => resolve({ finishCalls, finishedSync, duration }), waitAfterMs)
      else if (Date.now() - t0 > 3000) resolve({ finishCalls, finishedSync, duration })
      else setTimeout(check, 10)
    }
    check()
  })
}

const tests = [
  ['1. Figure 4.5 : 5 tâches, limite 2 → bon ordre de démarrage', async () => {
    const log = [], stats = { running: 0, max: 0 }
    const tasks = [
      makeTask('T1', 150, log, stats),
      makeTask('T2', 50, log, stats),
      makeTask('T3', 150, log, stats),
      makeTask('T4', 100, log, stats),
      makeTask('T5', 30, log, stats),
    ]
    const r = await run(tasks, 2)
    const expected = ['start T1', 'start T2', 'end T2', 'start T3', 'end T1', 'start T4',
      'end T3', 'start T5', 'end T5', 'end T4']
    if (r.finishCalls === 0) return 'finish() n\'a jamais été appelé'
    if (JSON.stringify(log) !== JSON.stringify(expected))
      return `ordre reçu :\n      ${log.join(' → ')}\n    attendu :\n      ${expected.join(' → ')}`
  }],
  ['2. Jamais plus de `concurrency` tâches en même temps (10 tâches, limite 3)', async () => {
    const log = [], stats = { running: 0, max: 0 }
    const durations = [80, 20, 50, 10, 70, 30, 60, 40, 15, 25]
    const tasks = durations.map((ms, i) => makeTask(`T${i + 1}`, ms, log, stats))
    const r = await run(tasks, 3)
    if (r.finishCalls === 0) return 'finish() n\'a jamais été appelé'
    if (stats.max > 3) return `jusqu'à ${stats.max} tâches en même temps (max autorisé : 3)`
    if (stats.max < 3) return `seulement ${stats.max} tâche(s) en même temps : la limite de 3 n'est pas exploitée`
    const started = log.filter(l => l.startsWith('start')).length
    if (started !== 10) return `${started} tâches lancées au lieu de 10`
  }],
  ['3. finish() appelé exactement UNE fois', async () => {
    const log = [], stats = { running: 0, max: 0 }
    const tasks = [10, 30, 20, 10].map((ms, i) => makeTask(`T${i + 1}`, ms, log, stats))
    const r = await run(tasks, 2, 200)
    if (r.finishCalls !== 1) return `finish() appelé ${r.finishCalls} fois`
  }],
  ['4. finish() seulement quand TOUT est terminé (pas quand la file est vide)', async () => {
    const log = [], stats = { running: 0, max: 0 }
    const tasks = [makeTask('T1', 200, log, stats), makeTask('T2', 10, log, stats), makeTask('T3', 10, log, stats)]
    let endsAtFinish = null
    await new Promise(resolve => {
      runLimited(tasks, 2, () => { endsAtFinish = log.filter(l => l.startsWith('end')).length; resolve() })
      setTimeout(resolve, 1000)
    })
    if (endsAtFinish === null) return 'finish() n\'a jamais été appelé'
    if (endsAtFinish !== 3) return `finish() appelé alors que seulement ${endsAtFinish}/3 tâches étaient terminées`
  }],
  ['5. Tableau vide → finish() appelé, en asynchrone', async () => {
    const r = await run([], 2)
    if (r.finishCalls !== 1) return `finish() appelé ${r.finishCalls} fois (attendu : 1)`
    if (r.finishedSync) return 'finish() appelé en SYNCHRONE → Zalgo (pense à process.nextTick)'
  }],
  ['6. Limite plus grande que le nombre de tâches (3 tâches, limite 10)', async () => {
    const log = [], stats = { running: 0, max: 0 }
    const tasks = [30, 30, 30].map((ms, i) => makeTask(`T${i + 1}`, ms, log, stats))
    const r = await run(tasks, 10)
    if (r.finishCalls !== 1) return `finish() appelé ${r.finishCalls} fois`
    if (stats.max !== 3) return `${stats.max} tâche(s) en même temps au lieu de 3 (toutes d'un coup)`
  }],
  ['7. Durée totale : 6 tâches de 100 ms, limite 2 → ≈ 300 ms', async () => {
    const log = [], stats = { running: 0, max: 0 }
    const tasks = Array.from({ length: 6 }, (_, i) => makeTask(`T${i + 1}`, 100, log, stats))
    const r = await run(tasks, 2)
    if (r.finishCalls === 0) return 'finish() n\'a jamais été appelé'
    if (r.duration < 280 || r.duration > 450) return `durée ${r.duration} ms (attendu ≈ 300 ms)`
  }],
]

let passed = 0
for (const [name, test] of tests) {
  let failure
  try { failure = await test() } catch (e) { failure = `exception : ${e.stack}` }
  if (failure) console.log(`❌ ${name}\n    ${failure}`)
  else { passed++; console.log(`✅ ${name}`) }
}
console.log(`\n${passed}/${tests.length} tests passés`)
