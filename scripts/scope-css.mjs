import { readFile, writeFile } from 'node:fs/promises';
import postcss from 'postcss';

const file = new URL('../dist/style.css', import.meta.url);
const css = (await readFile(file, 'utf8'))
  .replaceAll('--tw-', '--mw-wb-')
  .replace(/(@keyframes\s+|:\s*)(spin|pulse|ping|bounce)\b(?=\s+(?:\d|\{))/g, '$1mw-wb-$2');
const sheet = postcss.parse(css);

function scopeRules(container) {
  let scope;
  for (const node of [...container.nodes]) {
    if (node.type === 'rule') {
      if (!scope) {
        scope = postcss.atRule({ name: 'scope', params: '(.mw-whiteboard)' });
        node.before(scope);
      }
      node.selectors = node.selectors.map((selector) =>
        selector.replace(/^(?:html|body|:root|:host|\.mw-whiteboard)(?=$|[\s:[])/, ':scope')
      );
      scope.append(node);
    } else {
      scope = undefined;
      if (node.type === 'atrule' && node.nodes && !/^(?:keyframes|property)$/.test(node.name)) {
        scopeRules(node);
      }
    }
  }
}

scopeRules(sheet);
await writeFile(file, sheet.toString());
await writeFile(new URL('../dist/style.d.css.ts', import.meta.url), 'export {};\n');
