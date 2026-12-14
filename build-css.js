// Пересборка tailwind.css после изменения классов: npm i -D tailwindcss@4.3.3 && node build-css.js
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
  --color-bg: var(--bg-app);
  --color-surfaceInput: var(--bg-input);
  --color-primaryHover: var(--primary-hover);
  --shadow-glow-set: 0 0 12px rgba(var(--glow-rgb),0.35);
  --shadow-glow-save: 0 0 20px rgba(var(--glow-rgb),0.2);
  --shadow-glow-day: 0 0 24px rgba(var(--glow-rgb),0.22);
  --color-primary: var(--base-primary);
  --color-warmup: var(--base-warmup);
  --color-highlight: var(--accent-text);
  --color-warmupText: var(--warmup-text);
  --color-card: var(--bg-card);
  --color-cardHover: #1d2029;
  --color-borderSubtle: var(--border-subtle);
  --color-limeAccent: var(--base-primary);
  --color-orangeAccent: var(--base-warmup);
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
