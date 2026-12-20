'use strict';
const all = selector => Array.from(document.querySelectorAll(selector));
const one = selector => document.querySelector(selector);
const fold = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[’‘]/g,"'").replace(/[-/–—\s]+/g,' ').trim();

const form = one('#search');
if (form) {
  const query = form.elements.q;
  const wide = matchMedia('(min-width: 761px)');
  function hint() {query.placeholder = wide.matches ? query.dataset.longPlaceholder : 'Name, title or ID';}
  wide.addEventListener('change',hint);
  hint();
  const type = form.elements.type;
  const stage = form.elements.stage;
  const rows = all('.result').map(el => ({
    el, id: el.querySelector('code').textContent,
    words: fold(el.innerText + ' ' + el.dataset.terms + ' PIRR ' + el.dataset.kind)
  }));
  function show() {
    const raw = query.value.trim().replace(/^https:\/\/(?:registry|pirr)\.museumofone\.art\/(?:id|reference)\//i,'').replace(/\/$/,'');
    const exact = /^(?:pir-prj-[a-z\d]{8}|moo-program-[a-f\d]{24})$/i.test(raw);
    const terms = fold(raw).split(' ').filter(Boolean);
    let count = 0;
    for (const {el,id,words} of rows) {
      const match = (!type.value || el.dataset.kind === type.value) &&
        (!stage.value || el.dataset.stage === stage.value) &&
        (exact ? id === raw : terms.every(word => words.includes(word)));
      el.hidden = !match;
      if (match) count++;
    }
    one('#count').textContent = count + (count === 1 ? ' record' : ' records');
    one('.empty').hidden = count !== 0;
    one('button[type=reset]').hidden = !query.value && !type.value && !stage.value;
  }
  function restore() {
    const params = new URLSearchParams(location.search);
    query.value = (params.get('q') || '').slice(0,240);
    for (const input of [type,stage]) {
      input.value = params.get(input.name) || '';
      if (input.selectedIndex < 0) input.value = '';
    }
    show();
  }
  restore();
  window.addEventListener('popstate', restore);
  function change() {
    const params = new URLSearchParams();
    for (const input of [query,type,stage]) if (input.value) params.set(input.name,input.value);
    history.replaceState(null, '', location.pathname + (params.size ? '?' + params.toString() : ''));
    show();
  }
  form.addEventListener('input',change);
  form.addEventListener('change',change);
  form.addEventListener('submit',event => {
    event.preventDefault();
    change();
    one('.result-head').scrollIntoView({block:'start'});
  });
  function clear(event) {
    event.preventDefault();
    query.value = type.value = stage.value = '';
    change();
    query.focus();
  }
  form.addEventListener('reset',clear);
  one('#clear').addEventListener('click',clear);
}
const back = one('[data-back]');
if (back && document.referrer) {
  const prev = new URL(document.referrer);
  if (prev.origin === location.origin && prev.pathname === '/' && prev.search) {
    back.href = prev.href;
    back.textContent = '← Search results';
  }
}
let toastTimer;
all('[data-copy]').forEach(button => button.addEventListener('click', async () => {
  const toast = one('.toast');
  try {
    await navigator.clipboard.writeText(button.dataset.copy);
    toast.textContent = 'Copied to clipboard';
  } catch {
    toast.textContent = 'Copy manually — ' + button.dataset.copy;
  }
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {toast.textContent = '';},5000);
}));
const statusLine = one('#map-status');
if (statusLine) {
  const original = statusLine.textContent;
  const buttons = all('[data-pick]');
  const edges = all('[data-from]');
  const names = new Map(buttons.map(b=>[b.dataset.pick,b.nextElementSibling.textContent.replace('↗','').trim()]));
  buttons.forEach(button => button.addEventListener('click', () => {
    const chosen = button.getAttribute('aria-pressed') === 'true' ? null : button.dataset.pick;
    const linked = new Set([chosen]);
    const outgoing = [], incoming = [];
    buttons.forEach(b => b.setAttribute('aria-pressed',String(b.dataset.pick === chosen)));
    for (const edge of edges) {
      const {from,to} = edge.dataset;
      if (from === chosen) { linked.add(to); outgoing.push(names.get(to)); }
      if (to === chosen) { linked.add(from); incoming.push(names.get(from)); }
      edge.classList.toggle('faint',Boolean(chosen && from !== chosen && to !== chosen));
    }
    all('[data-node]').forEach(a=>{
      a.classList.toggle('selected',a.dataset.node === chosen);
      a.classList.toggle('faint',Boolean(chosen && !linked.has(a.dataset.node)));
    });
    all('[data-key]').forEach(li=>li.classList.toggle('connected',Boolean(chosen && linked.has(li.dataset.key))));
    statusLine.textContent = chosen ? [names.get(chosen)+'.',outgoing.length ? 'Links to '+outgoing.join(' · ')+'.' : '',incoming.length ? 'Linked from '+incoming.join(' · ')+'.' : '', linked.size === 1 ? 'No direct connections in this edition.' : ''].filter(Boolean).join(' ') : original;
  }));
}
