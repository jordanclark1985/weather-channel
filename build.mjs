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

const { mesh, merge, feature } = require('topojson-client');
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

/* One label point per county: state, latitude, longitude, and half its height in degrees. */
const FIPS = {'01':'AL','02':'AK','04':'AZ','05':'AR','06':'CA','08':'CO','09':'CT','10':'DE','11':'DC','12':'FL','13':'GA','15':'HI','16':'ID','17':'IL','18':'IN','19':'IA','20':'KS','21':'KY','22':'LA','23':'ME','24':'MD','25':'MA','26':'MI','27':'MN','28':'MS','29':'MO','30':'MT','31':'NE','32':'NV','33':'NH','34':'NJ','35':'NM','36':'NY','37':'NC','38':'ND','39':'OH','40':'OK','41':'OR','42':'PA','44':'RI','45':'SC','46':'SD','47':'TN','48':'TX','49':'UT','50':'VT','51':'VA','53':'WA','54':'WV','55':'WI','56':'WY'};
const middle = ring => { let a = 0, x = 0, y = 0;
  for (let i = 0; i < ring.length - 1; i++) { const [p, q] = ring[i], [r, s] = ring[i + 1], c = p * s - r * q; a += c; x += (p + r) * c; y += (q + s) * c; }
  return { size: Math.abs(a / 2), lon: x / (3 * a), lat: y / (3 * a), half: (Math.max(...ring.map(p => p[1])) - Math.min(...ring.map(p => p[1]))) / 2 }; };
const COUNTIES = feature(us, us.objects.counties).features.filter(f => f.geometry && FIPS[f.id.slice(0, 2)]).map(f => {
  const m = (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).map(p => middle(p[0])).sort((a, b) => b.size - a.size)[0];
  return [FIPS[f.id.slice(0, 2)], +m.lat.toFixed(2), +m.lon.toFixed(2), +m.half.toFixed(2)]; }).filter(c => c[1] === c[1]);

const script = s => '<script>' + s.replace(/<\/script/gi, '<\\/script') + '</script>\n';
const art = file => fs.readFileSync(path.join(here,'art',file)).toString('base64');
const questCSS = (src('quest.css')+'\n'+src('theme.css')).replace(/asset\(([-.\w]+)\)/g, (_,f) =>
  'url(data:'+(f.endsWith('.woff2')?'font/woff2':'image/webp')+';base64,'+art(f)+')');
const version = createHash('sha256').update(['sky.js','quest.js','quest.html','index.html', 'style.css', 'radar.js', 'fun.js', 'prices.json', 'app.js'].map(src).join()).update(questCSS).digest('hex').slice(0, 12);
const app = src('app.js').replace('/*QUEST*/', () => src('quest.js')+'\n'+src('sky.js')).replace('/*VERSION*/', version);
const out = src('index.html')
  .replace('<!--QUEST-->', () => src('quest.html'))
  .replace('<!--STYLES-->', () => `<style>${fonts}\n${fs.readFileSync(dep('leaflet/dist/leaflet.css'), 'utf8')}\n${src('style.css')}
${questCSS}</style>`)
  .replace('<!--SCRIPTS-->', () => script(fs.readFileSync(dep('leaflet/dist/leaflet.js'), 'utf8').replace(/\/\/# sourceMappingURL.*/, '')) +
    script(`var MAP=${JSON.stringify(MAP)},CITIES=${JSON.stringify(cities)},COUNTIES=${JSON.stringify(COUNTIES)};`) + script(src('radar.js')) + script(src('fun.js')) + script(`var PRICES=${src('prices.json')};`) + script(app));
fs.writeFileSync(path.join(here, 'index.html'), out);
fs.writeFileSync(path.join(here, 'version.json'), JSON.stringify({ v: version }) + '\n'); // open screens watch this and reload
console.log(`index.html ${(out.length / 1024).toFixed(0)} KB, ${cities.length} cities, ${COUNTIES.length} counties`);
