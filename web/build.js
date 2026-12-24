#!/usr/bin/env node
/* Assembles web/dist/ for hosting as a static page (plain Node, no dependencies).
   Uses the real engine, pack and rules when they exist, otherwise the made-up
   stubs in web/dev-stub/ (the page then shows a "demo data" banner).
   Overrides for testing: ENGINE=path PACK_DIR=path RULES=path node web/build.js */
'use strict';
var fs = require('fs');
var path = require('path');

var WEB = __dirname;
var ROOT = path.join(WEB, '..');
var DIST = path.join(WEB, 'dist');
var STUB = path.join(WEB, 'dev-stub');
var MAX_FILE = 30 * 1024 * 1024;   // hard limit per hosted file
var SPLIT_OVER = 25 * 1024 * 1024; // split feature files larger than this
var PART_TARGET = 20 * 1024 * 1024;
var PACK_FILES = ['meta', 'ownership', 'overlays', 'roads'];

function exists(p) { try { fs.accessSync(p); return true; } catch (e) { return false; } }
function pick(envName, real, stub) {
  if (process.env[envName]) return { path: process.env[envName], stub: false };
  return exists(real) ? { path: real, stub: false } : { path: stub, stub: true };
}

var engine = pick('ENGINE', path.join(ROOT, 'engine', 'verdict.js'), path.join(STUB, 'verdict.js'));
var realPack = path.join(ROOT, 'data', 'packs', 'nv');
var packOk = PACK_FILES.every(function (n) { return exists(path.join(realPack, n + '.json')); });
var pack = process.env.PACK_DIR ? { path: process.env.PACK_DIR, stub: false }
  : (packOk ? { path: realPack, stub: false } : { path: path.join(STUB, 'pack'), stub: true });
var rules = pick('RULES', path.join(ROOT, 'rules', 'nv.json'), path.join(STUB, 'rules.json'));

if (pack.stub && !exists(path.join(pack.path, 'meta.json'))) require(path.join(STUB, 'make-pack.js'));

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(path.join(DIST, 'pack'), { recursive: true });

/* The engine is written for Node and the browser, but how it exposes itself in the
   browser is not fixed by the contract. Wrap it so that CommonJS exports, a plain
   top-level `function verdict`, or simple ES-module exports all end up on
   window.CampEngine = { verdict, ... }. */
function wrapEngine(src) {
  if (/^\s*export\s/m.test(src)) {
    src = src
      .replace(/^(\s*)export\s+default\s+/mg, '$1var __default = ')
      .replace(/^(\s*)export\s+(async\s+function|function|const|let|var|class)\s/mg, '$1$2 ')
      .replace(/^\s*export\s*\{[^}]*\}\s*;?/mg, '');
  }
  return '/* assembled by web/build.js */\n(function (root) {\n' +
    'var module = { exports: {} }; var exports = module.exports;\n' +
    'var require = function () { return {}; };\n' +
    src + '\n' +
    ';var __e = module.exports, __api = null;\n' +
    'if (typeof __e === "function") __api = { verdict: __e };\n' +
    'else if (__e && typeof __e.verdict === "function") __api = __e;\n' +
    'else if (__e && __e.default && typeof __e.default.verdict === "function") __api = __e.default;\n' +
    'if (!__api) { try { if (typeof verdict === "function") __api = { verdict: verdict }; } catch (_) {} }\n' +
    'if (!__api) { try { if (typeof __default === "function") __api = { verdict: __default }; else if (__default && typeof __default.verdict === "function") __api = __default; } catch (_) {} }\n' +
    'if (__api) root.CampEngine = __api;\n' +
    '})(typeof self !== "undefined" ? self : this);\n';
}

fs.copyFileSync(path.join(WEB, 'index.html'), path.join(DIST, 'index.html'));
fs.writeFileSync(path.join(DIST, 'verdict.js'), wrapEngine(fs.readFileSync(engine.path, 'utf8')));
fs.writeFileSync(path.join(DIST, 'rules.json'), JSON.stringify(JSON.parse(fs.readFileSync(rules.path, 'utf8'))));
fs.writeFileSync(path.join(DIST, 'status.json'), JSON.stringify(JSON.parse(fs.readFileSync(path.join(WEB, 'status.json'), 'utf8'))));

var manifest = {
  built: new Date().toISOString().slice(0, 10),
  stub: { engine: engine.stub, pack: pack.stub, rules: rules.stub },
  files: {}, totalBytes: 0
};

PACK_FILES.forEach(function (name) {
  var srcPath = path.join(pack.path, name + '.json');
  var obj = JSON.parse(fs.readFileSync(srcPath, 'utf8'));
  var text = JSON.stringify(obj);
  var parts = [];
  if (Buffer.byteLength(text) > SPLIT_OVER && obj && Array.isArray(obj.features)) {
    var chunk = [], size = 0, n = 0;
    var flush = function () {
      if (!chunk.length) return;
      n += 1;
      var file = name + '.' + n + '.json';
      fs.writeFileSync(path.join(DIST, 'pack', file), '{"features":[' + chunk.join(',') + ']}');
      parts.push(file); chunk = []; size = 0;
    };
    obj.features.forEach(function (f) {
      var s = JSON.stringify(f), len = Buffer.byteLength(s) + 1;
      if (size + len > PART_TARGET) flush();
      chunk.push(s); size += len;
    });
    flush();
  } else {
    fs.writeFileSync(path.join(DIST, 'pack', name + '.json'), text);
    parts.push(name + '.json');
  }
  var bytes = parts.map(function (p) { return fs.statSync(path.join(DIST, 'pack', p)).size; });
  manifest.files[name] = { parts: parts, bytes: bytes };
  bytes.forEach(function (b) { manifest.totalBytes += b; });
});
// Built-up context (optional): small, copied whole.
var ctxPath = path.join(pack.path, 'context.json');
if (exists(ctxPath)) {
  fs.writeFileSync(path.join(DIST, 'pack', 'context.json'), JSON.stringify(JSON.parse(fs.readFileSync(ctxPath, 'utf8'))));
  manifest.context = 'context.json';
}
fs.writeFileSync(path.join(DIST, 'pack', 'manifest.json'), JSON.stringify(manifest));

var bad = false;
function walk(dir) {
  fs.readdirSync(dir).sort().forEach(function (f) {
    var p = path.join(dir, f), st = fs.statSync(p);
    if (st.isDirectory()) return walk(p);
    var over = st.size > MAX_FILE;
    if (over) bad = true;
    console.log((st.size / 1e6).toFixed(3).padStart(9) + ' MB  ' + path.relative(DIST, p) + (over ? '   OVER 30 MB' : ''));
  });
}
console.log('engine: ' + (engine.stub ? 'STUB ' : 'real ') + path.relative(ROOT, engine.path));
console.log('pack:   ' + (pack.stub ? 'STUB ' : 'real ') + path.relative(ROOT, pack.path));
console.log('rules:  ' + (rules.stub ? 'STUB ' : 'real ') + path.relative(ROOT, rules.path));
walk(DIST);
if (bad) { console.error('A file is over the 30 MB limit.'); process.exit(1); }
