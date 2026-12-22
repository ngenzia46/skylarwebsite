// Both calculators run entirely on the page. Inputs never enter the contact form.
document.addEventListener('DOMContentLoaded', () => {
  const controls = document.getElementById('estimate-controls');
  const result = document.getElementById('estimate-result');
  const inputs = Array.from(controls.querySelectorAll('input'));
  const migration = controls.dataset.model === 'microsoft365';
  const copy = document.createElement('button');
  copy.type = 'button';
  copy.className = 'estimate-copy';
  const status = document.createElement('span');
  status.setAttribute('role', 'status');
  const manual = document.createElement('textarea');
  manual.readOnly = true;
  manual.rows = 7;
  manual.className = 'estimate-summary';
  result.after(copy, status, manual);
  let summary = '';

  copy.addEventListener('click', async () => {
    const text = summary;
    if (!text) return;
    const fr = document.documentElement.lang === 'fr';
    try {
      await navigator.clipboard.writeText(text);
      if (text === summary) status.textContent = fr ? 'Estimation copiée.' : 'Estimate copied.';
    } catch {
      if (text !== summary) return;
      status.textContent = fr ? 'Sélectionnez et copiez le texte.' : 'Select and copy the text.';
      manual.hidden = false;
      manual.value = text;
      manual.focus();
      manual.select();
    }
  });

  const hundredths = value => Math.round(value * 100);

  function migrationMetrics(values, fr, money) {
    const licences = values.seats * hundredths(values.price);
    const monthly = licences + hundredths(values.support);
    const total = monthly * values.months + hundredths(values.setup) + hundredths(values.overlap);
    const difference = total - hundredths(values.retired) * values.months;
    return [
      [fr ? 'Licences sur la période' : 'Licences over the term', money.format(licences * values.months / 100)],
      [fr ? 'Licences et support par mois' : 'Monthly licences and support', money.format(monthly / 100)],
      [fr ? 'Budget total hors TVA' : 'Total budget excluding VAT', money.format(total / 100)],
      [fr ? 'Écart après déduction des coûts supprimés' : 'Difference after avoided costs', money.format(difference / 100)],
    ];
  }

  function pilotMetrics(values, fr, money, number) {
    const hours = values.cases * values.minutes / 60;
    // Compare income and costs in the same integer units before dividing.
    // Hundredths of a minute times cents per hour gives 600,000 units per euro.
    const perCase = hundredths(values.minutes) * hundredths(values.rate);
    const running = hundredths(values.running) * 6000;
    const setup = hundredths(values.setup) * 6000;
    // At the maximum accepted volume the product exceeds Number.MAX_SAFE_INTEGER.
    const net = BigInt(values.cases) * BigInt(perCase) - BigInt(running);
    function formatValue(units) {
      // Round once, at display time. Half a cent is 3,000 units.
      const cents = ((units < 0n ? -units : units) + 3000n) / 6000n;
      const sign = units < 0n && cents !== 0n ? '-' : '';
      return money.format(sign + cents / 100n + '.' + String(cents % 100n).padStart(2, '0'));
    }
    const annualCosts = setup + 12 * running;
    const annualValuePerCase = 12 * perCase;
    let threshold = fr ? 'Seuil inaccessible' : 'Cannot break even';
    if (annualCosts === 0) threshold = '0';
    else if (annualValuePerCase > 0) threshold = number.format(Math.ceil(annualCosts / annualValuePerCase));

    let payback = fr ? 'Coût initial non récupéré' : 'Setup cost is not recovered';
    if (values.setup === 0) {
      payback = fr ? 'Aucun coût initial' : 'No setup cost';
    } else if (net > 0n) {
      const months = Number((BigInt(setup) + net - 1n) / net);
      payback = fr ? number.format(months) + ' mois'
        : number.format(months) + (months === 1 ? ' month' : ' months');
    }
    return [
      [fr ? 'Heures libérées par mois' : 'Hours released per month', number.format(hours)],
      [fr ? 'Valeur nette mensuelle' : 'Net monthly capacity value', formatValue(net)],
      [fr ? 'Valeur nette sur un an' : 'First-year net value', formatValue(net * 12n - BigInt(setup))],
      [fr ? 'Dossiers par mois pour atteindre l’équilibre en un an' : 'Monthly cases to break even in year one', threshold],
      [fr ? 'Récupération du coût initial' : 'Setup payback', payback],
    ];
  }

  function render() {
    const fr = document.documentElement.lang === 'fr';
    const invalid = inputs.filter(input => !input.validity.valid);
    summary = '';
    manual.hidden = true;
    manual.value = '';
    manual.setAttribute('aria-label', fr ? 'Résumé de l’estimation' : 'Estimate summary');
    status.textContent = '';
    copy.textContent = fr ? 'Copier l’estimation' : 'Copy estimate';
    copy.hidden = invalid.length > 0;
    const locale = fr ? 'fr-BE' : 'en-BE';
    const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
    for (const input of inputs) {
      const bad = !input.validity.valid;
      input.setAttribute('aria-invalid', String(bad));
      const hint = input.parentElement.querySelector('.estimate-error');
      hint.hidden = !bad;
      if (!bad) continue;
      const whole = input.step === '1';
      const min = number.format(Number(input.min));
      const max = number.format(Number(input.max));
      hint.textContent = fr
        ? `Saisissez un nombre${whole ? ' entier' : ''} entre ${min} et ${max}${whole ? '' : ' (deux décimales maximum)'}.`
        : `Enter a ${whole ? 'whole ' : ''}number from ${min} to ${max}${whole ? '' : ' (up to two decimal places)'}.`;
    }
    if (invalid.length) {
      result.textContent = migration
        ? (fr ? 'Vérifiez les sept valeurs pour afficher le résultat.' : 'Check all seven values to see your estimate.')
        : (fr ? 'Vérifiez les cinq valeurs pour afficher le résultat.' : 'Check all five values to see your estimate.');
      return;
    }
    const values = Object.fromEntries(inputs.map(input => [input.name, input.valueAsNumber]));
    const money = new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR' });
    const metrics = migration ? migrationMetrics(values, fr, money) : pilotMetrics(values, fr, money, number);
    const label = fr ? '[data-lang-fr]' : '[data-lang-en]';
    const title = document.querySelector('#estimate-title ' + label).textContent;
    const assumptions = inputs.map(input => [
      input.labels[0].querySelector(label).textContent, number.format(input.valueAsNumber),
    ]);
    summary = [title, '', ...assumptions.map(row => row.join(' — ')), '',
      ...metrics.map(row => row.join(' — '))].join('\n');
    const list = document.createElement('dl');
    for (const [label, value] of metrics) {
      const item = document.createElement('div');
      const term = document.createElement('dt');
      const amount = document.createElement('dd');
      term.textContent = label;
      amount.textContent = value;
      item.append(term, amount);
      list.append(item);
    }
    result.replaceChildren(list);
  }

  for (const input of inputs) {
    const hint = document.createElement('small');
    hint.id = input.name + '-error';
    hint.className = 'estimate-error';
    input.setAttribute('aria-describedby', hint.id);
    input.after(hint);
  }
  render();
  controls.hidden = false;
  controls.querySelector('.estimate-reset').addEventListener('click', () => {
    inputs.forEach(input => { input.value = input.defaultValue; });
    render();
  });
  controls.addEventListener('input', render);
  new MutationObserver(render).observe(document.documentElement, {
    attributes: true, attributeFilter: ['lang'],
  });
});
