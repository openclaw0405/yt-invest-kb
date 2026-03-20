const app = document.getElementById('app');

const DEMO_MODE = !!window.YTKB_DEMO_MODE;
const API_BASE = (window.YTKB_API_BASE || '').replace(/\/$/, '');
const apiUrl = (path) => API_BASE ? (API_BASE + path) : path;

let demoData = null;
async function loadDemo(){
  if(demoData) return demoData;
  const r = await fetch('./demo-data.json?t=' + Date.now(), { cache: 'no-store' });
  demoData = await r.json();
  return demoData;
}

const api = {
  async get(path){
    if(DEMO_MODE){
      const d = await loadDemo();
      if(path.startsWith('/api/stats')){
        return {
          entries: d.entries.length,
          companies: d.companies.length,
          sectors: d.sectors.length,
          themes: d.themes.length,
        };
      }
      if(path.startsWith('/api/entries')){
        const u = new URL('http://x' + path);
        const q = u.searchParams.get('q');
        let xs = d.entries.slice();
        if(q){
          const qq = q.toLowerCase();
          xs = xs.filter(e => (e.title+' '+e.summary_short+' '+(e.tags||[]).join(' ')).toLowerCase().includes(qq));
        }
        return xs;
      }
      if(path.startsWith('/api/companies')) return d.companies;
      if(path.startsWith('/api/sectors')) return d.sectors;
      if(path.startsWith('/api/themes')) return d.themes;
      throw new Error('Demo mode: unsupported endpoint ' + path);
    }
    const r = await fetch(apiUrl(path));
    if(!r.ok) throw new Error(await r.text());
    return r.json();
  },
  async post(path, body){
    if(DEMO_MODE) throw new Error('Demo mode: write actions disabled.');
    const r = await fetch(apiUrl(path),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    const j = await r.json().catch(()=>({detail:r.statusText}));
    if(!r.ok) throw new Error(j.detail||'Request failed');
    return j;
  },
  async put(path, body){
    if(DEMO_MODE) throw new Error('Demo mode: write actions disabled.');
    const r = await fetch(apiUrl(path),{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    const j = await r.json().catch(()=>({detail:r.statusText}));
    if(!r.ok) throw new Error(j.detail||'Request failed');
    return j;
  }
};

function esc(s){
  const d=document.createElement('div');
  d.textContent=String(s??'');
  return d.innerHTML;
}

function navigate(hashPath){
  if(!hashPath.startsWith('#')) hashPath = '#'+hashPath;
  location.hash = hashPath;
}
window.addEventListener('hashchange', route);

function cardEntry(e){
  const tags=(e.tags||[]).slice(0,4).map(t=>`<span class="badge">${esc(t)}</span>`).join('');
  return `
    <div class="card" data-nav="#/entry/${e.id}">
      <div class="b">
        <div class="t">${esc(e.title)}</div>
        <div class="muted">${esc(e.source_name||'')} · ${esc(e.date||'')}</div>
        <div class="s">${esc((e.summary_short||'').slice(0,160))}</div>
        <div>${tags}</div>
      </div>
    </div>
  `;
}

function bindCardNav(){
  document.querySelectorAll('[data-nav]').forEach(el=>{
    el.onclick=()=>navigate(el.getAttribute('data-nav'));
  });
}

function csvToList(s){
  return (s||'').split(',').map(x=>x.trim()).filter(Boolean);
}

async function pageHome(){
  app.innerHTML = `
    <div class="panel">
      <div class="h1">Research Knowledge Base</div>
      <div class="muted">Organize investing insights learned from YouTube (links optional). Summary first.</div>
    </div>

    <div class="panel">
      <div class="h1">Quick add note</div>
      <div class="muted small">Manual entry is the core workflow. Source URL is optional.</div>
      <div class="hr"></div>
      <div class="muted small">Title *</div>
      <input id="f_title" placeholder="e.g., Oil shocks & supply chain risk (陶冬)" />
      <div class="muted small" style="margin-top:8px">Source name (channel/video)</div>
      <input id="f_source" placeholder="e.g., etnet / RU2Dih46TeU" />
      <div class="muted small" style="margin-top:8px">Source URL (optional)</div>
      <input id="f_url" placeholder="https://youtube.com/watch?v=..." />
      <div class="muted small" style="margin-top:8px">Date (optional)</div>
      <input id="f_date" placeholder="YYYY-MM-DD" />
      <div class="muted small" style="margin-top:8px">One-line summary</div>
      <input id="f_short" placeholder="Core investment conclusion in 1–2 lines" />
      <div class="muted small" style="margin-top:8px">Key points (one per line)</div>
      <textarea id="f_points" placeholder="- ...\n- ..."></textarea>
      <div class="muted small" style="margin-top:8px">Companies (comma)</div>
      <input id="f_companies" placeholder="TSMC, Nvidia" />
      <div class="muted small" style="margin-top:8px">Sectors (comma)</div>
      <input id="f_sectors" placeholder="Semiconductors, Energy" />
      <div class="muted small" style="margin-top:8px">Themes (comma)</div>
      <input id="f_themes" placeholder="Macro, Valuation" />
      <div class="muted small" style="margin-top:8px">Bull points (one per line)</div>
      <textarea id="f_bull" placeholder="..."></textarea>
      <div class="muted small" style="margin-top:8px">Bear / risks (one per line)</div>
      <textarea id="f_bear" placeholder="..."></textarea>
      <div class="muted small" style="margin-top:8px">Catalysts (one per line)</div>
      <textarea id="f_cat" placeholder="..."></textarea>
      <div class="muted small" style="margin-top:8px">Tags (comma)</div>
      <input id="f_tags" placeholder="oil, supply chain, geopolitics" />
      <div style="margin-top:10px"><button id="saveBtn">Save</button> <span id="saveMsg" class="muted small"></span></div>
    </div>

    <div class="panel">
      <div class="h1">KPI</div>
      <div class="kpis" id="kpis"></div>
    </div>

    <div class="panel">
      <div class="h1">Recent notes</div>
      <div class="grid" id="recent"></div>
    </div>

    <div class="panel">
      <div class="h1">Top drill-down</div>
      <div class="muted small">Use Companies / Sectors / Themes in the navbar to review and aggregate.</div>
    </div>
  `;

  const [stats, entries] = await Promise.all([
    api.get('/api/stats'),
    api.get('/api/entries')
  ]);

  const k = [
    ['Total entries','entries'],
    ['Companies','companies'],
    ['Sectors','sectors'],
    ['Themes','themes'],
  ];
  document.getElementById('kpis').innerHTML = k.map(([label,key])=>`
    <div class="kpi"><div class="n">${esc(stats[key]??0)}</div><div class="l">${esc(label)}</div></div>
  `).join('');

  document.getElementById('recent').innerHTML = (entries||[]).slice(0,8).map(cardEntry).join('') || '<div class="muted">No entries yet.</div>';

  document.getElementById('saveBtn').onclick = async ()=>{
    if(DEMO_MODE){
      alert('Demo mode: saving disabled.');
      return;
    }
    const title = document.getElementById('f_title').value.trim();
    if(!title){ alert('Title is required'); return; }

    const payload = {
      title,
      source_name: document.getElementById('f_source').value.trim(),
      source_url: document.getElementById('f_url').value.trim(),
      date: document.getElementById('f_date').value.trim(),
      summary_short: document.getElementById('f_short').value.trim(),
      key_points: document.getElementById('f_points').value.split('\n').map(x=>x.trim()).filter(Boolean),
      bull_points: document.getElementById('f_bull').value.split('\n').map(x=>x.trim()).filter(Boolean),
      bear_points: document.getElementById('f_bear').value.split('\n').map(x=>x.trim()).filter(Boolean),
      catalysts: document.getElementById('f_cat').value.split('\n').map(x=>x.trim()).filter(Boolean),
      tags: csvToList(document.getElementById('f_tags').value),
      companies: csvToList(document.getElementById('f_companies').value).map(n=>({name:n})),
      sectors: csvToList(document.getElementById('f_sectors').value).map(n=>({name:n})),
      themes: csvToList(document.getElementById('f_themes').value).map(n=>({name:n})),
    };

    try{
      const res = await api.post('/api/entries', payload);
      navigate(`#/entry/${res.id}`);
    }catch(err){
      alert(err.message||String(err));
    }
  };

  bindCardNav();
}

async function pageLibrary(){
  app.innerHTML = `
    <div class="panel">
      <div class="h1">Library</div>
      <div class="row"><input id="q" placeholder="Search entries (keyword)…" /></div>
      <div class="muted small" style="margin-top:8px">MVP: keyword search + drill-down by companies/sectors/themes.</div>
    </div>
    <div class="panel"><div class="grid" id="results"></div></div>
  `;

  async function render(q){
    const url = q ? `/api/entries?q=${encodeURIComponent(q)}&limit=60` : '/api/entries?limit=60';
    const xs = await api.get(url);
    document.getElementById('results').innerHTML = (xs||[]).map(cardEntry).join('') || '<div class="muted">No results.</div>';
    bindCardNav();
  }

  await render('');
  let t;
  document.getElementById('q').oninput = (e)=>{
    clearTimeout(t);
    t=setTimeout(()=>render(e.target.value.trim()), 250);
  };
}

function pillList(title, items){
  if(!items || !items.length) return '';
  return `
    <div class="panel">
      <div class="h1">${esc(title)}</div>
      ${items.map(x=>`<div class="muted">• ${esc(x)}</div>`).join('')}
    </div>
  `;
}

async function pageEntry(id){
  let e;
  if(DEMO_MODE){
    const d = await loadDemo();
    e = (d.entries||[]).find(x=>String(x.id)===String(id));
  } else {
    e = await api.get(`/api/entries/${id}`);
  }
  if(!e){ app.innerHTML='<div class="panel">Not found</div>'; return; }

  const companies = (e.company_entities||e.companies||[]).map(c=>`<a class="badge" href="#/company/${c.id}">${esc(c.name)}${c.ticker?` ($${esc(c.ticker)})`:''}</a>`).join('');
  const sectors = (e.sector_entities||e.sectors||[]).map(s=>`<a class="badge" href="#/sector/${s.id}">${esc(s.name)}</a>`).join('');
  const themes = (e.theme_entities||e.themes||[]).map(t=>`<a class="badge" href="#/theme/${t.id}">${esc(t.name)}</a>`).join('');
  const tags = (e.tags||[]).map(t=>`<span class="badge">${esc(t)}</span>`).join('');

  const related = (e.related_entries||[]);

  app.innerHTML = `
    <div class="panel">
      <div class="h1">${esc(e.title)}</div>
      <div class="muted">${esc(e.source_name||'')} · ${esc(e.date||'')}</div>
      ${e.source_url?`<div class="muted small"><a href="${esc(e.source_url)}" target="_blank">source link</a></div>`:''}
    </div>

    <div class="panel">
      <div class="h1">One-line summary</div>
      <div>${esc(e.summary_short||'')}</div>
      <div class="hr"></div>
      <div class="h1">Detailed summary</div>
      <div class="muted">${esc(e.summary_long||'')}</div>
    </div>

    <div class="panel">
      <div class="h1">Companies / Sectors / Themes</div>
      <div>${companies || '<span class="muted">No companies</span>'}</div>
      <div style="margin-top:8px">${sectors || '<span class="muted">No sectors</span>'}</div>
      <div style="margin-top:8px">${themes || '<span class="muted">No themes</span>'}</div>
      <div class="hr"></div>
      <div class="h1">Tags</div>
      <div>${tags || '<span class="muted">—</span>'}</div>
    </div>

    ${pillList('Key points', e.key_points)}
    ${pillList('Bull points', e.bull_points)}
    ${pillList('Bear points', e.bear_points)}
    ${pillList('Catalysts', e.catalysts)}
    ${pillList('Risks', e.risks)}
    ${pillList('Open questions', e.open_questions)}

    <div class="panel">
      <div class="h1">Personal notes</div>
      <div class="muted small" style="white-space:pre-wrap">${esc(e.notes||'')}</div>
    </div>

    <div class="panel">
      <div class="h1">Related entries</div>
      <div class="grid">${related.map(cardEntry).join('') || '<div class="muted">None</div>'}</div>
    </div>

    <div class="panel">
      <div class="h1">Manual edit (MVP)</div>
      <div class="muted small">Edit summary/tags/notes and save.</div>
      <div class="hr"></div>
      <div class="muted small">Summary short</div>
      <textarea id="editShort">${esc(e.summary_short||'')}</textarea>
      <div class="muted small" style="margin-top:8px">Tags (comma separated)</div>
      <input id="editTags" value="${esc((e.tags||[]).join(', '))}" />
      <div class="muted small" style="margin-top:8px">Notes</div>
      <textarea id="editNotes">${esc(e.notes||'')}</textarea>
      <div style="margin-top:10px"><button id="saveEditBtn">Save</button> <span id="saveMsg" class="muted small"></span></div>
    </div>
  `;

  bindCardNav();

  document.getElementById('saveEditBtn').onclick = async ()=>{
    if(DEMO_MODE){ alert('Demo mode: editing disabled'); return; }
    const short = document.getElementById('editShort').value;
    const tagsStr = document.getElementById('editTags').value;
    const notes = document.getElementById('editNotes').value;
    const tags = csvToList(tagsStr);
    try{
      await api.put(`/api/entries/${id}`, {summary_short: short, tags, notes});
      document.getElementById('saveMsg').textContent = 'Saved.';
      setTimeout(()=>document.getElementById('saveMsg').textContent='', 1200);
    }catch(err){
      alert(err.message||String(err));
    }
  };
}

async function pageCompanies(){
  const list = await api.get('/api/companies');
  app.innerHTML = `
    <div class="panel">
      <div class="h1">Companies</div>
      <div class="muted">count: ${esc(list.length)}</div>
    </div>
    <div class="panel">
      ${list.slice(0,600).map(c=>`<div><a href="#/company/${c.id}">${esc(c.name)}</a> <span class="muted">(${c.entry_count||0})</span></div>`).join('') || '<div class="muted">No companies yet.</div>'}
    </div>
  `;
}

async function pageCompany(id){
  const c = await api.get(`/api/companies/${id}`);
  app.innerHTML = `
    <div class="panel">
      <div class="h1">${esc(c.name)}${c.ticker?` ($${esc(c.ticker)})`:''}</div>
      <div class="muted">Entries: ${esc((c.entries||[]).length)}</div>
    </div>
    <div class="panel"><div class="h1">Related entries</div><div class="grid">${(c.entries||[]).map(cardEntry).join('') || '<div class="muted">None</div>'}</div></div>
  `;
  bindCardNav();
}

async function pageSectors(){
  const list = await api.get('/api/sectors');
  app.innerHTML = `
    <div class="panel"><div class="h1">Sectors</div><div class="muted">count: ${esc(list.length)}</div></div>
    <div class="panel">${list.slice(0,600).map(s=>`<div><a href="#/sector/${s.id}">${esc(s.name)}</a> <span class="muted">(${s.entry_count||0})</span></div>`).join('') || '<div class="muted">No sectors yet.</div>'}</div>
  `;
}

async function pageSector(id){
  const s = await api.get(`/api/sectors/${id}`);
  app.innerHTML = `
    <div class="panel"><div class="h1">${esc(s.name)}</div><div class="muted">Entries: ${esc((s.entries||[]).length)} · Companies: ${esc((s.companies||[]).length)}</div></div>
    <div class="panel"><div class="h1">Related companies</div>${(s.companies||[]).slice(0,60).map(c=>`<a class="badge" href="#/company/${c.id}">${esc(c.name)}</a>`).join('') || '<div class="muted">—</div>'}</div>
    <div class="panel"><div class="h1">Related entries</div><div class="grid">${(s.entries||[]).map(cardEntry).join('') || '<div class="muted">None</div>'}</div></div>
  `;
  bindCardNav();
}

async function pageThemes(){
  const list = await api.get('/api/themes');
  app.innerHTML = `
    <div class="panel"><div class="h1">Themes</div><div class="muted">count: ${esc(list.length)}</div></div>
    <div class="panel">${list.slice(0,800).map(t=>`<div><a href="#/theme/${t.id}">${esc(t.name)}</a> <span class="muted">(${t.entry_count||0})</span></div>`).join('') || '<div class="muted">No themes yet.</div>'}</div>
  `;
}

async function pageTheme(id){
  const t = await api.get(`/api/themes/${id}`);
  app.innerHTML = `
    <div class="panel"><div class="h1">${esc(t.name)}</div><div class="muted">Entries: ${esc((t.entries||[]).length)}</div></div>
    <div class="panel"><div class="h1">Related entries</div><div class="grid">${(t.entries||[]).map(cardEntry).join('') || '<div class="muted">None</div>'}</div></div>
  `;
  bindCardNav();
}

function route(){
  const raw = (location.hash || '#/home').replace(/^#/, '');
  const parts = raw.split('/').filter(Boolean);
  const view = parts[0] || 'home';
  const id = parts[1] || '';

  if(view==='home') return pageHome();
  if(view==='library') return pageLibrary();
  if(view==='companies') return pageCompanies();
  if(view==='sectors') return pageSectors();
  if(view==='themes') return pageThemes();

  if(view==='entry' && id) return pageEntry(Number(id));
  if(view==='company' && id) return pageCompany(Number(id));
  if(view==='sector' && id) return pageSector(Number(id));
  if(view==='theme' && id) return pageTheme(Number(id));

  app.innerHTML = '<div class="panel"><div class="h1">Not found</div></div>';
}

route();
