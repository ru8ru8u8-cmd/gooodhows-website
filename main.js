const config = window.GOOODHOWS_CONFIG
const state = { articles: [], threads: [], period: 'recent', metric: 'views' }
async function loadFaq() {
  const response = await fetch(`${config.supabaseUrl}/rest/v1/website_faq?select=id,question,answer,source_url&visible=eq.true&order=sort_order.asc,id.asc`, { headers: { apikey: config.publishableKey } })
  if (!response.ok) return
  const rows = await response.json()
  const root = document.querySelector('#home-faq')
  if (!rows.length) return
  root.replaceChildren(...rows.map((row, index) => {
    const item = document.createElement('details')
    item.className = 'faq-item'
    const summary = document.createElement('summary')
    const number = document.createElement('span')
    number.className = 'faq-number'; number.textContent = `Q${index + 1}`
    const question = document.createElement('strong')
    question.textContent = row.question
    const icon = document.createElement('span')
    icon.className = 'faq-toggle'; icon.setAttribute('aria-hidden', 'true'); icon.textContent = '＋'
    summary.append(number, question, icon)
    const amark = document.createElement('span')
    amark.className = 'faq-letter'; amark.textContent = 'A'
    const answer = document.createElement('p')
    answer.textContent = row.answer
    const answerWrap = document.createElement('div')
    answerWrap.className = 'faq-answer'
    answerWrap.append(amark, answer)
    item.append(summary, answerWrap)
    if (row.source_url) {
      try {
        const url = new URL(row.source_url)
        if (url.protocol === 'https:') {
          const link = document.createElement('a')
          link.href = url.href; link.target = '_blank'; link.rel = 'noopener noreferrer'; link.textContent = '參考資料 ↗'
          item.append(link)
        }
      } catch {}
    }
    return item
  }))
}
loadFaq().catch(() => {})

async function publishedArticles() {
  const response = await fetch(`${config.supabaseUrl}/rest/v1/website_articles?select=post_id,slug,title,body,image_url,category,tags,original_permalink,threads_published_at,views,likes,metrics_updated_at,featured,published_at&visible=eq.true&order=threads_published_at.desc&limit=200`, {
    headers: { apikey: config.publishableKey }
  })
  if (!response.ok) throw new Error('目前無法讀取文章')
  return response.json()
}

async function threadsRanking() {
  const response = await fetch(`${config.supabaseUrl}/rest/v1/website_threads_ranking?select=post_id,title,threads_url,threads_published_at,views,likes,metrics_updated_at&order=threads_published_at.desc&limit=200`, {
    headers: { apikey: config.publishableKey }
  })
  if (!response.ok) throw new Error('目前無法讀取 Threads 排行')
  return response.json()
}

async function heroSlides() {
  const response = await fetch(`${config.supabaseUrl}/rest/v1/website_hero_slides?select=id,kind,article_post_id,image_url,alt_text,caption,sort_order&visible=eq.true&order=sort_order.asc,id.asc`, {
    headers: { apikey: config.publishableKey }
  })
  if (!response.ok) return []
  return response.json()
}

let activeHero = 0
let heroItems = []
function showHero(index) {
  activeHero = (index + heroItems.length) % heroItems.length
  const item = heroItems[activeHero]
  const img = document.querySelector('#hero-slide-image')
  img.src = item.image
  img.alt = item.alt_text
  const caption = document.querySelector('#hero-slide-caption')
  caption.textContent = item.caption || ''
  caption.hidden = !item.caption
  const link = document.querySelector('#hero-slide-link')
  link.hidden = !item.href
  if (item.href) link.href = item.href
  const position = document.querySelector('#hero-slide-position')
  position.textContent = `${activeHero + 1} / ${heroItems.length}`
}
function renderHero(slides) {
  const articles = new Map(state.articles.filter(article => article.visible !== false).map(article => [article.post_id, article]))
  heroItems = slides.map(slide => {
    const article = slide.kind === 'article' ? articles.get(slide.article_post_id) : null
    if (slide.kind === 'article' && (!article || !article.image_url)) return null
    return { image: slide.kind === 'article' ? article.image_url : slide.image_url,
      alt_text: slide.alt_text, caption: slide.caption,
      href: article ? `article.html?slug=${encodeURIComponent(article.slug)}` : null }
  }).filter(Boolean)
  if (!heroItems.length) return
  const multiple = heroItems.length > 1
  document.querySelectorAll('.hero-slide-arrow').forEach(button => { button.hidden = !multiple })
  document.querySelector('#hero-slide-position').hidden = !multiple
  showHero(0)
}
const hero = document.querySelector('#hero-slideshow')
hero.querySelector('.hero-slide-prev').addEventListener('click', () => showHero(activeHero - 1))
hero.querySelector('.hero-slide-next').addEventListener('click', () => showHero(activeHero + 1))
let touchStartX = null
hero.addEventListener('touchstart', event => { touchStartX = event.changedTouches[0].screenX }, { passive: true })
hero.addEventListener('touchend', event => {
  if (touchStartX === null || heroItems.length < 2) return
  const distance = event.changedTouches[0].screenX - touchStartX
  if (Math.abs(distance) > 50) showHero(activeHero + (distance < 0 ? 1 : -1))
  touchStartX = null
}, { passive: true })

function date(value) {
  return value ? new Intl.DateTimeFormat('zh-TW', { timeZone: 'Asia/Taipei', year: 'numeric', month: 'short', day: 'numeric' }).format(new Date(value)) : ''
}

function storyCard(article) {
  const link = document.createElement('a')
  link.className = 'story-card'
  link.href = `article.html?slug=${encodeURIComponent(article.slug)}`
  const image = document.createElement('div')
  image.className = 'story-card-image'
  if (article.image_url) {
    const img = document.createElement('img')
    img.src = article.image_url
    img.alt = ''
    img.loading = 'lazy'
    image.append(img)
  } else image.textContent = '⌂'
  const tags = document.createElement('span')
  tags.className = 'story-card-tags'
  tags.textContent = [article.category, ...(article.tags || [])].filter(Boolean).join('、')
  const title = document.createElement('strong')
  title.textContent = article.title
  const meta = document.createElement('span')
  meta.className = 'story-card-meta'
  meta.textContent = `${date(article.threads_published_at || article.published_at)} · 更好拾光`
  const summary = document.createElement('p')
  summary.className = 'story-card-summary'
  const excerpt = StoryBlocks.visibleText(article.body || '').replace(/\s+/g, ' ').trim() || '故事簡介待補'
  summary.textContent = excerpt.length > 75 ? `${excerpt.slice(0, 75).trimEnd()}…` : excerpt
  link.append(image, tags, title, meta, summary)
  return link
}

function renderFeatured() {
  const track = document.querySelector('#featured-stories .featured-track')
  const picked = state.articles.filter((article) => article.featured).slice(0, 8)
  const pages = [0, 1].map((pageIndex) => {
    const page = document.createElement('div')
    page.className = 'featured-page'
    for (let index = pageIndex * 4; index < pageIndex * 4 + 4; index++) {
      if (picked[index]) {
        page.append(storyCard(picked[index]))
      } else {
        const placeholder = document.createElement('div')
        placeholder.className = 'story-placeholder'
        const image = document.createElement('div')
        image.className = 'story-placeholder-image'
        const tags = document.createElement('span')
        tags.className = 'story-card-tags'
        tags.textContent = '標籤待補'
        const title = document.createElement('strong')
        title.textContent = '文章標題待補'
        const meta = document.createElement('span')
        meta.className = 'story-card-meta'
        meta.textContent = '日期待補 · 更好拾光'
        const summary = document.createElement('p')
        summary.className = 'story-card-summary'
        summary.textContent = '故事簡介待補'
        placeholder.append(image, tags, title, meta, summary)
        page.append(placeholder)
      }
    }
    return page
  })
  track.replaceChildren(...pages)
}

const featuredViewport = document.querySelector('#featured-stories')
const featuredDots = [...document.querySelectorAll('[data-featured-page]')]
function setFeaturedPage(page) {
  featuredDots.forEach((dot, index) => {
    const active = index === page
    dot.classList.toggle('active', active)
    dot.setAttribute('aria-pressed', String(active))
  })
}
featuredDots.forEach((dot, index) => dot.addEventListener('click', () => {
  featuredViewport.scrollTo({ left: featuredViewport.clientWidth * index, behavior: 'smooth' })
  setFeaturedPage(index)
}))
featuredViewport.addEventListener('scroll', () => {
  setFeaturedPage(Math.min(1, Math.round(featuredViewport.scrollLeft / featuredViewport.clientWidth)))
}, { passive: true })

function renderRanking() {
  const root = document.querySelector('#ranking-list')
  const cutoff = Date.now() - 30 * 86400000
  const rows = state.threads
    .filter((article) => state.period === 'all' || (article.threads_published_at && Date.parse(article.threads_published_at) >= cutoff))
    .filter((article) => article[state.metric] != null)
    .sort((a, b) => b[state.metric] - a[state.metric])
    .slice(0, 5)
  if (!rows.length) {
    root.className = 'ranking-empty'
    root.replaceChildren()
    const message = document.createElement('p')
    message.textContent = '這個期間目前沒有 Threads 貼文與數據'
    root.append(message)
    return
  }
  root.className = 'ranking-rows'
  const header = document.createElement('div')
  header.className = 'ranking-header'
  for (const label of ['名次', 'Threads 貼文', state.metric === 'views' ? '瀏覽數' : '愛心數', '數據更新日期']) {
    const cell = document.createElement('span')
    cell.textContent = label
    header.append(cell)
  }
  root.replaceChildren(header, ...rows.map((article, index) => {
    const link = document.createElement('a')
    link.href = article.threads_url
    link.target = '_blank'
    link.rel = 'noopener noreferrer'
    const no = document.createElement('b')
    no.textContent = String(index + 1).padStart(2, '0')
    const title = document.createElement('span')
    title.textContent = article.title
    const count = document.createElement('strong')
    count.textContent = new Intl.NumberFormat('zh-TW').format(article[state.metric])
    const updated = document.createElement('small')
    updated.textContent = article.metrics_updated_at
      ? `更新 ${new Intl.DateTimeFormat('zh-TW', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(article.metrics_updated_at))}`
      : '尚未更新'
    link.append(no, title, count, updated)
    return link
  }))
}

document.querySelectorAll('.segmented button').forEach((button) => {
  button.addEventListener('click', () => {
    const group = button.dataset.group
    state[group] = button.dataset.value
    document.querySelectorAll(`.segmented button[data-group="${group}"]`).forEach((item) => {
      const selected = item === button
      item.classList.toggle('active', selected)
      item.setAttribute('aria-pressed', String(selected))
    })
    renderRanking()
  })
})

publishedArticles().then((articles) => {
  state.articles = articles
  renderFeatured()
  heroSlides().then(renderHero).catch(() => {})
}).catch(() => {})

threadsRanking().then((posts) => {
  state.threads = posts
  renderRanking()
}).catch(() => {
  document.querySelector('#ranking-list').textContent = '目前無法讀取排行，請稍後再試'
})
