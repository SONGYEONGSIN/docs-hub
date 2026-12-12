/* 운영부 문서함: 목록 접기, 찾기, 목차 현재 위치, 형식 거르기. 인터넷 없이 로컬 파일로 동작해요. */
(() => {
  const root = document.documentElement.dataset.root || ''
  const $ = (s, el = document) => el.querySelector(s)
  const $$ = (s, el = document) => [...el.querySelectorAll(s)]

  /* 문서 목록 서랍(1180px 이하) */
  const side = $('#side'), btn = $('.menu-btn'), scrim = $('.scrim')
  const setDrawer = (open) => {
    if (!side || !btn) return
    side.classList.toggle('open', open)
    btn.setAttribute('aria-expanded', open)
    if (scrim) scrim.hidden = !open
    if (open) (side.querySelector('a[aria-current]') || side.querySelector('summary'))?.focus()
    else btn.focus({ preventScroll: true })
  }
  btn?.addEventListener('click', () => setDrawer(!side.classList.contains('open')))
  scrim?.addEventListener('click', () => setDrawer(false))
  $('.side-close')?.addEventListener('click', () => setDrawer(false))
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && side?.classList.contains('open')) setDrawer(false) })

  /* 분류 접기 상태 기억 */
  const KEY = 'docs-hub-closed'
  let closed = []
  try { closed = JSON.parse(localStorage.getItem(KEY) || '[]') } catch {}
  $$('.cat').forEach((d) => {
    const hasCur = d.querySelector('a[aria-current]')
    if (closed.includes(d.dataset.cat) && !hasCur) d.open = false
    d.addEventListener('toggle', () => {
      const s = new Set(closed)
      d.open ? s.delete(d.dataset.cat) : s.add(d.dataset.cat)
      closed = [...s]
      try { localStorage.setItem(KEY, JSON.stringify(closed)) } catch {}
    })
  })
  side?.querySelector('a[aria-current]')?.scrollIntoView({ block: 'center' })

  /* 찾기 */
  let index = null, loading = null
  const loadIndex = () => {
    if (index) return Promise.resolve(index)
    if (window.__DOCS_INDEX) return Promise.resolve(index = window.__DOCS_INDEX)
    if (!loading) loading = new Promise((res) => {
      const s = document.createElement('script')
      s.src = root + 'search-index.js'
      s.onload = () => res(index = window.__DOCS_INDEX || [])
      s.onerror = () => res(index = [])
      document.head.appendChild(s)
    })
    return loading
  }
  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
  const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const hl = (s, terms) => {
    let out = esc(s)
    terms.forEach((t) => { out = out.replace(new RegExp(reEsc(esc(t)), 'gi'), (m) => `<mark>${m}</mark>`) })
    return out
  }
  const LABEL = { html: 'HTML', docx: 'DOCX', pdf: 'PDF', xlsx: 'XLSX', link: 'LINK' }
  const snippet = (x, terms) => {
    const low = x.toLowerCase()
    let at = -1
    for (const t of terms) { at = low.indexOf(t); if (at >= 0) break }
    if (at < 0) return ''
    let s = Math.max(0, x.lastIndexOf('\n', at) + 1, at - 60)
    let e = x.indexOf('\n', at); if (e < 0 || e - s > 150) e = Math.min(x.length, at + 90)
    return (s > 0 ? '…' : '') + x.slice(s, e).trim() + (e < x.length ? '…' : '')
  }
  const search = (q) => {
    const terms = q.toLowerCase().split(/\s+/).filter(Boolean)
    if (!terms.length) return []
    const out = []
    for (const d of index) {
      const t = d.t.toLowerCase(), x = d.x.toLowerCase(), c = d.c.toLowerCase()
      let score = 0, ok = true
      for (const term of terms) {
        const inT = t.includes(term), inC = c.includes(term)
        let n = 0, i = x.indexOf(term)
        while (i >= 0 && n < 50) { n++; i = x.indexOf(term, i + term.length) }
        if (!inT && !inC && !n) { ok = false; break }
        score += (inT ? 100 : 0) + (inC ? 20 : 0) + n
      }
      if (ok) out.push({ d, score })
    }
    return out.sort((a, b) => b.score - a.score).slice(0, 20)
  }
  $$('[data-search]').forEach((box) => {
    const input = $('input', box), list = $('.results', box), status = $('.sr-status', box)
    let active = -1, items = []
    const close = () => { list.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); active = -1 }
    const mark = (i) => {
      items.forEach((a, k) => a.setAttribute('aria-selected', k === i))
      active = i
      if (i >= 0) { input.setAttribute('aria-activedescendant', items[i].id); items[i].scrollIntoView({ block: 'nearest' }) }
    }
    const run = async () => {
      const q = input.value.trim()
      if (!q) { close(); status.textContent = ''; return }
      await loadIndex()
      const terms = q.toLowerCase().split(/\s+/).filter(Boolean)
      const res = search(q)
      list.innerHTML = res.length ? res.map(({ d }, i) => {
        const sn = snippet(d.x, terms)
        return `<a role="option" id="${list.id}-${i}" href="${root}${d.u}?q=${encodeURIComponent(q)}" aria-selected="false">` +
          `<span class="r-t"><span class="ty">${LABEL[d.f] || d.f}</span><span>${hl(d.t, terms)}</span></span>` +
          (sn ? `<span class="r-s">${hl(sn, terms)}</span>` : `<span class="r-s">${esc(d.c)}</span>`) + '</a>'
      }).join('') : `<p class="empty">"${esc(q)}"와 맞는 문서가 없어요. 낱말을 줄여 봐요.</p>`
      items = $$('a', list)
      list.hidden = false
      input.setAttribute('aria-expanded', 'true')
      status.textContent = res.length ? `${res.length}개 찾았어요` : '찾은 문서가 없어요'
      mark(-1)
    }
    let timer
    input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(run, 120) })
    input.addEventListener('focus', () => { loadIndex(); if (input.value.trim()) run() })
    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' && items.length) { e.preventDefault(); if (list.hidden) run(); mark((active + 1) % items.length) }
      else if (e.key === 'ArrowUp' && items.length) { e.preventDefault(); mark(active <= 0 ? items.length - 1 : active - 1) }
      else if (e.key === 'Enter') { const a = items[active >= 0 ? active : 0]; if (a && !list.hidden) { e.preventDefault(); location.href = a.href } }
      else if (e.key === 'Escape') { if (!list.hidden) { e.stopPropagation(); close() } else input.blur() }
    })
    document.addEventListener('click', (e) => { if (!box.contains(e.target)) close() })
  })
  document.addEventListener('keydown', (e) => {
    if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return
    const t = e.target
    if (t.closest && t.closest('input, textarea, [contenteditable]')) return
    const input = $('[data-search] input')
    if (input) { e.preventDefault(); input.focus() }
  })

  /* 찾은 낱말 표시: ?q= 로 들어오면 본문에서 칠하고 첫 자리로 가요 */
  const q = new URLSearchParams(location.search).get('q')
  const prose = $('.prose')
  if (q && prose) {
    const terms = q.toLowerCase().split(/\s+/).filter((t) => t.length > 0)
    const re = new RegExp(terms.map(reEsc).join('|'), 'gi')
    const walker = document.createTreeWalker(prose, NodeFilter.SHOW_TEXT)
    const nodes = []
    while (walker.nextNode()) if (re.test(walker.currentNode.nodeValue)) nodes.push(walker.currentNode)
    let first = null
    nodes.slice(0, 300).forEach((n) => {
      const span = document.createElement('span')
      span.innerHTML = esc(n.nodeValue).replace(new RegExp(terms.map((t) => reEsc(esc(t))).join('|'), 'gi'), (m) => `<mark>${m}</mark>`)
      n.replaceWith(span)
      first = first || span.querySelector('mark')
    })
    if (first) {
      const det = first.closest('details'); if (det) det.open = true
      first.scrollIntoView({ block: 'center' })
    }
  }

  /* 목차 현재 위치 */
  const tocLinks = $$('.toc a')
  if (tocLinks.length && 'IntersectionObserver' in window) {
    const heads = tocLinks.map((a) => document.getElementById(a.hash.slice(1))).filter(Boolean)
    const setCur = (id) => tocLinks.forEach((a) => a.hash === '#' + id ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'))
    const vis = new Set()
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => en.isIntersecting ? vis.add(en.target) : vis.delete(en.target))
      const top = heads.find((h) => vis.has(h))
      if (top) setCur(top.id)
      else {
        const above = heads.filter((h) => h.getBoundingClientRect().top < 120).pop()
        if (above) setCur(above.id)
      }
    }, { rootMargin: '-72px 0px -55% 0px' })
    heads.forEach((h) => io.observe(h))
  }

  /* 형식 거르기(처음 화면) */
  const tabs = $$('.seg [role=tab]')
  const pick = (t, focus) => {
    tabs.forEach((x) => { const on = x === t; x.setAttribute('aria-selected', on); x.tabIndex = on ? 0 : -1 })
    if (focus) t.focus()
    const f = t.dataset.fmt
    $$('#all-list .group').forEach((g) => {
      let n = 0
      $$('li', g).forEach((li) => { const show = f === 'all' || li.dataset.fmt === f; li.hidden = !show; if (show) n++ })
      g.hidden = n === 0
    })
  }
  tabs.forEach((t) => t.addEventListener('click', () => pick(t, false)))
  $('.seg')?.addEventListener('keydown', (e) => {
    const i = tabs.indexOf(document.activeElement)
    const n = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key]
    if (i < 0 || n === undefined) return
    e.preventDefault(); pick(tabs[(n + tabs.length) % tabs.length], true)
  })
})()
