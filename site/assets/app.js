function openLinkedSection() {
  const id = location.hash.slice(1);
  const target = id && document.getElementById(id);
  if (!target) return;
  for (let el = target; el; el = el.parentElement) {
    if (el.matches('details.review-details')) el.open = true;
  }
  if (target.closest('details.review-details')) target.scrollIntoView();
}
window.addEventListener('hashchange', openLinkedSection);
openLinkedSection();

// Fit the visible KaTeX output without clipping an equation or its number.
const formulas = [...document.querySelectorAll('.study-section .prose .katex-display')];
function fitFormulas() {
  for (const box of formulas) {
    if (!box.clientWidth) continue;
    const math = box.querySelector(':scope > .katex');
    if (!math) continue;
    const style = getComputedStyle(box);
    const room = box.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    const zoom = Number(math.style.zoom) || 1;
    const width = math.getBoundingClientRect().width / zoom;
    if (width) math.style.zoom = String(Math.min(1, (room - 2) / width));
  }
}
if (formulas.length) {
  let frame;
  const schedule = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(fitFormulas); };
  const observer = new ResizeObserver(schedule);
  document.querySelectorAll('.study-section .prose').forEach(el => observer.observe(el));
  document.addEventListener('toggle', schedule, true);
  window.addEventListener('hashchange', schedule);
  document.fonts?.ready.then(schedule);
  schedule();
}

for (const form of document.querySelectorAll('[data-issue-form]')) {
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const textarea = form.querySelector('textarea');
    const question = textarea?.value.trim();
    if (!question) {
      textarea?.focus();
      return;
    }

    const owner = form.dataset.owner;
    const repo = form.dataset.repo;
    const slug = form.dataset.paper;
    const paperTitle = form.dataset.title;
    const title = `[Paper: ${slug}] ${question.slice(0, 60)}`;
    const body = [
      `## 论文`,
      `${paperTitle}`,
      ``,
      `- slug: \`${slug}\``,
      `- 页面: ${window.location.href}`,
      ``,
      `## 问题或建议`,
      question,
    ].join('\n');

    const url = new URL(`https://github.com/${owner}/${repo}/issues/new`);
    url.searchParams.set('title', title);
    url.searchParams.set('body', body);
    url.searchParams.set('labels', 'paper-feedback');
    window.open(url, '_blank', 'noopener,noreferrer');
  });
}
