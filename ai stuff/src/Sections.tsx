import {useState} from 'react'
import {
  ArrowDown, BookOpenText, Bookmark, Check, ChevronDown, ExternalLink, FilterX, LayoutGrid,
  List, Moon, Radar, Rss, Search, SlidersHorizontal, Sun, X,
} from 'lucide-react'
import { day, defaults, digest, labels, periods, stamp, topics, type Filters, type News, type Story, type Topic } from './news'
import { Card, Dialog, type Reader } from './Stories'

const pages = {feed: 'News feed', brief: 'Daily brief', saved: 'Saved'}
export type Page = keyof typeof pages
type HeaderProps = {
  page: Page, go: (page:Page) => void, query: string, search: (q:string) => void,
  light: boolean, changeTheme: () => void, savedCount: number, showSources: () => void
}

export function Header({page,go,query,search,light,changeTheme,savedCount,showSources}: HeaderProps) {
  const [expanded,setExpanded] = useState(false)
  const mode = light ? 'dark' : 'light'
  return <header>
    <div className="container header-inner">
      <a className="brand" href="#feed" onClick={e => {e.preventDefault(); go('feed')}}>
        <Radar size={35} strokeWidth={2.3} />Sentinel
      </a>
      <nav aria-label="Main navigation">
        {(Object.keys(pages) as Page[]).map(key =>
          <a key={key} href={'#' + key} aria-current={page === key ? 'page' : undefined}
            onClick={e => {e.preventDefault(); setExpanded(false); go(key)}}>
            {key === 'brief' && <BookOpenText size={17}/>}
            {key === 'saved' && <Bookmark size={16}/>}
            {pages[key]}
            {key === 'saved' && savedCount > 0 && <small>{savedCount}</small>}
          </a>)}
      </nav>
      <div className="tools">
        <button className="source-button" onClick={showSources} aria-label="News sources"><Rss size={17}/>Sources</button>
        <button className="mobile-search" aria-label="Search news" onClick={() => {
          setExpanded(true)
          requestAnimationFrame(() => document.getElementById('search')?.focus())
        }}><Search size={21}/></button>
        <div className={'search-box' + (expanded || query ? ' expanded' : '')} role="search">
          <Search size={17}/>
          <input aria-label="Search news" id="search" placeholder={page==='saved'?'Search saved…':'Search news…'}
            autoComplete="off" value={query} onChange={e => search(e.target.value)}
            onKeyDown={e => {if (e.key === 'Escape') {search(''); setExpanded(false); e.currentTarget.blur()}}}/>
          {query || expanded ? <button aria-label="Clear search" onClick={() => { search(''); setExpanded(false) }}><X size={17}/></button> : <kbd>/</kbd>}
        </div>
        <button onClick={changeTheme} className="theme" title={'Switch to ' + mode + ' mode'} aria-label={'Switch to ' + mode + ' mode'}>
          {light ? <Moon size={20}/> : <Sun size={21}/>}
        </button>
      </div>
    </div>
  </header>
}

export function SourceDialog({news,close}: {news: News,close:()=>void}) {
  return <Dialog title="News sources" close={close}>
    <div className="dialog-content">
      <h2>News sources</h2>
      <p>Sentinel uses public news feeds. Each story shows an AI summary or a short publisher brief. AI can make mistakes. Photos illustrate topics.</p>
      <p>Last checked {stamp(news.updated)}. {news.stories.length} stories in this edition.</p>
      <ul className="sources">{news.feeds.map((feed,i) =>
        <li key={i}><Rss size={15}/>{feed.name}{!feed.ok && <small>Unavailable</small>}</li>)}</ul>
      <a href="./credits.txt" target="_blank" rel="noopener noreferrer" className="link">Photo and design credits <ExternalLink size={14}/></a>
    </div>
  </Dialog>
}

type FilterProps = {
  filters: Filters, apply: (v:Filters)=>void, archive: Story[], last: number
}

function FilterDialog({filters,apply,archive,last,close}: FilterProps & {close:()=>void}) {
  const [draft,setDraft] = useState(filters)
  const options = {
    source: [defaults.source,...new Set(archive.map(s=>s.source).sort())],
    period: last ? periods : periods.slice(0,3),
    sort: [defaults.sort,'Oldest first'],
  }
  const names = {source:'Publisher',period:'Published',sort:'Order'}
  return <Dialog title="Filter news" close={close}>
    <form className="dialog-content" onSubmit={e => {e.preventDefault(); apply(draft); close()}}>
      <h2>Filter news</h2>
      {(Object.keys(options) as (keyof Filters)[]).map(k => <label key={k}>
        {names[k]}
        <select value={draft[k]} onChange={e => setDraft({...draft,[k]:e.target.value})}>
          {options[k].map(item => <option key={item}>{item}</option>)}
        </select>
      </label>)}
      <div className="actions">
        <button type="button" className="link" onClick={() => setDraft(defaults)}>Reset filters</button>
        <button className="primary" type="submit"><Check size={16}/>Apply filters</button>
      </div>
    </form>
  </Dialog>
}

type FeedProps = FilterProps & {
  reader: Reader, stories: Story[], title: string, topic: Topic, setTopic: (t:Topic)=>void,
  clear: ()=>void, list: boolean, toggle: ()=>void, plain:boolean, bookmarks: boolean,
  visit: ()=>void, updated: React.ReactNode,
}

export function Feed({reader,stories,title,topic,setTopic,list,toggle,clear,plain,bookmarks,visit,updated,...config}:FeedProps) {
  const [filtering,setFiltering] = useState(false)
  const [count,setCount] = useState(9)
  const {filters,archive} = config
  const selected = (Object.keys(defaults) as (keyof Filters)[]).filter(k => filters[k] !== defaults[k])
  const noBookmarks = bookmarks && !archive.length
  return <section className="feed" aria-label={title}>
    <div className="section-head">
      <h2>{title}</h2>
      {plain && updated}
      {!plain && <span aria-live="polite" className="total">{stories.length} {stories.length===1?'story':'stories'}</span>}
      <div className="view-selector">
        <button title="Grid view" aria-label="Grid view" aria-pressed={!list} onClick={() => list && toggle()}><LayoutGrid size={17}/></button>
        <button title="List view" aria-label="List view" aria-pressed={list} onClick={() => !list && toggle()}><List size={19}/></button>
      </div>
    </div>
    {!noBookmarks && <div className="filter-bar">
      <div className="topics">
        {topics.map(t => <button key={t} onClick={e => {
          setTopic(t); setCount(9)
          e.currentTarget.scrollIntoView({block:'nearest',inline:'nearest'})
          window.scrollTo(0,0)
        }} aria-pressed={topic===t}>{labels[t]}</button>)}
      </div>
      <button className="filter" aria-label="Filters" onClick={() => setFiltering(true)}>
        <SlidersHorizontal size={16}/><span>Filters</span>{selected.length > 0 && <b>{selected.length}</b>}
      </button>
    </div>}
    {selected.length > 0 && <div className="active-filters">
      {selected.map(k => <button key={k} onClick={() => config.apply({...filters,[k]:defaults[k]})}>{filters[k]}<X size={13}/></button>)}
    </div>}
    {stories.length ? <>
      <div className={list?'story-list':'story-grid'}>{stories.slice(0,count).map(story =>
        <Card key={story.id} story={story} reader={reader}/>)}</div>
      {stories.length > count && <button className="more" onClick={() => setCount(count+9)}>Load more stories <ArrowDown size={16}/></button>}
    </> : <div className="empty">
      {noBookmarks ? <Bookmark size={28}/> : <FilterX size={28}/>}
      <h3>{noBookmarks?'No saved stories yet':'No stories found'}</h3>
      <p>{noBookmarks?'Use the bookmark on a story to save it in this browser.':'Try a different keyword, publisher or time range.'}</p>
      <button className="primary" onClick={noBookmarks?visit:clear}>{noBookmarks?'Browse news':'Clear search and filters'}</button>
    </div>}
    {filtering && <FilterDialog {...config} close={() => setFiltering(false)}/>}
  </section>
}

export function Brief({news,reader}: {news:News,reader:Reader}) {
  const [back,setBack] = useState(0)
  const end = news.updated - back * day
  const {count,articles} = digest(news.stories, news.updated,back)
  return <section className="brief">
    <div className="section-head">
      <h1>Daily brief</h1>
      <div className="date-choice">
        <select aria-label="Brief period" value={back} onChange={e => setBack(Number(e.target.value))}>
          {[0,1,2,3,4,5,6].map(n => <option key={n} value={n}>
            {n === 0 ? 'Latest 24 hours' : 'Ending ' + new Date(news.updated-day*n).toLocaleDateString('en',{day:'numeric',month:'short'})}
          </option>)}
        </select><ChevronDown size={16}/>
      </div>
    </div>
    <p>{stamp(end-day)} – {stamp(end)}</p>
    <p>{count ? articles.length + ' highlights from ' + count + (count===1?' story':' stories') + ', with a mix of topics.' : 'No stories in this edition. Try another date.'}</p>
    {back === 0 && news.brief?.text && <div className="summary">
      <h3>AI summary</h3><p>{news.brief.text}</p>
      <small>Based on the publisher feeds below. AI can make mistakes.</small>
    </div>}
    <div className="story-list">{articles.map(s => <Card story={s} reader={reader} key={s.id}/>)}</div>
  </section>
}
