// Vier Kerzen im Ladebildschirm, die ein Streichholz nacheinander anzündet. Die ersten drei und den
// Weg zur vierten übernimmt CSS (match-in), damit es gleichmäßig weiterzieht, während die Szene
// geladen wird; über der vierten wartet es, bis alles bereit ist.

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const LIFT = 14;
// Im Hintergrund-Tab laufen Animationen nicht weiter; die Zeitgrenze hält den Ablauf trotzdem in Gang.
const done = (anim, ms) => Promise.race([anim.finished.catch(() => {}), wait(ms + 80)]);

export function lightCandles(root) {
  const advent = root.querySelector('.advent');
  const match = root.querySelector('.match');
  const candle = [...root.querySelectorAll('.candle')].at(-1);

  // Die CSS-Animation zu Ende laufen lassen; die Zeitgrenze richtet sich nach ihrer Restdauer.
  const ready = Promise.all(match.getAnimations().map((a) => {
    const t = a.effect?.getComputedTiming();
    const rest = t ? Math.max(0, t.endTime - (t.localTime ?? 0)) : 5000;
    return done(a, rest);
  }));

  return {
    /** Zündet die letzte Kerze an, löscht das Streichholz und wartet kurz. */
    async finish() {
      await ready;
      // Berührpunkt: Kopf des Streichholzes seitlich am Docht (der Docht ragt 8px über die Kerze)
      const a = advent.getBoundingClientRect(), r = candle.getBoundingClientRect();
      const x = r.left - a.left + r.width / 2 + 5, y = r.top - a.top - 6;
      const step = (y0, y1, ms) => done(match.animate(
        [{ transform: `translate(${x}px, ${y0}px)`, opacity: 1 }, { transform: `translate(${x}px, ${y1}px)`, opacity: 1 }],
        { duration: ms, easing: 'ease-in-out', fill: 'forwards' }), ms);

      match.classList.add('go');
      await step(y - LIFT, y, 200);
      candle.classList.add('lit');
      await wait(380);
      await step(y, y - LIFT, 220);
      match.classList.add('out');
      await wait(500);
      const t = `translate(${x}px, ${y - LIFT}px)`;
      await done(match.animate([{ transform: t, opacity: 1 }, { transform: t, opacity: 0 }], { duration: 400, fill: 'forwards' }), 400);
      await wait(300);
    },
  };
}
