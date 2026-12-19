import katex from 'katex';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function hasLatexMath(text: string): boolean {
  return /\$\$[\s\S]+?\$\$|\$[^$\n]+?\$/.test(text);
}

/**
 * Renders Markdown-like prose with inline ($...$) and display ($$...$$) LaTeX
 * into safe HTML using KaTeX.
 */
export function renderTextWithLatex(text: string): string {
  const pattern = /(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/g;
  const parts = text.split(pattern);

  return parts
    .map((part) => {
      if (part.startsWith('$$') && part.endsWith('$$') && part.length > 4) {
        const tex = part.slice(2, -2).trim();
        try {
          return `<div class="my-1.5 overflow-x-auto">${katex.renderToString(tex, {
            displayMode: true,
            throwOnError: false,
            trust: false,
          })}</div>`;
        } catch {
          return escapeHtml(part);
        }
      }

      if (part.startsWith('$') && part.endsWith('$') && part.length > 2) {
        const tex = part.slice(1, -1).trim();
        try {
          return katex.renderToString(tex, {
            displayMode: false,
            throwOnError: false,
            trust: false,
          });
        } catch {
          return escapeHtml(part);
        }
      }

      return escapeHtml(part).replace(/\n/g, '<br />');
    })
    .join('');
}
