'use strict';
const all = selector => Array.from(document.querySelectorAll(selector));
const one = selector => document.querySelector(selector);
const fold = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[’‘]/g,"'").replace(/[-/–—\s]+/g,' ').trim();
const form = one('#search');
if (form) {
  const {q:query, type, stage, sort} = form.elements;
  const suggestions = one('#suggestions');
  const erase = one('.erase');
  const list = one('#list');
  const mobile = matchMedia('(max-width:760px)');
  const placeholder = query.placeholder;
  const hint = () => { query.placeholder = mobile.matches ? 'Title, name or ID' : placeholder; };
  mobile.addEventListener('change', hint);
  hint();
  const rows = all('.result').map(el => {
    const link = el.querySelector('h3 a');
    return {el, link, id:el.querySelector('code').textContent,
      words:fold(link.textContent+' '+el.querySelector('.credit').textContent+' '+el.dataset.terms+' '+
        el.querySelector('.stage').textContent+' '+el.querySelector('code').textContent)};
  });
  let chosen = -1;
  let matches = [];
  function close() {
    suggestions.hidden = true;
    query.setAttribute('aria-expanded','false');
    query.removeAttribute('aria-activedescendant');
    chosen = -1;
  }
  function suggest() {
    close();
    if (!query.value.trim() || !matches.length) return;
    suggestions.replaceChildren();
    matches.slice(0,5).forEach(({link}, i) => {
      const option = document.createElement('li');
      option.textContent = link.textContent;
      option.id = 'suggestion-'+i;
      option.setAttribute('role','option');
      option.setAttribute('aria-selected','false');
      option.append(one('.query button[type=submit] svg').cloneNode(true));
      option.addEventListener('mousedown', e => e.preventDefault());
      option.addEventListener('click', () => link.click());
      suggestions.append(option);
    });
    suggestions.hidden = false;
    query.setAttribute('aria-expanded','true');
  }
  function show() {
    const raw = query.value.trim().replace(/^https:\/\/(?:registry|pirr)\.museumofone\.art\/(?:id|reference)\//i,'').replace(/\/$/,'');
    const exact = /^(?:pir-prj-[a-z\d]{8}|moo-program-[a-f\d]{24})$/i.test(raw);
    const terms = fold(raw).split(' ').filter(Boolean);
    const ordered = [...rows];
    if (sort.value) ordered.sort((a,b) => a.link.textContent.localeCompare(b.link.textContent,'en') * (sort.value === 'za' ? -1 : 1));
    matches = ordered.filter(({el,id,words}) => {
      el.hidden = Boolean((type.value && el.dataset.kind !== type.value) ||
        (stage.value && el.dataset.stage !== stage.value) ||
        (exact ? id !== raw : !terms.every(word => words.includes(word))));
      return !el.hidden;
    });
    if (ordered.some(({el},i) => el !== list.children[i])) list.replaceChildren(...ordered.map(row => row.el));
    const count = matches.length;
    one('#count').textContent = count + (count === 1 ? ' record' : ' records');
    one('.empty').hidden = count !== 0;
    erase.hidden = !query.value;
    one('kbd').hidden = Boolean(query.value);
    one('button[type=reset]').hidden = !query.value && !type.value && !stage.value && !sort.value;
  }
  function restore() {
    const params = new URLSearchParams(location.search);
    query.value = (params.get('q') || '').slice(0,240);
    const selected = [...type].find(radio => radio.value === params.get('type'));
    (selected || type[0]).checked = true;
    for (const input of [stage,sort]) {
      input.value = params.get(input.name) || '';
      if (input.selectedIndex < 0) input.value = '';
    }
    close();
    show();
  }
  function change() {
    const params = new URLSearchParams();
    for (const input of [query, stage, sort]) if (input.value) params.set(input.name,input.value);
    if (type.value) params.set('type',type.value);
    history.replaceState(null, '', location.pathname + (params.size ? '?' + params.toString() : ''));
    close();
    show();
  }
  restore();
  window.addEventListener('popstate', restore);
  query.addEventListener('input', () => { change();suggest(); });
  query.addEventListener('focus',suggest);
  query.addEventListener('blur',close);
  query.addEventListener('keydown', e => {
    if (e.isComposing) return;
    if (e.key === 'Escape' && !suggestions.hidden) {e.preventDefault();close();return;}
    if (e.key === 'Enter' && chosen >= 0) {
      e.preventDefault();matches[chosen].link.click();return;
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    if (suggestions.hidden) suggest();
    if (suggestions.hidden) return;
    e.preventDefault();
    const n = suggestions.childElementCount;
    chosen = e.key === 'ArrowDown' ? (chosen + 1) % n : (chosen <= 0 ? n - 1 : chosen - 1);
    Array.from(suggestions.children).forEach((opt,i) => opt.setAttribute('aria-selected',String(i===chosen)));
    const target = suggestions.children[chosen];
    query.setAttribute('aria-activedescendant',target.id);
    target.scrollIntoView({block:'nearest'});
  });
  document.addEventListener('keydown',e => {
    if (e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey && !e.target.matches('input,textarea,select,[contenteditable]')) {
      e.preventDefault();query.focus();query.select();
    }
  });
  form.addEventListener('change',e => { if (e.target !== query) change(); });
  form.addEventListener('submit',e => {
    e.preventDefault();change();query.blur();
    one('#records').scrollIntoView({block:'start'});
  });
  function clear(e) {
    e.preventDefault();
    type[0].checked = true;
    query.value = stage.value = sort.value = '';
    change();query.focus();
  }
  form.addEventListener('reset',clear);
  one('#clear').addEventListener('click',clear);
  erase.addEventListener('click',() => { query.value='';change();query.focus(); });
  all('.expand').forEach(button => button.addEventListener('click',() => {
    const box = document.getElementById(button.getAttribute('aria-controls'));
    box.hidden = !box.hidden;
    button.setAttribute('aria-expanded', String(!box.hidden));
    button.title = box.hidden ? 'Preview record' : 'Close preview';
  }));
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
