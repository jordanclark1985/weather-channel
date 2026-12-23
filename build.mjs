// Inlines everything into one file: node weather-channel/build.mjs <folder with node_modules>
// Needs: see README.md
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { createRequire } from 'node:module';
const deps = path.resolve(process.argv[2] || '.');
const require = createRequire(path.join(deps, 'x.js'));
const here = path.dirname(new URL(import.meta.url).pathname);
const src = f => fs.readFileSync(path.join(here, 'src', f), 'utf8');
const dep = f => path.join(deps, 'node_modules', f);

const fonts = [500, 600, 700].map(w => `@font-face{font-family:"Barlow Semi Condensed";font-weight:${w};src:url(data:font/woff2;base64,${
  fs.readFileSync(dep(`@fontsource/barlow-semi-condensed/files/barlow-semi-condensed-latin-${w}-normal.woff2`)).toString('base64')}) format("woff2")}`).join('\n');

const cities = require('all-the-cities')
  .filter(c => c.population > (c.country === 'US' ? 10000 : 150000) && !/PPLX/.test(c.featureCode))
  .sort((a, b) => b.population - a.population)
  .map(c => [c.name.replace(/ City$/, m => /^(New York|Quebec) /.test(c.name) ? '' : m), +c.loc.coordinates[1].toFixed(2), +c.loc.coordinates[0].toFixed(2)]);

const { mesh, merge } = require('topojson-client');
const { presimplify, simplify } = require('topojson-simplify');
const topo = (f, w) => simplify(presimplify(JSON.parse(fs.readFileSync(dep(f)))), w);
const round = (c, d) => typeof c[0] === 'number' ? c.slice(0, 2).map(n => +n.toFixed(d)) : c.map(x => round(x, d));
const geo = (g, d) => ({ type: g.type, coordinates: round(g.coordinates, d) });
const us = topo('us-atlas/counties-10m.json', 0.0001);
const world = topo('world-atlas/countries-50m.json', 0.0005);
const notUS = world.objects.countries.geometries.filter(g => g.id !== '840');
const MAP = {
  usLand: geo(merge(us, us.objects.states.geometries), 3),
  counties: geo(mesh(us, us.objects.counties, (a, b) => a !== b && a.id.slice(0, 2) === b.id.slice(0, 2)), 3),
  states: geo(mesh(us, us.objects.states, (a, b) => a !== b), 3),
  worldLand: geo(merge(world, notUS), 2),
  borders: geo(mesh(world, world.objects.countries, (a, b) => a !== b && a.id !== '840' && b.id !== '840'), 2),
};

const script = s => '<script>' + s.replace(/<\/script/gi, '<\\/script') + '</script>\n';
const version = createHash('sha256').update(['index.html', 'style.css', 'radar.js', 'fun.js', 'prices.json', 'app.js'].map(src).join()).digest('hex').slice(0, 12);
const app = src('app.js').replace('/*VERSION*/', version);
const out = src('index.html')
  .replace('<!--STYLES-->', () => `<style>${fonts}\n${fs.readFileSync(dep('leaflet/dist/leaflet.css'), 'utf8')}\n${src('style.css')}</style>`)
  .replace('<!--SCRIPTS-->', () => script(fs.readFileSync(dep('leaflet/dist/leaflet.js'), 'utf8').replace(/\/\/# sourceMappingURL.*/, '')) +
    script(`var MAP=${JSON.stringify(MAP)},CITIES=${JSON.stringify(cities)};`) + script(src('radar.js')) + script(src('fun.js')) + script(`var PRICES=${src('prices.json')};`) + script(app));
fs.writeFileSync(path.join(here, 'index.html'), out);
fs.writeFileSync(path.join(here, 'version.json'), JSON.stringify({ v: version }) + '\n'); // open screens watch this and reload
console.log(`index.html ${(out.length / 1024).toFixed(0)} KB, ${cities.length} cities`);
