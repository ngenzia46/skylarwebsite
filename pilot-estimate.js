// Both calculators run entirely on the page. Inputs never enter the contact form.
document.addEventListener('DOMContentLoaded', () => {
  const controls = document.getElementById('estimate-controls');
  const result = document.getElementById('estimate-result');
  const inputs = Array.from(controls.querySelectorAll('input'));
  const migration = controls.dataset.model === 'microsoft365';

  function migrationMetrics(values, fr, money) {
    const licences = values.seats * values.price;
    const monthly = licences + values.support;
    const total = monthly * values.months + values.setup + values.overlap;
    const difference = total - values.retired * values.months;
    return [
      [fr ? 'Licences sur la période' : 'Licences over the term', money.format(licences * values.months)],
      [fr ? 'Licences et support par mois' : 'Monthly licences and support', money.format(monthly)],
      [fr ? 'Budget total hors TVA' : 'Total budget excluding VAT', money.format(total)],
      [fr ? 'Écart après déduction des coûts supprimés' : 'Difference after avoided costs', money.format(difference)],
    ];
  }

  function pilotMetrics(values, fr, money, number) {
    const hours = values.cases * values.minutes / 60;
    const net = hours * values.rate - values.running;
    const annualCosts = values.setup + 12 * values.running;
    const annualValuePerCase = 12 * values.minutes * values.rate / 60;
    // Remove floating-point noise before rounding up to a whole case or month.
    const roundUp = value => Math.ceil(Number(value.toPrecision(14)));
    let threshold = fr ? 'Seuil inaccessible' : 'Cannot break even';
    if (annualCosts === 0) threshold = '0';
    else if (annualValuePerCase > 0) threshold = number.format(roundUp(annualCosts / annualValuePerCase));

    let payback = fr ? 'Coût initial non récupéré' : 'Setup cost is not recovered';
    if (values.setup === 0) {
      payback = fr ? 'Aucun coût initial' : 'No setup cost';
    } else if (net > 0) {
      const months = roundUp(values.setup / net);
      payback = fr ? number.format(months) + ' mois'
        : number.format(months) + (months === 1 ? ' month' : ' months');
    }
    return [
      [fr ? 'Heures libérées par mois' : 'Hours released per month', number.format(hours)],
      [fr ? 'Valeur nette mensuelle' : 'Net monthly capacity value', money.format(net)],
      [fr ? 'Valeur nette sur un an' : 'First-year net value', money.format(net * 12 - values.setup)],
      [fr ? 'Dossiers par mois pour atteindre l’équilibre en un an' : 'Monthly cases to break even in year one', threshold],
      [fr ? 'Récupération du coût initial' : 'Setup payback', payback],
    ];
  }

  function render() {
    const fr = document.documentElement.lang === 'fr';
    const invalid = inputs.filter(input => !input.validity.valid);
    for (const input of inputs) input.setAttribute('aria-invalid', String(!input.validity.valid));
    if (invalid.length) {
      result.textContent = migration
        ? (fr ? 'Vérifiez les sept valeurs pour afficher le résultat.' : 'Check all seven values to see your estimate.')
        : (fr ? 'Vérifiez les cinq valeurs pour afficher le résultat.' : 'Check all five values to see your estimate.');
      return;
    }
    const values = Object.fromEntries(inputs.map(input => [input.name, input.valueAsNumber]));
    const locale = fr ? 'fr-BE' : 'en-BE';
    const money = new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR' });
    const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
    const metrics = migration ? migrationMetrics(values, fr, money) : pilotMetrics(values, fr, money, number);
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
