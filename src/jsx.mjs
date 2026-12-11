import { inlineJson } from './inline.mjs';

// A React artifact (.jsx / .tsx) runs the way it runs in Claude: React 18, Tailwind, and the libraries
// Claude artifacts may import, loaded from a CDN and compiled in the browser. Nothing to install.
const REACT = 'react@18.3.1';
const DEPS = `?deps=${REACT},react-dom@18.3.1`;

export const IMPORT_MAP = {
  imports: {
    react: `https://esm.sh/${REACT}`,
    'react/': `https://esm.sh/${REACT}/`,
    'react-dom': `https://esm.sh/react-dom@18.3.1${DEPS}`,
    'react-dom/': `https://esm.sh/react-dom@18.3.1/`,
    'lucide-react': `https://esm.sh/lucide-react@0.383.0${DEPS}`,
    recharts: `https://esm.sh/recharts@2.12.7${DEPS}`,
    lodash: 'https://esm.sh/lodash@4.17.21',
    'lodash/': 'https://esm.sh/lodash@4.17.21/',
    d3: 'https://esm.sh/d3@7.9.0',
    papaparse: 'https://esm.sh/papaparse@5.4.1',
    mathjs: 'https://esm.sh/mathjs@13.2.0',
    three: 'https://esm.sh/three@0.128.0',
    'chart.js': 'https://esm.sh/chart.js@4.4.6',
    'chart.js/': 'https://esm.sh/chart.js@4.4.6/',
    xlsx: 'https://esm.sh/xlsx@0.18.5',
  },
};

export function jsxPage(title, source) {
  const t = String(title).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]);
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${t}</title>
<script src="https://cdn.tailwindcss.com"></script>
<script type="importmap">${JSON.stringify(IMPORT_MAP)}</script>
<script src="https://unpkg.com/@babel/standalone@7.26.4/babel.min.js"></script>
</head>
<body>
<div id="root"></div>
<script type="module">
const fail = (msg) => { document.getElementById('root').innerHTML = '<pre style="white-space:pre-wrap;color:#b42318;padding:16px;font:14px ui-monospace,monospace"></pre>'; document.querySelector('#root pre').textContent = msg; };
try {
  const src = ${inlineJson(String(source))};
  if (/from\\s+['"]@\\/components\\//.test(src)) {
    fail('This artifact uses shadcn/ui components (@/components/...), which html-to-anything does not provide yet. Ask Claude to rewrite it without them, or as a single HTML page.');
  } else {
    const out = Babel.transform(src, { filename: 'app.tsx', presets: [['react', { runtime: 'automatic' }], 'typescript'] }).code;
    const mod = await import(URL.createObjectURL(new Blob([out], { type: 'text/javascript' })));
    const App = mod.default;
    if (typeof App !== 'function') throw new Error('The artifact has no "export default" component.');
    const { createElement } = await import('react');
    const { createRoot } = await import('react-dom/client');
    createRoot(document.getElementById('root')).render(createElement(App));
  }
} catch (e) { console.error(e); fail(String(e && e.stack || e)); }
</script>
</body>
</html>
`;
}
