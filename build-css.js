// Пересборка tailwind.css после изменения классов: npm i -D tailwindcss@4 && node build-css.js
const fs = require('fs');
const path = require('path');
const { compile } = require('tailwindcss');
const root = path.dirname(require.resolve('tailwindcss/package.json'));

const input = `
@layer theme, base, components, utilities;
@import "tailwindcss/theme.css" layer(theme);
@import "tailwindcss/preflight.css" layer(base);
@import "tailwindcss/utilities.css" layer(utilities);

@theme {
  --font-sans: Inter, system-ui, -apple-system, sans-serif;
  --color-bg: #0c0d10;
  --color-card: #16181f;
  --color-cardHover: #1d2029;
  --color-borderSubtle: #262934;
  --color-limeAccent: #b8ff3b;
  --color-orangeAccent: #ff6b2b;
}
/* поведение как в Tailwind 3, под который писалась вёрстка */
@custom-variant hover (&:hover);
@layer base {
  *, ::before, ::after { border-color: #e5e7eb; }
  button, [role="button"], select, label[for] { cursor: pointer; }
  input::placeholder, textarea::placeholder { color: #9ca3af; }
}
`;

const sources = ['index.html', 'js', 'js/screens'].flatMap(p =>
  fs.statSync(p).isDirectory()
    ? fs.readdirSync(p).filter(f => f.endsWith('.js')).map(f => path.join(p, f))
    : [p]);
const candidates = new Set();
for (const file of sources) {
  for (const token of fs.readFileSync(file, 'utf8').split(/[\s"'`<>{}=;?]+/)) {
    if (token) candidates.add(token);
  }
}

compile(input, {
  base: root,
  loadStylesheet: async (id) => {
    const file = path.join(root, id.replace('tailwindcss/', ''));
    return { path: file, base: root, content: fs.readFileSync(file, 'utf8') };
  }
}).then(c => {
  fs.writeFileSync('tailwind.css', c.build([...candidates]));
});
