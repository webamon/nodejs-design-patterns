// Cycle de vie de spiderLinks (version concurrente) avec des logs horodatés
// Lancer : node ch4-spider-links-cycle-de-vie.mjs
//
// Scénario : 3 liens
//   B → échoue au bout de 20 ms (404)
//   A → échoue au bout de 40 ms (timeout)
//   C → réussit au bout de 60 ms

const start = Date.now()
const t = () => String(Date.now() - start).padStart(3) + ' ms |'

// Faux spider : attend `ms`, puis appelle done (avec ou sans erreur)
const plan = { A: { ms: 40, err: 'timeout' }, B: { ms: 20, err: '404' }, C: { ms: 60 } }
function spider(link, maxDepth, done) {
  console.log(t(), `   spider(${link}) lancé → téléchargement délégué à l'OS, rend la main`)
  setTimeout(() => done(plan[link].err ? new Error(plan[link].err) : null), plan[link].ms)
}

function spiderLinks(links, maxDepth, cb) {
  let count = links.length
  let error = null
  console.log(t(), `[1] spiderLinks démarre : count = ${count}, error = null`)

  links.forEach(link => {
    spider(link, maxDepth - 1, err => {
      count--
      console.log(t(), `[3] callback de ${link} : ${err ? 'ERREUR ' + err.message : 'succès'} → count = ${count}, error = ${error ? error.message : 'null'}`)

      if (err) {
        if (error === null) {
          error = err
          console.log(t(), `      1re erreur → on note error = ${err.message} et on appelle cb(err)`)
          cb(err)
        } else {
          console.log(t(), `      erreur, mais error est déjà rempli → cb a déjà été appelé → on ne fait rien`)
        }
        return
      }

      if (count === 0 && error === null) {
        console.log(t(), `      dernier ET aucune erreur → cb()`)
        cb()
      } else if (count === 0) {
        console.log(t(), `      dernier, mais error est rempli → cb a déjà été appelé → on ne fait rien`)
      } else {
        console.log(t(), `      pas le dernier → on ne fait rien`)
      }
    })
  })

  console.log(t(), `[2] forEach terminé, spiderLinks se termine (aucun téléchargement fini, count = ${count})`)
}

spiderLinks(['A', 'B', 'C'], 2, err => {
  console.log(t(), `   >>> cb du parent appelé avec : ${err ? 'ERREUR ' + err.message : 'succès'}`)
})
console.log(t(), `[2b] le code appelant continue ; le thread retourne à l'event loop et attend`)
