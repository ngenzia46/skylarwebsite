// Track review progress in the current document only. No form, storage or analytics.
(() => {
  const review = document.getElementById('review');
  const tools = review.querySelector('.review-tools');
  const count = document.getElementById('review-count');
  const progress = tools.querySelector('progress');
  const filter = tools.querySelector('.remaining-only');
  const checks = Array.from(review.querySelectorAll('input[type="checkbox"]'));
  const sections = review.querySelectorAll('.review-group');
  let remainingOnly = false;

  function render() {
    const done = checks.filter(check => check.checked).length;
    const fr = document.documentElement.lang === 'fr';
    count.textContent = fr
      ? done + ' sur ' + checks.length + ' examinés · ' + (checks.length - done) + ' à revoir'
      : done + ' of ' + checks.length + ' reviewed · ' + (checks.length - done) + ' remaining';
    progress.max = checks.length;
    progress.value = done;
    filter.setAttribute('aria-pressed', String(remainingOnly));
    for (const check of checks) check.closest('li').hidden = remainingOnly && check.checked;
    for (const section of sections) section.hidden = !section.querySelector('li:not([hidden])');
  }

  filter.addEventListener('click', () => {
    remainingOnly = !remainingOnly;
    render();
  });
  review.addEventListener('change', event => {
    const index = checks.indexOf(event.target);
    if (index < 0) return;
    render();
    if (remainingOnly) {
      const next = checks.slice(index + 1).find(check => !check.checked);
      (next || filter).focus();
    }
  });
  new MutationObserver(render).observe(document.documentElement, {
    attributes: true, attributeFilter: ['lang'],
  });
  render();
  tools.hidden = false;
})();
