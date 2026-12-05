const heroDb = window.supabase.createClient(window.GOOODHOWS_CONFIG.supabaseUrl, window.GOOODHOWS_CONFIG.publishableKey)
const heroMessage = document.querySelector('#hero-admin-message')
const heroForm = document.querySelector('#hero-admin-form')
let heroArticles = []
function heroStatus(text) { heroMessage.textContent = text }
function heroField(name) { return heroForm.elements.namedItem(name) }
async function uploadHeroPhoto(file) {
  if (!file) return null
  const formats = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/avif': 'avif' }
  if (!formats[file.type]) throw new Error('請選擇 JPG、PNG、WebP 或 AVIF 圖片')
  if (file.size > 10 * 1024 * 1024) throw new Error('照片不能超過 10 MB')
  const path = `hero/${crypto.randomUUID()}.${formats[file.type]}`
  const { error } = await heroDb.storage.from('website-images').upload(path, file, { contentType: file.type, upsert: false })
  if (error) throw new Error(`上傳失敗：${error.message}`)
  return heroDb.storage.from('website-images').getPublicUrl(path).data.publicUrl
}
function switchHeroKind() {
  const article = heroField('kind').value === 'article'
  document.querySelector('.hero-photo-field').hidden = article
  document.querySelector('.hero-article-field').hidden = !article
  heroField('image_url').required = false
  heroField('article_post_id').required = article
}
heroField('kind').addEventListener('change', switchHeroKind)
switchHeroKind()

async function loadHeroAdmin() {
  const { data: session } = await heroDb.auth.getSession()
  if (!session.session) { heroStatus('請先到內容管理頁登入'); return }
  const { data: allowed } = await heroDb.rpc('website_is_admin')
  if (!allowed) { heroStatus('此帳號沒有管理權限'); return }
  const [{ data: articles, error: articleError }, { data: slides, error: slideError }] = await Promise.all([
    heroDb.from('website_articles').select('post_id,title,image_url,visible').eq('visible', true).order('published_at', { ascending: false }),
    heroDb.from('website_hero_slides').select('*').order('sort_order').order('id')
  ])
  if (articleError || slideError) { heroStatus('無法讀取輪播設定，請先確認資料庫更新已套用'); return }
  heroArticles = articles.filter(article => article.image_url)
  const choices = heroField('article_post_id')
  choices.replaceChildren(new Option('選擇文章', ''))
  heroArticles.forEach(article => choices.add(new Option(article.title, article.post_id)))
  document.querySelector('#hero-admin-panel').hidden = false
  heroStatus(`目前有 ${slides.length} 張輪播項目`)
  const list = document.querySelector('#hero-admin-list')
  list.replaceChildren(...slides.map(renderHeroAdminRow))
}

function renderHeroAdminRow(slide) {
  const form = document.createElement('form')
  form.className = 'admin-panel hero-admin-row'
  const title = document.createElement('strong')
  const article = heroArticles.find(item => item.post_id === slide.article_post_id)
  title.textContent = slide.kind === 'article' ? `文章封面：${article?.title || '文章已下架或無封面'}` : '純照片'
  const image = document.createElement('img')
  const imageUrl = slide.kind === 'article' ? article?.image_url : slide.image_url
  if (imageUrl) image.src = imageUrl
  image.alt = slide.alt_text
  if (!imageUrl) image.hidden = true
  function input(labelText, name, value, type = 'text') {
    const label = document.createElement('label')
    label.textContent = labelText
    const field = document.createElement('input')
    field.name = name; field.type = type; field.value = value ?? ''
    label.append(field); form.append(label)
    return field
  }
  form.append(title, image)
  if (slide.kind === 'photo') {
    input('照片網址', 'image_url', slide.image_url, 'url')
    const upload = document.createElement('label')
    upload.textContent = '或從本機更換照片'
    const file = document.createElement('input')
    file.type = 'file'; file.name = 'photo_file'; file.accept = 'image/jpeg,image/png,image/webp,image/avif'
    upload.append(file); form.append(upload)
  }
  input('圖片替代文字', 'alt_text', slide.alt_text).required = true
  input('圖片角落文字', 'caption', slide.caption)
  input('順序', 'sort_order', slide.sort_order, 'number').required = true
  const visible = document.createElement('label')
  visible.className = 'check-label'
  visible.textContent = '上架'
  const checkbox = document.createElement('input')
  checkbox.type = 'checkbox'; checkbox.name = 'visible'; checkbox.checked = slide.visible
  visible.prepend(checkbox); form.append(visible)
  const save = document.createElement('button')
  save.type = 'submit'; save.textContent = '儲存變更'
  const remove = document.createElement('button')
  remove.type = 'button'; remove.textContent = '刪除'
  form.append(save, remove)
  form.addEventListener('submit', async event => {
    event.preventDefault()
    const data = new FormData(form)
    const changes = { alt_text: data.get('alt_text').trim(), caption: data.get('caption').trim(), sort_order: Number(data.get('sort_order')), visible: checkbox.checked }
    try {
      if (slide.kind === 'photo') {
        const file = data.get('photo_file')
        changes.image_url = file?.size ? await uploadHeroPhoto(file) : data.get('image_url').trim()
        if (!changes.image_url) throw new Error('請上傳照片或填入照片網址')
      }
    } catch (error) { heroStatus(error.message); return }
    const { error } = await heroDb.from('website_hero_slides').update(changes).eq('id', slide.id)
    if (error) { heroStatus(`儲存失敗：${error.message}`); return }
    await loadHeroAdmin()
  })
  remove.addEventListener('click', async () => {
    if (!confirm('確定刪除此輪播項目？')) return
    const { error } = await heroDb.from('website_hero_slides').delete().eq('id', slide.id)
    if (error) { heroStatus(`刪除失敗：${error.message}`); return }
    await loadHeroAdmin()
  })
  return form
}

heroForm.addEventListener('submit', async event => {
  event.preventDefault()
  const data = new FormData(heroForm)
  const kind = data.get('kind')
  let imageUrl = null
  try {
    if (kind === 'photo') {
      const file = data.get('photo_file')
      imageUrl = file?.size ? await uploadHeroPhoto(file) : data.get('image_url').trim()
      if (!imageUrl) throw new Error('請上傳照片或填入照片網址')
    }
  } catch (error) { heroStatus(error.message); return }
  const item = { kind, article_post_id: kind === 'article' ? data.get('article_post_id') : null,
    image_url: imageUrl,
    alt_text: data.get('alt_text').trim(), caption: data.get('caption').trim(),
    sort_order: Number(data.get('sort_order')), visible: heroField('visible').checked }
  const { error } = await heroDb.from('website_hero_slides').insert(item)
  if (error) { heroStatus(`新增失敗：${error.message}`); return }
  heroForm.reset(); switchHeroKind(); await loadHeroAdmin()
})
loadHeroAdmin()
