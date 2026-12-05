const faqDb = window.supabase.createClient(window.GOOODHOWS_CONFIG.supabaseUrl, window.GOOODHOWS_CONFIG.publishableKey)
const faqForm = document.querySelector('#faq-admin-form')
const faqMessage = document.querySelector('#faq-admin-message')
let faqRows = []
function faqField(name) { return faqForm.elements.namedItem(name) }
function faqNotice(text) { faqMessage.textContent = text }
function faqReset() {
  faqForm.reset(); faqField('id').value = ''; faqField('sort_order').value = '10'
  document.querySelector('#faq-form-title').textContent = '新增問答'
  document.querySelector('#faq-delete').hidden = true
}
function faqEdit(row) {
  faqField('id').value = row.id
  for (const name of ['question','answer','source_url','sort_order']) faqField(name).value = row[name] ?? ''
  faqField('visible').checked = row.visible
  document.querySelector('#faq-form-title').textContent = '編輯問答'
  document.querySelector('#faq-delete').hidden = false
  faqForm.scrollIntoView({ block: 'start', behavior: 'smooth' })
}
async function faqLoad() {
  const { data: session } = await faqDb.auth.getSession()
  if (!session.session) { faqNotice('請先到文章管理頁登入'); return }
  const { data: allowed, error: authError } = await faqDb.rpc('website_is_admin')
  if (authError || !allowed) { faqNotice('此帳號沒有管理權限'); return }
  document.querySelector('#faq-admin-panel').hidden = false
  const { data, error } = await faqDb.from('website_faq').select('*').order('sort_order').order('id')
  if (error) { faqNotice(`讀取失敗：${error.message}`); return }
  faqRows = data
  const list = document.querySelector('#faq-admin-list')
  list.replaceChildren(...data.map((row, index) => {
    const wrap = document.createElement('div')
    wrap.className = 'faq-admin-list-row'
    wrap.dataset.id = row.id
    const button = document.createElement('button')
    button.type = 'button'; button.className = 'faq-admin-item'
    const status = document.createElement('small')
    status.textContent = `${row.visible ? '已上架' : '草稿'} · 第 ${index + 1} 題`
    const title = document.createElement('strong')
    title.textContent = row.question
    button.append(status, title)
    button.addEventListener('click', () => faqEdit(row))
    const handle = document.createElement('span')
    handle.className = 'faq-drag-handle'; handle.textContent = '⠿'
    handle.draggable = true
    handle.title = '拖曳調整順序'
    handle.setAttribute('aria-label', `拖曳${row.question}調整順序`)
    handle.addEventListener('dragstart', event => {
      event.dataTransfer.effectAllowed = 'move'
      event.dataTransfer.setData('text/plain', String(row.id))
      wrap.classList.add('dragging')
    })
    handle.addEventListener('dragend', () => {
      wrap.classList.remove('dragging')
      list.querySelectorAll('.drag-over').forEach(item => item.classList.remove('drag-over'))
    })
    wrap.addEventListener('dragover', event => {
      if (!event.dataTransfer.types.includes('text/plain')) return
      event.preventDefault(); wrap.classList.add('drag-over')
    })
    wrap.addEventListener('dragleave', () => wrap.classList.remove('drag-over'))
    wrap.addEventListener('drop', event => {
      event.preventDefault(); wrap.classList.remove('drag-over')
      const from = faqRows.findIndex(item => String(item.id) === event.dataTransfer.getData('text/plain'))
      if (from >= 0 && from !== index) faqMove(from, index)
    })
    wrap.append(handle, button)
    return wrap
  }))
  faqNotice(`目前有 ${data.length} 題，${data.filter(row => row.visible).length} 題已上架`)
}
async function faqMove(from, to) {
  const ordered = [...faqRows]
  const [item] = ordered.splice(from, 1)
  ordered.splice(to, 0, item)
  faqNotice('正在更新順序…')
  for (const [index, row] of ordered.entries()) {
    const { error } = await faqDb.from('website_faq').update({sort_order:(index + 1) * 10}).eq('id', row.id)
    if (error) { faqNotice(`排序失敗：${error.message}`); await faqLoad(); return }
  }
  await faqLoad()
}
faqForm.addEventListener('submit', async event => {
  event.preventDefault()
  if (!faqForm.reportValidity()) return
  const id = faqField('id').value
  const payload = {
    question: faqField('question').value.trim(), answer: faqField('answer').value.trim(),
    source_url: faqField('source_url').value.trim() || null,
    sort_order: Number(faqField('sort_order').value), visible: faqField('visible').checked,
    updated_at: new Date().toISOString()
  }
  if (!payload.question || !payload.answer) { faqNotice('問題和回答不能留白'); return }
  const query = id ? faqDb.from('website_faq').update(payload).eq('id', id) : faqDb.from('website_faq').insert(payload)
  const { error } = await query
  if (error) { faqNotice(`儲存失敗：${error.message}`); return }
  faqReset(); await faqLoad(); faqNotice('問答已儲存')
})
document.querySelector('#faq-reset').addEventListener('click', faqReset)
document.querySelector('#faq-delete').addEventListener('click', async () => {
  const id = faqField('id').value
  if (!id || !confirm('確定刪除這題問答？')) return
  const { error } = await faqDb.from('website_faq').delete().eq('id', id)
  if (error) { faqNotice(`刪除失敗：${error.message}`); return }
  faqReset(); await faqLoad(); faqNotice('問答已刪除')
})
faqLoad()
