// Writes theory.html, the page of THEORY.md inside the simulation. The formulas become pictures, so that they look the same everywhere,
// and the names of scenes become buttons. Run this after a change of THEORY.md, and build.py afterwards.
// Needs `npm install mathjax-full markdown-it`.
const fs = require('fs'),
  { mathjax } = require('mathjax-full/js/mathjax.js'),
  { TeX } = require('mathjax-full/js/input/tex.js'),
  { SVG } = require('mathjax-full/js/output/svg.js'),
  { liteAdaptor } = require('mathjax-full/js/adaptors/liteAdaptor.js'),
  { RegisterHTMLHandler } = require('mathjax-full/js/handlers/html.js'),
  { AllPackages } = require('mathjax-full/js/input/tex/AllPackages.js');
const adaptor = liteAdaptor();
RegisterHTMLHandler(adaptor);
const page = mathjax.document('', {
    InputJax: new TeX({ packages: AllPackages }),
    OutputJax: new SVG({ fontCache: 'none' })
  }),
  formula = (tex, display) => {
    const svg = adaptor
      .innerHTML(page.convert(tex, { display }))
      .replace(/ (data-[\w-]+|xmlns(:\w+)?|role|focusable|aria-hidden)="[^"]*"/g, '')
      .replace('<svg', `<svg role="img" aria-label="${tex.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')}"`);
    return display ? `<div class="eq">${svg}</div>` : svg;
  };
const root = __dirname + '/../',
  names = Object.fromEntries(
    [...fs.readFileSync(__dirname + '/scenes.js', 'utf8').matchAll(/scene\(\s*'[^']*',\s*'(\w+)',\s*(['"])(.*?)\2/g)].map(m => [m[1], m[3]])
  ),
  kept = [],
  keep = html => `@@${kept.push(html) - 1}@@`,
  text = fs
    .readFileSync(root + 'THEORY.md', 'utf8')
    .replace(/\$\$([^$]+)\$\$/g, (_, tex) => keep(formula(tex.trim(), true)))
    .replace(/\$([^$]+)\$/g, (_, tex) => keep(formula(tex, false)))
    .replace(/scene `(\w+)`/g, (all, id) => (names[id] ? `scene ` + keep(`<button type="button" data-scene="${id}">${names[id]}</button>`) : all));
const html = require('markdown-it')()
  .render(text)
  .replace(/<h1>.*?<\/h1>\n/, '')
  .replace(/<p>(@@\d+@@)<\/p>/g, '$1')
  .replace(/<table>[\s\S]*?<\/table>/g, '<div class="wide">$&</div>')
  .replace(/@@(\d+)@@/g, (_, i) => kept[i]);
fs.writeFileSync(__dirname + '/theory.html', html);
console.log(html.length, 'characters,', kept.length, 'formulas and scenes');
