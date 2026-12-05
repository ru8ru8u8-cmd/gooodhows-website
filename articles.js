const cfg = window.GOOODHOWS_CONFIG
const params = new URLSearchParams(location.search)
const category = params.get('category')
const slug = params.get('slug')
const formatDate = value => value ? new Intl.DateTimeFormat('zh-TW',{timeZone:'Asia/Taipei',year:'numeric',month:'long',day:'numeric'}).format(new Date(value)) : ''

async function readArticles() {
  const query = new URLSearchParams({select:'post_id,slug,title,body,image_url,category,tags,original_permalink,threads_published_at,views,likes,metrics_updated_at,published_at',visible:'eq.true',order:'threads_published_at.desc'})
  if (slug) query.set('slug',`eq.${slug}`)
  if (category && ['房子與人','都更現場','都更白話說','產業觀察'].includes(category)) query.set('category',`eq.${category}`)
  const response = await fetch(`${cfg.supabaseUrl}/rest/v1/website_articles?${query}`,{headers:{apikey:cfg.publishableKey}})
  if (!response.ok) throw new Error('讀取失敗')
  return response.json()
}

function element(tag,text,className) { const el=document.createElement(tag); el.textContent=text; if(className) el.className=className; return el }

function articleExcerpt(article) {
  const summary=StoryBlocks.visibleText(article.body).replace(/\s+/g,' ').trim()
  return summary.length>90?`${summary.slice(0,90).trimEnd()}…`:summary
}
function renderAside(items){
  const root=document.querySelector('#stories-aside-list')
  const heading=document.querySelector('#stories-aside-title')
  const intro=document.querySelector('#stories-aside-intro')
  if(!items.length){root.replaceChildren();return}
  heading.textContent='最新上架'
  intro.hidden=true
  const recent=[...items].sort((a,b)=>Date.parse(b.published_at||b.threads_published_at)-Date.parse(a.published_at||a.threads_published_at)).slice(0,4)
  root.replaceChildren(...recent.map(article=>{
    const link=document.createElement('a');link.className='stories-aside-item';link.href=`article.html?slug=${encodeURIComponent(article.slug)}`
    const cover=document.createElement('div');cover.className='stories-aside-cover'
    if(article.image_url){const img=document.createElement('img');img.src=article.image_url;img.alt='';img.loading='lazy';cover.append(img)}
    else cover.textContent='⌂'
    const copy=document.createElement('span')
    copy.append(element('strong',article.title),element('small',formatDate(article.published_at||article.threads_published_at)))
    link.append(cover,copy);return link
  }))
}
function renderList(items) {
  const root=document.querySelector('#article-list')
  document.querySelectorAll('.category-nav a').forEach(link=>{
    const selected=(new URL(link.href).searchParams.get('category')||null)===category
    link.classList.toggle('active',selected)
    if(selected)link.setAttribute('aria-current','page')
  })
  renderAside(items)
  if (!items.length) {
    root.replaceChildren(...Array.from({length:4},()=>{
      const card=element('div','','article-placeholder')
      card.append(element('div','','article-placeholder-cover'),element('small','標籤待補'),element('strong','文章標題待補'),element('time','日期待補 · 更好拾光'),element('p','故事簡介待補','article-tile-excerpt'))
      return card
    }))
    return
  }
  root.replaceChildren(...items.map(a=>{
    const link=document.createElement('a');link.className='article-tile';link.href=`article.html?slug=${encodeURIComponent(a.slug)}`
    const cover=element('div',a.image_url?'':'⌂','article-tile-cover')
    if(a.image_url){const image=document.createElement('img');image.src=a.image_url;image.alt='';image.loading='lazy';cover.append(image)}
    const excerpt=articleExcerpt(a)
    link.append(cover,element('small',[a.category,...(a.tags||[])].filter(Boolean).join('、')),element('strong',a.title),element('time',`${formatDate(a.threads_published_at||a.published_at)} · 更好拾光`),element('p',excerpt||'故事簡介待補','article-tile-excerpt'))
    return link
  }))
}

function renderArticle(a) {
  const root=document.querySelector('#article-content')
  if(!a){root.replaceChildren(element('h1','找不到這篇故事'));return}
  document.title=`${a.title}｜更好拾光`
  const header=document.createElement('div');header.className='article-title'
  header.append(element('span',`${a.category} · ${formatDate(a.threads_published_at)}`,'section-index'),element('h1',a.title))
  const body=document.createElement('div');body.className='article-body article-prose';StoryBlocks.renderBody(a.body,body)
  root.replaceChildren(header)
  if(a.image_url){const img=document.createElement('img');img.src=a.image_url;img.alt='文章封面';img.className='article-cover';root.append(img)}
  root.append(body)
  const stats=document.createElement('div');stats.className='article-stats'
  const number=n=>n==null?'尚無數據':new Intl.NumberFormat('zh-TW').format(n)
  stats.append(element('span',`瀏覽 ${number(a.views)}`),element('span',`愛心 ${number(a.likes)}`),element('small',`數據更新 ${formatDate(a.metrics_updated_at) || '尚未同步'}`))
  root.append(stats)
  if(a.original_permalink){const original=document.createElement('a');original.href=a.original_permalink;original.target='_blank';original.rel='noopener noreferrer';original.className='text-link';original.textContent='前往 Threads 原貼文 ↗';root.append(original)}
  const share=document.createElement('button');share.type='button';share.className='share-button';share.textContent='分享這篇故事 ↗'
  share.addEventListener('click',async()=>{if(navigator.share){try{await navigator.share({title:a.title,url:location.href})}catch{}}else{await navigator.clipboard.writeText(location.href);share.textContent='連結已複製'}})
  root.append(share)
}

readArticles().then(items=>slug?renderArticle(items[0]):renderList(items)).catch(()=>{const root=document.querySelector('#article-content')||document.querySelector('#article-list');root.textContent='目前無法讀取文章，請稍後再試'})
