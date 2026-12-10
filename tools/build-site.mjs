import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { marked } from 'marked';
import { renderTranslation } from './render-paper.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const papersRoot = path.join(root, 'papers');
const includeLocalTranslations = process.env.SCHOLAR_LOCAL_TRANSLATIONS === '1';
const distRoot = path.join(root, includeLocalTranslations ? 'tmp/dist-local' : 'dist');
const config = JSON.parse(await readFile(path.join(root, 'site.config.json'), 'utf8'));
const privateFigureRoot = process.env.SCHOLAR_PRIVATE_FIGURES;
const katexDist = path.join(root, 'node_modules', 'katex', 'dist');

const repoFromEnv = process.env.GITHUB_REPOSITORY?.split('/')[1];
const repo = repoFromEnv || config.repository;
const owner = process.env.GITHUB_REPOSITORY?.split('/')[0] || config.githubOwner;
const base = process.env.SITE_BASE_PATH ?? (repo.endsWith('.github.io') ? '' : `/${repo}`);
const siteOrigin = process.env.SITE_ORIGIN || `https://${owner.toLowerCase()}.github.io`;

const escapeHtml = (value = '') => String(value)
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')
  .replaceAll("'", '&#039;');

const url = (value = '') => `${base}/${value}`.replace(/\/{2,}/g, '/');
const absoluteUrl = (value = '') => `${siteOrigin}${url(value)}`;

await rm(distRoot, { recursive: true, force: true });
await mkdir(distRoot, { recursive: true });
await cp(path.join(root, 'site', 'assets'), path.join(distRoot, 'assets'), { recursive: true });

const entries = await readdir(papersRoot, { withFileTypes: true });
const papers = [];

for (const entry of entries.filter((item) => item.isDirectory())) {
  const paperRoot = path.join(papersRoot, entry.name);
  const metadata = JSON.parse(await readFile(path.join(paperRoot, 'paper.json'), 'utf8'));
  const analysis = metadata.reading === false ? '' : await readFile(path.join(paperRoot, 'analysis', 'analysis.zh.md'), 'utf8');
  if (metadata.slug !== entry.name) {
    throw new Error(`paper.json slug mismatch: ${entry.name}`);
  }
  const applicationBody = metadata.application
    ? await readFile(path.join(paperRoot, 'analysis', 'application.zh.md'), 'utf8')
    : '';
  const localRoot = path.join(paperRoot, 'inbox', '01-main-paper', 'translation');
  const localBody = metadata.localTranslation && includeLocalTranslations
    ? await readFile(path.join(localRoot, 'translation.zh.md'), 'utf8').catch((error) => {
      if (error.code !== 'ENOENT') throw error;
      console.warn(`Skipping local translation not present in this checkout: ${entry.name}`);
      return '';
    })
    : '';
  papers.push({ ...metadata, analysis, applicationBody, localBody, localRoot, paperRoot });
}

papers.sort((a, b) => String(b.publishedAt).localeCompare(String(a.publishedAt)));
if (papers.some((paper) => paper.translation || paper.localBody)) {
  const destination = path.join(distRoot, 'assets', 'katex');
  await mkdir(destination, { recursive: true });
  await cp(path.join(katexDist, 'katex.min.css'), path.join(destination, 'katex.min.css'));
  await cp(path.join(katexDist, 'fonts'), path.join(destination, 'fonts'), { recursive: true });
}

const layout = ({ title, description, body, canonical, extraHead = '' }) => `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="description" content="${escapeHtml(description)}">
  <link rel="canonical" href="${escapeHtml(canonical)}">
  <link rel="stylesheet" href="${url('assets/styles.css')}">
  <title>${escapeHtml(title)}</title>
  ${extraHead}
</head>
<body>
  <header class="site-header">
    <div class="shell nav">
      <a class="brand" href="${url('')}">${escapeHtml(config.title)}</a>
      <nav class="nav-links" aria-label="主导航">
        <a href="${url('')}">论文汇总</a>
        <a href="https://github.com/${owner}/${repo}/issues">提问与讨论</a>
      </nav>
    </div>
  </header>
  ${body}
  <footer class="site-footer">
    <div class="shell">论文原文与补充材料的权利归各自权利人所有；本站分析用于学习、研究与工程讨论。</div>
  </footer>
  <script src="${url('assets/app.js')}" defer></script>
</body>
</html>`;

const years = [...new Set(papers.map((paper) => paper.year).filter(Boolean).map(String))]
  .sort((a, b) => Number(b) - Number(a));

const paperEntry = (paper) => paper.reading !== false ? url(`papers/${paper.slug}/`)
  : paper.localTranslation ? url(`papers/${paper.slug}/translation/`) : paper.officialUrl;
const cards = papers.map((paper) => `
  <li class="catalog-entry" data-catalog-entry data-year="${escapeHtml(paper.year ?? '')}">
    ${paper.cover ? `<img class="catalog-entry-cover" src="${escapeHtml(privateFigureRoot && paper.cover.privateSrc ? url(`papers/${paper.slug}/files/${paper.cover.privateSrc}`) : (paper.cover.sourceUrl ?? url(`papers/${paper.slug}/files/${paper.cover.src}`)))}" alt="${escapeHtml(paper.cover.alt)}" width="320" height="200" loading="lazy">` : ''}
    <div class="catalog-entry-main">
      <h3><a href="${escapeHtml(paperEntry(paper))}">${escapeHtml(paper.titleZh)}${paper.title ? `
        <span class="catalog-entry-original" lang="en">${escapeHtml(paper.title)}</span>` : ''}</a></h3>
      <p>${escapeHtml(paper.summary)}</p>
      ${paper.topics?.length ? `<ul class="catalog-topics" role="list" aria-label="主题">${paper.topics.map((topic) => `<li>${escapeHtml(topic)}</li>`).join('')}</ul>` : ''}
    </div>
    <p class="catalog-entry-meta">
      <span class="catalog-entry-year">${escapeHtml(paper.year ?? '')}年</span>
      <span>${escapeHtml(paper.venue)}</span>
      ${paper.reading === false ? `<span>${paper.localBody ? '中文全文译读（本地）' : paper.localTranslation ? '中文译读入口' : '期刊原文'}</span>` : paper.status ? `<span>${escapeHtml(paper.status)}</span>` : ''}
    </p>
  </li>`).join('');

const home = layout({
  title: `${config.titleZh} · ${config.title}`,
  description: config.description,
  canonical: absoluteUrl(''),
  extraHead: `<link rel="stylesheet" href="${url('assets/catalog.css')}">
  <script src="${url('assets/catalog.js')}" defer></script>`,
  body: `
  <main class="catalog">
    <section class="catalog-cover" aria-labelledby="catalog-title">
      <div class="shell catalog-cover-inner">
        <div>
          <h1 id="catalog-title">${escapeHtml(config.titleZh)}</h1>
          <p>${escapeHtml(config.description)}</p>
          <a class="catalog-jump" href="#papers">浏览论文 <span aria-hidden="true">↓</span></a>
        </div>
        <svg class="catalog-cover-mark" aria-hidden="true" viewBox="0 0 260 170" fill="none">
          <path d="M1 1h257v168H1zM1 85h257M130 1v168" stroke="currentColor" opacity=".3" stroke-dasharray="3 5"/>
          <path d="M49 129v23h130V64M64 114v24h130V47M79 17h107l23 23v83H79z" fill="var(--catalog-cover)" stroke="currentColor" stroke-width="1.5"/>
          <path d="M186 17v23h23M96 40h70M96 50h47" stroke="currentColor" stroke-width="1.5" opacity=".8"/>
          <path d="M96 108h96M96 108V64M101 98l20-13 17 6 23-21 22 3" stroke="currentColor" stroke-width="1.5"/>
          <g fill="currentColor"><circle cx="121" cy="85" r="3"/><circle cx="138" cy="91" r="3"/><circle cx="161" cy="70" r="3"/><circle cx="183" cy="73" r="3"/></g>
        </svg>
      </div>
    </section>
    <section class="shell catalog-index" id="papers" aria-labelledby="catalog-heading">
      <div class="catalog-index-head">
        <h2 id="catalog-heading">论文汇总</h2>
        <p data-catalog-count role="status" aria-atomic="true">共 ${papers.length} 篇</p>
      </div>
      ${papers.length ? `<form class="catalog-controls" role="search" aria-label="搜索论文" data-catalog-controls hidden>
        <div class="catalog-keyword">
          <label for="catalog-keyword">关键词</label>
          <input type="search" id="catalog-keyword" data-catalog-keyword placeholder="标题、年份、期刊或会议、主题" autocomplete="off" enterkeyhint="search" name="q">
        </div>
        ${years.length > 1 ? `<div class="catalog-year">
          <label for="catalog-year">出版年份</label>
          <select id="catalog-year" data-catalog-year name="year">
            <option value="">所有年份</option>
            ${years.map((year) => `<option value="${escapeHtml(year)}">${escapeHtml(year)} 年</option>`).join('')}
          </select>
        </div>` : ''}
        <button type="button" data-catalog-reset>清除筛选</button>
      </form>
      <ul class="catalog-list" role="list">${cards}</ul>
      <div class="catalog-empty" data-catalog-empty hidden>
        <p>没有找到符合条件的论文。可以换个关键词，或清除筛选查看全部论文。</p>
      </div>` : '<p class="catalog-empty">暂无论文笔记。</p>'}
    </section>
  </main>`,
});
await writeFile(path.join(distRoot, 'index.html'), home, 'utf8');

const stripTitle = (markdown) => markdown.replace(/^#\s+.*(?:\r?\n)+/, '');
const chapterNav = (paper, current) => {
  const overview = url(`papers/${paper.slug}/`);
  const tabs = [
    ...(paper.reading === false ? [] : [['reading', '论文精读', overview]]),
    ...(paper.application ? [['application', '课题应用', `${overview}application/`]] : []),
    ...(paper.localBody ? [['translation', '全文译读（本地）', `${overview}translation/`]] : []),
  ];
  if (tabs.length <= 1) return '';
  const chapters = tabs.map(([key, label, href], i) => [key, String(i + 1).padStart(2, '0'), label, href]);
  return `<div class="shell"><nav class="chapter-nav" aria-label="笔记章节">${chapters.map(([key, number, label, href]) =>
    `<a href="${href}"${key === current ? ' aria-current="page"' : ''}><span>${number}</span>${label}</a>`).join('')}</nav></div>`;
};
const contents = (sections) => sections ? `<nav class="chapter-contents" aria-label="本页目录"><h2>本页目录</h2><ul>${Object.entries(sections).map(([id, text]) => `<li><a href="#${escapeHtml(id)}">${escapeHtml(text)}</a></li>`).join('')}</ul></nav>` : '';

for (const paper of papers) {
  const paperOutput = path.join(distRoot, 'papers', paper.slug);
  await mkdir(paperOutput, { recursive: true });
  const publishRoot = path.join(paper.paperRoot, 'publish');
  await cp(publishRoot, path.join(paperOutput, 'files'), {
    recursive: true,
    filter: (source) => path.basename(source).toLowerCase() !== 'readme.md',
  });

  const downloads = paper.downloads.length
    ? `<ul>${paper.downloads.map((item) => `<li><a href="${url(`papers/${paper.slug}/files/${item.src}`)}" download>${escapeHtml(item.title)}</a></li>`).join('')}</ul>`
    : '<p>原文无完整公开再分发许可，本站不提供下载；请使用期刊官方入口。</p>';

  const videos = paper.videos.length
    ? `<div class="media-grid">${paper.videos.map((item) => `
      <figure class="media-item">
        <video controls playsinline preload="metadata" ${item.poster ? `poster="${url(`papers/${paper.slug}/files/${item.poster}`)}"` : ''}>
          <source src="${url(`papers/${paper.slug}/files/${item.src}`)}" type="video/mp4">
          你的浏览器不支持 HTML5 视频。<a href="${url(`papers/${paper.slug}/files/${item.src}`)}">下载视频</a>
        </video>
        <figcaption class="media-caption"><strong>${escapeHtml(item.title)}</strong>${escapeHtml(item.caption || '')}${item.download !== false ? ` · <a href="${url(`papers/${paper.slug}/files/${item.src}`)}" download>下载原视频</a>` : ''}</figcaption>
      </figure>`).join('')}</div>`
    : '<div class="empty-state">论文补充视频没有完整公开再分发许可，因此本站不托管或播放。后续获得授权或官方可嵌入地址后，可直接接入 HTML5 播放器。</div>';

  const topics = paper.topics.map((topic) => `<li>${escapeHtml(topic)}</li>`).join('');
  const usePrivateFigures = paper.translation && privateFigureRoot && paper.translation.localFigures !== false;
  if (usePrivateFigures) await cp(privateFigureRoot, path.join(paperOutput, 'files', 'figures'), { recursive: true });
  const analysisBody = stripTitle(paper.analysis);
  const articleHtml = paper.translation ? renderTranslation(analysisBody, { embeddedFigures: usePrivateFigures || paper.translation.embedFigures === true, pdfUrl: paper.translation.pdfUrl, foldedSections: paper.translation.foldedSections }) : marked.parse(analysisBody);
  const paperPath = `papers/${paper.slug}/`;
  const projectLink = paper.projectUrl ? `<p><a href="${escapeHtml(paper.projectUrl)}">${escapeHtml(paper.projectLinkLabel ?? '作者项目页与演示')}</a></p>` : '';
  if (paper.reading !== false) {
    const page = layout({
    title: `${paper.titleZh} · ${config.title}`,
    description: paper.summary,
    canonical: absoluteUrl(`papers/${paper.slug}/`),
    extraHead: paper.translation ? `<link rel="stylesheet" href="${url('assets/katex/katex.min.css')}">` : '',
    body: `
    <main>
      <section class="paper-hero${paper.readingSections ? ' study-hero' : ''}">
        <div class="shell">
          <div class="paper-kicker">${escapeHtml(paper.venue)} · ${escapeHtml(paper.publishedAt)}</div>
          <h1>${escapeHtml(paper.titleZh)}</h1>
          <p class="paper-summary">${escapeHtml(paper.summary)}</p>
          ${paper.authors.length ? `<p class="study-authors">${paper.authors.map(escapeHtml).join('、')}</p>` : ''}
          <div class="meta-row">
            ${paper.doi ? `<span>DOI：<a href="https://doi.org/${escapeHtml(paper.doi)}">${escapeHtml(paper.doi)}</a></span>` : ''}
            <span>${escapeHtml(paper.status)}</span>
          </div>
        </div>
      </section>
      ${chapterNav(paper, 'reading')}
      <section class="section${paper.readingSections ? ' study-section' : ''}">
        <div class="shell paper-layout">
          <article class="prose">${articleHtml}${paper.application ? `<a class="study-next" href="application/">下一页：${escapeHtml(paper.application.title)}</a>` : ''}</article>
          <aside class="side-panel">
            ${contents(paper.readingSections)}
            <h2>主题</h2>
            <ul>${topics}</ul>
            ${paper.downloads.length || !paper.projectUrl ? `<h2 class="side-heading">材料下载</h2>${downloads}` : ''}
            <p class="rights-note">${escapeHtml(paper.rightsNote)}</p>
            <a class="button secondary" href="${escapeHtml(paper.officialUrl)}">阅读原文</a>
            ${projectLink}
          </aside>
        </div>
      </section>
      ${paper.videos.length || !paper.projectUrl ? `<section class="section" id="videos">
        <div class="shell">
          <div class="section-head"><h2>补充视频</h2></div>
          ${videos}
        </div>
      </section>` : ''}
      <section class="section">
        <div class="shell question-box">
          <h2>对这篇论文有问题或意见？</h2>
          <p>写下问题后，会打开一个已经预填论文信息和页面地址的 GitHub Issue。你确认后再提交。</p>
          <form data-issue-form data-owner="${escapeHtml(owner)}" data-repo="${escapeHtml(repo)}" data-paper="${escapeHtml(paper.slug)}" data-title="${escapeHtml(paper.titleZh)}">
            <textarea aria-label="问题或建议" placeholder="例如：图 3 的对照实验支持了什么结论？"></textarea>
            <button class="button" type="submit">在 GitHub Issue 中继续</button>
          </form>
        </div>
      </section>
    </main>`,
  });
  await writeFile(path.join(paperOutput, 'index.html'), page, 'utf8');
  }

  if (paper.reading === false && paper.localTranslation && !paper.localBody) {
    const sectionOutput = path.join(paperOutput, 'translation');
    await mkdir(sectionOutput, { recursive: true });
    const translationTitle = `${paper.titleZh}｜中文译读`;
    await writeFile(path.join(sectionOutput, 'index.html'), layout({
      title: `${translationTitle} · ${config.title}`,
      description: paper.summary,
      canonical: absoluteUrl(`${paperPath}translation/`),
      body: `<main>
        <section class="paper-hero study-hero study-hero-app">
          <div class="shell"><div class="paper-kicker">${escapeHtml(paper.venue)}</div><h1>${escapeHtml(translationTitle)}</h1><p class="paper-summary">${escapeHtml(paper.summary)}</p></div>
        </section>
        <section class="section study-section"><div class="shell">
          <article class="prose">
            <h2>中文全文的阅读方式</h2>
            <p>中文全文与论文原图仅在有相应资料的本地学习版提供；本页不托管译稿或原图。</p>
            <p><a class="button secondary" href="${escapeHtml(paper.officialUrl)}">阅读期刊原文</a>${paper.preprintUrl ? ` <a class="button secondary" href="${escapeHtml(paper.preprintUrl)}">阅读开放预印本</a>` : ''}</p>
          </article>
        </div></section>
      </main>`,
    }), 'utf8');
  }

  if (paper.localBody) {
    const pageInfo = paper.localTranslation;
    const sectionOutput = path.join(paperOutput, 'translation');
    await mkdir(sectionOutput, { recursive: true });
    await cp(path.join(paper.localRoot, 'files'), path.join(sectionOutput, 'files'), { recursive: true });
    const bodyHtml = renderTranslation(stripTitle(paper.localBody), {
      embeddedFigures: true, foldedSections: { references: '原文书目与编号', ...(pageInfo.foldedSections ?? {}) },
    });
    await writeFile(path.join(sectionOutput, 'index.html'), layout({
      title: `${pageInfo.title} · ${config.title}`,
      description: pageInfo.summary,
      canonical: paper.reading === false ? paper.officialUrl : absoluteUrl(paperPath),
      extraHead: `<meta name="robots" content="noindex, noarchive"><link rel="stylesheet" href="${url('assets/katex/katex.min.css')}">`,
      body: `<main>
        <section class="paper-hero study-hero study-hero-app">
          <div class="shell"><div class="paper-kicker">全文译读 · 本地学习版</div><h1>${escapeHtml(pageInfo.title)}</h1><p class="paper-summary">${escapeHtml(pageInfo.summary)}</p></div>
        </section>
        ${chapterNav(paper, 'translation')}
        <section class="section study-section">
          <div class="shell paper-layout">
            <article class="prose local-translation">${bodyHtml}${paper.reading === false ? '' : '<a class="study-next" href="../">返回论文精读</a>'}</article>
            <aside class="side-panel">${contents(pageInfo.sections)}<a class="button secondary" href="${escapeHtml(paper.officialUrl)}">阅读原文</a></aside>
          </div>
        </section>
      </main>`,
    }), 'utf8');
  }

  if (paper.application) {
    const app = paper.application;
    const application = layout({
      title: `${app.title} · ${config.title}`,
      description: app.summary,
      canonical: absoluteUrl(`${paperPath}application/`),
      body: `<main>
        <section class="paper-hero study-hero study-hero-app">
          <div class="shell">
            <div class="paper-kicker">课题应用 · ${escapeHtml(paper.title.split(':')[0])}</div>
            <h1>${escapeHtml(app.title)}</h1>
            <p class="paper-summary">${escapeHtml(app.summary)}</p>
            <div class="meta-row"><span>平面仿真</span><span>任务分配</span><span>可微动力学</span></div>
          </div>
        </section>
        ${chapterNav(paper, 'application')}
        <section class="section study-section">
          <div class="shell paper-layout">
            <article class="prose">${marked.parse(stripTitle(paper.applicationBody))}<a class="study-next" href="../">返回论文精读</a></article>
            <aside class="side-panel">${contents(app.sections)}<p><a href="${escapeHtml(paper.officialUrl)}">SuperMimic 原文</a></p></aside>
          </div>
        </section>
      </main>`,
    });
    await mkdir(path.join(paperOutput, 'application'), { recursive: true });
    await writeFile(path.join(paperOutput, 'application', 'index.html'), application, 'utf8');
  }
}

await writeFile(path.join(distRoot, 'build-meta.json'), JSON.stringify({ owner, repo, base, paperCount: papers.length }, null, 2), 'utf8');
console.log(`Built ${papers.length} paper page(s) at ${distRoot} with base ${base || '/'}`);
