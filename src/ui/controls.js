const MIX = [
  ['value', 'Fundamentalists', 'Buy cheap, sell dear.'],
  ['trend', 'Momentum', 'Buy what has been rising.'],
  ['herd', 'Herders', 'Do what the neighbours do.'],
  ['noise', 'Noise traders', 'Trade on whims.'],
  ['kelly', 'Kelly', 'Bet more when the odds are better.'],
];
const TRAITS = [
  ['risk', 'Risk appetite', 'How big each bet is.'],
  ['herding', 'Herding', 'How much neighbours sway an opinion.'],
  ['overconfidence', 'Overconfidence', 'Trusting your own guess too much.'],
  ['lossAversion', 'Loss aversion', 'Losses hurt, so buying slows.'],
  ['patience', 'Patience', 'Act less often, look further back.'],
  ['leverage', 'Borrowing limit', 'Holdings up to this many times your money.'],
];

export function buildSliders(mixBox, traitBox, settings, onChange) {
  const inputs = [];
  const add = (box, [key, name, help]) => {
    const borrow = key === 'leverage';
    const label = document.createElement('label');
    label.className = 'slider';
    label.innerHTML = `<span><b>${name}</b><output></output></span><small>${help}</small>`
      + `<input type="range" min="${borrow ? 1 : 0}" max="${borrow ? 3 : 100}" step="1">`;
    const input = label.querySelector('input'), output = label.querySelector('output');
    const show = () => { output.textContent = borrow ? `${input.value}x` : input.value; };
    input.addEventListener('input', show);
    input.addEventListener('change', () => onChange(key, Number(input.value)));
    inputs.push(values => { input.value = values[key]; show(); });
    box.append(label);
  };
  MIX.forEach(row => add(mixBox, row));
  TRAITS.forEach(row => add(traitBox, row));
  const sync = values => inputs.forEach(set => set(values));
  sync(settings);
  return sync;
}
