"use client"
import {WordReview} from './word-review'
import {coverTitle,findQuestions,readDocument} from './documents'
import {Manual,ManualEditor,Tasks} from './manual'
import {compareGuide} from './guidelines'
import {Importer,ReportView,FileLibrary,wordFile} from './importer'
import {History,SourcesImport,MatchRecords} from './research'
import {Upload,Files,FileText,ListChecks} from 'lucide-react'
import React,{useState,useEffect,useRef,useMemo} from 'react'
import {LayoutDashboard,BookOpen,LibraryBig,Quote,ClipboardCheck,ChevronDown,ChevronRight,ChevronsUpDown,Search,Plus,PanelLeft,CalendarDays,BookMarked,Check,Link2Off,NotebookPen,SpellCheck2,X,Trash2,Download,FileSearch,Goal,PenLine,LogIn,LogOut,FolderOpen,UserRound,CheckCheck,Printer,CircleHelp,Bookmark,Ellipsis,ArrowUp,ArrowDown,Languages,ListTree,NotebookText,TextAlignStart,CircleCheck,Settings,BookCopy,FileClock} from 'lucide-react'
import {type Row,type Project,type Desk,uid,blank,sample,terms,labels,kinds,get,wordCount,words,check,categories,outline,lines,citation,bibliography} from './model'

const titles:Record<string,string>={manual:'University manual',files:'Project files',home:'Overview',chapters:'Chapters',outlines:'Outlines',questions:'Research questions',claims:'Claims',sources:'Sources',quotes:'Quotations',notes:'Footnotes',bib:'Bibliography',review:'Chapter review',submit:'Submission',project:'Project settings'}
const icons:Record<string,any>={manual:BookOpen,files:Files,home:LayoutDashboard,chapters:BookOpen,outlines:ListTree,questions:CircleHelp,claims:Bookmark,sources:LibraryBig,quotes:Quote,notes:NotebookText,bib:BookCopy,review:FileSearch,submit:ClipboardCheck,project:Settings}
const statuses=['Not started','In progress','Drafted','Verified','Revised','Final']
const issueIcons=[Link2Off,Quote,NotebookPen,SpellCheck2,BookMarked,FileClock,ListChecks]
const checklist=['Check every quotation against the edition cited','Review source support for each claim','Check transliteration, translations and names','Check notes and bibliography against the department guide','Confirm the title page, margins and pagination','Prepare the final file and obtain supervisor approval']
const key='scribe-guest-1'
const fmt=(n:number)=>n.toLocaleString('en-US')
const date=(s:string)=>s?new Date(s+'T12:00:00').toLocaleDateString('en-US',{day:'numeric',month:'short',year:'numeric'}):'No deadline'
function download(name:string,text:string){
 const a=document.createElement('a'); const url=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)
}
function Text({value}:{value:string}){return <>{value.split('*').map((v,i)=>i%2?<em key={i}>{v}</em>:v)}</>}
function State({s}:{s:string}){
 const style=({Revised:'done',Final:'done',Answered:'done',Verified:'verified',Drafted:'draft',Read:'draft','In progress':'half',Reading:'half'} as Record<string,string>)[s]||'emptyStatus'
 return <span className={'tag '+style}><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" aria-hidden="true">
 <circle cx="10" cy="10" r="8" strokeWidth="1.65" fill={style==='done'?'currentColor':'none'}/>
 {(style==='done'||style==='verified')&&<path d="m6 10 2.6 2.6 5.4-5.4" stroke={style==='done'?'white':'currentColor'} strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round"/>}
 {style==='draft'&&<circle cx="10" cy="10" r="4.8" fill="currentColor" stroke="none"/>}
 {style==='half'&&<path d="M10 4.5a5.5 5.5 0 0 1 0 11Z" fill="currentColor" stroke="none"/>}
 </svg>{s}</span>
}
function Modal({title,close,wide,children}:{title:string,close:()=>void,wide?:boolean,children:React.ReactNode}){
 const el=useRef<HTMLDialogElement>(null)
 useEffect(()=>{const n=el.current!;n.showModal();return()=>n.close()},[])
 return <dialog ref={el} className={wide?'wide':''} onCancel={e=>{e.preventDefault();close()}} aria-label={title}><div className="modalHead"><h2>{title}</h2><button className="icon" aria-label="Close" onClick={close}><X/></button></div>{children}</dialog>
}
function Logo({home}:{home:()=>void}){return <button className="brand" aria-label="Thes_is overview" onClick={home}><svg viewBox="0 0 38 36" xmlns="http://www.w3.org/2000/svg" fill="currentColor"><path d="M2 7 10 10.5v19L2 26Zm10-5 6 3v28l-6-3zm8 7 7-4v23l-7 5zm9 1.5L36 7v19l-7 3.5z"/></svg>Thes_is</button>}
function App(){
 const [desk,setDesk]=useState<Desk>(sample)
 const accountKey=useRef('')
 const [mode,setMode]=useState('loading'),[saving,setSaving]=useState(''),[error,setError]=useState('')
 const pendingGuest=useRef(false)
 const revision=useRef(0),pending=useRef<Desk|null>(null),busy=useRef(false)
 const [page,setPage]=useState('home'),[drawer,setDrawer]=useState(false),[mini,setMini]=useState(false)
 const [popup,pop]=useState(''),[kind,setKind]=useState(''),[row,R]=useState<Row>({id:'',title:''}),[dirty,D]=useState(false)
 const [query,Q]=useState(''),[filter,F]=useState(''),[status,S]=useState(''),[group,G]=useState(''),[left,L]=useState(''),[right,H]=useState('')
 const [showLimit,limit]=useState(60)
 const [message,M]=useState('')
 const p=desk.projects.find(x=>x.id===desk.current)||desk.projects[0]
 const cover=useMemo(()=>{
  if(!p.imported)return ''
  if(p.imported.coverTitle)return p.imported.coverTitle
  const front=p.chapters[0]
  return front?.front||front?.title==='Front matter'?coverTitle(lines(front?.draft||'').map(text=>({text}))):''
 },[p])
 const fromName=!!p.imported&&p.imported.coverTitle===undefined&&p.title.trim().toLowerCase()===p.imported.name.replace(/\.[^.]+$/,'').replace(/[_-]/g,' ').trim().toLowerCase()
 const heroTitle=fromName?(cover||'Enter thesis title'):p.title
 const missingQuestions=useMemo(()=>p.imported?p.chapters.flatMap(findQuestions).filter(q=>!p.questions.some(v=>v.title===q.title)):[],[p])
 const issues=useMemo(()=>check(p),[p])
 const manualCheck=useMemo(()=>p.guide?compareGuide(p,p.guide):null,[p])
 const stats=categories.map((label,i)=>({label,i,n:issues.filter(t=>t.group===label).length})).filter(v=>v.n)
 const mainChapters=p.imported?p.chapters.filter(c=>/^chapter\s+(?:\d+|[ivxlcdm]+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/i.test(c.title)):[]
 const total=p.chapters.reduce((n,c)=>n+words(c),0)
 const verified=p.claims.filter(a=>a.status==='Verified'&&a.sources?.some((s:string)=>get(p,'sources',s))).length
 const biblio=[...p.bib].sort((a,b)=>a.title.localeCompare(b.title))
 const isEdit=!!row.id
 useEffect(()=>{
  let active=true
  fetch('/api/workspace',{cache:'no-store'}).then(async r=>{
   if(!active)return
   if(r.status===401){const saved=sessionStorage.getItem(key);if(saved)setDesk(JSON.parse(saved));setMode('guest');return}
   if(!r.ok)throw Error()
   const data=await r.json() as {revision:number,data:Desk|null,owner:string}
   if(!active)return
   accountKey.current=data.owner;revision.current=data.revision;setMode('account')
   if(data.data)setDesk(data.data)
   if(sessionStorage.getItem(key))pop('import')
  }).catch(()=>{if(active)setMode('failed')})
  return()=>{active=false}
 },[])
 useEffect(()=>{
  const keydown=(e:KeyboardEvent)=>{
   if(e.key==='Escape'&&!kind&&!document.querySelector('dialog[open]')){pop('');setDrawer(false)}
   if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'&&!kind&&!document.querySelector('dialog[open]')){e.preventDefault();pop('search');Q('')}
  }
  const before=(e:BeforeUnloadEvent)=>{if(pending.current||busy.current||dirty){e.preventDefault();e.returnValue=true}}
  window.addEventListener('keydown',keydown);window.addEventListener('beforeunload',before)
  return()=>{window.removeEventListener('keydown',keydown);window.removeEventListener('beforeunload',before)}
 },[kind,dirty])
 useEffect(()=>{if(message){let t=setTimeout(()=>M(''),2500);return()=>clearTimeout(t)}},[message])
 async function sync(){
  if(busy.current||!pending.current)return
  busy.current=true;setSaving('Saving…');setError('')
  while(pending.current){
   const data:Desk=pending.current;pending.current=null
   try{
    const r=await fetch('/api/workspace',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({data,revision:revision.current,owner:accountKey.current})})
    if(!r.ok)throw Error(r.status===409?'This workspace changed elsewhere. Download your changes before reloading.':r.status===413?'Storage limit reached. Export a copy and reduce the project size.':'Save failed. Check your connection.')
    revision.current=(await r.json() as {revision:number}).revision
    if(pendingGuest.current){sessionStorage.removeItem(key);pendingGuest.current=false}
   }catch(e){pending.current=pending.current||data;setError((e as Error).message);break}
  }
  busy.current=false;setSaving('')
 }
 function persist(next:Desk){
  if(mode==='loading'||mode==='failed'){M('Workspace unavailable. Reload to try again.');return}
  setDesk(next)
  if(mode==='guest'){try{sessionStorage.setItem(key,JSON.stringify(next));setError('')}catch{setError('Tab storage full. Download a backup now.')}return}
  pending.current=next;void sync()
 }
 function update(next:Project){persist({...desk,projects:desk.projects.map(x=>x.id===p.id?next:x)})}
 function move(to:string,ch='',bucket=''){
  limit(60);setPage(to);setDrawer(false);pop('');setKind('');D(false);F(ch);G(bucket);Q('');S('');window.scrollTo(0,0)
 }
 function switchTo(id:string){persist({...desk,current:id});L('');H('');move('home')}
 function edit(k:string,r?:Row,values:Record<string,any>={}){
  if(mode==='loading'||mode==='failed'){M('Please wait for your workspace to open.');return}
  const ch=values.chapter??(filter||(p.chapters.length===1?p.chapters[0].id:''))
  const id=k==='notes'?Math.max(0,...p.notes.filter(n=>n.chapter===ch).map(n=>+n.number))+1:1
  const def:Row=k==='project'?blank(''):{id:'',title:'',chapter:ch,status:k==='sources'?'To read':k==='chapters'?'Not started':'Drafted',number:id,type:'Book',sources:[],lines:k==='outlines'?outline(p):'',...values}
  R(k==='project'&&r&&fromName?{...r,title:cover}:r||def);D(false);pop('');setKind(k);setDrawer(false)
 }
 function close(){if(!dirty||confirm('Discard unsaved edits?')){setKind('');D(false)}}
 function field(k:string,v:any){
  const extra=k==='claim'&&kind==='notes'&&v?{source:get(p,'claims',v)?.sources?.[0]||'',locator:get(p,'claims',v)?.locator||row.locator}:k==='chapter'&&kind==='notes'?{claim:'',number:Math.max(0,...p.notes.filter(n=>n.chapter===v&&n.id!==row.id).map(n=>+n.number))+1}:k==='chapter'&&kind==='quotes'?{note:''}:{}
  R({...row,[k]:v,...extra});D(true)
 }
 function save(e:React.FormEvent){
  e.preventDefault()
  if(!row.title.trim())return alert('Enter a title or text.')
  const item={...row,title:row.title.trim(),id:row.id||uid()} as Row
  if(kind==='project'&&item.imported&&item.title!==p.title)item.imported={...item.imported,coverTitle:item.imported.coverTitle||cover||''}
  if(kind==='project'&&item.stage!=='Submitted')delete item.sent
  if(kind==='project'){
   if(!isEdit){persist({projects:[item as Project,...desk.projects],current:item.id});L('');H('');move('home')}
   else update(item as Project)
  }else{
   if(kind==='chapters'&&isEdit){
    const old=get(p,kind,item.id)
    if(old?.draft&&old.draft!==item.draft){
     item.history=[{draft:old.draft,date:new Date().toISOString()},...(old.history||[])].slice(0,3)
     if(['Verified','Final'].includes(item.status)&&item.status===old.status)item.status='Revised'
    }
   }
   if(kind==='chapters'&&item.draft?.trim()&&item.status==='Not started')item.status='In progress'
   if(kind==='outlines'&&!lines(item.lines).length)return alert('Add at least one chapter.')
   if(kind==='notes'&&item.claim){const linked=get(p,'claims',item.claim);if(linked&&(linked.chapter!==item.chapter||!linked.sources?.includes(item.source)))return alert('Choose a supporting source from the linked claim, or update that claim first.')}
   if(kind==='claims'&&item.status==='Verified'&&!item.sources.length)return alert('Link a supporting source before marking this claim verified.')
   let rows:Row[]=isEdit?p[kind].map((x:Row)=>x.id===item.id?item:x):[...p[kind],item]
   if(kind==='notes')rows.sort((a,b)=>a.number-b.number)
   const changed={...p,[kind]:rows}
   if(kind==='chapters'&&item.history?.length&&!fits(changed,false)){
    if(!confirm('There is not enough room for this draft and its history. Clear earlier text versions of this chapter to save it?'))return
    item.history=[]
   }
   if(!fits(changed,false))return alert('Workspace full. Export a copy and free some space before saving this change.')
   update(changed)
   if(kind==='outlines'){H(item.id);if(left===item.id)L('')}
  }
  setKind('');D(false);M(mode==='guest'?'Saved in this tab only':'Changes applied')
 }
 function remove(){
  if(!confirm(kind==='project'?'Delete this project and all its research?':'Delete this '+labels[kind].toLowerCase()+'? Related records will be kept with this link removed.'))return
  if(kind==='project'){
   const projects=desk.projects.filter(x=>x.id!==p.id)
   persist(projects.length?{projects,current:projects[0].id}:sample());move('home')
  }else{
   const b={...p}
   for(const k of kinds)b[k]=p[k].filter((x:Row)=>x.id!==row.id).map((x:Row)=>{
    const y={...x}
    for(const prop of ['claim','chapter','note','source','question'])if(y[prop]===row.id)y[prop]=''
    if(y.sources?.includes(row.id)){y.sources=y.sources.filter((id:string)=>id!==row.id);if(!y.sources.length)y.status='Drafted'}
    return y
   })
   if(kind==='sources')b.files=p.files?.map((f:Row)=>f.source===row.id?{...f,source:''}:f)
   update(b);if(filter===row.id)F('');if(kind==='outlines'){H('');L('')}
  }
  D(false);setKind('')
 }
 function order(i:number,j:number){const chapters=[...p.chapters];chapters.splice(j,0,...chapters.splice(i,1));update({...p,chapters})}
 function applyOutline(o:Row){
  const rest=[...p.chapters]
  const chapters=lines(o.lines).map(title=>{
   const i=rest.findIndex(c=>c.title.toLowerCase()===title.toLowerCase())
   return i<0?{id:uid(),title,status:'Not started'}:rest.splice(i,1)[0]
  })
  if(confirm('Use this order? Matching titles keep their drafts. New titles create chapters. '+rest.length+' unmatched chapters will stay at the end.')){
   update({...p,chapters:[...chapters,...rest],outlines:[...p.outlines,{title:'Before '+o.title,id:uid(),lines:outline(p)}]});move('chapters')
  }
 }
 const input=(name:string,label:string,place='',type='text',req=false)=><label>{label}<input type={type} dir="auto" value={row[name]??''} onChange={e=>field(name,e.target.value)} placeholder={place} required={req} min={type==='number'?1:undefined}/></label>
 const area=(name:string,label:string,place='',rows=3,req=false)=><label>{label}<textarea dir="auto" rows={rows} value={row[name]||''} required={req} onChange={e=>field(name,e.target.value)} placeholder={place}/></label>
 function select(name:string,label:string,opts:(Row|string)[],empty=''){
  return <label>{label}<select value={row[name]||''} onChange={e=>field(name,e.target.value)}>{empty&&<option value="">{empty}</option>}{opts.map(o=>typeof o==='string'?<option key={o}>{o}</option>:<option key={o.id} value={o.id}>{o.title}</option>)}</select></label>
 }
 const chSelect=select('chapter','Chapter',p.chapters,'Unassigned')
 const sourceSelect=select('source','Source',p.sources,'No source linked')
 const stage=select('status','Status',kind==='sources'?['To read','Reading','Read','Verified']:statuses)
 const src=get(p,'sources',row.source)
 const showForm=kind&&<Modal key={kind} title={kind==='project'&&isEdit?'Project settings':(isEdit?'Edit ':'New ')+labels[kind].toLowerCase()} close={close} wide={kind==='chapters'||kind==='project'}>
 <form onSubmit={save}><div className="fields">
 {kind==='project'?<>
 {input('title','Thesis title','Working title','text',true)}
 {isEdit&&<details><summary>Read title from manuscript</summary>
 {cover&&<button type="button" className="link" onClick={()=>field('title',cover)}>Use detected title</button>}
 <p>Choose your original to read the cover. This updates only the title field.</p>
 <input aria-label="Read cover title" type="file" accept=".docx,.pdf,.md,.txt" onChange={async e=>{
  const file=e.target.files?.[0];if(!file)return
  try{const d=await readDocument(file);if(!d.title)return alert('No clear title found. Enter your thesis title above.');field('title',d.title)}catch(e){alert((e as Error).message)}
 }}/></details>}
 <div className="two">{input('degree','Project type','e.g. Doctoral thesis')}{input('field','Field of study')}</div>
 <div className="two">{input('due','Submission date','','date')}{input('goal','Word target','','number')}</div>
 {select('stage','Project stage',['Research','Drafting','Revision','Final review','Submitted'])}
 <details open={!!row.terms}><summary><Languages/> Transliteration rules</summary>
 <p>Use one line per term. Put the spelling you prefer first, followed by an equals sign and the variants to flag.</p>
 {area('terms','Preferred spelling and variants','isnād = isnad',5)}
 <button type="button" className="link" onClick={()=>field('terms',[row.terms,terms].filter(Boolean).join('\n'))}>Add Arabic examples</button>
 </details>
 </>:kind==='chapters'?<>
 {input('title','Chapter title','','text',true)}
 <div className="two">{stage}{input('words','External word count (optional)','Count draft automatically','number')}</div>
 {area('draft','Chapter draft','Write or paste your chapter. Mark footnotes with [1], [2] and so on.',12)}
 <small>{fmt(wordCount(row.draft))} words in the editor. Use [1], [2] for footnotes. An external count overrides this total.</small>
 {isEdit&&<div className="chips">{['questions','claims','quotes','notes'].map(k=><button type="button" key={k} onClick={()=>{if(!dirty||confirm('Leave without saving edits?'))move(k,row.id)}}>{titles[k]} · {p[k].filter((v:Row)=>v.chapter===row.id).length}</button>)}</div>}
 <History row={row} change={v=>field('draft',v)}/>
 {area('memo','Revision notes','What needs to change?',2)}
 </>:kind==='outlines'?<>
 {input('title','Outline name','e.g. Thematic structure','text',true)}
 {area('lines','Chapters in order','One chapter title per line',9,true)}
 {area('memo','Why this order?','What does this structure make easier to explain?')}
 </>:kind==='sources'?<>
 {select('type','Source type',['Book','Journal article','Primary text','Manuscript','Website','Other'])}
 {input('title','Title','','text',true)}
 {input('author','Author as cited in notes')}
 {input('sort','Author as listed in the bibliography','Surname, First name')}
 <div className="two">{input('surname','Short author name')}{input('short','Short title')}</div>
 {row.type==='Journal article'?<>{input('journal','Journal')}<div className="two">{input('volume','Volume and issue','12, no. 2')}{input('pages','Page range')}</div></>:<>{input('publisher','Publisher or archive')}{input('edition','Edition, editor or translator')}</>}
 <div className="two">{input('year','Year')}{stage}</div>
 {input('url','URL or DOI link','https://','url')}
 {area('memo','Research notes','Edition details, manuscript number or relevant passages')}
 {isEdit&&<small>Linked to {p.claims.filter(a=>a.sources?.includes(row.id)).length} claims and {p.notes.filter(n=>n.source===row.id).length} footnotes. Saved citations remain editable snapshots.</small>}
 </>:<>
 {['claims','quotes','questions'].includes(kind)&&area('title',labels[kind],'',3,true)}
 {kind!=='bib'&&chSelect}
 {kind==='claims'&&<>
 {select('question','Research question',p.questions,'No question linked')}
 <fieldset><legend>Supporting sources</legend>{p.sources.length?p.sources.map(s=><label className="tick" key={s.id}><input type="checkbox" checked={row.sources.includes(s.id)} onChange={e=>field('sources',e.target.checked?[...row.sources,s.id]:row.sources.filter((id:string)=>id!==s.id))}/><span>{s.title} <small>{s.year}</small></span></label>):<p>Add a source in the library, then link it here.</p>}</fieldset>
 </>}
 {['notes','quotes','bib'].includes(kind)&&sourceSelect}
 {kind==='notes'&&<>{input('number','Footnote number','','number',true)}{select('claim','Claim supported',p.claims.filter(a=>a.chapter===row.chapter),'No claim linked')}</>}
 {['notes','quotes','claims'].includes(kind)&&input('locator','Page or locator','Page, volume, section, verse or report number')}
 {kind==='quotes'&&<>{select('note','Footnote',p.notes.filter(n=>n.chapter===row.chapter).map(n=>({...n,title:n.number+'. '+n.title})),'No footnote linked')}{area('translation','Translation (optional)')}</>}
 {['notes','bib'].includes(kind)&&<>
 {src&&<div className="chips">{kind==='bib'?<button type="button" onClick={()=>field('title',bibliography(src))}>Generate entry</button>:<><button type="button" onClick={()=>field('title',citation(src,row.locator||''))}>Generate full note</button><button type="button" onClick={()=>field('title',citation(src,row.locator||'',true))}>Generate short note</button></>}</div>}
 {row.previous&&<details><summary>Before the last correction</summary><p>{row.previous}</p><button type="button" className="link" onClick={()=>field('title',row.previous)}>Restore earlier text</button></details>}
 {area('title',kind==='bib'?'Bibliography entry':'Footnote text','Use *asterisks* for italics.',4,true)}
 <small>Chicago drafts work best for books and journal articles. Check names, edition details and punctuation against your university guide.</small>
 </>}
 {stage}{area('memo',kind==='questions'?'Working answer':'Notes','',2)}
 </>}
 </div><footer>{isEdit&&<button type="button" className="icon danger" aria-label={'Delete '+labels[kind]} onClick={remove}><Trash2/></button>}<span className="grow"/><button type="button" className="secondary" onClick={close}>Cancel</button><button className="primary">{isEdit?'Save changes':kind==='project'?'Create project':'Save '+labels[kind].toLowerCase()}</button></footer></form></Modal>
 function nav(k:string){
  const Icon=icons[k];return <button key={k} aria-current={page===k?'page':undefined} className={page===k?'active':''} onClick={()=>move(k)}><Icon/>{titles[k]}</button>
 }
 function chapters(home=false){
  const rows=p.chapters.filter(c=>home?(!mainChapters.length||mainChapters.includes(c)):matches(c))
  return <section className="box tableBox">
   {home&&<div className="boxhead"><h2>Chapter progress</h2><button className="link" onClick={()=>move('chapters')}>View all <ChevronRight/></button></div>}
   {rows.length?<><div className={'chapter thead '+(!home?'full':'')}><span>Chapter</span><span>Status</span><span>Words</span><span/></div>
   {rows.slice(0,home?6:undefined).map(c=>{
    const i=p.chapters.indexOf(c)
    return <div className="chapterRow" key={c.id}><button className={'chapter '+(!home?'full':'')} onClick={()=>edit('chapters',c)}><span className="chapterTitle"><span className="chapterNo">{String(home&&mainChapters.length?mainChapters.indexOf(c)+1:i+1).padStart(2,'0')}</span><span>{c.title}</span></span><span><State s={c.status}/></span><span>{words(c)?fmt(words(c)):'—'}</span><ChevronRight/></button>
    {!home&&<div className="orders"><button className="icon" aria-label="Move up" disabled={i===0} onClick={()=>order(i,i-1)}><ArrowUp/></button><button className="icon" aria-label="Move down" disabled={i===p.chapters.length-1} onClick={()=>order(i,i+1)}><ArrowDown/></button><button className="icon" title="Review chapter" aria-label="Review chapter" onClick={()=>move('review',c.id)}><ClipboardCheck/></button></div>}</div>
   })}</>:empty('chapters')}</section>
 }
 function matches(r:Row){return (!status||r.status===status)&&(!filter||r.chapter===filter)&&(!query.trim()||JSON.stringify(r).toLowerCase().includes(query.trim().toLowerCase()))}
 function empty(k:string){return <div className="empty"><FileSearch/><h3>{p[k].length?'No matches':'No '+titles[k].toLowerCase()+' yet'}</h3>{p[k].length?<button className="link" onClick={()=>move(k)}>Clear filters</button>:<button className="link" onClick={()=>edit(k)}><Plus/>Add {labels[k].toLowerCase()}</button>}</div>}
 function metric(k:string,label:string,value:React.ReactNode,Icon:typeof BookOpen){
  return <button className="metric" onClick={()=>move(k)}><span className="metricIcon"><Icon/></span><span className="metricText"><strong>{value}</strong><span>{label}</span></span></button>
 }
 function overview(){
  return <div className="dashboard">
  <section className="hero">
   <div className="titleBlock">
    <div className="eyebrow">{p.degree||'Thesis project'}<button className="icon" title="Edit project" aria-label="Edit project" onClick={()=>edit('project',p)}><PenLine/></button></div>
    <h1 className={heroTitle.length>75?'longTitle':''} dir="auto">{heroTitle}</h1>
    <div className="meta"><span><CalendarDays/>{p.due?'Due '+date(p.due):'No deadline'}</span>{!!p.goal&&<span><Goal/>{fmt(+p.goal)} word target</span>}</div>
   </div>
   <div className="artwork" aria-hidden="true">
    <svg width="0" height="0" className="filterDefs"><defs>
     <filter id="paper" colorInterpolationFilters="sRGB">
      <feComponentTransfer result="brightPaper">
       {['R','G','B'].map(channel=>{
        const Curve=({R:'feFuncR',G:'feFuncG',B:'feFuncB'} as const)[channel as 'R'|'G'|'B']
        return <Curve key={channel} type="table" tableValues="0 .05 .1 .15 .2 .25 .3 .35 .4 .45 .5 .55 .6 .65 .7 .75 .81 .91 1 1 1"/>
       })}
      </feComponentTransfer>
      <feColorMatrix in="brightPaper" type="saturate" values="0" result="neutral"/>
      <feColorMatrix in="brightPaper" type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  -1.06 -3.58 -0.36 0 4.9" result="ink"/>
      <feComposite in="ink" in2="neutral" operator="over"/>
     </filter>
    </defs></svg>
    <div className="books"/>
   </div>
  </section>
  <div className="metrics">
   {metric('chapters',(mainChapters.length||p.chapters.length)===1?'Chapter':'Chapters',mainChapters.length||p.chapters.length,BookOpen)}
   {metric('chapters','Words written',fmt(total),TextAlignStart)}
   {metric('sources','Sources',p.sources.length,LibraryBig)}
   {metric('claims','Verified claims',<>{verified}<i> / {p.claims.length}</i></>,CircleCheck)}
  </div>
  <div className="mainGrid">
   {chapters(true)}
   <section className="attention">
    <div className="boxhead"><h2>Needs attention</h2><b className="count">{issues.length}</b></div>
    <div className="notices">{stats.length?stats.map(({label,i,n})=>{
     const Icon=issueIcons[i]
     return <button className="notice" onClick={()=>move('review','',label)} key={i}><Icon/><span className="grow">{label}</span><span className="amount">{n}</span><ChevronRight/></button>
    }):<div className="empty"><CheckCheck/>{p.chapters.length?'No issues flagged':'Add a chapter to start reviewing.'}</div>}</div>
    <button className="primary reviewBtn" onClick={()=>move('review')}><ClipboardCheck/>Review chapters</button>
   </section>
  </div></div>
 }
 function record(k:string,r:Row){
  const c=get(p,'chapters',r.chapter),s=get(p,'sources',r.source)
  return <div className="record" key={r.id}>
   <button onClick={()=>edit(k,r)}><div className="grow">
    <div className="recordTitle" dir="auto">{k==='notes'?r.number+'. ':''}<Text value={r.title}/></div>
    <small>{[c?.title,k==='sources'?[r.author,r.year,r.type].filter(Boolean).join(' · '):s?.title,k==='claims'?(r.sources?.length?'':'No source linked'):null,r.locator].filter(Boolean).join(' · ')}</small>
    {k==='claims'&&r.sources?.length>0&&<div className="linked">{r.sources.map((id:string)=>{const src=get(p,'sources',id);return <span key={id}><BookOpen/>{src?.author||src?.title} {src?.year}</span>})}</div>}
    {k==='quotes'&&r.translation&&<p>{r.translation}</p>}{k==='questions'&&r.memo&&<p>{r.memo}</p>}
   </div><State s={r.status}/><ChevronRight/></button>
   {['sources','claims','questions','quotes','notes','bib'].includes(k)&&<div className="actions">
   {k==='sources'&&<>
    <button onClick={()=>move('files',r.id)}>Attach file</button>
    {r.url&&/^https?:\/\//.test(r.url)&&<a target="_blank" rel="noreferrer" href={r.url}>Open source</a>}
    <button onClick={()=>edit('claims',undefined,{sources:[r.id]})}>Add claim</button>
    <button onClick={()=>edit('quotes',undefined,{source:r.id})}>Add quotation</button>
    <button onClick={()=>{const entry=p.bib.find(b=>b.source===r.id);edit('bib',entry,{source:r.id,title:bibliography(r)})}}>{p.bib.some(b=>b.source===r.id)?'Edit bibliography entry':'Add to bibliography'}</button></>}
   {k==='claims'&&<><button onClick={()=>edit('notes',undefined,{source:r.sources?.[0]||'',claim:r.id,chapter:r.chapter,locator:r.locator})}>Add footnote</button>{r.sources.map((id:string,i:number)=><button key={id} onClick={()=>edit('sources',get(p,'sources',id))}>View source {i+1}</button>)}</>}
   {k==='questions'&&<button onClick={()=>edit('claims',undefined,{question:r.id,chapter:r.chapter})}>Add claim</button>}
   {['notes','bib','quotes'].includes(k)&&<><button onClick={async()=>{try{await navigator.clipboard.writeText(r.title);M('Copied')}catch{pop('copy');R(r)}}}>Copy text</button>{s&&<button onClick={()=>edit('sources',s)}>View source</button>}</>}
   </div>}
  </div>
 }
 const chapterPicker=<select aria-label="Filter by chapter" value={filter} onChange={e=>F(e.target.value)}><option value="">All chapters</option>{p.chapters.map(c=><option key={c.id} value={c.id}>{c.title}</option>)}</select>
 function library(){
  const rows=(page==='bib'?biblio:p[page]).filter(matches)
  return <><div className="pageTitle"><h1>{titles[page]}</h1><button className="primary" onClick={()=>edit(page)}><Plus/>New {labels[page].toLowerCase()}</button></div>
   <div className="filters"><input type="search" placeholder={'Find '+titles[page].toLowerCase()} aria-label="Filter records" value={query} onChange={e=>Q(e.target.value)}/>{!['bib','sources','chapters'].includes(page)&&chapterPicker}
   <select aria-label="Filter by status" value={status} onChange={e=>S(e.target.value)}><option value="">All statuses</option>{[...new Set<string>(p[page].map((r:Row)=>r.status))].map(x=><option key={x}>{x}</option>)}</select>
   {page==='sources'&&<button className="secondary" onClick={()=>pop('refs')}><Upload/>Import sources</button>}
   {page==='bib'&&<button className="secondary" disabled={!biblio.length} onClick={()=>download('Bibliography.md',biblio.map(b=>b.title).join('\n\n'))}><Download/>Export</button>}
   </div>
   {['sources','notes','bib'].includes(page)&&<MatchRecords p={p} update={update}/>}
   {page==='questions'&&!!missingQuestions.length&&<details className="report" open><summary>Found in your manuscript · {missingQuestions.length}</summary>{missingQuestions.map(q=><p key={q.id} dir="auto">{q.title}</p>)}<button className="secondary" onClick={()=>update({...p,questions:[...p.questions,...missingQuestions]})}>Add to research questions</button></details>}
   {page==='chapters'&&mainChapters.length>0&&<p>{mainChapters.length} numbered {mainChapters.length===1?'chapter':'chapters'} · {p.chapters.length} sections including preliminary and closing material</p>}
   {page==='chapters'?chapters():<section className="box">{rows.length?rows.map((r:Row)=>record(page,r)):empty(page)}</section>}</>
 }
 function compare(){
  const opts=[{title:'Current chapters',lines:outline(p),id:'current'},...p.outlines]
  const a=get(p,'outlines',left)||opts[0],b=right==='current'?opts[0]:get(p,'outlines',right)||opts[1]||opts[0]
  return <><div className="pageTitle"><h1>Compare outlines</h1><button className="primary" onClick={()=>edit('outlines')}><Plus/>New outline</button></div>
  <p>Compare two chapter orders. Editing a saved outline leaves your working chapters in place.</p>
  <div className="compare">{[a,b].map((o:Row,i)=>{
   const other=lines((i?a:b).lines)
   return <section key={i} className="box pad"><select aria-label={i?'Second outline':'First outline'} value={o.id} onChange={e=>(i?H:L)(e.target.value)}>{opts.map(x=><option key={x.id} value={x.id}>{x.title}</option>)}</select>
   {lines(o.lines).map((v,n)=><div key={n} className={'line '+(v!==other[n]?'changed':'')}><small>{n+1}</small>{v}</div>)}
   {!o.lines&&<p>There are no chapters yet.</p>}
   {o.memo&&<p>{o.memo}</p>}
   <div className="chips">{o.id==='current'?<><button onClick={()=>move('chapters')}>Manage chapters</button><button onClick={()=>edit('outlines')}>Save a copy</button></>:<><button onClick={()=>edit('outlines',o)}>Edit outline</button><button onClick={()=>applyOutline(o)}>Use this outline</button></>}</div>
   </section>})}</div><small>Highlighted rows differ between the two outlines.</small></>
 }
 function review(){
  const rows=issues.filter(t=>(!group||t.group===group)&&(!filter||t.chapter===filter))
  return <><div className="pageTitle"><h1>Chapter review</h1><button className="secondary" onClick={()=>edit('project',p)}><Languages/>Spelling rules</button></div>
  <p>Check your draft against linked claims, quotations and Chicago notes. These checks use the records you enter. Read the sources yourself before marking a claim verified.</p>
  <button className="pick" onClick={()=>move('manual')}><BookOpen/><span className="grow">University manual<small>{manualCheck?manualCheck.checks.length+' differences · '+manualCheck.manual.length+' manual checks · Review citation corrections':'Upload a manual, set rules or compare Chicago citations'}</small></span><ChevronRight/></button>
  {p.imported&&<div className="chips exportLink"><button onClick={()=>pop('correct')}><FileText/>Correct original Word file</button></div>}
  <ReportView p={p}/>
  <MatchRecords p={p} update={update}/>
  <div className="filters">{chapterPicker}<select aria-label="Issue type" value={group} onChange={e=>G(e.target.value)}><option value="">All issues</option>{categories.map(x=><option key={x}>{x}</option>)}</select>
  <button className="secondary" disabled={!rows.length} onClick={()=>download('Review.txt',p.title+'\n\n'+rows.map(i=>[i.group,get(p,'chapters',i.chapter)?.title,i.row.title,i.text].filter(Boolean).join('\n')).join('\n\n'))}><Download/>Review list</button>
  {filter&&<button className="secondary" onClick={()=>edit('chapters',get(p,'chapters',filter))}>Edit draft</button>}</div>
  <section className="box"><div className="boxhead"><h2>{rows.length} {rows.length===1?'item':'items'} to review</h2><button className="link" onClick={()=>move('review')}>Reset filters</button></div>
  {rows.slice(0,showLimit).map(({row:r,kind:k,group:g,chapter:ch,text},i)=>{
    const j=categories.indexOf(g),Icon=issueIcons[j]
    return <button key={i} onClick={()=>edit(k,r)} className="issue"><span className="tile"><Icon/></span><span className="grow"><small>{g}{k!=='chapters'&&' · '+(get(p,'chapters',ch)?.title||labels[k])}</small><b dir="auto">{r.title}</b><span>{text}</span></span><ChevronRight/></button>
  })}
  {rows.length>showLimit&&<div className="pad"><button className="secondary" onClick={()=>limit(showLimit+60)}>Show more items</button></div>}
  {!rows.length&&<div className="empty"><CheckCheck/>{p.chapters.length?'No issues flagged in this selection.':'Add your first chapter to start a review.'}</div>}</section>
  <details className="box pad"><summary>What does the review check?</summary><p>Use [1], [2] and so on in each draft. Also check repeated paragraphs, unfinished placeholders, repeated sources and duplicate bibliography entries. Link a claim and a source in its footnote. The review checks missing links, number order, citation placeholders, some unmarked quotations, first-note details, locators, punctuation and missing bibliography entries.</p><p>Configure transliteration rules under Project settings. {p.terms?'Your rules are active.':'Only mixed transliterations across chapters are checked until you add rules.'} Review variants manually, especially in titles and quoted text. Unrecorded claims and the accuracy of a citation require a human reader.</p></details></>
 }
 function manuscript(){
  return [p.title,...p.chapters.map((c,i)=>'## '+(i+1)+'. '+c.title+'\n\n'+(c.draft||'')+'\n\n'+p.notes.filter(n=>n.chapter===c.id).map(n=>'['+n.number+'] '+n.title).join('\n\n')),'## Bibliography',...biblio.map(b=>b.title)].join('\n\n')
 }
 function submission(){
  return <><div className="pageTitle"><h1>Submission</h1><State s={p.stage}/></div>
  <div className="compare"><section className="box pad"><h2>Final checklist</h2><p>{(p.done||[]).length} of {checklist.length} completed</p>
  {checklist.map((x,i)=><label key={i} className="tick"><input type="checkbox" checked={p.done?.includes(i)||false} onChange={e=>update({...p,done:e.target.checked?[...(p.done||[]),i]:p.done.filter((j:number)=>i!==j)})}/>{x}</label>)}
  <Tasks p={p} update={update}/>
  <button className="pick" onClick={()=>move('manual')}><BookOpen/><span className="grow">University manual<small>{manualCheck?manualCheck.checks.length+' differences · '+manualCheck.manual.length+' manual checks':'Add your university’s submission requirements'}</small></span><ChevronRight/></button>
  <button className="link spaced" onClick={()=>move('review')}>Review {issues.length} flagged {issues.length===1?'item':'items'}</button></section>
  <section className="box pad"><h2>Manuscript</h2><p>Keep the original Word layout and review changes before downloading a separate copy.</p>
  <button className="primary" onClick={()=>pop('correct')}><FileText/>Correct original Word file</button>
  <details className="report spaced" open={!p.imported}><summary>Export workspace text</summary><p>Use this for drafts written in Thes_is. It rebuilds the document from text, including new workspace edits. Original images, tables, complex formatting and section breaks are not included.</p>
  <div className="chips"><button disabled={!p.chapters.length} onClick={()=>wordFile(p)}><FileText/>Text draft (.docx)</button><button onClick={()=>download('Thesis.md','# '+manuscript())}><Download/>Markdown</button><button onClick={()=>window.print()}><Printer/>Print or save PDF</button></div></details>
  <hr/><h3>{p.due?'Due '+date(p.due):'No deadline set'}</h3><p>Record your submission after you send the thesis to your institution.</p>
  <button className="primary" onClick={()=>update({...p,stage:p.stage==='Submitted'?'Final review':'Submitted',sent:p.stage==='Submitted'?'':new Date().toISOString().slice(0,10)})}>{p.stage==='Submitted'?'Reopen for review':'Mark as submitted'}</button>
  {p.sent&&<p>Submitted {date(p.sent)}</p>}</section></div>
  <section className="print"><h1>{p.title}</h1>{p.chapters.map((c,i)=><article key={c.id}><h2>{i+1}. {c.title}</h2><div dir="auto">{c.draft}</div>{p.notes.filter(n=>n.chapter===c.id).map(n=><p key={n.id}>[{n.number}] <Text value={n.title}/></p>)}</article>)}<article><h2>Bibliography</h2>{biblio.map(b=><p key={b.id}><Text value={b.title}/></p>)}</article></section></>
 }
 function entryBtn(k:string){
  const Icon=icons[k]
  return <button key={k} onClick={()=>edit(k)}><Icon/>{labels[k]}</button>
 }
 const searchHits=popup!=='search'?[]:kinds.flatMap(k=>(p[k] as Row[]).filter(r=>JSON.stringify(r).toLowerCase().includes(query.toLowerCase().trim())).map(r=>({k,r}))).slice(0,40)
 function bringIn(){
  const other:Desk=JSON.parse(sessionStorage.getItem(key)!)
  const projects=other.projects.map(x=>({...x,id:uid(),files:[]}))
  const next={projects:[...projects,...desk.projects],current:projects[other.projects.findIndex(x=>x.id===other.current)].id}
  if(new TextEncoder().encode(JSON.stringify(next)).length>1849000)return alert('Your projects exceed the available space. Close this prompt and free some workspace space, then reload to try again.')
  pendingGuest.current=true;persist(next);move('home')
 }
 function fits(next:Project,add=true){
  const projects=add?[next,...desk.projects]:desk.projects.map(x=>x.id===p.id?next:x)
  return new TextEncoder().encode(JSON.stringify({projects,current:next.id})).length<1849000
 }
 function finishImport(next:Project){
  persist({projects:[next,...desk.projects],current:next.id})
  L('');H('');move(next.pendingManual?'manual':'review');if(next.pendingManual)pop('guide');M('Imported as a new project')
 }
 const backup=()=>download('Thes_is-backup.json',JSON.stringify(desk,null,2))
 return <div className={'shell '+(mini?'mini ':'')+(drawer?'open':'')}>
 {drawer&&<button className="scrim" aria-label="Close navigation" onClick={()=>setDrawer(false)}/>}
 <aside>
 <Logo home={()=>move('home')}/>
 <button className="switch" onClick={()=>pop('projects')}><FolderOpen/><span>{p.sample?'Sample thesis':heroTitle}</span><ChevronsUpDown/></button>
 <nav>
 <div className="navlabel">Workspace</div>
 {['home','chapters','questions','outlines'].map(nav)}
 <div className="navlabel">Research</div>
 {['sources','files','claims','quotes','notes','bib'].map(nav)}
 <div className="navlabel">Review</div>
 {['manual','review','submit'].map(nav)}
 </nav>
 <div className="bottom">
 <button onClick={()=>edit('project',p)}><Settings/>Project settings</button>
 <button onClick={()=>pop('account')} className="profile"><span className="avatar"><UserRound/></span><span className="grow">{mode==='guest'?'Sign in to save':mode==='account'?'My workspace':'Workspace'}<small>{mode==='guest'?'Guest · This tab only':mode==='account'?error?'Save failed':saving||'All changes saved':mode==='failed'?'Unable to load':'Opening…'}</small></span><Ellipsis/></button>
 </div></aside>
 <main>
 <header>
 <button className="icon toggle" aria-label="Toggle sidebar" onClick={()=>window.innerWidth<=900?setDrawer(!drawer):setMini(!mini)}><PanelLeft/></button><span className="divider"/><button className="crumb" onClick={()=>move('home')}>Workspace</button><ChevronRight className="sep"/><strong>{titles[page]}</strong>
 <span className="grow"/>
 <button className="search" aria-label="Search workspace" onClick={()=>{Q('');pop('search')}}><Search/><span>Search</span><kbd>⌘ K</kbd></button>
 <button className="secondary uploadTop" aria-label="Import thesis" title="Import thesis" disabled={!['account','guest'].includes(mode)} onClick={()=>pop('manuscript')}><Upload/><span>Import thesis</span></button>
 <button className="primary add" aria-label="Add new" onClick={()=>pop(popup==='add'?'':'add')}><Plus/> <span>Add new</span><ChevronDown/></button>
 {popup==='add'&&<><button className="catch" aria-label="Dismiss menu" onClick={()=>pop('')}/><div className="drop"><button disabled={!['account','guest'].includes(mode)} onClick={()=>pop('manuscript')}><Upload/>Import thesis</button>{[...kinds,'project'].map(entryBtn)}</div></>}
 </header>
 <div className="content">
 {mode==='failed'?<div className="box empty">Could not load the workspace.<button className="link" onClick={()=>location.reload()}>Try again</button></div>:<>
 {error&&<div role="alert" className="warning">{error} <button className="link" onClick={backup}>Download backup</button><button className="link" onClick={sync}>Retry</button></div>}
 {page==='manual'?<Manual original={()=>pop('correct')} key={p.id} p={p} edit={()=>pop('guide')} update={v=>{if(fits(v,false)){update(v);return true}alert('Not enough workspace space for this change.');return false}} go={move}/>:page==='files'?<FileLibrary key={p.id} initial={filter} p={p} update={update} owner={accountKey.current} quote={v=>edit('quotes',undefined,{...v,chapter:''})}/>:page==='home'?overview():page==='review'?review():page==='submit'?submission():page==='outlines'?compare():library()}
 </>}
 </div></main>
 {popup==='correct'&&<Modal title="Correct original Word file" wide close={()=>pop('')}><WordReview p={p} rename={title=>update({...p,title,imported:p.imported?{...p.imported,coverTitle:title}:undefined})} manual={()=>{move('manual');if(!p.guide)pop('guide')}}/></Modal>}
 {popup==='guide'&&<Modal title="University requirements" wide close={()=>{if(!dirty||confirm('Discard changes to these guidelines?')){pop('');D(false)}}}><ManualEditor mark={D} projects={desk.projects} project={p} close={()=>{if(!dirty||confirm('Discard changes to these guidelines?')){pop('');D(false)}}} save={guide=>{
  const next={...p,guide,pendingManual:undefined,confirmed:[]}
  if(!fits(next,false))return alert('The manual is too long for this workspace. Keep only the pages with instructions.')
  update(next);pop('');D(false);M('University requirements saved')
 }}/></Modal>}
 {popup==='manuscript'&&<Modal title="Import thesis" wide close={()=>pop('')}><Importer guide={p.guide} owner={accountKey.current} finish={finishImport} close={()=>pop('')} canFit={fits}/></Modal>}
 {popup==='refs'&&<Modal title="Import sources" close={()=>pop('')}><SourcesImport p={p} finish={next=>{if(!fits(next,false))return alert('Import fewer sources to fit your remaining workspace space.');update(next);pop('');Q('');S('');M('Sources imported')}}/></Modal>}
 {popup==='projects'&&<Modal title="My projects" close={()=>pop('')}><div className="fields">{desk.projects.map(x=><button className="pick" key={x.id} onClick={()=>switchTo(x.id)}><BookOpen/><span className="grow">{x.title}<small>{x.sample?'Sample thesis':x.degree} · {x.chapters.length} {x.chapters.length===1?'chapter':'chapters'}</small></span>{x===p&&<Check/>}</button>)}<button className="primary" onClick={()=>edit('project')}><Plus/>New project</button><button className="secondary" onClick={()=>pop('manuscript')} disabled={!['account','guest'].includes(mode)}><Upload/>Import thesis</button>{mode==='guest'&&<p>Guest projects stay in this tab. <a href="/signin-with-chatgpt?return_to=%2F" target="_top">Sign in to save across devices</a>.</p>}</div></Modal>}
 {popup==='account'&&<Modal title="My workspace" close={()=>pop('')}><div className="fields">
 {mode==='guest'?<><p>Guest changes last only in this tab. Sign in to keep your research in a private workspace. You can bring your edits with you after signing in.</p><a className="primary" href="/signin-with-chatgpt?return_to=%2F" target="_top"><LogIn/>Sign in with ChatGPT</a></>:<><p>Your projects are private to your account.</p><a className="secondary" href="/signout-with-chatgpt?return_to=%2F" target="_top"><LogOut/>Sign out</a></>}
 <button className="secondary" onClick={()=>pop('projects')}><FolderOpen/>Manage projects</button><button className="secondary" onClick={backup}><Download/>Download workspace data</button><small>Backups contain project text and records. Download original attachments separately in Project files.</small>
 <details><summary>Getting started</summary><p>Use Import thesis for a Word document, searchable PDF or text. You can also create a blank project in My projects. Add chapters and research questions, then enter sources. Select supporting works on each claim, and use Add footnote to connect the note. Place [1], [2] and subsequent numbers in your chapter draft.</p><p>Use Chapter review for gaps and Submission for your checklist and manuscript export. Sample word counts represent work in an external document.</p></details>
 </div></Modal>}
 {popup==='search'&&<Modal title="Search workspace" close={()=>{pop('');Q('')}}><div className="fields"><input type="search" autoFocus placeholder="Search this project" value={query} onChange={e=>Q(e.target.value)}/><div>{searchHits.map(({k,r})=>{const Icon=icons[k];return <button key={r.id} className="pick" onClick={()=>{Q('');edit(k,r)}}><Icon/><span className="grow">{r.title}<small>{labels[k]}</small></span></button>})}{!searchHits.length&&<p>No results found.</p>}</div></div></Modal>}
 {popup==='import'&&<Modal title="Keep your guest projects?" close={()=>pop('')}><div className="fields"><p>This tab has projects from a guest session. Only import them if they belong to you. Guest file attachments need to be added again.</p><button className="primary" onClick={bringIn}>Copy into my workspace</button><button className="secondary" onClick={()=>{sessionStorage.removeItem(key);pop('')}}>Discard guest changes</button></div></Modal>}
 {popup==='copy'&&<Modal title="Copy text" close={()=>pop('')}><div className="fields"><textarea readOnly onFocus={e=>e.target.select()} value={row.title} rows={6}/></div></Modal>}
 {showForm}
 {message&&<div role="status" className="toast">{message}</div>}
 </div>
}
export default App
