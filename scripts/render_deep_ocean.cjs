// Build-only canvas adapter for generate_theme_art.py. The browser uses its
// native OffscreenCanvas and the same three painters, with no Node dependency.
'use strict';
const { createCanvas } = require('@napi-rs/canvas');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const variant = process.argv[2];
if (!['passage', 'canopy', 'drift'].includes(variant)) throw new Error('Unknown Deep Ocean variant');
const modules = path.resolve(__dirname, '../modules/aurora');
const worker = vm.createContext({
  OffscreenCanvas: function (w, h) { return createCanvas(w, h); },
  importScripts(filename) {
    const source = fs.readFileSync(path.join(modules, filename), 'utf8');
    vm.runInContext(source, worker, { filename });
  }
});
worker.self = worker;
worker.importScripts('deep-ocean-painter.js');
const canvas = createCanvas(1440, 810);
worker.AuroraWallpaperPainters['deep-ocean'].makePainter(canvas, variant).draw(0);
process.stdout.write(canvas.toBuffer('image/png'));
