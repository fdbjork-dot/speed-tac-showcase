// Holdtrace: "New on the range". Add the newest entry at the top; the card shows the first three.
// go = the menu tab it opens (data-to) and, if given, the button to point at. id must never be reused:
// closing the card remembers the newest id, so it comes back only when there is something newer.
export const NEWS = [
  { id: 'plants-1224', title: 'The desert grew in', text: 'Saguaros, creosote and yellow brittlebush along the range day trail, and a tumbleweed that goes where the wind goes.', go: { tab: 'pracCard', btn: 'goDay' } },
  { id: 'cutaway-1224', title: 'Look inside the trigger', text: 'In the first two lessons you see the hammer, the edge and the catch move with your thumb. That is the wall, the break and the reset you feel.', go: { tab: 'drillCard', btn: 'dReset' } },
  { id: 'rideout-1224', title: 'The ride home', text: 'Range day has an end now: sweep up your brass, get on the bus, and hear your hits, what cost you and what to do next time.', go: { tab: 'pracCard', btn: 'goDay' } },
  { id: 'weather-1224', title: 'Turn the weather', text: 'A heavy dial for clear, night, dust and rain, and a lever for difficulty with a heart beating at the rate you will shoot at.', go: { tab: 'pracCard', btn: 'goPrac' } },
  { id: 'walkdown-1224', title: 'Go look at your own holes', text: 'After a zero group the line goes cold. Walk the 25 meters, lean in, then go back and turn the dials. Practice only.', go: { tab: 'pracCard', btn: 'goPrac' } },
  { id: 'brief-1224', title: 'Range day has people now', text: 'A safety brief at the rules board, a hand at the ammo point and shooters already firing on the line. Practice only, skip any time.', go: { tab: 'pracCard', btn: 'goDay' } },
  { id: 'zerolane-1224', title: 'The zero is a real place now', text: 'Lie down behind the rifle, look down 25 meters of dirt, settle in. Hold your breath and your eye locks on. Practice only.', go: { tab: 'pracCard', btn: 'goPrac' } },
  { id: 'brass-1224', title: 'Your brass piles up', text: 'One spent case for every target you hit, poured out on your results. Tap the pile.', go: null },
  { id: 'opticdial-1224', title: 'Turn the wheel, pick your sight', text: 'Red dot, 4x or irons on one heavy wheel, with a look through each before you choose.', go: { tab: 'pracCard', btn: 'goPrac' } },
  { id: 'rangeday-1224', title: 'Range day', text: 'Step off the bus, thumb ten rounds in and walk through the grass to Lane 7. Practice only, skip any time.', go: { tab: 'pracCard', btn: 'goDay' } },
  { id: 'turret-1224', title: 'Turn your own sights', text: 'Real dials at the zero. Every click is one click on paper, and you see the group walk to the mark.', go: { tab: 'pracCard', btn: 'goPrac' } },
  { id: 'ground-1223', title: 'New dirt every day', text: 'Dry, damp after rain, pale or red. The same for everyone that day.', go: null },
  { id: 'fpv-1223', title: 'Look down and reload', text: 'Gloves, a real magazine change and a wall to lean on. Practice only, right or left handed.', go: { tab: 'pracCard', btn: 'goPrac' } },
  { id: 'reset-1222', title: 'Lesson: Ride the reset', text: 'One minute that makes your second shot faster and cleaner.', go: { tab: 'drillCard', btn: 'dReset' } },
  { id: 'share-1218', title: 'Share your run as squares', text: 'Send the grid without giving the targets away.', go: null },
];
export function createNews({ $, store, esc = (t) => t }) {
  const card = $('newsCard');
  $('newsList').innerHTML = NEWS.slice(0, 3).map((n, i) => `<li><button data-i="${i}" ${n.go ? '' : 'disabled'}><b>${esc(n.title)}</b><span>${esc(n.text)}</span>${n.go ? '<em>Try it</em>' : ''}</button></li>`).join('');
  $('newsClose').onclick = () => { store.set('ht_news', NEWS[0].id); sync(); };
  $('newsList').onclick = (e) => { const b = e.target.closest('[data-i]'), n = b && NEWS[b.dataset.i]; if (!n || !n.go) return;
    document.querySelector(`#menu .jump [data-to="${n.go.tab}"]`).click(); const t = $(n.go.btn); if (t) { t.scrollIntoView({ block: 'center' }); t.focus({ preventScroll: true }); } };
  // Daily tab only, and never on top of the First shots card: a new shooter gets one thing to do.
  function sync() { card.hidden = store.get('ht_news', '') === NEWS[0].id || $('mToday').hidden || !$('firstCard').hidden; }
  return { sync };
}
