const oreVerdicts = new Set(['ore', 'ore-or-debris']);

export function oreCallout(scan, targets) {
  if (!oreVerdicts.has(scan?.verdict)) return null;
  const selected = new Set(targets);
  const match = scan.matches.find(({ name }) => selected.has(name)) ?? scan.matches[0];
  if (!match) return null;
  const name = match.name.toLowerCase().replace(/[^a-z0-9]/g, '');
  const clip = 'n_' + name;
  return scan.verdict === 'ore-or-debris' ? ['c_mightbe', clip] : [clip];
}
