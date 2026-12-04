/**
 * Ch. 4 — Exercice 1 (p. 130-131) — Concaténation de fichiers : concatFiles()
 * ===========================================================================
 *
 * Lancer :  node ch4-exo-1-concat-files.mjs
 *
 * 📖 ÉNONCÉ (traduit)
 *   Écris concatFiles(), une fonction à callback qui prend 2 chemins de fichiers texte ou plus,
 *   puis un fichier de destination, puis le callback :
 *
 *       concatFiles(srcFile1, srcFile2, srcFile3, ..., dest, cb)
 *
 *   Elle copie le contenu de chaque fichier source dans le fichier de destination, EN RESPECTANT
 *   L'ORDRE des arguments. Ex. : 1er fichier = "foo", 2e = "bar" → la destination contient
 *   "foobar" (et pas "barfoo").
 *   La signature ci-dessus n'est pas du JavaScript valide : il faut trouver un moyen d'accepter
 *   un nombre quelconque d'arguments, par exemple les rest parameters (...args).
 *
 * ✅ COMPORTEMENT ATTENDU (vérifié par les tests en bas du fichier)
 *   1. 2 fichiers "foo" + "bar"           → la destination contient "foobar", puis cb(null)
 *   2. L'ordre ne dépend PAS de la vitesse de lecture : si le 1er fichier est énorme (20 Mo),
 *      il doit quand même arriver en premier.
 *   3. Un fichier source n'existe pas     → cb(err), avec err.code === 'ENOENT'
 *   4. cb est appelé EXACTEMENT une fois, même si plusieurs fichiers sont en erreur
 *   5. cb est TOUJOURS asynchrone (pas de Zalgo), même s'il n'y a aucun fichier source
 *      (concatFiles(dest, cb) → crée un fichier vide)
 *
 * 🧰 OUTILS
 *   - readFile(path, 'utf8', (err, data) => ...)   et   writeFile(path, data, err => ...)   de node:fs
 *   - Dans ...args : le DERNIER élément est cb, l'AVANT-DERNIER est dest, le reste = les sources.
 *   - Tu as déjà vu au ch. 4 les patterns qui conviennent : choisis-en un, et dis-moi pourquoi.
 *
 * Quand tu as fini, dis « check » : je relis le fichier et je lance les tests.
 */

import { readFile, writeFile } from 'node:fs'

// ============================================================================
// ✍️ TON CODE ICI
// ============================================================================
function concatFiles(...args) {
  // TODO
    const paths = args.slice(0, -2);
    const [ dest, cb] = args.slice(-2);

    if(paths.length === 0 || paths === undefined) {
        writeFile(dest, '', (err) => {
            if(err) return cb(err);
            cb(null);
        });
        return;
    }

  let count = 0;
  let contents = []

  function readNext(){
    if(count === paths.length) {
        writeFile(dest, contents.join(''), (err) => {
            if(err) return cb(err);
            return cb(null);
        });
        return;
    }
    readFile(paths[count], 'utf8', (err, data) => {
      if(err) { 
        return cb(err);
      }
      contents.push(data);
      count++;
      readNext();
    })  
  }

  readNext();


}

// ============================================================================
// 🧪 TESTS — ne pas modifier. Lancer : node ch4-exo-1-concat-files.mjs
// ============================================================================
import { mkdtempSync, writeFileSync, readFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const dir = mkdtempSync(join(tmpdir(), 'concat-'))
const f = (name, content) => { const p = join(dir, name); writeFileSync(p, content); return p }

const tests = [
  ['1. deux fichiers → "foobar"', done => {
    const a = f('a.txt', 'foo'), b = f('b.txt', 'bar'), dest = join(dir, 'out1.txt')
    concatFiles(a, b, dest, err => {
      if (err) return done(`erreur inattendue : ${err.message}`)
      const got = readFileSync(dest, 'utf8')
      done(got === 'foobar' ? null : `attendu "foobar", obtenu "${got}"`)
    })
  }],
  ['2. l\'ordre est respecté même si le 1er fichier est gros (lent à lire)', done => {
    const big = 'A'.repeat(20_000_000)
    const a = f('big.txt', big), b = f('b2.txt', 'B'), c = f('c2.txt', 'C'), dest = join(dir, 'out2.txt')
    concatFiles(a, b, c, dest, err => {
      if (err) return done(`erreur inattendue : ${err.message}`)
      const got = readFileSync(dest, 'utf8')
      const ok = got.length === big.length + 2 && got.startsWith('AAA') && got.endsWith('BC')
      done(ok ? null : `ordre faux : le fichier finit par "${got.slice(-5)}" (attendu "...AABC")`)
    })
  }],
  ['3. fichier source inexistant → cb(err) avec err.code === "ENOENT"', done => {
    const a = f('a3.txt', 'foo'), dest = join(dir, 'out3.txt')
    concatFiles(a, join(dir, 'nexistepas.txt'), dest, err => {
      if (!err) return done('aucune erreur reçue')
      done(err.code === 'ENOENT' ? null : `err.code attendu "ENOENT", obtenu "${err.code}"`)
    })
  }],
  ['4. cb appelé EXACTEMENT une fois (2 fichiers inexistants)', done => {
    let calls = 0
    concatFiles(join(dir, 'x.txt'), join(dir, 'y.txt'), join(dir, 'out4.txt'), () => { calls++ })
    setTimeout(() => done(calls === 1 ? null : `cb appelé ${calls} fois`), 300)
  }],
  ['5. cb toujours asynchrone (pas de Zalgo), même avec 0 fichier source', done => {
    let sync = true
    let called = false
    concatFiles(join(dir, 'out5.txt'), () => { called = true; if (sync) done('cb appelé en SYNCHRONE') })
    sync = false
    setTimeout(() => { if (!called) done('cb jamais appelé'); else done(null) }, 200)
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
