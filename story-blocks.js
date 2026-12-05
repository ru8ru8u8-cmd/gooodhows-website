// Structured article blocks live in the existing body text column.
(() => {
  const kinds = new Set(['paragraph', 'heading', 'quote', 'image', 'divider'])
  function parse(raw = '') {
    try {
      const value = JSON.parse(raw)
      if (value?.format === 'gooodhows-blocks-v1' && Array.isArray(value.blocks)) {
        return value.blocks.filter(block => kinds.has(block.type)).map(block => ({type:block.type,text:String(block.text || ''),html:String(block.html || ''),url:String(block.url || ''),caption:String(block.caption || '')}))
      }
    } catch {}
    return String(raw).split(/\n\s*\n/).map(text => text.trim()).filter(Boolean).map(text => ({type:'paragraph',text}))
  }
  function serialize(blocks) {
    return JSON.stringify({format:'gooodhows-blocks-v1',blocks:blocks.filter(block => block.type === 'divider' || block.text?.trim() || block.url?.trim())})
  }
  function escapeHtml(value) {
    const node = document.createElement('div');node.textContent = value
    return node.innerHTML.replace(/\n/g, '<br>')
  }
  function safeInline(value) {
    const input = new DOMParser().parseFromString(`<div>${value}</div>`, 'text/html').body.firstElementChild
    const output = document.createElement('div')
    function copy(source, destination) {
      for (const child of source.childNodes) {
        if (child.nodeType === Node.TEXT_NODE) { destination.append(document.createTextNode(child.textContent)); continue }
        if (child.nodeType !== Node.ELEMENT_NODE) continue
        const tag = child.tagName.toLowerCase()
        if (tag === 'br') { destination.append(document.createElement('br')); continue }
        if (!['b','strong','i','em','code','a'].includes(tag)) { copy(child, destination); continue }
        const node = document.createElement(tag)
        if (tag === 'a') {
          try {
            const url = new URL(child.getAttribute('href'), location.href)
            if (url.protocol === 'https:' || url.protocol === 'http:') {
              node.href = url.href;node.rel = 'noopener noreferrer'
            }
          } catch {}
          if (!node.hasAttribute('href')) { copy(child, destination); continue }
        }
        copy(child, node);destination.append(node)
      }
    }
    copy(input, output)
    return output.innerHTML
  }
  function plainText(html) {
    const node = document.createElement('div');node.innerHTML = safeInline(html)
    node.querySelectorAll('br').forEach(br => br.replaceWith('\n'))
    return node.textContent || ''
  }
  function toEditorData(raw) {
    return {blocks:parse(raw).map(block => {
      if (block.type === 'divider') return {type:'delimiter',data:{}}
      if (block.type === 'image') return {type:'image',data:{url:block.url,caption:escapeHtml(block.caption)}}
      const type = block.type === 'heading' ? 'header' : block.type
      return {type,data:{text:block.html?safeInline(block.html):escapeHtml(block.text),...(type === 'header' ? {level:2} : {}),...(type === 'quote' ? {caption:escapeHtml(block.caption),alignment:'left'} : {})}}
    })}
  }
  function fromEditorData(data) {
    const blocks = (data.blocks || []).flatMap(block => {
      if (block.type === 'delimiter') return [{type:'divider'}]
      if (block.type === 'image') return [{type:'image',url:String(block.data?.url || ''),caption:plainText(String(block.data?.caption || ''))}]
      if (!['paragraph','header','quote'].includes(block.type)) return []
      const html = safeInline(String(block.data?.text || ''))
      return [{type:({header:'heading'})[block.type] || block.type,text:plainText(html),html,caption:plainText(String(block.data?.caption || ''))}]
    })
    return serialize(blocks)
  }
  function render(blocks, root) {
    root.replaceChildren()
    blocks.forEach(block => {
      let node
      if (block.type === 'divider') node = document.createElement('hr')
      else if (block.type === 'image') {
        if (!/^https?:\/\//i.test(block.url)) return
        node = document.createElement('figure')
        const image = document.createElement('img'); image.src = block.url; image.alt = block.caption || ''; image.loading = 'lazy'; node.append(image)
        if (block.caption) { const caption = document.createElement('figcaption'); caption.textContent = block.caption; node.append(caption) }
      } else {
        node = document.createElement(({heading:'h2',quote:'blockquote',paragraph:'p'})[block.type] || 'p')
        if (block.html) node.innerHTML = safeInline(block.html)
        else node.textContent = block.text
        if (block.type === 'quote' && block.caption) {
          const cite = document.createElement('cite');cite.textContent = block.caption;node.append(cite)
        }
      }
      root.append(node)
    })
  }
  function isA007(raw) { return /^<!--A001_BLOCKNOTE_V1:/.test(String(raw || '')) }
  function toEditorInput(raw) {
    if (isA007(raw)) return raw
    const root=document.createElement('div');render(parse(raw),root)
    return root.innerHTML
  }
  function visibleText(raw) {
    if (!isA007(raw)) return parse(raw).filter(block=>['paragraph','heading','quote'].includes(block.type)).map(block=>block.text).join(' ')
    const visible=String(raw).replace(/^<!--A001_BLOCKNOTE_V1:[A-Za-z0-9+/=]+-->\s*/, '')
    const node=new DOMParser().parseFromString(visible,'text/html')
    return node.body.textContent || ''
  }
  function renderBody(raw,root) {
    if (isA007(raw)) window.GooodhowsArticle.render(root,raw)
    else render(parse(raw),root)
  }
  window.StoryBlocks = {parse,serialize,render,toEditorData,fromEditorData,isA007,toEditorInput,visibleText,renderBody}
})()
