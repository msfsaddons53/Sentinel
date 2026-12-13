import {useCallback, useEffect, useMemo, useRef, useState} from 'react'
import {createRoot} from 'react-dom/client'
import {ArrowRight, RefreshCw, Rss, X} from 'lucide-react'
import {ago, assignPhotos, defaults, highlights, selectStories, stamp, type News, type Story, type Topic} from './news'
import {ArticleDialog, Spotlight, Trending, type Reader} from './Stories'
import {Brief, Feed, Header, SourceDialog, type Page} from './Sections'
import '@fontsource-variable/inter/wght.css'
import '@fontsource-variable/manrope/wght.css'
import './style.css'

function stored<T>(key: string, fallback: T): T {
  try { return JSON.parse(localStorage.getItem('sentinel.' + key) ?? 'null') ?? fallback }
  catch { return fallback }
}
function write(key: string, value: unknown) {
  try { localStorage.setItem('sentinel.' + key, JSON.stringify(value)); return true }
  catch { return false }
}

function useNews() {
  const [news,setNews] = useState<News>()
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState(false)
  const running = useRef(false)
  const reload = useCallback(async () => {
    if (running.current) return
    running.current = true
    setBusy(true)
    try {
      const response = await fetch('./news.json',{cache:'no-cache', signal:AbortSignal.timeout(15000)})
      if (!response.ok) throw new Error()
      const data: News = await response.json()
      if (!data.stories?.length || !data.updated) throw new Error()
      const stories = assignPhotos(data.stories)
      setNews(old => old && data.updated <= old.updated ? old : {...data,stories})
      setError(false)
      return data.updated
    } catch { setError(true) }
    finally { running.current = false; setBusy(false) }
  },[])
  useEffect(() => {
    reload()
    const timer = window.setInterval(() => { if (!document.hidden) reload() }, 15*60*1000)
    const visible = () => {if (!document.hidden) reload()}
    document.addEventListener('visibilitychange',visible)
    import.meta.hot?.on('sentinel:updated',visible)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange',visible)
      import.meta.hot?.off('sentinel:updated',visible)
    }
  },[reload])
  return {news,busy,error,reload}
}

const route = (): Page => location.hash === '#brief' ? 'brief' : location.hash === '#saved' ? 'saved' : 'feed'
const last = stored<number>('lastVisit',0)

function App() {
  const {news,busy,error,reload} = useNews()
  const [page,setPage] = useState(route)
  const [bookmarksByDate,setSaved] = useState<Story[]>(() => stored<Story[]>('bookmarks',[]))
  const current = useMemo(() => new Map(news?.stories.map(s => [s.id,s])), [news])
  const saved = useMemo(() => bookmarksByDate.map(s => current.get(s.id) ?? s), [bookmarksByDate,current])
  const [light,setLight] = useState(() => stored('light',false))
  const [list,setList] = useState(() => stored('list',false))
  const [query,setQuery] = useState('')
  const [filters,setFilters] = useState(defaults)
  const [topic,setTopic] = useState<Topic>('All')
  const [article,setArticle] = useState<Story>()
  const [sources,setSources] = useState(false)
  const [notice,setNotice] = useState('')
  const [now,setNow] = useState(Date.now)
  const [dismissed,setDismissed] = useState(false)
  const timer = useRef(0)
  const show = (message:string) => {
    clearTimeout(timer.current)
    setNotice(message)
    timer.current = window.setTimeout(() => setNotice(''),2500)
  }

  const clear = () => { setQuery(''); setTopic('All'); setFilters(defaults) }
  const navigate = (next:Page) => {
    if (route() !== next) history.pushState(null,'','#' + next)
    setPage(next)
    setArticle(undefined)
    setSources(false)
    clear()
    window.scrollTo(0,0)
  }
  const search = (q:string) => {
    if (page==='brief' && q) navigate('feed')
    setQuery(q)
    window.scrollTo(0,0)
  }

  useEffect(() => {
    document.documentElement.dataset.theme = light ? 'light' : 'dark'
    write('light',light)
  },[light])
  useEffect(() => {write('list',list)},[list])
  useEffect(() => {
    // Keep the latest summary even after the story ages out of the feed.
    if (news && saved.some((s,i) => s !== bookmarksByDate[i])) {
      setSaved(saved)
      write('bookmarks',saved)
    }
  },[news,saved,bookmarksByDate])
  useEffect(() => {
    if (news) write('lastVisit',Math.max(last, news.updated))
  },[news])
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()),30000)
    const onHash = () => navigate(route())
    const slash = (e:KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open]') ||
        e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return
      e.preventDefault()
      const input = document.getElementById('search')
      if (!input?.clientWidth) document.querySelector<HTMLButtonElement>('.mobile-search')?.click()
      else input.focus()
    }
    window.addEventListener('hashchange',onHash)
    window.addEventListener('keydown',slash)
    return () => {
      clearInterval(tick)
      clearTimeout(timer.current)
      window.removeEventListener('hashchange',onHash)
      window.removeEventListener('keydown',slash)
    }
  },[])
  const showcase = useMemo(() => news && highlights(news.stories), [news])
  if (!news || !showcase) return <main className="empty loading" role="status">
    {error ? <><h2>News couldn’t load</h2><p>Check your connection and try again.</p><button className="primary" onClick={reload}>Try again</button></> : 'Loading news…'}
  </main>

  const save = (story:Story) => {
    const active = saved.some(s => s.id === story.id)
    const next = active ? saved.filter(s => s.id !== story.id) : [story,...saved]
    setSaved(next)
    if (!write('bookmarks',next)) show('Changes only available until you reload')
    else show(active ? 'Bookmark removed' : 'Saved to this browser')
  }
  const reader: Reader = {saved,now,save,open:setArticle}
  const bookmarks = page === 'saved'
  const archive = bookmarks ? saved : news.stories
  const plain = page === 'feed' && !query.trim() && topic === 'All' &&
    filters.source === defaults.source && filters.sort === defaults.sort && filters.period === defaults.period
  const stories = selectStories(archive,topic,query,filters,now,last)
    .filter(s => !plain || s !== showcase.featured[0] || archive.length < 4)
  const fresh = last && news.stories.filter(s=>s.time>last).length
  const refresh = async () => {
    const updated = await reload()
    setNow(Date.now())
    if (updated) show(updated > news.updated ? 'News updated' : 'You have the latest published edition')
  }
  const title = bookmarks ? 'Saved stories' : query.trim() ? 'Search results' : filters.period === 'Since last visit' ? 'While you were away' : 'Latest news'
  const update = <button className="updated" title={'Check for updates · Last collected ' + stamp(news.updated)}
    aria-label="Check for updates" disabled={busy} onClick={refresh}>
    <span className={now-news.updated>2*3600000?'stale':''}></span>
    Updated {ago(news.updated,now)} <RefreshCw className={busy?'spin':''} size={13}/>
  </button>
  return <>
    <Header page={page} go={navigate} query={query} search={search} light={light}
      changeTheme={() => setLight(!light)} savedCount={saved.length} showSources={() => setSources(true)}/>
    <main className="container">
      {error && <div className="notice" role="status">Couldn’t check for updates. Showing the last edition.<button onClick={refresh}>Retry</button></div>}
      {plain && fresh > 0 && !dismissed && <div className="notice">
        <button onClick={() => {setFilters({...defaults,period:'Since last visit'}); setDismissed(true)}}>
          {fresh} new {fresh===1?'story':'stories'} since your last visit <ArrowRight size={16}/>
        </button>
        <button onClick={() => setDismissed(true)} aria-label="Dismiss new stories"><X size={17}/></button>
      </div>}
      {plain && <div className="showcase">
        <Spotlight stories={showcase.featured} reader={reader}/>
        <Trending stories={showcase.trending} reader={reader}/>
      </div>}
      {page === 'brief' ? <Brief news={news} reader={reader}/> :
        <Feed key={page} {...{reader,title,stories,topic,setTopic,filters,archive,clear,list,plain,bookmarks,last}}
          updated={update} apply={setFilters} toggle={() => setList(!list)} visit={() => navigate('feed')}/>}
    </main>
    <footer className="container">
      <span>Sentinel · Cybersecurity &amp; AI news</span>
      <button onClick={() => setSources(true)}><Rss size={14}/>Sources &amp; credits</button>
    </footer>
    {article && <ArticleDialog key={article.id} story={current.get(article.id) ?? article} reader={reader} stories={news.stories} close={() => setArticle(undefined)}/>}
    {sources && <SourceDialog news={news} close={() => setSources(false)}/>}
    <div className="toast" role="status">{notice}</div>
  </>
}

createRoot(document.getElementById('root')!).render(<App/>)
