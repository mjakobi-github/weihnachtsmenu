// Wie viele Kerzen am Adventskranz brennen: ab dem ersten Advent eine, jeden Sonntag eine mehr.
// Vor dem Advent und ab Weihnachten brennen alle vier (der Kranz steht dann festlich da).

// vierter Advent: letzter Sonntag vor dem 25. Dezember
function fourthAdvent(year) {
  const d = new Date(year, 11, 24);
  d.setDate(24 - d.getDay());
  return d;
}

export function adventCandles(date = new Date()) {
  const day = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const first = fourthAdvent(day.getFullYear());
  first.setDate(first.getDate() - 21);
  const christmas = new Date(day.getFullYear(), 11, 25);
  if (day < first || day >= christmas) return 4;
  const weeks = Math.floor(Math.round((day - first) / 86400000) / 7);
  return Math.min(4, 1 + weeks);
}
