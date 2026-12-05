const cfg=window.GOOODHOWS_CONFIG
const db=window.supabase.createClient(cfg.supabaseUrl,cfg.publishableKey)
const message=document.querySelector('#admin-message')
const loginPanel=document.querySelector('#login-panel')
const dashboard=document.querySelector('#dashboard')
const editor=document.querySelector('#editor-form')
let drafts=[],publications=new Map(),selected=null
let articleEditor=null
let editorLoad=Promise.resolve()
let editorFailure=null
let coverUploading=false
const editorStatus=document.querySelector('#editor-status')
let articleEditorRoot=document.querySelector('#writing-editor')
async function uploadArticleImage(file){
  const extensions={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/avif':'avif'}
  if(!extensions[file?.type]||file.size>8*1024*1024)throw new Error('請使用 JPG、PNG、WebP 或 AVIF，圖片不得超過 8 MB')
  const path=`articles/${crypto.randomUUID()}.${extensions[file.type]}`
  const {error}=await db.storage.from('website-images').upload(path,file,{contentType:file.type,upsert:false})
  if(error)throw new Error(`圖片上傳失敗：${error.message}`)
  return db.storage.from('website-images').getPublicUrl(path).data.publicUrl
}
function loadEditorBody(raw){
  editorStatus.textContent='正在載入文章內文…'
  editorLoad=editorLoad.then(async()=>{
    editorFailure=null
    if(!articleEditor)articleEditor=GooodhowsEditor.createArticleEditor(articleEditorRoot,{uploadFile:uploadArticleImage,onChange:()=>{editorStatus.textContent='內文有未儲存的變更'}})
    await articleEditor.ready
    await articleEditor.setValue(StoryBlocks.toEditorInput(raw))
    editorStatus.textContent='可直接編輯；輸入 / 新增區塊，選取文字可調整格式'
  }).catch(error=>{editorFailure=error;editorStatus.textContent=`編輯器載入失敗：${error.message}`})
}
async function collectEditorBody(){
  await editorLoad
  if(editorFailure)throw editorFailure
  if(!articleEditor)throw new Error('請先選擇貼文')
  const body=await articleEditor.getValue()
  GooodhowsEditor.renderArticle(document.querySelector('#story-preview-body'),body)
  field('body').value=body
  return body
}
document.querySelector('#refresh-story-preview').addEventListener('click',async()=>{
  try{await collectEditorBody();editorStatus.textContent='預覽已更新；內文尚未儲存'}
  catch(error){editorStatus.textContent=`預覽失敗：${error.message}`}
})

function show(text){message.textContent=text}
function field(name){return editor.elements.namedItem(name)}
const coverFile=document.querySelector('#cover-file')
const coverStatus=document.querySelector('#cover-upload-status')
const coverPreview=document.querySelector('#cover-preview')
function updateCoverPreview(){
  const url=field('image_url').value.trim()
  coverPreview.hidden=!url
  if(url)coverPreview.src=url
  else coverPreview.removeAttribute('src')
}
field('image_url').addEventListener('input',updateCoverPreview)
coverFile.addEventListener('change',async()=>{
  const file=coverFile.files?.[0]
  if(!file||!selected)return
  const postId=selected.post_id
  coverUploading=true
  coverFile.disabled=true
  coverStatus.textContent='正在上傳封面圖片…'
  try{
    const url=await uploadArticleImage(file)
    if(selected?.post_id!==postId)return
    field('image_url').value=url
    updateCoverPreview()
    coverStatus.textContent='圖片已上傳，請儲存草稿或發布文章以套用封面'
  }catch(error){
    if(selected?.post_id===postId)coverStatus.textContent=error.message
  }finally{
    coverFile.value=''
    coverFile.disabled=false
    coverUploading=false
  }
})

async function load(){
  const {data:session}=await db.auth.getSession()
  if(!session.session){loginPanel.hidden=false;dashboard.hidden=true;return}
  const {data:allowed,error:roleError}=await db.rpc('website_is_admin')
  if(roleError||!allowed){await db.auth.signOut();show('這個帳號尚未被授權為網站管理員');return}
  loginPanel.hidden=true;dashboard.hidden=false
  const [{data:rows,error},{data:articles,error:articleError}]=await Promise.all([
    db.from('website_drafts').select('*').order('threads_published_at',{ascending:false}),
    db.from('website_articles').select('*')
  ])
  if(error||articleError){show('目前無法讀取待審資料');return}
  drafts=rows;publications=new Map(articles.map(item=>[item.post_id,item]))
  document.querySelector('#draft-count').textContent=`待審與草稿 · ${drafts.length} 篇`
  renderDraftList()
  show('選擇左側貼文，確認後再發布')
  if(selected){const item=drafts.find(d=>d.post_id===selected.post_id);if(item)openDraft(item)}
}

const filterIds=['draft-search','draft-status','draft-from','draft-to','draft-sort']
function taiwanDate(value){
  if(!value)return ''
  const parts=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(value))
  const part=type=>parts.find(item=>item.type===type)?.value||''
  return `${part('year')}-${part('month')}-${part('day')}`
}
function renderDraftList(){
  const query=document.querySelector('#draft-search').value.trim().toLocaleLowerCase('zh-TW')
  const status=document.querySelector('#draft-status').value
  const from=document.querySelector('#draft-from').value
  const to=document.querySelector('#draft-to').value
  const sort=document.querySelector('#draft-sort').value
  const matches=drafts.filter(draft=>{
    const text=`${draft.title||''} ${draft.original_text||''}`.toLocaleLowerCase('zh-TW')
    const day=taiwanDate(draft.threads_published_at)
    return (!query||text.includes(query))&&(status==='all'||draft.status===status)&&(!from||day>=from)&&(!to||day<=to)
  }).sort((a,b)=>{
    if(sort==='views'||sort==='likes')return (b[sort]??-1)-(a[sort]??-1)||Date.parse(b.threads_published_at||0)-Date.parse(a.threads_published_at||0)
    const difference=Date.parse(b.threads_published_at||0)-Date.parse(a.threads_published_at||0)
    return sort==='oldest'?-difference:difference
  })
  document.querySelector('#draft-filter-count').textContent=`顯示 ${matches.length}／${drafts.length} 篇`
  const list=document.querySelector('#draft-list');list.replaceChildren()
  if(!matches.length){const empty=document.createElement('p');empty.className='draft-no-results';empty.textContent='沒有符合條件的貼文';list.append(empty);return}
  matches.forEach(draft=>{
    const button=document.createElement('button');button.type='button'
    button.className='draft-item';button.dataset.id=draft.post_id
    button.classList.toggle('selected',selected?.post_id===draft.post_id)
    const state=document.createElement('small');state.textContent=({pending:'待審',draft:'草稿',published:'已發布',unpublished:'已下架'})[draft.status]||draft.status
    const title=document.createElement('strong');title.textContent=draft.title||draft.original_text?.slice(0,70)||'無文字貼文'
    const day=document.createElement('time');day.textContent=taiwanDate(draft.threads_published_at)||'日期未提供'
    const metrics=document.createElement('span');metrics.className='draft-metrics'
    const format=value=>value==null?'尚無數據':new Intl.NumberFormat('zh-TW').format(value)
    metrics.textContent=`瀏覽 ${format(draft.views)}　♡ ${format(draft.likes)}`
    if(draft.metrics_updated_at)metrics.title=`指標更新：${new Date(draft.metrics_updated_at).toLocaleString('zh-TW',{timeZone:'Asia/Taipei'})}`
    button.append(state,title,day,metrics);button.addEventListener('click',()=>openDraft(draft));list.append(button)
  })
}
filterIds.forEach(id=>document.querySelector(`#${id}`).addEventListener(id==='draft-search'?'input':'change',renderDraftList))
document.querySelector('#draft-clear').addEventListener('click',()=>{
  for(const id of filterIds)document.querySelector(`#${id}`).value=({'draft-status':'all','draft-sort':'newest'})[id]||''
  renderDraftList()
})

function openDraft(draft){
  selected=draft;editor.hidden=false
  document.querySelectorAll('.draft-item').forEach(button=>button.classList.toggle('selected',button.dataset.id===draft.post_id))
  field('post_id').value=draft.post_id
  field('title').value=draft.title||''
  loadEditorBody(draft.body||'')
  field('image_url').value=draft.image_url||''
  coverStatus.textContent='可從電腦上傳，或貼上圖片網址'
  updateCoverPreview()
  field('category').value=draft.category||''
  field('tags').value=(draft.tags||[]).join(', ')
  field('featured').checked=publications.get(draft.post_id)?.featured||false
  document.querySelector('#source-date').textContent=`Threads 發文時間 ${draft.threads_published_at?new Date(draft.threads_published_at).toLocaleString('zh-TW',{timeZone:'Asia/Taipei'}):'未知'}`
  document.querySelector('#original-text').textContent=draft.original_text||'無文字'
  const link=document.querySelector('#original-link');link.href=draft.original_permalink||'#';link.hidden=!draft.original_permalink
  document.querySelector('#unpublish-article').hidden=!publications.get(draft.post_id)?.visible
}

async function values(){
  if(coverUploading){show('請等封面圖片上傳完成');return null}
  if(!editor.reportValidity())return null
  let body
  try{body=await collectEditorBody()}catch(error){show(`內文讀取失敗：${error.message}`);return null}
  const visible=StoryBlocks.visibleText(body)
  if(!visible&& !/<img\b/i.test(body)){show('請先寫一段內文');return null}
  return {post_id:selected.post_id,title:field('title').value.trim(),body:field('body').value.trim(),image_url:field('image_url').value.trim()||null,category:field('category').value,tags:field('tags').value.split(/[,，]/).map(s=>s.trim()).filter(Boolean),featured:field('featured').checked}
}

async function save(status='draft'){
  const data=await values();if(!data)return null
  const {error}=await db.from('website_drafts').update({...data,status,updated_at:new Date().toISOString()}).eq('post_id',data.post_id)
  if(error){show(`儲存失敗：${error.message}`);return null}
  show('草稿已儲存，公開文章尚未更改')
  return data
}

document.querySelector('#login-form').addEventListener('submit',async event=>{
  event.preventDefault();show('正在登入')
  const form=event.currentTarget
  const {error}=await db.auth.signInWithPassword({email:form.elements.email.value,password:form.elements.password.value})
  if(error){show(`登入失敗：${error.message}`);return}
  form.reset();await load()
})
document.querySelector('#logout').addEventListener('click',async()=>{await db.auth.signOut();selected=null;editor.hidden=true;show('已登出');await load()})
document.querySelector('#password-form').addEventListener('submit',async event=>{
  event.preventDefault()
  const form=event.currentTarget, status=document.querySelector('#password-message')
  const password=form.elements.password.value
  if(password!==form.elements.confirm.value){status.textContent='兩次輸入的密碼不相同';return}
  const button=form.querySelector('button[type=submit]');button.disabled=true
  const {error}=await db.auth.updateUser({password})
  button.disabled=false
  if(error){status.textContent=`密碼設定失敗：${error.message}`;return}
  form.reset();status.textContent='密碼已設定。下次可使用電子郵件與新密碼登入。'
})
document.querySelector('#save-draft').addEventListener('click',async()=>{if(await save())await load()})
document.querySelector('#publish-article').addEventListener('click',async()=>{
  const data=await save();if(!data)return
  const article={...data,slug:`story-${data.post_id}`,original_permalink:selected.original_permalink,threads_published_at:selected.threads_published_at,views:selected.views,likes:selected.likes,metrics_updated_at:selected.metrics_updated_at,visible:true,published_at:new Date().toISOString()}
  const {error}=await db.from('website_articles').upsert(article,{onConflict:'post_id'})
  if(error){show(`發布失敗，草稿已保留：${error.message}`);return}
  const {error:statusError}=await db.from('website_drafts').update({status:'published'}).eq('post_id',data.post_id)
  show(statusError?'文章已發布，待審狀態更新失敗':'文章已發布到官網')
  await load()
})
document.querySelector('#unpublish-article').addEventListener('click',async()=>{
  if(!selected)return
  const {error}=await db.from('website_articles').update({visible:false}).eq('post_id',selected.post_id)
  if(error){show(`下架失敗：${error.message}`);return}
  await db.from('website_drafts').update({status:'unpublished'}).eq('post_id',selected.post_id)
  show('文章已從官網下架');await load()
})
load()
