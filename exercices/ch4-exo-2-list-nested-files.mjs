/**
 * Ch. 4 — Exercice 2 (p. 131) — Lister les fichiers récursivement : listNestedFiles()
 * ==================================================================================
 *
 * Lancer :  node ch4-exo-2-list-nested-files.mjs
 *
 * 📖 ÉNONCÉ (traduit)
 *   Écris listNestedFiles(dir, cb), une fonction à callback qui prend le chemin d'un dossier,
 *   parcourt en asynchrone tous ses sous-dossiers, et renvoie la liste de TOUS les fichiers trouvés.
 *   Points bonus si tu évites le callback hell. Tu peux créer des fonctions utilitaires.
 *
 * ✅ COMPORTEMENT ATTENDU (vérifié par les tests en bas du fichier)
 *   cb(null, files) — files = tableau des chemins complets des fichiers (join(dir, nom)),
 *   dans N'IMPORTE QUEL ORDRE (les tests trient). Les dossiers eux-mêmes ne sont PAS dans la liste.
 *
 *   Exemple :  monDossier/
 *                ├── a.txt
 *                └── src/
 *                    ├── index.js
 *                    └── utils/
 *                        └── math.js
 *   listNestedFiles('monDossier', cb)
 *     → cb(null, ['monDossier/a.txt', 'monDossier/src/index.js', 'monDossier/src/utils/math.js'])
 *
 *   1. Dossier plat (2 fichiers)                 → les 2 fichiers
 *   2. Sous-dossiers sur 3 niveaux               → tous les fichiers, à toutes les profondeurs
 *   3. Dossier vide                              → cb(null, [])
 *   4. Uniquement des sous-dossiers vides        → cb(null, [])
 *   5. Dossier inexistant                        → cb(err), avec err.code === 'ENOENT'
 *   6. 30 sous-dossiers × 10 fichiers            → 300 fichiers, cb appelé EXACTEMENT une fois
 *   7. cb toujours asynchrone (pas de Zalgo)
 *   8. Deux sous-dossiers en erreur (EACCES)     → cb appelé EXACTEMENT une fois, sans crash
 *
 * 🧰 OUTILS
 *   readdir(dir, { withFileTypes: true }, (err, entries) => { ... })     (node:fs)
 *     → entries = tableau d'objets Dirent :
 *         entry.name           → le nom ('a.txt', 'src')
 *         entry.isDirectory()  → true si c'est un dossier
 *   join(dir, entry.name)                                                 (node:path)
 *     → le chemin complet
 *
 * Quand tu as fini, dis « check » : je relis le fichier et je lance les tests.
 */

import { readdir } from 'node:fs'
import { join } from 'node:path'

// ============================================================================
// ✍️ TON CODE ICI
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
// 🧪 TESTS — ne pas modifier. Lancer : node ch4-exo-2-list-nested-files.mjs
// ============================================================================
import fs, { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { syncBuiltinESMExports } from 'node:module'
import { tmpdir } from 'node:os'

const root = mkdtempSync(join(tmpdir(), 'nested-'))
function tree(base, spec) {            // crée une arborescence : { 'a.txt': 'x', sous: { 'b.txt': 'y' } }
  mkdirSync(base, { recursive: true })
  for (const [name, val] of Object.entries(spec)) {
    const p = join(base, name)
    if (typeof val === 'string') writeFileSync(p, val)
    else tree(p, val)
  }
}
const rel = (base, files) => files.map(f => f.slice(base.length + 1).replaceAll('\\', '/')).sort()
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

const tests = [
  ['1. dossier plat : 2 fichiers', done => {
    const d = join(root, 't1')
    tree(d, { 'a.txt': 'a', 'b.txt': 'b' })
    listNestedFiles(d, (err, files) => {
      if (err) return done(`erreur inattendue : ${err.message}`)
      const got = rel(d, files), exp = ['a.txt', 'b.txt']
      done(same(got, exp) ? null : `attendu ${JSON.stringify(exp)}, obtenu ${JSON.stringify(got)}`)
    })
  }],
  ['2. sous-dossiers sur 3 niveaux : tous les fichiers, aucun dossier dans la liste', done => {
    const d = join(root, 't2')
    tree(d, { 'racine.txt': '1', src: { 'index.js': '2', utils: { 'math.js': '3', deep: { 'x.md': '4' } } }, docs: { 'readme.md': '5' } })
    listNestedFiles(d, (err, files) => {
      if (err) return done(`erreur inattendue : ${err.message}`)
      const got = rel(d, files)
      const exp = ['docs/readme.md', 'racine.txt', 'src/index.js', 'src/utils/deep/x.md', 'src/utils/math.js']
      done(same(got, exp) ? null : `attendu ${JSON.stringify(exp)},\n     obtenu ${JSON.stringify(got)}`)
    })
  }],
  ['3. dossier vide → cb(null, [])', done => {
    const d = join(root, 't3')
    mkdirSync(d)
    listNestedFiles(d, (err, files) => {
      if (err) return done(`erreur inattendue : ${err.message}`)
      done(Array.isArray(files) && files.length === 0 ? null : `attendu [], obtenu ${JSON.stringify(files)}`)
    })
  }],
  ['4. sous-dossiers vides seulement → cb(null, [])', done => {
    const d = join(root, 't4')
    tree(d, { vide1: {}, vide2: { vide3: {} } })
    listNestedFiles(d, (err, files) => {
      if (err) return done(`erreur inattendue : ${err.message}`)
      done(Array.isArray(files) && files.length === 0 ? null : `attendu [], obtenu ${JSON.stringify(files)}`)
    })
  }],
  ['5. dossier inexistant → cb(err) avec err.code === "ENOENT"', done => {
    listNestedFiles(join(root, 'nexistepas'), err => {
      if (!err) return done('aucune erreur reçue')
      done(err.code === 'ENOENT' ? null : `err.code attendu "ENOENT", obtenu "${err.code}"`)
    })
  }],
  ['6. 30 sous-dossiers × 10 fichiers : 300 fichiers, cb appelé EXACTEMENT une fois', done => {
    const d = join(root, 't6')
    const spec = {}
    for (let i = 0; i < 30; i++) {
      spec[`dir${i}`] = {}
      for (let j = 0; j < 10; j++) spec[`dir${i}`][`f${j}.txt`] = 'x'
    }
    tree(d, spec)
    let calls = 0, count = -1
    listNestedFiles(d, (err, files) => { calls++; if (!err) count = files.length })
    setTimeout(() => {
      if (calls !== 1) return done(`cb appelé ${calls} fois`)
      done(count === 300 ? null : `attendu 300 fichiers, obtenu ${count}`)
    }, 1500)
  }],
  ['7. cb toujours asynchrone (pas de Zalgo)', done => {
    const d = join(root, 't7')
    mkdirSync(d)
    let sync = true
    listNestedFiles(d, () => { if (sync) done('cb appelé en SYNCHRONE'); else done(null) })
    sync = false
  }],
  ['8. deux sous-dossiers en erreur (EACCES) → cb appelé EXACTEMENT une fois, sans crash', done => {
    // On simule l'erreur en remplaçant temporairement fs.readdir (marche aussi sous Windows) :
    // tout dossier dont le nom contient "prive" renvoie EACCES.
    const d = join(root, 't8')
    tree(d, { 'ok.txt': 'x', prive1: {}, prive2: {} })
    const original = fs.readdir
    fs.readdir = (path, opts, callback) => {
      if (String(path).includes('prive')) {
        const err = Object.assign(new Error(`EACCES: permission denied, scandir '${path}'`), { code: 'EACCES' })
        return setTimeout(() => callback(err), 20)
      }
      return original(path, opts, callback)
    }
    syncBuiltinESMExports()                  // ← propage le remplacement à `import { readdir }`
    const restore = () => { fs.readdir = original; syncBuiltinESMExports() }
    const onCrash = e => { restore(); done(`crash : ${e.message}`) }
    process.once('uncaughtException', onCrash)
    let calls = 0, firstErr = null
    listNestedFiles(d, err => { calls++; if (calls === 1) firstErr = err })
    setTimeout(() => {
      process.removeListener('uncaughtException', onCrash)
      restore()
      if (calls !== 1) return done(`cb appelé ${calls} fois`)
      done(firstErr && firstErr.code === 'EACCES' ? null : `attendu une erreur EACCES, obtenu ${firstErr}`)
    }, 300)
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
