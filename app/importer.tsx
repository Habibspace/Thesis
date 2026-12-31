"use client"
import React,{useMemo,useRef,useState} from 'react'
import {Upload,FileText,ChevronRight,FileCheck2,BookOpen,Search,Download,Trash2} from 'lucide-react'
import {type Row,type Project,uid,wordCount,check} from './model'
import {type Mode,type Rules,type Parsed,readDocument,assemble,defaultLevel,mapping,displayText,count,exportWord} from './documents'

const accept='.docx,.pdf,.txt,.md'
const fmt=(n:number)=>n.toLocaleString('en-US')
const local=new Map<string,File>()
export async function fingerprint(file:File){
 const bytes=await crypto.subtle.digest('SHA-256',await file.arrayBuffer())
 return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('')
}
export function saveFile(file:Blob,name:string){
 const url=URL.createObjectURL(file),a=document.createElement('a')
 a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),10000)
}
export function wordFile(p:Project){
 saveFile(new Blob([new Uint8Array(exportWord(p))],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'}),'Thesis.docx')
}
async function attach(file:File,owner:string,source=''){
 let id=uid()
 if(owner){
  const res=await fetch('/api/files',{method:'POST',headers:{'Content-Type':'application/octet-stream','x-workspace':encodeURIComponent(owner)},body:file})
  if(!res.ok)throw Error(res.status===422?'Your file library is full. Remove a file or import just the text.':'The original could not be saved. Retry, or import the text without the original file.')
  id=(await res.json() as any).id
 }else local.set(id,file)
 return {id,title:file.name,size:file.size,source,date:new Date().toISOString(),temporary:!owner}
}
export async function openFile(r:Row){
 if(r.temporary){
  const item=local.get(r.id)
  if(!item)throw Error('This guest attachment expired. Attach the file again from your device.')
  return item
 }
 const res=await fetch('/api/files?id='+encodeURIComponent(r.id),{cache:'no-store'})
 if(!res.ok)throw Error('This file is unavailable. Check your connection and sign-in.')
 return new File([await res.blob()],r.title)
}
function Drop({choose,busy}:{choose:(f:File)=>void,busy:string}){
 const ref=useRef<HTMLInputElement>(null),[active,set]=useState(false)
 return <>
 <input ref={ref} type="file" hidden accept={accept} onChange={e=>{const f=e.target.files?.[0];if(f)choose(f);e.target.value=''}}/>
 <button className={'paperDrop '+(active?'drag':'')} onClick={()=>ref.current?.click()} disabled={!!busy} onDragOver={e=>{e.preventDefault();set(true)}} onDragLeave={()=>set(false)} onDrop={e=>{e.preventDefault();set(false);if(!busy&&e.dataTransfer.files[0])choose(e.dataTransfer.files[0])}}>
 <Upload/><b aria-live="polite">{busy||'Choose a file or drop it here'}</b><small>Word (.docx), searchable PDF, Markdown or plain text · Up to 25 MB</small></button></>
}
function Notice({error}:{error:string}){return error?<div className="warning" role="alert">{error}</div>:null}
export function ReportView({p}:{p:Project}){
 const r=p.imported
 if(!r)return null
 const formats=Object.entries(r.formats as Record<string,number>).sort((a,b)=>b[1]-a[1])
 return <details className="report"><summary><FileCheck2/>Original document · {r.name}</summary>
 <p>Imported {new Date(r.date).toLocaleDateString()}. These observations describe the original file.</p>
 {(r.paper||r.noteSize)&&<p>{[r.paper,r.noteSize&&r.noteSize+' pt footnotes'].filter(Boolean).join(' · ')}</p>}
 {r.margins.length>0&&<><b>Margins in cm</b><small>Top / right / bottom / left</small>{r.margins.map((v:string)=><p key={v}>{v}</p>)}</>}
 {!!formats.length&&<><b>Body text</b><small>First text run of each longer paragraph. Check variations against your department guide.</small>
 {formats.slice(0,15).map(([v,n])=><div className="paperLine" key={v}><span className="grow">{v}</span><span>{n} ¶</span></div>)}
 {formats.length>1&&<p>Found {formats.length} combinations. Block quotations may use a different style.</p>}</>}
 {r.warnings.map((s:string)=><p key={s}>{s}</p>)}
 </details>
}
const options:Record<Mode,string>={join:'Join title',chapter:'Chapter',body:'Keep in text',bib:'Bibliography',front:'Front matter',title:'Title only',skip:'Exclude'}
type ImportProps={guide?:Record<string,string>,owner:string,finish:(p:Project)=>void,close:()=>void,canFit:(p:Project)=>boolean}
export function Importer({guide,owner,finish,close,canFit}:ImportProps){
 const [reuse,U]=useState(!!guide)
 const [pendingManual,PM]=useState<{file:string,text:string}>()
 const manualRef=useRef<HTMLInputElement>(null)
 const [file,F]=useState<File>(),[doc,D]=useState<Parsed>(),[error,E]=useState(''),[busy,B]=useState(''),[title,T]=useState(''),[level,L]=useState(-1),[over,O]=useState<Rules>({}),[q,Q]=useState(''),[limit,more]=useState(60),[keep,K]=useState(true),[paste,P]=useState(''),[all,A]=useState(false)
 const rules=useMemo(()=>doc?mapping(doc,level,over):[],[doc,level,over])
 const project=useMemo(()=>doc?assemble(doc,rules,title):null,[doc,rules,title])
 const issues=useMemo(()=>project?check(project):[],[project])
 const ref=useRef<HTMLDivElement>(null)
 async function read(f:File){
  E('');B('Reading your document…')
  try{
   const data=await readDocument(f,B)
   F(f);D(data);T(data.title);L(defaultLevel(data));O({});Q('');A(false);more(60)
   ref.current?.closest('dialog')?.scrollTo(0,0)
  }catch(e){E((e as Error).message)}finally{B('')}
 }
 async function create(){
  if(!project||!file||busy)return
  const next=pendingManual?{...project,pendingManual}:reuse&&guide?{...project,guide}:project
  if(!canFit(next)){E('This project exceeds the remaining workspace space. Try importing fewer chapters.');return}
  B('Saving…');E('')
  try{
   const files=keep?[await attach(file,owner)]:[]
   if(ref.current)finish({...next,files,imported:{...next.imported,fileId:files[0]?.id,digest:await fingerprint(file)}})
  }catch(e){E((e as Error).message)}finally{B('')}
 }
 const indexes=doc?.blocks.map((_,i)=>i).filter(i=>q.trim()?doc.blocks[i].text.toLowerCase().includes(q.trim().toLowerCase()):all||rules[i]!=='body'||i in over||doc.blocks[i].level)||[]
 const levels=[...new Set(doc?.blocks.map(b=>b.level||0).filter(Boolean))].sort()
 const ch=project?.chapters||[]
 return <div ref={ref}>
 {!doc||!project?<div className="fields">
 <p>Start a new project from your manuscript. You’ll review the chapter breaks before anything is saved.</p>
 <Drop choose={read} busy={busy}/><Notice error={error}/>
 <div className="guide"><strong>For the best result in Word</strong><p>Use Heading 1 for chapter titles and Heading 2 for sections. Insert notes with Word’s Footnote or Endnote tool. Give the bibliography its own heading.</p>
 <small>Files are read in your browser. No AI or external document service is used.</small></div>
 <details><summary>Paste text instead</summary><textarea className="spaced" rows={7} dir="auto" value={paste} onChange={e=>P(e.target.value)} placeholder={'# Introduction\n\nWrite or paste a chapter here.\n\n# Literature review'}/><button disabled={!paste.trim()||!!busy} className="link" onClick={()=>read(new File([paste],'Pasted manuscript.md'))}>Preview manuscript <ChevronRight/></button></details>
 </div>:<>
 <div className="fields importBody">
 <div className="paperLine"><FileText/><span className="grow">{doc.name}</span><button className="link" disabled={!!busy} onClick={()=>{D(undefined);E('')}}>Change file</button></div>
 <label>Thesis title<input placeholder="Enter the title printed on your cover" value={title} onChange={e=>T(e.target.value)} dir="auto"/></label>
 <small>{doc.title?'Read from the document. This title will appear on your overview.':'No clear title found. Enter your thesis title to continue.'}</small>
 <div className="paperStats"><b>{ch.length} {ch.length===1?'chapter':'chapters'}</b><span>{fmt(count(project))} words</span><span>{project.questions.length} research questions</span><span>{project.notes.length} notes</span><span>{project.bib.length} references</span></div>
 {!!project.questions.length&&<details className="report"><summary>Research questions found</summary>{project.questions.map(q=><p key={q.id} dir="auto">{q.title}</p>)}<small>These will appear in Research questions. Your original wording stays in the manuscript.</small></details>}
 <div className="paperLine"><h3 className="grow">Chapter breaks</h3><select aria-label="Detect chapters by" value={level} onChange={e=>{L(+e.target.value);O({});Q('');more(60)}}>{levels.map(v=><option key={v} value={v}>{/\.pdf$/i.test(doc.name)?'Large text':'Heading '+v}</option>)}<option value={-1}>Chapter titles</option><option value={0}>One draft</option></select></div>
 {level===-1&&<small>Check the suggested breaks. Search for a heading below if one is missing.</small>}
 <div className="paperList">{ch.map((c,i)=><details key={i}><summary><span dir="auto">{c.title}</span><small>{fmt(wordCount(c.draft))} words · {project.notes.filter(n=>n.chapter===c.id).length} {project.notes.filter(n=>n.chapter===c.id).length===1?'note':'notes'}</small></summary><p dir="auto">{c.draft.slice(0,700)||'No text under this heading.'}{c.draft.length>700?'…':''}</p></details>)}
 {!ch.length&&<p>Choose at least one chapter or switch to One draft.</p>}</div>
 <details className="report"><summary>Adjust headings and sections</summary>
 <p>Choose “Keep in text” to merge a heading into the previous chapter. Search any paragraph to start a new one. Changing the detection method resets these choices.</p>
 <input type="search" aria-label="Find paragraph" placeholder="Find a paragraph or title" value={q} onChange={e=>{Q(e.target.value);more(60)}}/>
 <label className="tick"><input type="checkbox" checked={all} onChange={e=>A(e.target.checked)}/>Show all paragraphs</label>
 {indexes.slice(0,limit).map(i=><div className="paperLine" key={i}><span className="grow"><small>{doc.blocks[i].page?'Page '+doc.blocks[i].page:'¶ '+(i+1)+' · '+(doc.blocks[i].style||'Text')}</small>{displayText(doc.blocks[i].text).slice(0,115)}</span><select aria-label={'Role of paragraph '+(i+1)} value={rules[i]} onChange={e=>O({...over,[i]:e.target.value as Mode})}>{Object.entries(options).filter(([v])=>v!=='join'||rules[i-1]==='chapter').map(([k,v])=><option value={k} key={k}>{v}</option>)}</select></div>)}
 {!indexes.length&&<p>No matching headings. Select Show all paragraphs to set your own breaks.</p>}
 {indexes.length>limit&&<button className="link" onClick={()=>more(limit+60)}>Show more</button>}</details>
 <ReportView p={project}/>
 <details className="report"><summary>{issues.length} items for chapter review</summary>{issues.slice(0,8).map((v,i)=><p key={i}>{v.text}</p>)}<small>Review all findings after import. Word notes are numbered by chapter. Check sources and page numbers before verifying any claim.</small></details>
 <input hidden type="file" ref={manualRef} accept={accept} onChange={async e=>{
  const f=e.target.files?.[0];if(!f)return;e.target.value=''
  B('Reading manual…');E('')
  try{
   const data=await readDocument(f,B),text=data.blocks.map(b=>displayText(b.text)).join('\n')
   if(text.length>300000)throw Error('This manual is long. Import your thesis first, then paste the relevant rules in University manual.')
   PM({file:f.name,text})
  }catch(e){E((e as Error).message)}finally{B('')}
 }}/>
 <div className="paperLine"><span className="grow"><b>University manual</b><small>{pendingManual?.file||'Optional · confirm the rules after importing'}</small></span>
 {pendingManual?<button className="link" onClick={()=>PM(undefined)}>Remove</button>:<button className="secondary" disabled={!!busy} onClick={()=>manualRef.current?.click()}><Upload/>Add manual</button>}</div>
 {guide&&!pendingManual&&<label className="tick"><input type="checkbox" checked={reuse} onChange={e=>U(e.target.checked)}/>Use the current project’s university requirements</label>}
 <div><label className="tick"><input type="checkbox" checked={keep} onChange={e=>K(e.target.checked)}/>{owner?'Keep the original in my private project files':'Keep the original until I reload'}</label>
 <small>{owner?'Your other projects stay unchanged.':'Guest drafts stay in this tab. Sign in to save across devices.'} The workspace shows extracted text. Use the original DOCX for corrections that retain tables, figures and layout.</small></div>
 <Notice error={error}/>
 </div><footer><button className="secondary" disabled={!!busy} onClick={close}>Cancel</button><span className="grow"/><button className="primary" onClick={create} disabled={!title.trim()||!ch.length||!!busy}>{busy||(pendingManual?'Import and check rules':'Import and review')}<ChevronRight/></button></footer>
 </>}
 </div>
}


const fold=(s:string)=>s.normalize('NFC').replace(/\s+/gu,' ').trim().toLowerCase()
function locations(d:Parsed){
 const pages:{label:string,text:string}[]=[]
 d.blocks.forEach((b,i)=>{
  const label=b.page?'PDF page '+b.page:'Paragraph '+(i+1),text=displayText(b.text)
  if(pages.at(-1)?.label===label)pages[pages.length-1].text+='\n'+text
  else pages.push({text,label})
 })
 return pages
}
function highlight(s:string,q:string){
 if(!q.trim())return s
 const search=q.trim().replace(/[.*+?^$(){}|[\]\\]/g,'\\$&').replace(/\s+/g,'\\s+')
 return s.split(new RegExp('('+search+')','gi')).map((v,i)=>i%2?<mark key={i}>{v}</mark>:v)
}
export function FileLibrary({p,owner,update,quote,initial}:{p:Project,owner:string,update:(v:Project)=>void,quote:(v:any)=>void,initial:string}){
 const files:Row[]=p.files||[]
 const [source,S]=useState(initial),[error,E]=useState(''),[busy,B]=useState(''),[selected,R]=useState<Row>(),[doc,D]=useState<Parsed>(),[q,Q]=useState(''),[limit,N]=useState(12),[selection,T]=useState({title:'',locator:''})
 const pages=useMemo(()=>doc?locations(doc):[],[doc])
 const hits=useMemo(()=>pages.filter(o=>fold(o.text).includes(fold(q))),[q,pages])
 const f=files.find(x=>x.id===selected?.id)
 const ref=useRef<HTMLDivElement>(null)
 const picker=(id:string,choose:(id:string)=>void)=><select aria-label="Linked source" value={id||''} onChange={e=>choose(e.target.value)}><option value="">Project file · No linked source</option>{p.sources.map(s=><option value={s.id} key={s.id}>{s.title}</option>)}</select>
 async function upload(file:File){
  E('');B('Adding file…')
  try{
   if(file.size>25000000||!file.size||!/\.(pdf|docx|txt|md)$/i.test(file.name))throw Error('Select a non-empty PDF, DOCX, TXT or MD file up to 25 MB.')
   const item=await attach(file,owner,source)
   if(ref.current){update({...p,files:[item,...files]});S('')}
  }catch(e){E((e as Error).message)}finally{B('')}
 }
 async function view(r:Row,download=false){
  E('');B('Opening file…')
  try{
   const file=await openFile(r)
   if(download){saveFile(file,r.title);return}
   const parsed=await readDocument(file,B)
   D(parsed);R(r);Q('');N(12);T({title:'',locator:''});window.scrollTo(0,0)
  }catch(e){E((e as Error).message)}finally{B('')}
 }
 return <div ref={ref}>
 <div className="pageTitle"><h1>{f?'Read file':'Project files'}</h1>{f&&<button className="secondary" onClick={()=>{R(undefined);D(undefined)}}>All files</button>}</div>
 <Notice error={error}/>
 {!f?<><p>Attach source texts to search for passages and save quotations. {owner?'Files are private to your account.':'Guest attachments expire when you reload. Sign in to keep them.'}</p>
 <div className="box fields"><label>Attach to{picker(source,S)}</label><Drop choose={upload} busy={busy}/></div>
 {!!files.length&&<section className="box spaced">{files.map(r=><div className="record" key={r.id}>
 <button disabled={!!busy} onClick={()=>view(r)}><FileText/><div className="grow"><div className="recordTitle">{r.title}</div><small>{fmt(Math.ceil(r.size/1000))} KB · {p.sources.find(s=>s.id===r.source)?.title||'Project file'}{r.temporary?' · Temporary':''}</small></div><ChevronRight/></button>
 <div className="actions"><button disabled={!!busy} onClick={()=>view(r)}><BookOpen/>Read text</button><button disabled={!!busy} onClick={()=>view(r,true)}><Download/>Download</button><button disabled={!!busy} onClick={()=>{if(confirm('Remove this file? Drafts, sources and saved quotations will stay in the project.')){local.delete(r.id);update({...p,files:files.filter(x=>x.id!==r.id)})}}}><Trash2/>Remove</button></div></div>)}</section>}</>:<>
 <p>{f.title} · Select a passage to save a quotation. Check the printed page number against the original.</p>
 <div className="box fields">{picker(f.source,id=>update({...p,files:files.map(r=>r.id===f.id?{...r,source:id}:r)}))}
 <div className="paperLine"><Search/><input className="grow" value={q} onChange={e=>{Q(e.target.value);N(12)}} placeholder="Search this file" maxLength={2000} type="search"/><small>{hits.length} matches</small></div>
 {f.source&&p.quotes.some(v=>v.source===f.source)&&<details><summary>Compare saved quotations</summary><p>Checks each page or paragraph, ignoring case and spacing.</p>{p.quotes.filter(v=>v.source===f.source).map(v=><button key={v.id} className="pick" onClick={()=>Q(v.title.slice(0,2000))}><span>{v.title}<small>{pages.find(pg=>fold(pg.text).includes(fold(v.title)))?.label||'No exact match. Check the edition, punctuation and page breaks.'}</small></span></button>)}</details>}</div>
 {selection.title&&<div className="clipBar"><span className="grow">{selection.title.slice(0,90)}…</span><button className="primary" onClick={()=>quote({...selection,source:f.source})}>Save quotation</button></div>}
 <section className="box fields spaced">{hits.slice(0,limit).map(pg=><div key={pg.label}><small>{pg.label}</small><p className="reading" dir="auto" onPointerUp={e=>{
  const s=window.getSelection()
  if(s&&e.currentTarget.contains(s.anchorNode)&&e.currentTarget.contains(s.focusNode))T({title:s.toString().trim(),locator:pg.label})
 }}>{highlight(pg.text,q)}</p>
 <button className="link" onClick={()=>quote({title:pg.text,source:f.source,locator:pg.label})}>Quote {pg.label.toLowerCase()}</button></div>)}
 {!hits.length&&<p>No matches. Try fewer words.</p>}{hits.length>limit&&<button className="secondary" onClick={()=>N(limit+12)}>Show more</button>}</section></>}
 </div>
}
