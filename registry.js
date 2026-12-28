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
        (exact ? id.toLowerCase() !== raw.toLowerCase() : !terms.every(word => words.includes(word))));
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
  function restore(initial = false) {
    // A reader may have started typing before this deferred script arrived.
    const edited = initial === true ? Array.from(form.querySelectorAll('[data-edited]')) : [];
    const edits = edited.map(input => [input, input.type === 'radio' ? input.checked : input.value]);
    const params = new URLSearchParams(location.search);
    query.value = (params.get('q') || '').slice(0,240);
    const selected = [...type].find(radio => radio.value === params.get('type'));
    (selected || type[0]).checked = true;
    for (const input of [stage,sort]) {
      input.value = params.get(input.name) || '';
      if (input.selectedIndex < 0) input.value = '';
    }
    if (edits.length) {
      for (const [input, value] of edits) {
        if (input.type === 'radio') input.checked = value;
        else input.value = value;
        delete input.dataset.edited;
      }
      change();
    } else {
      close();
      show();
    }
  }
  function change() {
    const params = new URLSearchParams(location.search);
    for (const key of ['q','stage','sort','type']) params.delete(key);
    for (const input of [query, stage, sort]) if (input.value) params.set(input.name,input.value);
    if (type.value) params.set('type',type.value);
    history.replaceState(history.state, '', location.pathname + (params.toString() ? '?' + params.toString() : '') + location.hash);
    close();
    show();
  }
  restore(true);
  delete form.dataset.pending;
  form.dataset.ready = '';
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
    e.preventDefault();change();one('#count').focus({preventScroll:true});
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
    const title = button.closest('.result').querySelector('h3').textContent;
    button.setAttribute('aria-label', (box.hidden ? 'Preview ' : 'Close preview of ') + title);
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

const citation = one('.citation-box');
if (citation) {
  const download = one('[data-export]');
  const types = {text:'txt', bib:'bib', ris:'ris'};
  let format = 'text';
  all('[data-format]').forEach(button => button.addEventListener('click', () => {
    format = button.dataset.format;
    all('[data-format]').forEach(b => b.setAttribute('aria-pressed',String(b === button)));
    all('[data-citation]').forEach(box => {box.hidden = box.dataset.citation !== format;});
    citation.querySelector('[data-copy]').dataset.copy = citation.querySelector('[data-citation]:not([hidden])').textContent;
    download.querySelector('span').textContent = types[format].toUpperCase();
  }));
  download.addEventListener('click', () => {
    const value = citation.querySelector('[data-citation]:not([hidden])').textContent;
    const url = URL.createObjectURL(new Blob([value+'\n'],{type:'text/plain;charset=utf-8'}));
    const link = document.createElement('a');
    link.download = download.dataset.export+'.'+types[format];
    link.href = url;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url),30000);
  });
}
all('.file-tools [aria-controls]').forEach(button => button.addEventListener('click', () => {
  const sample = document.getElementById(button.getAttribute('aria-controls'));
  sample.hidden = !sample.hidden;
  button.setAttribute('aria-expanded',String(!sample.hidden));
  button.lastChild.textContent = sample.hidden ? 'Preview' : 'Hide preview';
}));
const sections = all('.subnav:not(.request-nav) a');
if (sections.length) {
  const update = () => {
    const target = document.getElementById(location.hash.slice(1));
    if (target && target.matches('details')) target.open = true;
    const current = sections.find(link => document.getElementById(link.hash.slice(1)).contains(target)) || sections[0];
    for (const link of sections) {
      if (link === current) link.setAttribute('aria-current','location');
      else link.removeAttribute('aria-current');
    }
  };
  update();
  window.addEventListener('hashchange',update);
}
const picker = one('.picker');
if (picker) {
  const filter = one('#filter');
  const choices = all('[data-pick]');
  const entries = new Map(choices.map(button => [button.dataset.pick,button]));
  const initial = one('[data-pick][aria-pressed=true]').dataset.pick;
  const panels = all('[data-view-panel]');
  const plot = one('#plot');
  const scene = one('#scene');
  const network = one('.network');
  const locate = one('#locate');
  const edges = all('[data-from]');
  const nodes = new Map(all('[data-node]').map(el => [el.dataset.node,el]));
  const nameOf = key => entries.get(key).firstElementChild.textContent;
  let selected = initial;
  let highlighted = '';
  let mode = 'map';
  let direction = 'all';
  const paths = new Map([...nodes.keys()].map(id => [id,{in:[],out:[]}]));
  edges.forEach(({dataset:{from,to}}) => {
    paths.get(from).out.push(to);
    paths.get(to).in.push(from);
  });
  const degree = k => paths.get(k).in.length + paths.get(k).out.length;
  function jumpButton(k,rank) {
    const button = document.createElement('button');
    button.className = 'inspect-row';
    button.textContent = nameOf(k);
    if (rank) {
      const badge = document.createElement('span');
      badge.className = 'badge';
      badge.textContent = degree(k);
      button.append(badge);
    } else {
      button.append(one('#open-node svg').cloneNode(true));
    }
    button.addEventListener('click', () => {
      pickNode(k);
      one('#show-all').focus({preventScroll:true});
    });
    return button;
  }
  const ranked = [...nodes.keys()].filter(k => degree(k)).sort((a,b) => degree(b)-degree(a));
  ranked.slice(0,4).forEach(k => one('#ranking').append(jumpButton(k,true)));
  one('#overview h3').hidden = !ranked.length;

  // Breadth-first search follows only links actually published in this direction.
  const destination = one('#destination');
  let target = '';
  function shortestPath(start,end) {
    const queue = [start], parent = new Map([[start,null]]);
    for (const k of queue) {
      if (k === end) {
        const route = [];
        for (let at = k; at; at = parent.get(at)) route.push(at);
        return route.reverse();
      }
      for (const next of paths.get(k).out) {
        if (parent.has(next)) continue;
        parent.set(next,k);
        queue.push(next);
      }
    }
    return [];
  }
  function showRoute(route) {
    const steps = route.length - 1;
    const message = steps > 0 ? 'Shortest path · '+steps+(steps===1?' link':' links') :
      'No published path in this direction.';
    one('#route-title').textContent = message;
    one('#map-status').textContent = nameOf(highlighted)+' to '+nameOf(target)+'. '+message;
    const list = one('#route ol');
    list.replaceChildren();
    for (const id of route) {
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.href = document.getElementById('group-'+id).querySelector('.more').href;
      a.textContent = nameOf(id);
      li.append(a);
      list.append(li);
    }
  }
  function highlight() {
    const route = target ? shortestPath(highlighted,target) : [];
    one('#path-select').hidden = !highlighted;
    for (const option of destination.options) option.disabled = !!highlighted && option.value===highlighted;
    destination.value = target;
    one('#route').hidden = !target;
    one('#inspect .choices').hidden = one('#neighbours').hidden = !!target;
    const linked = new Set([highlighted]);
    if (target) linked.add(target);
    let total = 0;
    edges.forEach(edge => {
      const {from,to} = edge.dataset;
      const index = route.indexOf(from);
      let kind = from === highlighted ? 'out' : to === highlighted ? 'in' : '';
      if (target) kind = index >= 0 && route[index+1] === to ? 'out' : '';
      const show = kind && (direction === 'all' || kind === direction);
      if (show) {linked.add(from);linked.add(to);total++;}
      edge.setAttribute('class', !highlighted ? '' : show ? kind : 'faint');
    });
    for (const [k,node] of nodes) {
      node.classList.toggle('selected',k === highlighted);
      node.classList.toggle('endpoint',k === target);
      node.classList.toggle('faint',Boolean(highlighted && !linked.has(k)));
      node.setAttribute('aria-pressed',String(k === highlighted));
    }
    locate.value = highlighted;
    one('#overview').hidden = !!highlighted;
    one('#inspect').hidden = !highlighted;
    one('#map-status').textContent = highlighted ?
      nameOf(highlighted)+'. '+total+(total === 1 ? ' link' : ' links')+' highlighted.' : 'Showing all connections.';
    if (!highlighted) return;
    one('#node-title').textContent = nameOf(highlighted);
    one('#node-id').textContent = highlighted;
    one('#node-stage').textContent = nodes.get(highlighted).dataset.stage;
    one('#open-node').href = document.getElementById('group-'+highlighted).querySelector('.more').href;
    if (target) {showRoute(route);return;}
    all('[data-direction]').forEach(b => b.setAttribute('aria-pressed',String(b.dataset.direction === direction)));
    const list = one('#neighbours');
    list.replaceChildren();
    for (const [key,title] of [['in','Linked from'],['out','Links to']]) {
      if (direction !== 'all' && direction !== key) continue;
      const ids = paths.get(highlighted)[key];
      const heading = document.createElement('h3');
      heading.className = key;
      heading.append(one('.directions div:'+ (key==='in'?'last':'first') +'-child h3 svg').cloneNode(true),title+' ('+ids.length+')');
      list.append(heading);
      ids.forEach(k => list.append(jumpButton(k,false)));
    }
    if (total === 0) {
      const none = document.createElement('p');
      none.textContent = degree(highlighted) ? 'No links in this direction.' : 'No direct links in this edition.';
      list.append(none);
    }
  }
  function narrow() {
    const words = fold(filter.value).split(' ').filter(Boolean);
    let count = 0;
    for (const [key,button] of entries) {
      const index = fold(nameOf(key)+' '+button.dataset.person+' '+key);
      button.parentElement.hidden = !words.every(term => index.includes(term));
      if (!button.parentElement.hidden) count++;
    }
    one('#no-records').hidden = count !== 0;
    one('#pick-total').textContent = count + (count === 1 ? ' record' : ' records');
  }
  function revealSelection() {
    const active = entries.get(selected);
    if (active.parentElement.hidden) return;
    const list = active.closest('ul');
    const top = active.offsetTop;
    if (top < list.scrollTop || top + active.offsetHeight > list.scrollTop + list.clientHeight) {
      list.scrollTop = top - Math.max(0, (list.clientHeight - active.offsetHeight) / 2);
    }
  }
  function display(write=true) {
    panels.forEach(panel => {panel.hidden = panel.dataset.viewPanel !== mode;});
    all('[data-view]').forEach(button => button.setAttribute('aria-pressed',String(mode === button.dataset.view)));
    choices.forEach(button => button.setAttribute('aria-pressed',String(button.dataset.pick === selected)));
    all('[data-record]').forEach(group => {group.hidden = group.dataset.record !== selected;});
    if (mode === 'explore') {
      revealSelection();
      one('#map-status').textContent = 'Showing connections for '+nameOf(selected);
    }
    if (mode === 'map') {layout();highlight();if (highlighted) revealNode(highlighted);}
    const url = new URL(location.pathname,location.origin);
    if (mode !== 'map') url.searchParams.set('view',mode);
    if (mode === 'explore' || (mode === 'map' && highlighted)) url.searchParams.set('record',mode === 'map' ? highlighted : selected);
    if (mode==='map' && highlighted && direction!=='all') url.searchParams.set('direction',direction);
    if (mode==='map' && target) url.searchParams.set('to',target);
    one('.switchbar [data-copy]').dataset.copy = url.href;
    if (write) history.replaceState(null,'',url);
  }
  function focusRecord(key,follow) {
    selected = key;
    if (follow) {filter.value = '';narrow();}
    display();
    if (follow || matchMedia('(max-width:760px)').matches) {
      one('.focus-panel').focus({preventScroll:true});
      one('.focus-panel').scrollIntoView({block:'nearest'});
    }
  }
  function restoreView() {
    const params = new URLSearchParams(location.search);
    const id = params.get('record');
    selected = entries.has(id) ? id : initial;
    mode = ['links','explore'].includes(params.get('view')) ? params.get('view') : 'map';
    direction = entries.has(id) && ['in','out'].includes(params.get('direction')) ? params.get('direction') : 'all';
    highlighted = mode === 'map' && entries.has(id) ? id : '';
    const to = params.get('to');
    target = highlighted && entries.has(to) && id!==to ? to : '';
    if (target) direction='all';
    filter.value = '';
    narrow();display(false);
  }
  all('[data-view]').forEach(button => button.addEventListener('click', () => {
    if (mode==='explore') {highlighted=selected;direction='all';target='';}
    mode = button.dataset.view;
    if (mode === 'explore') {
      filter.value = '';
      narrow();
    }

    display();
  }));
  filter.addEventListener('input',narrow);
  filter.addEventListener('keydown',e => {
    if (e.key === 'Enter') {
      const match = choices.find(button => !button.parentElement.hidden);
      if (match) focusRecord(match.dataset.pick,false);
    }
  });
  choices.forEach(button => button.addEventListener('click',() => focusRecord(button.dataset.pick,false)));
  all('[data-follow]').forEach(button => button.addEventListener('click',() => focusRecord(button.dataset.follow,true)));
  // Store coordinates in graph units, independent of the current viewport.
  let width, height, portrait;
  let scale = 1, left = 0, top = 0;
  const positions = new Map();
  const clamp = (v,min,max) => Math.max(min,Math.min(v,max));
  function draw() {
    for (const [k,node] of nodes) {
      const {x,y} = positions.get(k);
      node.setAttribute('transform','translate('+x+' '+y+')');
    }
    for (const edge of edges) {
      const {from,to} = edge.dataset;
      const a = positions.get(from), b = positions.get(to);
      const dx = b.x-a.x, dy = b.y-a.y;
      const dist = Math.max(1,Math.hypot(dx,dy));
      const bend = paths.get(to).out.includes(from) ? 37 : Math.min(30,dist*.09);
      const cx = (a.x+b.x)/2 - dy*bend/dist;
      const cy = (a.y+b.y)/2 + dx*bend/dist;
      // Clip each end to the rim along the curve's tangent.
      function end(p,pad) {
        const k = (p.r+pad)/Math.max(1,Math.hypot(cx-p.x,cy-p.y));
        return (p.x+(cx-p.x)*k)+' '+(p.y+(cy-p.y)*k);
      }
      edge.setAttribute('d','M'+end(a,1)+' Q'+cx+' '+cy+' '+end(b,5));
    }
  }
  function transform() {
    left = clamp(left,Math.min(0,width*(1-scale))-width*.35,Math.max(0,width*(1-scale))+width*.35);
    top = clamp(top,Math.min(0,height*(1-scale))-height*.35,Math.max(0,height*(1-scale))+height*.35);
    scene.setAttribute('transform','translate('+left+' '+top+') scale('+scale+')');
    plot.classList.toggle('magnified',scale>1);
    one('#fit').textContent = Math.round(scale*100)+'%';
    one('#zoom-in').disabled = scale >= 4;
    one('#zoom-out').disabled = scale <= .65;
  }
  function fit() {scale=1;left=0;top=0;transform();}
  function layout(reset=false) {
    if (!plot.clientWidth) return;
    const small = plot.clientWidth < 610;
    if (!reset && small === portrait) return;
    portrait = small;
    width = small ? 408 : 840;
    const extra=[...nodes.values()].filter(el=>Number(el.dataset.v)>688).length;
    height = small ? 688+Math.ceil(extra/2)*130 : 475+Math.ceil(extra/4)*130;
    plot.style.aspectRatio=width+' / '+height;
    plot.classList.toggle('portrait',small);
    plot.setAttribute('viewBox','0 0 '+width+' '+height);
    for (const [k,node] of nodes) {
      const {x,y,u,v,side} = node.dataset;
      const r = Number(node.querySelector('.core').getAttribute('r'));
      const above = small ? (+v===86 || (+v===213 && +u===98) || (+v===366 && +u===310)) : side === 'above';
      node.querySelector('.caption').setAttribute('transform','translate(0 '+(above ? -r-33 : r+24)+')');
      positions.set(k,{x:Number(small?u:x),y:Number(small?v:y),r,above});
    }
    fit();draw();
  }
  new ResizeObserver(() => layout()).observe(plot);
  function zoom(factor,x=width/2,y=height/2) {
    const next = clamp(scale*factor,.65,4);
    left = x-(x-left)*next/scale;
    top = y-(y-top)*next/scale;
    scale=next;transform();
  }
  function revealNode(k) {
    const p = positions.get(k);
    if (!p) return;
    const x = p.x*scale+left, y = p.y*scale+top;
    if (x < 88 || x > width-88 || y < 76 || y > height-76) {
      left=width/2-p.x*scale;top=height/2-p.y*scale;transform();
    }
  }
  function point(e) {
    return new DOMPoint(e.clientX,e.clientY).matrixTransform(plot.getScreenCTM().inverse());
  }
  const touches = new Map();
  let drag, moved=false;
  const distance = (a,b) => Math.hypot(b.x-a.x,b.y-a.y);
  plot.addEventListener('pointerdown', e => {
    if (e.button !== 0 || touches.size >= 2) return;
    const p=point(e);
    touches.set(e.pointerId,p);
    const node=e.target.closest('[data-node]');
    // Capture on the original target so simple taps still activate the record.
    (node || plot).setPointerCapture(e.pointerId);
    const key=node?.dataset.node;
    drag={key,start:p,origin:{...positions.get(key)},left,top};
    moved=touches.size > 1;
  });
  plot.addEventListener('pointermove', e => {
    const prev=touches.get(e.pointerId);
    if (!prev) return;
    const p=point(e);
    touches.set(e.pointerId,p);
    if (touches.size===2) {
      const other=[...touches.values()].find(v=>v!==p);
      zoom(distance(p,other)/Math.max(1,distance(prev,other)),other.x,other.y);
      return;
    }
    if (!drag || (!moved && distance(drag.start,p)<4)) return;
    moved=true;
    plot.classList.add('dragging');
    const dx=p.x-drag.start.x, dy=p.y-drag.start.y;
    if (!drag.key) {
      left=drag.left+dx;top=drag.top+dy;transform();
    } else {
      const n=positions.get(drag.key);
      n.x=clamp(drag.origin.x+dx/scale,94,width-94);
      n.y=clamp(drag.origin.y+dy/scale,n.above?75:32,height-(n.above?32:75));
      draw();
    }
  });
  for (const type of ['pointerup','pointercancel','lostpointercapture']) {
    plot.addEventListener(type,e => {
      if (touches.delete(e.pointerId)) {drag=null;plot.classList.remove('dragging');}
    });
  }
  plot.addEventListener('wheel',e => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    const p=point(e);
    zoom(Math.exp(-e.deltaY*.01),p.x,p.y);
  },{passive:false});
  plot.addEventListener('keydown',e => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    switch (e.key) {
      case '+': case '=': zoom(1.25); break;
      case '-': zoom(.8); break;
      case '0': fit(); break;
      case 'ArrowLeft': left+=45;transform();break;
      case 'ArrowRight': left-=45;transform();break;
      case 'ArrowUp': top+=45;transform();break;
      case 'ArrowDown': top-=45;transform();break;
      default:return;
    }
    e.preventDefault();
  });
  one('#fit').onclick = fit;
  one('#zoom-in').onclick = () => zoom(1.25);
  one('#zoom-out').onclick = () => zoom(.8);
  one('#reset-map').onclick = () => {layout(true);pickNode('');};
  const expand = one('#expand-map');
  function enlarge(active) {
    network.classList.toggle('enlarged',active);
    expand.setAttribute('aria-pressed',String(active));
    expand.title = active ? 'Exit expanded graph' : 'Expand graph';
    expand.setAttribute('aria-label',expand.title);
    for (const child of all('body > header, body > footer, .skip, main > :not(.network,.sr)')) child.inert=active;
    expand.focus({preventScroll:true});
    network.scrollTop=0;
    layout();
  }
  expand.onclick = () => enlarge(!network.classList.contains('enlarged'));
  document.addEventListener('keydown',e => {
    if (e.key!=='Escape' || mode!=='map') return;
    if (network.classList.contains('enlarged')) enlarge(false);
    else pickNode('');
  });

  function pickNode(k) {
    target='';
    highlighted=k;
    if (k) selected=k;
    else direction='all';
    display();
    one('#inspect').scrollTop=0;
    if (k && plot.getBoundingClientRect().bottom < 80) plot.scrollIntoView({block:'center'});
  }
  for (const [k,node] of nodes) {
    const toggle=() => pickNode(k===highlighted ? '' : k);
    node.addEventListener('click',e => {if (!moved || !e.detail) toggle();});
    node.addEventListener('keydown',e => {
      if (e.key==='Enter'||e.key===' ') {e.preventDefault();toggle();}
    });
    node.addEventListener('focus',() => {if (node.matches(':focus-visible') && !touches.size) revealNode(k);});
  }
  function trace(to) {
    target=to;
    direction='all';
    fit();display();
    one('#inspect').scrollTop=0;
  }
  destination.onchange = () => trace(destination.value);
  one('#reverse').onclick = () => {
    const from = highlighted;
    selected=highlighted=target;
    trace(from);
  };
  one('#end-route').onclick = () => {trace('');destination.focus({preventScroll:true});};
  locate.onchange = () => pickNode(locate.value);
  one('#show-all').onclick = () => {pickNode('');locate.focus({preventScroll:true});};
  all('[data-direction]').forEach(b => b.onclick = () => {direction=b.dataset.direction;display();});
  restoreView();
  window.addEventListener('popstate',restoreView);
}

// Public requests are made on GitHub. Never collect applicant text here.
const requests = all('[data-request]');
if (requests.length) {
  const key = new URLSearchParams(location.search).get('record');
  const known = all('.record-option').some(el => el.dataset.id === key);
  function showRequest() {
    const current = requests.find(a => a.hash === location.hash) || requests[0];
    requests.forEach(link => {
      if (link===current) link.setAttribute('aria-current','page');
      else link.removeAttribute('aria-current');
      document.getElementById(link.dataset.request).hidden = link!==current;
    });
    one('#criteria').hidden = current.dataset.request!=='project';
    if (location.hash!=='#private' && location.hash) one('.request-nav').scrollIntoView({block:'start'});
  }
  if (known) {
    for (const part of all('.request:not(#project):not(#appeal)')) {
      const record = part.querySelector('.apply-id');
      record.hidden = false;
      record.querySelector('code').textContent = key;
      record.querySelector('button').dataset.copy = key;
      const link = part.querySelector('.issue-form');
      link.href += '&field-0='+encodeURIComponent(key);
    }
  }
  requests.forEach(link => link.addEventListener('click',e => {
    if (e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    const url=new URL(location.href);
    url.hash=link.hash;
    history.pushState(null,'',url);
    showRequest();
  }));
  showRequest();
  window.addEventListener('hashchange',showRequest);
}
const lookup = one('#lookup');
if (lookup) {
  const ticket=one('#ticket');
  const status=one('#request-status');
  const summary=one('#request-summary');
  const github=one('#request-link');
  const stages=all('.review-steps li').map(el=>el.dataset.stage);
  const types=JSON.parse(lookup.dataset.types);
  let current;
  async function checkStatus(id) {
    if (current) current.abort();
    const call = new AbortController();
    current=call;
    const timeout=setTimeout(()=>call.abort(),9000);
    github.href='https://github.com/MuseumofOne/registry/issues/'+id;
    status.hidden=false;
    summary.textContent='Checking request #'+id+'…';
    try {
      const response=await fetch('https://api.github.com/repos/MuseumofOne/registry/issues/'+id,{
        credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',signal:call.signal
      });
      if (current!==call) return;
      if (response.status===404) {
        summary.textContent='No public request found for #'+id+'. Check the number on GitHub.';
        return;
      }
      if (!response.ok) throw Error();
      const issue=await response.json();
      if (current!==call) return;
      if (issue.pull_request || String(issue.number)!==id) {
        summary.textContent='This number does not identify a public request.';
        return;
      }
      // Show only known labels and a formatted date. Never display user-provided content.
      const labels=issue.labels.map(item=>item.name.toLowerCase());
      const matches=value=>labels.includes(value.toLowerCase());
      const type=types.find(matches)||'Public request';
      const stagesFound=stages.filter(matches);
      const stage=stagesFound.length===1 ? stagesFound[0] : 'See reviewer comments';
      const date=new Date(issue.updated_at).toLocaleDateString('en-GB',{timeZone:'UTC',dateStyle:'long'});
      summary.textContent=[type+' #'+id,issue.state==='closed'?'Closed':'Open',stage,'Updated '+date].join(' · ');
    } catch {
      if (current===call) summary.textContent='Status unavailable here. Open request #'+id+' on GitHub for the latest update.';
    } finally {clearTimeout(timeout);}
  }
  lookup.hidden=false;
  lookup.addEventListener('submit',e => {
    e.preventDefault();
    const id=ticket.value.replace(/^#/,'');
    if (/^[1-9][0-9]{0,9}$/.test(id)) checkStatus(id);
  });
}
const board=one('#board');
if(board){
  const input=one('#find-decision');
  const displayRequests=async()=>{
    const history=await fetch('/data/decisions.json').then(r=>r.json());
    const rows=new Map();
    for(const entry of history)rows.set(entry.number,entry);
    let available=true;
    try{
      const r=await fetch('https://api.github.com/repos/MuseumofOne/registry/issues?state=open&per_page=100',{credentials:'omit',referrerPolicy:'no-referrer'});
      if(!r.ok)throw Error();
      for(const item of await r.json()){
        if(item.pull_request||rows.has(item.number)||!Number.isSafeInteger(item.number))continue;
        const label=all('.review-steps li').map(e=>e.dataset.stage).find(s=>item.labels.some(l=>l.name===s));
        rows.set(item.number,{number:item.number,date:item.created_at.slice(0,10),status:label||'Received'});
      }
    }catch{available=false;}
    function show(){
      const records=[...rows.values()].filter(e=>fold('#'+e.number+' '+e.status).includes(fold(input.value)));
      board.replaceChildren();
      const notice=document.createElement('p');
      notice.textContent=(available?'Showing recent open requests and recorded decisions.':'Live queue unavailable. Showing recorded decisions only.')+' Matches: '+records.length;
      board.append(notice);
      for(const entry of records.sort((a,b)=>b.number-a.number)){
        const el=document.createElement('article');
        const link=document.createElement('a');
        link.href='https://github.com/MuseumofOne/registry/issues/'+entry.number;
        link.textContent='#'+entry.number+' · '+entry.status;
        el.append(link,' · '+entry.date);
        if(entry.reason){const text=document.createElement('p');text.textContent=entry.reason;el.append(text);}
        if(entry.record){
          const record=document.createElement('a');
          record.href=(entry.record.startsWith('pir-')?'/id/':'/reference/')+encodeURIComponent(entry.record)+'/';
          record.textContent='Open '+entry.record;el.append(record);
        }
        board.append(el);
      }
    }
    input.oninput=show;show();
  };
  displayRequests().catch(()=>{board.textContent='Use the GitHub links above for current decisions.';});
}
