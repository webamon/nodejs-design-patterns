/**
 * Ch. 4 — Exercice 3 (p. 131) — Recherche récursive : recursiveFind()
 * ===================================================================
 *
 * Lancer :  node ch4-exo-3-recursive-find.mjs
 *
 * 📖 ÉNONCÉ (traduit)
 *   Écris recursiveFind(dir, keyword, cb), une fonction à callback qui trouve tous les fichiers
 *   texte du dossier qui contiennent `keyword` dans leur contenu. La liste des fichiers trouvés
 *   est renvoyée via le callback à la fin de la recherche. Si aucun fichier ne correspond,
 *   le callback reçoit un tableau vide.
 *     recursiveFind('myDir', 'batman', console.log)   // → ['foo.txt', 'baz.txt']
 *   Bonus : chercher aussi dans les sous-dossiers.
 *   Super bonus : lire les fichiers EN CONCURRENCE, mais en gardant le nombre de tâches
 *   simultanées sous contrôle.
 *
 * ✅ COMPORTEMENT ATTENDU (vérifié par les tests en bas du fichier)
 *   cb(null, files) — chemins complets des fichiers trouvés, dans n'importe quel ordre.
 *   Le mot-clé est cherché tel quel (sensible à la casse) : data.includes(keyword).
 *
 *   1. Dossier plat, "batman" dans 2 fichiers sur 3      → ces 2 fichiers
 *   2. Aucun fichier ne contient le mot-clé              → cb(null, [])
 *   3. Fichiers dans des sous-dossiers                   → trouvés aussi
 *   4. Dossier vide                                      → cb(null, []), en asynchrone
 *   5. Dossier inexistant                                → cb(err), err.code === 'ENOENT'
 *   6. Deux fichiers illisibles (EACCES)                 → cb appelé EXACTEMENT une fois, sans crash
 *   7. ⭐ BONUS : jamais plus de CONCURRENCY (= 4) readFile en même temps
 *
 * 🧰 OUTILS
 *   - Ton listNestedFiles de l'exo 2 est recopié juste en dessous : tu peux l'utiliser tel quel.
 *   - readFile(path, 'utf8', (err, data) => ...)    (node:fs)
 *   - data.includes(keyword) → true / false
 *   - La constante CONCURRENCY (= 4) est déjà déclarée pour le bonus.
 *   - Conseil : fais d'abord passer les tests 1 à 6 (concurrence illimitée, comme l'exo 2),
 *     puis attaque le test 7 (bonus) dans un 2e temps.
 *
 * Quand tu as fini, dis « check » : je relis le fichier et je lance les tests.
 */

import { readdir, readFile } from 'node:fs'
import { join } from 'node:path'

const CONCURRENCY = 4

// ============================================================================
// 🧰 Utilitaire : ton listNestedFiles de l'exo 2 (8/8)
// ============================================================================
function listNestedFiles(dir, cb) {
  // TODO
  if (!dir || typeof dir !== 'string') {
    return process.nextTick(() => cb(new Error('Le chemin du dossier est invalide')));
  }




  readdir(dir, { withFileTypes: true }, (err, entries) => {
    if (err) {
      return cb(err);
    }

    const files = [];
    let pending = entries.length;
    let hasErrors = false  

    if(entries.length === 0) {
      return process.nextTick(() => cb(null, []));
    }

    entries.forEach(entry => {
      const fullPath = join(dir, entry.name);
      if (entry.isDirectory()) {
        listNestedFiles(fullPath, (err, nestedFiles) => {
          if (hasErrors) return;
          if (err) {
            hasErrors = true;
            return cb(err);
          }
          files.push(...nestedFiles);
          pending--;
          if (pending === 0) {
            cb(null, files);
          }
        });
      }else {
        files.push(fullPath);
        pending--;
        if (pending === 0) {
          cb(null, files);
        }
      }
    })  

  })


}

// ============================================================================
// ✍️ TON CODE ICI
// ============================================================================
function recursiveFind(dir, keyword, cb) {
  // TODO
  listNestedFiles(dir, (err, files) => {
    if (err) {
      return cb(err);
    }
    
    const foundFiles = [];
    let running = 0;
    let index = 0;
    let hasErrors = false;

    function readNext() {
      if (hasErrors) return;
      if(files.length === 0) {
        return process.nextTick(() => cb(null, []));
      }
      
      while (running < CONCURRENCY && index < files.length) {
        const filePath = files[index++];
        running++;

        readFile(filePath, 'utf8', (err, data) => {
          running--;

          if (hasErrors) return;

          if (err) {
            hasErrors = true;
            return cb(err);
          }

          if (data.includes(keyword)) {
            foundFiles.push(filePath);
          }

          if (index === files.length && running === 0) {
            return cb(null, foundFiles);
          }

          readNext();
        });
      }
    }

    readNext();   
  })
}

// ============================================================================
// 🧪 TESTS — ne pas modifier. Lancer : node ch4-exo-3-recursive-find.mjs
// ============================================================================
import fs, { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { syncBuiltinESMExports } from 'node:module'
import { tmpdir } from 'node:os'

const root = mkdtempSync(join(tmpdir(), 'find-'))
function tree(base, spec) {
  mkdirSync(base, { recursive: true })
  for (const [name, val] of Object.entries(spec)) {
    const p = join(base, name)
    if (typeof val === 'string') writeFileSync(p, val)
    else tree(p, val)
  }
}
const rel = (base, files) => files.map(f => f.slice(base.length + 1).replaceAll('\\', '/')).sort()
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

// Remplace temporairement fs.readFile (propagé à `import { readFile }`)
function patchReadFile(fake) {
  const original = fs.readFile
  fs.readFile = (...args) => fake(original, ...args)
  syncBuiltinESMExports()
  return () => { fs.readFile = original; syncBuiltinESMExports() }
}

const tests = [
  ['1. dossier plat : "batman" dans foo.txt et baz.txt → ces 2 fichiers', done => {
    const d = join(root, 't1')
    tree(d, { 'foo.txt': 'I am batman', 'bar.txt': 'I am robin', 'baz.txt': 'batman returns' })
    recursiveFind(d, 'batman', (err, files) => {
      if (err) return done(`erreur inattendue : ${err.message}`)
      const got = rel(d, files), exp = ['baz.txt', 'foo.txt']
      done(same(got, exp) ? null : `attendu ${JSON.stringify(exp)}, obtenu ${JSON.stringify(got)}`)
    })
  }],
  ['2. aucun fichier ne contient le mot-clé → cb(null, [])', done => {
    const d = join(root, 't2')
    tree(d, { 'a.txt': 'joker', 'b.txt': 'penguin' })
    recursiveFind(d, 'batman', (err, files) => {
      if (err) return done(`erreur inattendue : ${err.message}`)
      done(Array.isArray(files) && files.length === 0 ? null : `attendu [], obtenu ${JSON.stringify(files)}`)
    })
  }],
  ['3. recherche dans les sous-dossiers', done => {
    const d = join(root, 't3')
    tree(d, { 'a.txt': 'batman', sub: { 'b.txt': 'nope', deep: { 'c.txt': 'the batman' } } })
    recursiveFind(d, 'batman', (err, files) => {
      if (err) return done(`erreur inattendue : ${err.message}`)
      const got = rel(d, files), exp = ['a.txt', 'sub/deep/c.txt']
      done(same(got, exp) ? null : `attendu ${JSON.stringify(exp)}, obtenu ${JSON.stringify(got)}`)
    })
  }],
  ['4. dossier vide → cb(null, []), en asynchrone', done => {
    const d = join(root, 't4')
    mkdirSync(d)
    let sync = true
    recursiveFind(d, 'batman', (err, files) => {
      if (sync) return done('cb appelé en SYNCHRONE')
      if (err) return done(`erreur inattendue : ${err.message}`)
      done(Array.isArray(files) && files.length === 0 ? null : `attendu [], obtenu ${JSON.stringify(files)}`)
    })
    sync = false
  }],
  ['5. dossier inexistant → cb(err) avec err.code === "ENOENT"', done => {
    recursiveFind(join(root, 'nexistepas'), 'batman', err => {
      if (!err) return done('aucune erreur reçue')
      done(err.code === 'ENOENT' ? null : `err.code attendu "ENOENT", obtenu "${err.code}"`)
    })
  }],
  ['6. deux fichiers illisibles (EACCES) → cb appelé EXACTEMENT une fois, sans crash', done => {
    const d = join(root, 't6')
    tree(d, { 'ok.txt': 'batman', 'prive1.txt': 'batman', 'prive2.txt': 'batman' })
    const restore = patchReadFile((original, path, ...rest) => {
      const callback = rest.pop()
      if (String(path).includes('prive')) {
        const err = Object.assign(new Error(`EACCES: permission denied, open '${path}'`), { code: 'EACCES' })
        return setTimeout(() => callback(err), 20)
      }
      return original(path, ...rest, callback)
    })
    const onCrash = e => { restore(); done(`crash : ${e.message}`) }
    process.once('uncaughtException', onCrash)
    let calls = 0, firstErr = null
    recursiveFind(d, 'batman', err => { calls++; if (calls === 1) firstErr = err })
    setTimeout(() => {
      process.removeListener('uncaughtException', onCrash)
      restore()
      if (calls !== 1) return done(`cb appelé ${calls} fois`)
      done(firstErr && firstErr.code === 'EACCES' ? null : `attendu une erreur EACCES, obtenu ${firstErr}`)
    }, 400)
  }],
  ['7. ⭐ BONUS : 40 fichiers → jamais plus de CONCURRENCY (4) lectures en même temps', done => {
    const d = join(root, 't7')
    const spec = { sub: {} }
    for (let i = 0; i < 20; i++) spec[`f${i}.txt`] = i % 2 ? 'batman' : 'robin'
    for (let i = 0; i < 20; i++) spec.sub[`g${i}.txt`] = i % 2 ? 'batman' : 'robin'
    tree(d, spec)
    let running = 0, max = 0
    const restore = patchReadFile((original, path, ...rest) => {
      const callback = rest.pop()
      running++; max = Math.max(max, running)
      original(path, ...rest, (err, data) => {
        setTimeout(() => { running--; callback(err, data) }, 10)   // lecture "lente" : 10 ms
      })
    })
    recursiveFind(d, 'batman', (err, files) => {
      restore()
      if (err) return done(`erreur inattendue : ${err.message}`)
      if (files.length !== 20) return done(`attendu 20 fichiers, obtenu ${files.length}`)
      done(max <= CONCURRENCY ? null : `jusqu'à ${max} lectures en même temps (limite : ${CONCURRENCY})`)
    })
  }],
]

let passed = 0
function run(i) {
  if (i === tests.length) {
    console.log(`\n${passed}/${tests.length} tests OK`)
    return
  }
  const [name, test] = tests[i]
  let finished = false
  const timer = setTimeout(() => finish('timeout : cb jamais appelé (3 s)'), 3000)
  function finish(failure) {
    if (finished) return
    finished = true
    clearTimeout(timer)
    if (failure) console.log(`❌ ${name}\n   → ${failure}`)
    else { passed++; console.log(`✅ ${name}`) }
    setImmediate(run, i + 1)
  }
  try { test(finish) } catch (e) { finish(`exception : ${e.message}`) }
}
run(0)
