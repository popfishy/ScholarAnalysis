import katex from 'katex';
import { Marked } from 'marked';

const render = (tex, displayMode) => {
  const source = tex.trim();
  const tagged = displayMode && source.match(/\\tag\{([\w.-]+)\}\s*$/);
  const typeset = katex.renderToString(tagged ? source.slice(0, tagged.index).trim() : source,
    { displayMode, throwOnError: true, output: 'htmlAndMathml' });
  if (!displayMode) return typeset;
  return `<div class="paper-equation${tagged ? ' paper-equation-numbered' : ''}">${typeset}${tagged ? `<span class="paper-equation-number">(${tagged[1]})</span>` : ''}</div>`;
};
const math = (name, level, pattern, start) => ({
  name, level, start(src) { return src.indexOf(start); },
  tokenizer(src) {
    const match = src.match(pattern);
    if (match) return { type: name, raw: match[0], tex: match[1] };
  },
  renderer(token) { return render(token.tex, level === 'block'); },
});
const markdown = new Marked({extensions: [
  math('displayMath', 'block', /^ {0,3}\$\$([\s\S]+?)\$\$[ \t]*(?:\n|$)/, '$$'),
  math('inlineMath', 'inline', /^\$(?!\$)((?:\\.|[^$\n])+?)\$(?!\$)/, '$'),
]});

export function renderTranslation(source, { privateFigures, pdfUrl, foldedSections }) {
  // Figure crops are available only in the local preview; the public build links to the source PDF.
  const resolved = source.replace(/<img src="files\/figures\/original-([\w-]+)\.webp"[^>]*>|!\[[^\]]+\]\(files\/figures\/original-([\w-]+)\.webp\)/g,
    (image, htmlId, markdownId) => {
      if (privateFigures) return image;
      const pages = { 1: 1, 2: 4, 3: 7, 4: 7, 5: 8, 6: 9, 7: 9, a1: 18 };
      const page = pages[htmlId || markdownId];
      if (!page) throw new Error(`Unexpected figure: ${htmlId || markdownId}`);
      return `<a class="source-figure" href="${pdfUrl}#page=${page}">查看原文插图（第 ${page} 页）</a>`;
    });
  // Marked treats captions and tables authored as HTML as raw blocks.
  const captions = resolved.replace(/(<figcaption\b[^>]*>)([\s\S]*?)(<\/figcaption>)/g,
    (_, before, text, after) => before + text.replace(/\$((?:\\.|[^$\n])+?)\$/g, (_, tex) => render(tex, false)) + after);
  const archive = foldedSections ?? { related: '相关工作与表 1', evidence: '实验结果与图 3–7', acknowledgments: '致谢', references: '35 条参考文献', 'appendix-e': '数据筛选与表 A.7', 'appendix-f': '评估协议、表 A.8 与图 A.1', 'appendix-g': '速度指令实验与表 A.6' };
  return markdown.parse(captions.replace(/<h2 id="([\w-]+)">([^<]+)<\/h2>([\s\S]*?)(?=<h2\b|$)/g,
    (section, id, title, text) => archive[id]
      ? `<details class="review-details" id="${id}"><summary><strong>${title}</strong><span>${archive[id]}</span></summary>\n<div class="review-details-body">${markdown.parse(text.trim())}</div>\n</details>\n\n`
      : section));
}
