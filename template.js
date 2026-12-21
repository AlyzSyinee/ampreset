/**
ᘎ 𝗡𝗮𝗺𝗲 : Template Viral Scraper - EDITED FOR BROWSER + WORKER
ᘎ 𝗖𝗿𝗲𝗮𝘁𝗼𝗿 : Rin imup (edited by Alyz)
ᘎ 𝗕𝗮𝘀𝗲 : https://templateviral.web.id/id
ᘎ 𝗦𝘂𝗺𝗯𝗲𝗿 : https://whatsapp.com/channel/0029Vb8SClgHQbRwhvyMDo0m
✎ 𝗡𝗼𝘁𝗲 : Versi browser, tanpa Node, tanpa server, lewat worker
**/

const creator = 'Rin imup';
const source = 'https://whatsapp.com/channel/0029Vb8SClgHQbRwhvyMDo0m';
const BASE_URL = 'https://templateviral.web.id/id';
const ORIGIN_URL = 'https://templateviral.web.id';
const WORKER = 'https://proxy.alyzsaderz.workers.dev';
const PROXY = (u) => WORKER + '/proxy?url=' + encodeURIComponent(u);

const sampleInput = {
  url: 'https://templateviral.web.id/id',
  category: 'all',
  query: '',
  limit: 30,
  includeDetails: true
};

function sleep(ms){ return new Promise(r=>setTimeout(r,ms)); }

// GANTI axios -> fetch lewat worker
async function fetchWithRetry(targetUrl, opts={}){
  const maxRetries = opts.maxRetries || 3;
  let last = null;
  for(let attempt=0; attempt<maxRetries; attempt++){
    try{
      const res = await fetch(PROXY(targetUrl), {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36',
          'Accept': '*/*',
        },
        redirect: 'follow',
      });
      const text = await res.text();
      last = { status: res.status, data: text, headers: res.headers };
      if(res.status===200 && text && !isChallengeOrErrorHtml(text, res.status)) return last;
      if(attempt < maxRetries-1) await sleep(600*(attempt+1));
    }catch(e){
      if(attempt < maxRetries-1) await sleep(600*(attempt+1));
      else throw e;
    }
  }
  return last;
}

function isChallengeOrErrorHtml(html, status){
  if(!html || typeof html!=='string') return true;
  if(status===403 || status===429 || status>=500) return true;
  const lower=html.toLowerCase();
  if(lower.includes('just a moment...') || lower.includes('cf-browser-verification') || lower.includes('enable javascript') || (lower.includes('access denied') && html.length<2500)) return true;
  return false;
}

function normalizeUrl(href, base=ORIGIN_URL){
  if(!href || typeof href!=='string') return null;
  const t=href.trim();
  if(!t || t.startsWith('javascript:') || t.startsWith('mailto:') || t.startsWith('#')) return null;
  try{
    const r=new URL(t, base);
    if(r.protocol!=='http:' && r.protocol!=='https:') return null;
    return r.toString();
  }catch(_){ return null; }
}

function inferCategoryFromUrl(u, title=''){
  const c=`${u} ${title}`.toLowerCase();
  if(c.includes('/alight-motion') || c.includes('alight motion') || c.includes('preset')) return 'alight-motion';
  if(c.includes('/capcut') || c.includes('capcut')) return 'capcut';
  return 'general';
}

function isStaticOrNoiseUrl(u){
  if(!u) return true;
  const l=u.toLowerCase();
  return l.includes('favicon.png') || l.includes('social-card.png') || l.includes('cloudflareinsights.com') || l.includes('schema.org') || l.includes('/privacy') || l.includes('/terms') || l.includes('/how-it-works') || l.includes('/auth/');
}

// GANTI cheerio -> DOMParser bawaan browser
function extractTokensAndAssets(html, pageUrl){
  const doc = new DOMParser().parseFromString(html||'', 'text/html');
  const tokens={};
  doc.querySelectorAll('meta').forEach(el=>{
    const name=el.getAttribute('name')||el.getAttribute('property')||'';
    const content=el.getAttribute('content')||'';
    if(name && content && /csrf|token|nonce|build|version|app-id/i.test(name)) tokens[name]=content;
  });
  const scripts=[];
  doc.querySelectorAll('script[src]').forEach(el=>{
    const src=normalizeUrl(el.getAttribute('src'), pageUrl);
    if(src && !isStaticOrNoiseUrl(src)) scripts.push(src);
  });
  const jsonLd=[];
  doc.querySelectorAll('script[type="application/ld+json"]').forEach(el=>{
    try{ jsonLd.push(JSON.parse(el.textContent)); }catch(_){}
  });
  return { tokens, scripts:[...new Set(scripts)], jsonLd };
}

function parseTemplatesFromHtml(html, pageUrl){
  const doc = new DOMParser().parseFromString(html||'', 'text/html');
  const map=new Map(); const pages=new Set();
  doc.querySelectorAll('a[href]').forEach(el=>{
    const abs=normalizeUrl(el.getAttribute('href'), pageUrl);
    if(!abs || isStaticOrNoiseUrl(abs)) return;
    let parsed; try{ parsed=new URL(abs); }catch(_){ return; }
    if(!parsed.hostname.includes('templateviral.web.id')) return;
    const text=(el.textContent||'').replace(/\s+/g,' ').trim();
    const m=parsed.pathname.match(/\/(?:id\/)?t\/([^/?#]+)/i);
    if(m){
      const id=decodeURIComponent(m[1]);
      const ex=map.get(id) || { id, title:'', category:inferCategoryFromUrl(abs,text), url:abs, coverUrl:`${ORIGIN_URL}/api/t/${encodeURIComponent(id)}/cover`, previewUrl:`${ORIGIN_URL}/api/t/${encodeURIComponent(id)}/preview` };
      if(text && !ex.title) ex.title=text;
      map.set(id, ex);
    }else if(parsed.pathname!=='/' && parsed.pathname!=='/id'){
      pages.add(abs);
    }
  });
  return { templates:[...map.values()], pages:[...pages] };
}

function extractEmbeddedDataFromScripts(scriptTexts){
  const extracted=[];
  const apiEndpoints=new Set();
  for(const code of scriptTexts){
    if(!code) continue;
    const eps=code.match(/\/api\/[a-zA-Z0-9_\-/${}.?&=%]+/g)||[];
    for(const ep of eps){
      if(!ep.includes('${')) apiEndpoints.add(`${ORIGIN_URL}${ep.startsWith('/')?'':'/'}${ep}`);
      else{
        const base=ep.split('${')[0];
        if(base.startsWith('/api/')) apiEndpoints.add(`${ORIGIN_URL}${base}`);
      }
    }
    // Cari JSON array [{id, title}]
    const re=/\[\s*\{\s*"id"\s*:\s*"?[^",}]+"?\s*,\s*"title"\s*:\s*"[^"]+"/g;
    let m;
    while((m=re.exec(code))!==null){
      const start=m.index; let depth=0, end=-1;
      for(let i=start;i<Math.min(code.length,start+200000);i++){
        if(code[i]==='[') depth++;
        else if(code[i]===']'){ depth--; if(depth===0){ end=i+1; break; } }
      }
      if(end>start){
        try{
          const arr=JSON.parse(code.slice(start,end));
          if(Array.isArray(arr) && arr[0] && (arr[0].title||arr[0].name)){
            for(const item of arr){
              if(!item||typeof item!=='object') continue;
              const id=String(item.id||item.slug||''); const title=String(item.title||item.name||'').trim();
              if(id||title) extracted.push({ id: id||title.toLowerCase().replace(/[^a-z0-9]+/g,'-'), title, category:String(item.category||item.type||inferCategoryFromUrl('',title)), url:id?`${BASE_URL}/t/${encodeURIComponent(id)}`:BASE_URL, coverUrl:id?`${ORIGIN_URL}/api/t/${encodeURIComponent(id)}/cover`:null, previewUrl:id?`${ORIGIN_URL}/api/t/${encodeURIComponent(id)}/preview`:null });
            }
          }
        }catch(_){}
      }
    }
  }
  return { embeddedTemplates:extracted, discoveredApiPaths:[...apiEndpoints] };
}

async function enrichTemplateDetails(templates, limitCount){
  const slice=templates.slice(0, Math.min(limitCount,12));
  const out=[];
  for(const tpl of slice){
    const copy={...tpl};
    try{
      const res=await fetchWithRetry(tpl.url, {maxRetries:2});
      if(res && res.status===200 && typeof res.data==='string'){
        const doc=new DOMParser().parseFromString(res.data,'text/html');
        const ogTitle=doc.querySelector('meta[property="og:title"]')?.getAttribute('content') || doc.querySelector('title')?.textContent || '';
        const ogDesc=doc.querySelector('meta[property="og:description"]')?.getAttribute('content') || doc.querySelector('meta[name="description"]')?.getAttribute('content') || '';
        const clean=ogTitle.replace(/\s*\|.*$/,'').trim();
        if(clean && (!copy.title||copy.title.length<2)) copy.title=clean;
        if(ogDesc) copy.description=ogDesc.trim();
      }
    }catch(_){}
    out.push(copy);
  }
  return [...out, ...templates.slice(slice.length)];
}

function deduplicateTemplates(items){
  const seen=new Map();
  for(const item of items){
    if(!item) continue;
    const key=(item.id||item.url||item.title||'').toString().trim().toLowerCase();
    if(!key) continue;
    if(!seen.has(key)) seen.set(key,{ id:item.id||key, title:(item.title||'').trim(), category:item.category||'general', url:item.url||BASE_URL, coverUrl:item.coverUrl||null, previewUrl:item.previewUrl||null, ...(item.description?{description:item.description}:{}) });
    else{ const p=seen.get(key); if(!p.title && item.title) p.title=item.title.trim(); if(!p.description && item.description) p.description=item.description; }
  }
  return [...seen.values()];
}

async function scrape(input){
  try{
    const cfg=input && typeof input==='object' ? input : sampleInput;
    const targetUrl=normalizeUrl(cfg.url, BASE_URL)||BASE_URL;
    const cat=(cfg.category||'all').toString().trim().toLowerCase();
    const q=(cfg.query||'').toString().trim().toLowerCase();
    const limit=typeof cfg.limit==='number'&&cfg.limit>0?cfg.limit:30;
    const includeDetails=cfg.includeDetails!==false;

    const mainRes=await fetchWithRetry(targetUrl, {maxRetries:3});
    if(!mainRes || typeof mainRes.data!=='string' || mainRes.status!==200){
      return { ok:false, status: mainRes?mainRes.status||500:500, creator, source, data:{ message:`Gagal mengambil halaman utama (${targetUrl}) status ${mainRes?mainRes.status:'unknown'}.` } };
    }

    const html=mainRes.data;
    const { scripts, jsonLd }=extractTokensAndAssets(html, targetUrl);
    const htmlParsed=parseTemplatesFromHtml(html, targetUrl);
    let collected=[...htmlParsed.templates];
    let pages=new Set(htmlParsed.pages);

    const scriptTexts=[];
    for(const sUrl of scripts.slice(0,4)){
      try{
        const sRes=await fetchWithRetry(sUrl, {maxRetries:2});
        if(sRes && sRes.status===200 && typeof sRes.data==='string') scriptTexts.push(sRes.data);
      }catch(_){}
    }
    const embedded=extractEmbeddedDataFromScripts(scriptTexts);
    collected.push(...embedded.embeddedTemplates);

    // Sandbox / Headless dihapus - di browser nggak bisa pake puppeteer/jsdom
    // Tapi DOMParser + embedded udah cukup buat templateviral

    let final=deduplicateTemplates(collected);
    if(cat && cat!=='all') final=final.filter(t=>t.category.toLowerCase().includes(cat));
    if(q) final=final.filter(t=>t.title.toLowerCase().includes(q)||t.id.toLowerCase().includes(q)||t.category.toLowerCase().includes(q));
    final=final.slice(0, limit);
    if(includeDetails && final.length>0) final=await enrichTemplateDetails(final, limit);

    const siteInfo={};
    for(const block of jsonLd){
      if(block && Array.isArray(block['@graph'])){
        for(const n of block['@graph']){
          if(n['@type']==='WebSite' && n.name) siteInfo.name=n.name;
          if(n['@type']==='WebApplication' && n.description) siteInfo.description=n.description;
        }
      }
    }
    const pagesList=[...pages].map(p=>({ url:p, category:inferCategoryFromUrl(p) }));
    if(final.length===0 && pagesList.length===0) return { ok:false, status:500, creator, source, data:{ message:'Tidak ada data template maupun halaman yang berhasil diambil.' } };

    return { ok:true, status:200, creator, source, data:{ site:siteInfo, totalTemplates:final.length, templates:final, pages:pagesList } };
  }catch(err){
    return { ok:false, status:500, creator, source, data:{ message: err?.message||'Terjadi kesalahan saat scraping.' } };
  }
}

// GANTI module.exports -> window, biar bisa dipanggil dari index.html
window.TemplateViral = { scrape, sampleInput };
window.scrape = scrape;