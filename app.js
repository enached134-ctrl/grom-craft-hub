const STORAGE_KEY = 'mikeEliteGamersHubV1';
const clone = value => JSON.parse(JSON.stringify(value));
const uid = prefix => `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2,7)}`;
const fmt = value => new Intl.NumberFormat('ro-RO').format(Number(value || 0));
const esc = value => String(value ?? '').replace(/[&<>'"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]));

let state = loadState();
let view = 'dashboard';
let recipeCategory = 'Toate';
let garageSection = 'Premium';
let editorTab = 'categories';
let globalQuery = '';
let selected = {};
let selectedAttachments = {};
let lastPlan = null;

function loadState(){
  try{
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if(saved?.recipes && saved?.inventory) return migrateState(saved);
  }catch{}
  return migrateState({...clone(window.MIKE_DEFAULT), log:[]});
}
function migrateState(current){
  const defaults=clone(window.MIKE_DEFAULT),excluded=new Set(['Service','Gunshop']);
  const renamed={'Extended SMG Clip':'Atașament Încărcător Mare SMG','Extended Rifle Clip':'Atașament Încărcător Mare Mitralieră'};
  current.categories=(current.categories||[]).filter(c=>!excluded.has(c));
  current.recipes=(current.recipes||[]).filter(r=>!excluded.has(r.category)&&r.category!=='Arme NEO');
  current.recipes.forEach(r=>{if(renamed[r.name])r.name=renamed[r.name];(r.ingredients||[]).forEach(x=>{if(renamed[x.name])x.name=renamed[x.name]})});
  current.inventory.forEach(i=>{if(renamed[i.name])i.name=renamed[i.name]});
  defaults.recipes.filter(r=>r.category!=='Arme NEO').forEach(canonical=>{const index=current.recipes.findIndex(r=>r.category===canonical.category&&r.name===canonical.name);if(index>=0)current.recipes[index]={...current.recipes[index],ingredients:canonical.ingredients,yieldQty:canonical.yieldQty,icon:canonical.icon};else current.recipes.push(canonical)});
  defaults.recipes.filter(r=>r.category==='Arme NEO').forEach(r=>current.recipes.push(r));
  if(!current.categories.includes('Arme NEO'))current.categories.push('Arme NEO');
  defaults.inventory.filter(item=>defaults.recipes.some(r=>r.category==='Arme Cayo'&&r.name===item.name)&&!current.inventory.some(i=>i.name===item.name)).forEach(item=>current.inventory.push(item));
  current.prices=Array.isArray(current.prices)&&current.prices.length?current.prices:defaults.prices;
  current.garage=Array.isArray(current.garage)?current.garage:[];
  current.log=Array.isArray(current.log)?current.log:[];
  current.version=2;
  return current;
}
function saveState(){localStorage.setItem(STORAGE_KEY,JSON.stringify(state));}
function toast(message){const el=document.querySelector('#toast');el.textContent=message;el.classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.remove('show'),2400)}
function iconMarkup(icon, alt=''){return /^(assets\/|data:image|https?:)/.test(icon||'')?`<img class="item-icon" src="${esc(icon)}" alt="${esc(alt)}" onerror="this.outerHTML='<div class=&quot;item-icon&quot;>📦</div>'">`:`<div class="item-icon">${esc(icon||'📦')}</div>`}
function add(map,name,qty){map[name]=(map[name]||0)+Number(qty||0)}
function inventoryMap(){return Object.fromEntries(state.inventory.map(item=>[item.name,Number(item.qty||0)]))}
function recipeByName(name){
  const priority=['Topitorie','Componente arme','Droguri','Muniție','Atașamente','Arme NEO','Arme Cayo','Explozibile'];
  return state.recipes.filter(r=>r.name===name).sort((a,b)=>priority.indexOf(a.category)-priority.indexOf(b.category))[0];
}
function ensureInventory(name,group='Alte materiale',icon='📦'){
  if(!state.inventory.some(i=>i.name===name)) state.inventory.push({id:uid('i'),name,group,qty:0,icon});
}
function inferGroup(name,recipe){
  if(/^(Minereu|Bauxit|Cărbune|Sulf)/i.test(name)) return 'Minereuri';
  if(/^Bară|^Nituri$/i.test(name)) return 'Bare și nituri';
  if(recipe?.category==='Muniție') return 'Muniție';
  if(recipe?.category==='Componente arme') return 'Componente';
  if(recipe?.category==='Droguri') return 'Droguri';
  return 'Alte materiale';
}
function logMove(name,amount,note){state.log=state.log||[];state.log.unshift({id:uid('l'),name,amount,note,time:new Date().toLocaleString('ro-RO')});state.log=state.log.slice(0,150)}

function switchView(next){
  view=next;document.querySelectorAll('.view').forEach(v=>v.classList.toggle('active',v.id===`${next}-view`));
  document.querySelectorAll('.nav').forEach(b=>b.classList.toggle('active',b.dataset.view===next));
  const titles={dashboard:'Panou',craft:'Crafting',prices:'Prețuri arme',storage:'Depozite',garage:'Garaj',editor:'Editor'};
  document.querySelector('#page-title').textContent=titles[next];renderCurrent();
}
function renderCurrent(){
  if(view==='dashboard') renderDashboard();
  if(view==='craft') renderCraft();
  if(view==='prices') renderPrices();
  if(view==='storage') renderStorage();
  if(view==='garage') renderGarage();
  if(view==='editor') renderEditor();
}

function renderDashboard(){
  const totalStock=state.inventory.reduce((sum,i)=>sum+Number(i.qty||0),0);
  const counts={Premium:state.garage.filter(v=>v.section==='Premium').length,'Non-premium':state.garage.filter(v=>v.section==='Non-premium').length};
  document.querySelector('#stats').innerHTML=[['Rețete',state.recipes.length,'red'],['Articole în depozit',state.inventory.length,'blue'],['Unități în stoc',fmt(totalStock),'green'],['Vehicule în garaj',counts.Premium+counts['Non-premium'],'gold']].map(([l,v,c])=>`<div class="stat ${c}"><span>${l}</span><b>${v}</b></div>`).join('');
  const low=[...state.inventory].sort((a,b)=>Number(a.qty)-Number(b.qty)).slice(0,7);
  document.querySelector('#low-stock').innerHTML=low.map(i=>`<div class="compact-row"><span>${esc(i.name)}</span><b class="${Number(i.qty)<10?'low':''}">${fmt(i.qty)}</b></div>`).join('')||'<div class="empty">Depozitul este gol.</div>';
  document.querySelector('#recent-log').innerHTML=(state.log||[]).slice(0,8).map(l=>`<div class="log-row"><time>${esc(l.time)}</time><span>${esc(l.note)} · ${esc(l.name)}</span><b class="${l.amount>=0?'positive':'negative'}">${l.amount>=0?'+':''}${fmt(l.amount)}</b></div>`).join('')||'<div class="empty">Nu există încă mișcări.</div>';
}

function calculateSelection(){
  const products=[];const direct={};
  for(const [id,qtyValue] of Object.entries(selected)){
    const recipe=state.recipes.find(r=>r.id===id);const qty=Math.max(0,Number(qtyValue||0));if(!recipe||!qty)continue;
    products.push({name:recipe.name,qty,icon:recipe.icon});
    const batches=Math.ceil(qty/Math.max(1,Number(recipe.yieldQty||1)));
    recipe.ingredients.forEach(x=>add(direct,x.name,Number(x.qty)*batches));
  }
  for(const attachmentAmounts of Object.values(selectedAttachments)){
    for(const [name,qtyValue] of Object.entries(attachmentAmounts||{})){
      const qty=Math.max(0,Number(qtyValue||0));if(!qty)continue;
      const recipe=recipeByName(name);if(!recipe)continue;
      products.push({name:recipe.name,qty,icon:recipe.icon});
      const batches=Math.ceil(qty/Math.max(1,Number(recipe.yieldQty||1)));
      recipe.ingredients.forEach(x=>add(direct,x.name,Number(x.qty)*batches));
    }
  }
  const raw={},bars={};
  function collectBars(name,qty,stack=[]){
    if(/^Bară\s/i.test(name)){add(bars,name,qty);return}
    const recipe=recipeByName(name);
    if(!recipe||stack.includes(name))return;
    const batches=Math.ceil(qty/Math.max(1,Number(recipe.yieldQty||1)));
    recipe.ingredients.forEach(x=>collectBars(x.name,Number(x.qty)*batches,[...stack,name]));
  }
  function expand(name,qty,stack=[]){
    const recipe=recipeByName(name);
    if(!recipe||stack.includes(name)){add(raw,name,qty);return}
    const batches=Math.ceil(qty/Math.max(1,Number(recipe.yieldQty||1)));
    recipe.ingredients.forEach(x=>expand(x.name,Number(x.qty)*batches,[...stack,name]));
  }
  Object.entries(direct).forEach(([name,qty])=>{collectBars(name,qty);expand(name,qty)});
  const available=inventoryMap(),consume={},missing={};
  function fulfill(name,qty,stack=[]){
    const fromStock=Math.min(Number(available[name]||0),qty);
    if(fromStock){available[name]-=fromStock;add(consume,name,fromStock)}
    const remain=qty-fromStock;if(remain<=0)return;
    const recipe=recipeByName(name);
    if(!recipe||stack.includes(name)){add(missing,name,remain);return}
    const batches=Math.ceil(remain/Math.max(1,Number(recipe.yieldQty||1)));
    recipe.ingredients.forEach(x=>fulfill(x.name,Number(x.qty)*batches,[...stack,name]));
  }
  Object.entries(direct).forEach(([name,qty])=>fulfill(name,qty));
  return {products,direct,bars,raw,consume,missing};
}
function needsRows(map,mode='normal'){
  const entries=Object.entries(map).filter(([,v])=>v>0).sort((a,b)=>a[0].localeCompare(b[0],'ro'));
  if(!entries.length)return '<div class="empty">Nimic selectat.</div>';
  const stock=inventoryMap();
  return entries.map(([name,qty])=>{const have=Number(stock[name]||0);const cls=mode==='compare'?(have>=qty?'available':'missing'):'';const right=mode==='compare'?`${fmt(have)} / ${fmt(qty)}`:`×${fmt(qty)}`;return `<div class="need-row ${cls}"><span>${esc(name)}</span><b>${right}</b></div>`}).join('');
}
function renderCraft(){
  const categories=['Toate',...state.categories];
  if(!categories.includes(recipeCategory))recipeCategory='Toate';
  document.querySelector('#recipe-filters').innerHTML=categories.map(c=>`<button class="filter ${c===recipeCategory?'active':''}" data-category="${esc(c)}">${esc(c)}</button>`).join('');
  document.querySelectorAll('[data-category]').forEach(b=>b.onclick=()=>{recipeCategory=b.dataset.category;renderCraft()});
  const recipes=state.recipes.filter(r=>(recipeCategory==='Toate'||r.category===recipeCategory)&&(!globalQuery||`${r.name} ${r.category}`.toLowerCase().includes(globalQuery)));
  document.querySelector('#recipe-grid').innerHTML=recipes.map(r=>recipeCard(r)).join('')||'<div class="empty">Nu am găsit rețete.</div>';
  document.querySelectorAll('[data-add-id]').forEach(b=>b.onclick=()=>{const input=document.querySelector(`[data-qty-id="${b.dataset.addId}"]`);selected[b.dataset.addId]=Math.max(1,Number(input.value||0)+1);renderCraft()});
  document.querySelectorAll('[data-qty-step]').forEach(b=>b.onclick=()=>{const id=b.dataset.stepId;selected[id]=Math.max(0,Number(selected[id]||0)-1);if(!selected[id])delete selected[id];renderCraft()});
  document.querySelectorAll('[data-qty-id]').forEach(input=>input.onchange=()=>{const value=Math.max(0,Math.floor(Number(input.value)||0));if(value)selected[input.dataset.qtyId]=value;else delete selected[input.dataset.qtyId];renderCraft()});
  document.querySelectorAll('[data-attachment-check]').forEach(input=>input.onchange=()=>{const [weaponId,name]=decodeAttachmentKey(input.dataset.attachmentCheck);const amountInput=document.querySelector(`[data-attachment-qty="${input.dataset.attachmentCheck}"]`);setAttachment(weaponId,name,input.checked?Math.max(1,Number(amountInput?.value||selected[weaponId]||1)):0);renderCraft()});
  document.querySelectorAll('[data-attachment-qty]').forEach(input=>input.onchange=()=>{const [weaponId,name]=decodeAttachmentKey(input.dataset.attachmentQty);setAttachment(weaponId,name,Math.max(0,Math.floor(Number(input.value)||0)));renderCraft()});
  document.querySelectorAll('[data-full-attachments]').forEach(button=>button.onclick=()=>{const recipe=state.recipes.find(r=>r.id===button.dataset.fullAttachments);const amount=Math.max(1,Number(selected[recipe.id]||document.querySelector(`[data-qty-id="${recipe.id}"]`)?.value||1));const values=selectedAttachments[recipe.id]||{};const all=(recipe.attachments||[]).every(name=>Number(values[name]||0)===amount);selectedAttachments[recipe.id]=all?{}:Object.fromEntries((recipe.attachments||[]).map(name=>[name,amount]));if(!selected[recipe.id])selected[recipe.id]=amount;renderCraft()});
  lastPlan=calculateSelection();
  document.querySelector('#selected-products').innerHTML=`<h4>Produse selectate</h4>${lastPlan.products.length?lastPlan.products.map(p=>`<div class="need-row"><span>${esc(p.name)}</span><b>×${fmt(p.qty)}</b></div>`).join(''):'<div class="empty">Alege unul sau mai multe produse.</div>'}`;
  document.querySelector('#direct-needs').innerHTML=`<h4>Bare, nituri și componente</h4>${needsRows(lastPlan.direct,'compare')}`;
  document.querySelector('#bar-needs').innerHTML=`<h4>Total bare necesare</h4>${needsRows(lastPlan.bars,'compare')}`;
  document.querySelector('#raw-needs').innerHTML=`<h4>Minereuri și materiale de bază</h4>${needsRows(lastPlan.raw,'compare')}`;
  const missingCount=Object.keys(lastPlan.missing).length;
  document.querySelector('#stock-plan').innerHTML=`<h4>Plan din depozit</h4>${needsRows(lastPlan.consume)}${missingCount?`<h4 style="margin-top:14px;color:#ff6a60">Lipsesc</h4>${needsRows(lastPlan.missing)}`:'<div class="need-row available"><span>Toate materialele sunt disponibile</span><b>✓</b></div>'}`;
  const consumeBtn=document.querySelector('#consume-plan');consumeBtn.disabled=!lastPlan.products.length||missingCount>0||!Object.keys(lastPlan.consume).length;
}

function attachmentKey(weaponId,name){return `${weaponId}::${encodeURIComponent(name)}`}
function decodeAttachmentKey(key){const [weaponId,name]=key.split('::');return [weaponId,decodeURIComponent(name)]}
function setAttachment(weaponId,name,qty){selectedAttachments[weaponId]=selectedAttachments[weaponId]||{};if(qty>0)selectedAttachments[weaponId][name]=qty;else delete selectedAttachments[weaponId][name]}
function recipeCard(r){
  const qty=Number(selected[r.id]||0),shownQty=qty||0,batches=r.category==='Muniție'?Math.ceil(shownQty/Math.max(1,Number(r.yieldQty||1))):shownQty;
  const attachments=Array.isArray(r.attachments)?r.attachments:[],values=selectedAttachments[r.id]||{},full=attachments.length&&attachments.every(name=>Number(values[name]||0)===Math.max(1,shownQty));
  return `<article class="recipe-card ${qty?'selected':''} ${attachments.length?'weapon-card':''}"><div class="recipe-head">${iconMarkup(r.icon,r.name)}<div><small>${esc(r.category)}</small><h3>${esc(r.name)}</h3></div></div><div class="ingredient-preview ingredient-list">${r.ingredients.map(x=>`<span>${esc(x.name)} <b>×${fmt(Number(x.qty)*batches)}</b></span>`).join('')}</div><div class="card-actions result-actions"><span>REZULTAT <b>×${r.category==='Muniție'?fmt(batches*Number(r.yieldQty||1)):fmt(shownQty)}</b></span><button data-qty-step="minus" data-step-id="${r.id}">−</button><input aria-label="Cantitate ${esc(r.name)}" data-qty-id="${r.id}" type="number" min="0" value="${shownQty}"><button title="Adaugă la calcul" data-add-id="${r.id}">+</button></div>${attachments.length?`<div class="weapon-attachments"><div class="attachment-head"><small>ATAȘAMENTE (${attachments.length})</small><button class="full-button ${full?'active':''}" data-full-attachments="${r.id}">${full?'Full selectat':'Full atașamente'}</button></div>${attachments.map(name=>{const key=attachmentKey(r.id,name),amount=Number(values[name]||0);return `<div class="attachment-option"><label><input type="checkbox" data-attachment-check="${key}" ${amount?'checked':''}><span>${esc(name)}</span></label><input type="number" min="0" value="${amount}" data-attachment-qty="${key}"></div>`}).join('')}</div>`:''}</article>`
}

function renderPrices(){
  const list=(state.prices||[]).filter(p=>!globalQuery||p.name.toLowerCase().includes(globalQuery));
  document.querySelector('#price-count').textContent=`${list.length} înregistrări`;
  document.querySelector('#price-grid').innerHTML=list.map(p=>`<article class="price-card"><div class="price-head">${iconMarkup(p.icon,p.name)}<div><small>${esc(p.category||'Prețuri arme')}</small><h3>${esc(p.name)}</h3></div><button data-edit-price="${p.id}">✎</button></div><div class="price-lines"><div><span>STOCK</span><b>${fmt(p.stockMin)}–${fmt(p.stockMax)} ${esc(p.currency||'€')}</b></div><div><span>FULL</span><b>${fmt(p.fullMin)}–${fmt(p.fullMax)} ${esc(p.currency||'€')}</b></div></div><p>${esc(p.source||'Listă Cayo')}</p></article>`).join('')||'<div class="empty">Nu există prețuri.</div>';
  document.querySelectorAll('[data-edit-price]').forEach(b=>b.onclick=()=>openPriceEditor(state.prices.find(p=>p.id===b.dataset.editPrice)));
}

function updateStock(item,value,note='Actualizare manuală'){
  const old=Number(item.qty||0),next=Math.max(0,Number(value||0)),delta=next-old;item.qty=next;if(delta)logMove(item.name,delta,note);saveState();renderCurrent();
}
function renderStorage(){
  const groups=[...new Set(state.inventory.map(i=>i.group))];
  document.querySelector('#storage-groups').innerHTML=groups.map(group=>{const items=state.inventory.filter(i=>i.group===group&&(!globalQuery||i.name.toLowerCase().includes(globalQuery)));return `<section class="storage-group"><h3>${esc(group)} <span>${items.length} articole</span></h3><div class="storage-grid">${items.map(i=>`<article class="stock-card"><div class="stock-card-head">${iconMarkup(i.icon,i.name)}<b>${esc(i.name)}</b><button data-edit-stock="${i.id}">✎</button></div><div class="stock-control"><button data-stock-delta="-1" data-stock-id="${i.id}">−</button><input data-stock-input="${i.id}" type="number" min="0" value="${Number(i.qty||0)}"><button data-stock-delta="1" data-stock-id="${i.id}">+</button></div></article>`).join('')||'<div class="empty">Niciun articol în această grupă.</div>'}</div></section>`}).join('')||'<div class="empty">Nu există articole în depozit.</div>';
  document.querySelectorAll('[data-stock-delta]').forEach(b=>b.onclick=()=>{const item=state.inventory.find(i=>i.id===b.dataset.stockId);updateStock(item,Number(item.qty)+Number(b.dataset.stockDelta),Number(b.dataset.stockDelta)>0?'Adăugare rapidă':'Retragere rapidă')});
  document.querySelectorAll('[data-stock-input]').forEach(input=>input.onchange=()=>{const item=state.inventory.find(i=>i.id===input.dataset.stockInput);updateStock(item,input.value)});
  document.querySelectorAll('[data-edit-stock]').forEach(b=>b.onclick=()=>openInventoryEditor(state.inventory.find(i=>i.id===b.dataset.editStock)));
}

function vehicleEmoji(type){return ({'Mașină':'🚗','Elicopter':'🚁','Barcă':'🚤','Motocicletă':'🏍️'})[type]||'🚘'}
function renderGarage(){
  document.querySelectorAll('[data-garage]').forEach(b=>b.classList.toggle('active',b.dataset.garage===garageSection));
  const all=state.garage.filter(v=>v.section===garageSection);const list=all.filter(v=>!globalQuery||`${v.name} ${v.type}`.toLowerCase().includes(globalQuery));
  const eg=all.filter(v=>v.currency==='EG Coins').reduce((s,v)=>s+Number(v.price||0),0),ic=all.filter(v=>v.currency==='Bani IC').reduce((s,v)=>s+Number(v.price||0),0);
  document.querySelector('#garage-summary').innerHTML=[['Vehicule',all.length,'red'],['Total EG Coins',fmt(eg),'gold'],['Total bani IC',fmt(ic),'green']].map(([l,v,c])=>`<div class="stat ${c}"><span>${l}</span><b>${v}</b></div>`).join('');
  document.querySelector('#garage-grid').innerHTML=list.map(v=>`<article class="vehicle-card"><div class="vehicle-head"><div class="vehicle-icon">${vehicleEmoji(v.type)}</div><div style="flex:1"><small>${esc(v.type)} · ${esc(v.section)}</small><h3>${esc(v.name)}</h3></div><button data-edit-vehicle="${v.id}">✎</button></div>${v.notes?`<p class="ingredient-preview">${esc(v.notes)}</p>`:''}<div class="vehicle-price"><span>Preț achiziție</span><b>${fmt(v.price)} ${esc(v.currency)}</b></div></article>`).join('')||'<div class="empty">Nu există încă vehicule aici. Apasă „+ Vehicul”.</div>';
  document.querySelectorAll('[data-edit-vehicle]').forEach(b=>b.onclick=()=>openVehicleEditor(state.garage.find(v=>v.id===b.dataset.editVehicle)));
}

function renderEditor(){
  document.querySelectorAll('[data-editor]').forEach(b=>b.classList.toggle('active',b.dataset.editor===editorTab));
  const root=document.querySelector('#editor-content');
  if(editorTab==='categories')root.innerHTML=`<div class="editor-head"><div><p class="kicker">STRUCTURĂ CRAFTING</p><h2>Categorii</h2></div><button class="primary" id="new-category">+ CATEGORIE</button></div><table class="editor-table"><thead><tr><th>Nume</th><th>Rețete</th><th>Acțiuni</th></tr></thead><tbody>${state.categories.map(c=>`<tr><td><b>${esc(c)}</b></td><td>${state.recipes.filter(r=>r.category===c).length}</td><td><div class="row-actions"><button data-edit-category="${esc(c)}">Editează</button><button class="danger" data-delete-category="${esc(c)}">Șterge</button></div></td></tr>`).join('')}</tbody></table>`;
  if(editorTab==='recipes')root.innerHTML=`<div class="editor-head"><div><p class="kicker">EDITOR COMPLET</p><h2>Rețete de craft</h2></div><button class="primary" id="new-recipe">+ REȚETĂ</button></div><table class="editor-table"><thead><tr><th>Produs</th><th>Categorie</th><th>Rezultat</th><th>Acțiuni</th></tr></thead><tbody>${state.recipes.filter(r=>!globalQuery||`${r.name} ${r.category}`.toLowerCase().includes(globalQuery)).map(r=>`<tr><td><b>${esc(r.name)}</b><br><small>${r.ingredients.length} ingrediente</small></td><td>${esc(r.category)}</td><td>×${fmt(r.yieldQty)}</td><td><div class="row-actions"><button data-edit-recipe="${r.id}">Editează</button><button class="danger" data-delete-recipe="${r.id}">Șterge</button></div></td></tr>`).join('')}</tbody></table>`;
  if(editorTab==='inventory')root.innerHTML=`<div class="editor-head"><div><p class="kicker">DEPOZITE</p><h2>Articole și stocuri</h2></div><button class="primary" id="new-inventory">+ ARTICOL</button></div><table class="editor-table"><thead><tr><th>Articol</th><th>Grupă</th><th>Stoc</th><th>Acțiuni</th></tr></thead><tbody>${state.inventory.filter(i=>!globalQuery||i.name.toLowerCase().includes(globalQuery)).map(i=>`<tr><td><b>${esc(i.name)}</b></td><td>${esc(i.group)}</td><td>${fmt(i.qty)}</td><td><div class="row-actions"><button data-edit-inventory="${i.id}">Editează</button><button class="danger" data-delete-inventory="${i.id}">Șterge</button></div></td></tr>`).join('')}</tbody></table>`;
  if(editorTab==='prices')root.innerHTML=`<div class="editor-head"><div><p class="kicker">LISTĂ CAYO</p><h2>Prețuri arme</h2></div><button class="primary" id="new-price">+ PREȚ ARMĂ</button></div><table class="editor-table"><thead><tr><th>Armă</th><th>Stock</th><th>Full</th><th>Acțiuni</th></tr></thead><tbody>${(state.prices||[]).map(p=>`<tr><td><b>${esc(p.name)}</b></td><td>${fmt(p.stockMin)}–${fmt(p.stockMax)} ${esc(p.currency)}</td><td>${fmt(p.fullMin)}–${fmt(p.fullMax)} ${esc(p.currency)}</td><td><div class="row-actions"><button data-editor-price="${p.id}">Editează</button><button class="danger" data-delete-price="${p.id}">Șterge</button></div></td></tr>`).join('')}</tbody></table>`;
  if(editorTab==='garage')root.innerHTML=`<div class="editor-head"><div><p class="kicker">PREMIUM / NON-PREMIUM</p><h2>Vehicule</h2></div><button class="primary" id="new-editor-vehicle">+ VEHICUL</button></div><table class="editor-table"><thead><tr><th>Vehicul</th><th>Tip</th><th>Secțiune</th><th>Preț</th><th>Acțiuni</th></tr></thead><tbody>${state.garage.map(v=>`<tr><td><b>${esc(v.name)}</b></td><td>${esc(v.type)}</td><td>${esc(v.section)}</td><td>${fmt(v.price)} ${esc(v.currency)}</td><td><div class="row-actions"><button data-editor-vehicle="${v.id}">Editează</button><button class="danger" data-delete-vehicle="${v.id}">Șterge</button></div></td></tr>`).join('')}</tbody></table>`;
  if(editorTab==='backup')root.innerHTML=`<div class="editor-head"><div><p class="kicker">SIGURANȚA DATELOR</p><h2>Backup și restaurare</h2></div></div><div class="backup-grid"><div class="backup-card"><h3>Exportă backup</h3><p>Salvează toate rețetele, stocurile, categoriile și garajul într-un fișier JSON.</p><button id="export-backup" class="primary">DESCARCĂ BACKUP</button></div><div class="backup-card"><h3>Importă backup</h3><p>Înlocuiește datele actuale cu un backup salvat anterior.</p><label class="primary" style="display:inline-block">ALEGE FIȘIER<input id="import-backup" type="file" accept="application/json"></label></div><div class="backup-card"><h3>Revenire la valorile inițiale</h3><p>Șterge modificările locale și reîncarcă rețetele primite.</p><button id="reset-data" class="ghost danger">RESETEAZĂ APLICAȚIA</button></div></div>`;
  bindEditorActions();
}

function openModal(title,kicker,fields,onSave){
  const modal=document.querySelector('#modal');document.querySelector('#modal-title').textContent=title;document.querySelector('#modal-kicker').textContent=kicker;
  document.querySelector('#modal-fields').innerHTML=fields;document.querySelector('#modal-form').onsubmit=e=>{e.preventDefault();const data=Object.fromEntries(new FormData(e.currentTarget));if(onSave(data)!==false){modal.close();saveState();renderCurrent();toast('Modificarea a fost salvată.')}};modal.showModal();
}
const field=(label,name,value='',type='text',extra='',full=false)=>`<div class="field ${full?'full':''}"><label>${label}</label><input name="${name}" type="${type}" value="${esc(value)}" ${extra}></div>`;
function openCategoryEditor(oldName=''){
  openModal(oldName?'Modifică categoria':'Categorie nouă','EDITOR CATEGORII',field('Nume categorie','name',oldName,'text','required',true),data=>{const name=data.name.trim();if(!name)return false;if(oldName&&oldName!==name){state.recipes.forEach(r=>{if(r.category===oldName)r.category=name});state.categories=state.categories.map(c=>c===oldName?name:c)}else if(!state.categories.includes(name))state.categories.push(name);});
}
function openRecipeEditor(recipe){
  const r=recipe||{id:uid('r'),name:'',category:state.categories[0]||'General',yieldQty:1,icon:'⚙️',ingredients:[],attachments:[]};
  const opts=state.categories.map(c=>`<option ${c===r.category?'selected':''}>${esc(c)}</option>`).join('');
  const ingredients=r.ingredients.map(x=>`${x.name} = ${x.qty}`).join('\n');
  const attachments=(r.attachments||[]).join('\n');
  openModal(recipe?'Modifică rețeta':'Rețetă nouă','EDITOR CRAFTING',`${field('Denumire produs','name',r.name,'text','required')}${`<div class="field"><label>Categorie</label><select name="category">${opts}</select></div>`}${field('Cantitate rezultată','yieldQty',r.yieldQty,'number','min="1" required')}${field('Pictogramă (emoji sau cale imagine)','icon',r.icon)}<div class="field full"><label>Ingrediente, câte unul pe rând</label><textarea name="ingredients" required>${esc(ingredients)}</textarea><span class="hint">Format: Bară de oțel = 3</span></div><div class="field full"><label>Atașamente compatibile, unul pe rând</label><textarea name="attachments">${esc(attachments)}</textarea><span class="hint">Se afișează automat pe cardul armei. Lasă gol dacă produsul nu are atașamente.</span></div>`,data=>{const parsed=data.ingredients.split('\n').map(line=>line.trim()).filter(Boolean).map(line=>{const match=line.match(/^(.+?)\s*(?:=|:|\bx\b)\s*([\d.,]+)$/i);return match?{name:match[1].trim(),qty:Number(match[2].replace(',','.'))}:null}).filter(x=>x&&x.qty>0);if(!parsed.length){toast('Adaugă cel puțin un ingredient valid.');return false}const compatible=(data.attachments||'').split('\n').map(line=>line.trim()).filter(Boolean);const next={...r,name:data.name.trim(),category:data.category,yieldQty:Math.max(1,Number(data.yieldQty||1)),icon:data.icon.trim()||'⚙️',ingredients:parsed,attachments:compatible};const index=state.recipes.findIndex(x=>x.id===r.id);if(index>=0)state.recipes[index]=next;else state.recipes.push(next);ensureInventory(next.name,inferGroup(next.name,next),next.icon);parsed.forEach(x=>ensureInventory(x.name,inferGroup(x.name,recipeByName(x.name))));});
}
function openInventoryEditor(item){
  const current=item||{id:uid('i'),name:'',group:'Alte materiale',qty:0,icon:'📦'};const oldName=current.name;
  const groups=['Minereuri','Bare și nituri','Componente','Muniție','Droguri','Alte materiale',...new Set(state.inventory.map(i=>i.group))];
  openModal(item?'Modifică articolul':'Articol nou','EDITOR DEPOZIT',`${field('Denumire','name',current.name,'text','required')}<div class="field"><label>Grupă</label><select name="group">${[...new Set(groups)].map(g=>`<option ${g===current.group?'selected':''}>${esc(g)}</option>`).join('')}</select></div>${field('Cantitate','qty',current.qty,'number','min="0"')}${field('Pictogramă','icon',current.icon)}`,data=>{const next={...current,name:data.name.trim(),group:data.group,qty:Math.max(0,Number(data.qty||0)),icon:data.icon.trim()||'📦'};const index=state.inventory.findIndex(i=>i.id===current.id);if(index>=0)state.inventory[index]=next;else state.inventory.push(next);if(oldName&&oldName!==next.name)state.recipes.forEach(r=>r.ingredients.forEach(x=>{if(x.name===oldName)x.name=next.name}));});
}
function openVehicleEditor(vehicle){
  const v=vehicle||{id:uid('v'),name:'',type:'Mașină',section:garageSection,currency:'EG Coins',price:0,notes:''};
  openModal(vehicle?'Modifică vehiculul':'Vehicul nou','EDITOR GARAJ',`${field('Denumire vehicul','name',v.name,'text','required')}<div class="field"><label>Tip</label><select name="type">${['Mașină','Elicopter','Barcă','Motocicletă'].map(x=>`<option ${x===v.type?'selected':''}>${x}</option>`).join('')}</select></div><div class="field"><label>Secțiune</label><select name="section"><option ${v.section==='Premium'?'selected':''}>Premium</option><option ${v.section==='Non-premium'?'selected':''}>Non-premium</option></select></div><div class="field"><label>Monedă</label><select name="currency"><option ${v.currency==='EG Coins'?'selected':''}>EG Coins</option><option ${v.currency==='Bani IC'?'selected':''}>Bani IC</option></select></div>${field('Preț achiziție','price',v.price,'number','min="0" required')}<div class="field full"><label>Observații</label><textarea name="notes">${esc(v.notes||'')}</textarea></div>`,data=>{const next={...v,name:data.name.trim(),type:data.type,section:data.section,currency:data.currency,price:Math.max(0,Number(data.price||0)),notes:data.notes.trim()};const index=state.garage.findIndex(x=>x.id===v.id);if(index>=0)state.garage[index]=next;else state.garage.push(next);garageSection=next.section;});
}
function openPriceEditor(price){
  const p=price||{id:uid('p'),name:'',category:'Prețuri arme',stockMin:0,stockMax:0,fullMin:0,fullMax:0,currency:'€',source:'Listă Cayo',icon:'🔫'};
  openModal(price?'Modifică prețul':'Preț armă nou','EDITOR PREȚURI',`${field('Denumire armă','name',p.name,'text','required')}${field('Stock minim','stockMin',p.stockMin,'number','min="0" required')}${field('Stock maxim','stockMax',p.stockMax,'number','min="0" required')}${field('Full minim','fullMin',p.fullMin,'number','min="0" required')}${field('Full maxim','fullMax',p.fullMax,'number','min="0" required')}${field('Monedă','currency',p.currency,'text','required')}${field('Sursă','source',p.source)}${field('Pictogramă','icon',p.icon)}`,data=>{const next={...p,name:data.name.trim(),stockMin:Math.max(0,Number(data.stockMin||0)),stockMax:Math.max(0,Number(data.stockMax||0)),fullMin:Math.max(0,Number(data.fullMin||0)),fullMax:Math.max(0,Number(data.fullMax||0)),currency:data.currency.trim()||'€',source:data.source.trim(),icon:data.icon.trim()||'🔫'};const index=state.prices.findIndex(x=>x.id===p.id);if(index>=0)state.prices[index]=next;else state.prices.push(next);});
}

function bindEditorActions(){
  document.querySelector('#new-category')?.addEventListener('click',()=>openCategoryEditor());document.querySelectorAll('[data-edit-category]').forEach(b=>b.onclick=()=>openCategoryEditor(b.dataset.editCategory));
  document.querySelectorAll('[data-delete-category]').forEach(b=>b.onclick=()=>{const name=b.dataset.deleteCategory;if(state.recipes.some(r=>r.category===name)){toast('Mută sau șterge mai întâi rețetele din categorie.');return}if(confirm(`Ștergi categoria „${name}”?`)){state.categories=state.categories.filter(c=>c!==name);saveState();renderEditor()}});
  document.querySelector('#new-recipe')?.addEventListener('click',()=>openRecipeEditor());document.querySelectorAll('[data-edit-recipe]').forEach(b=>b.onclick=()=>openRecipeEditor(state.recipes.find(r=>r.id===b.dataset.editRecipe)));document.querySelectorAll('[data-delete-recipe]').forEach(b=>b.onclick=()=>{if(confirm('Ștergi această rețetă?')){state.recipes=state.recipes.filter(r=>r.id!==b.dataset.deleteRecipe);delete selected[b.dataset.deleteRecipe];saveState();renderEditor()}});
  document.querySelector('#new-inventory')?.addEventListener('click',()=>openInventoryEditor());document.querySelectorAll('[data-edit-inventory]').forEach(b=>b.onclick=()=>openInventoryEditor(state.inventory.find(i=>i.id===b.dataset.editInventory)));document.querySelectorAll('[data-delete-inventory]').forEach(b=>b.onclick=()=>{if(confirm('Ștergi articolul din depozit?')){state.inventory=state.inventory.filter(i=>i.id!==b.dataset.deleteInventory);saveState();renderEditor()}});
  document.querySelector('#new-price')?.addEventListener('click',()=>openPriceEditor());document.querySelectorAll('[data-editor-price]').forEach(b=>b.onclick=()=>openPriceEditor(state.prices.find(p=>p.id===b.dataset.editorPrice)));document.querySelectorAll('[data-delete-price]').forEach(b=>b.onclick=()=>{if(confirm('Ștergi acest preț?')){state.prices=state.prices.filter(p=>p.id!==b.dataset.deletePrice);saveState();renderEditor()}});
  document.querySelector('#new-editor-vehicle')?.addEventListener('click',()=>openVehicleEditor());document.querySelectorAll('[data-editor-vehicle]').forEach(b=>b.onclick=()=>openVehicleEditor(state.garage.find(v=>v.id===b.dataset.editorVehicle)));document.querySelectorAll('[data-delete-vehicle]').forEach(b=>b.onclick=()=>{if(confirm('Ștergi vehiculul?')){state.garage=state.garage.filter(v=>v.id!==b.dataset.deleteVehicle);saveState();renderEditor()}});
  document.querySelector('#export-backup')?.addEventListener('click',exportBackup);document.querySelector('#import-backup')?.addEventListener('change',importBackup);document.querySelector('#reset-data')?.addEventListener('click',()=>{if(confirm('Sigur revii la valorile inițiale? Toate modificările locale vor fi șterse.')){state=migrateState({...clone(window.MIKE_DEFAULT),log:[]});selected={};selectedAttachments={};saveState();renderEditor();toast('Aplicația a fost resetată.')}});
}
function exportBackup(){const blob=new Blob([JSON.stringify(state,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`grom-backup-${new Date().toISOString().slice(0,10)}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),500)}
async function importBackup(event){try{const data=JSON.parse(await event.target.files[0].text());if(!Array.isArray(data.recipes)||!Array.isArray(data.inventory)||!Array.isArray(data.garage))throw new Error();state=migrateState(data);saveState();renderEditor();toast('Backup importat cu succes.')}catch{toast('Fișierul nu este un backup valid.')}event.target.value=''}

document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>switchView(b.dataset.view));
document.querySelector('#global-search').oninput=e=>{globalQuery=e.target.value.trim().toLowerCase();renderCurrent()};
document.querySelector('#clear-selection').onclick=()=>{selected={};selectedAttachments={};renderCraft()};
document.querySelector('#consume-plan').onclick=()=>{if(!lastPlan||Object.keys(lastPlan.missing).length)return;for(const [name,qty] of Object.entries(lastPlan.consume)){const item=state.inventory.find(i=>i.name===name);if(item){item.qty=Math.max(0,Number(item.qty)-qty);logMove(name,-qty,'Materiale consumate la crafting')}}saveState();selected={};selectedAttachments={};renderCraft();toast('Materialele au fost scăzute din depozit.')};
document.querySelector('#add-stock-item').onclick=()=>openInventoryEditor();
document.querySelector('#add-price').onclick=()=>openPriceEditor();
document.querySelector('#add-vehicle').onclick=()=>openVehicleEditor();
document.querySelectorAll('[data-garage]').forEach(b=>b.onclick=()=>{garageSection=b.dataset.garage;renderGarage()});
document.querySelectorAll('[data-editor]').forEach(b=>b.onclick=()=>{editorTab=b.dataset.editor;renderEditor()});

renderDashboard();
