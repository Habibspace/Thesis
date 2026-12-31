"use client"
import React,{useState,useRef,useEffect} from 'react'
import {type Row,type Project} from './model'
import {openFile,fingerprint,saveFile} from './importer'
import {prepare,choices,type Choices} from './preserve'
import {Download,Upload,FileCheck2,FileText,Check} from 'lucide-react'

type Engine=Awaited<ReturnType<typeof prepare>>
type Preview=ReturnType<Engine['plan']>
const amount=(n:number,label:string)=>n+' '+label+(n===1?'':'s')
const waitForPaint=()=>new Promise<void>(resolve=>setTimeout(resolve,40))

export function WordReview({p,rename,manual}:{p:Project,rename:(s:string)=>void,manual:()=>void}){
 const g=p.guide||{},attached:Row|undefined=p.files?.find((f:Row)=>p.imported?.fileId?f.id===p.imported.fileId:f.title===p.imported?.name&&/\.docx$/i.test(f.title))
 const input=useRef<HTMLInputElement>(null),token=useRef(0)
 const [engine,E]=useState<Engine>(),[result,R]=useState<Preview>(),[error,X]=useState(''),[busy,B]=useState(''),[done,D]=useState(false)
 const [over,L]=useState<Record<number,number>>({}),[query,Q]=useState(''),[other,O]=useState(false)
 const basic:Choices={layout:!!(g.paper||g.top||g.bottom||g.left||g.right),body:!!(g.size||g.font||g.space),headings:true,notes:!!(g.noteSize||g.noteSpace),bib:!!(g.hanging||g.bibSpace),sort:g.sort==='Alphabetical',periods:false,accepted:false}
 const [selection,S]=useState<Choices>(basic)
 const invalidate=()=>{D(false);R(undefined);X('')}
 async function read(source:File|Row){
  const id=++token.current
  invalidate();E(undefined);B('Reading the original Word file…')
  try{
   const file=source instanceof File?source:await openFile(source)
   if(file.size>25000000)throw Error('Choose a .docx file up to 25 MB.')
   const match=p.imported?.digest&&p.imported.digest===await fingerprint(file)
   const known=match||(!(source instanceof File)&&!p.imported?.digest)
   const doc=await prepare(file,p,!!match)
   if(id!==token.current)return
   const levels:Record<number,number>={}
   for(const h of doc.headings){
    if(h.suggested&&h.suggested!==h.current&&(g.headingMap||'').split('\n').some((s:string)=>s.split('=')[0].trim().toLowerCase()===h.text.toLowerCase()))levels[h.index]=h.suggested
   }
   O(!known);L(levels);S(basic);E(doc)
   B('Preparing a change list…');await waitForPaint()
   if(id===token.current)R(doc.plan(basic,levels))
  }catch(e){if(id===token.current)X((e as Error).message)}
  finally{if(id===token.current)B('')}
 }
 useEffect(()=>{
  if(attached&&/\.docx$/i.test(attached.title))void read(attached)
  return ()=>{token.current++}
 },[])
 async function preview(){
  if(!engine)return
  invalidate();B('Preparing a change list…');await waitForPaint()
  try{R(engine.plan(selection,over))}catch(e){X((e as Error).message)}finally{B('')}
 }
 function report(){
  if(!result||!engine)return
  const {inventory:i}=engine
  const body=[done?'Word copy · change report':'Word copy · proposed changes',engine.file.name,new Date().toLocaleString(),g.file||'Project rules',
   [amount(i.sections,'section'),amount(i.tables,'table'),amount(i.images,'media file'),amount(i.notes,'note reference')].join(' · '),
   '','Document parts changed',...(result.changed.length?result.changed:['None']),'','Changes',...(result.logs.length?result.logs:['None. The original is unchanged.']),
   '','Review in Word',...result.warnings,'','Workspace checks',...engine.guide.checks,...engine.guide.manual]
  saveFile(new Blob([body.join('\n')],{type:'text/plain;charset=utf-8'}),'Thesis-changes.txt')
 }
 async function download(){
  if(!result||!engine)return
  X('');B('Checking the Word package…');await waitForPaint()
  try{
   const bytes=result.download()
   const name=engine.file.name.replace(/\.docx$/i,'')+(result.changed.length?' - corrected':' - unchanged')+'.docx'
   saveFile(new Blob([new Uint8Array(bytes)],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'}),name)
   D(true)
  }catch(e){X((e as Error).message)}finally{B('')}
 }
 const inv=engine?.inventory
 const rows=engine?.headings.filter(h=>h.text.toLowerCase().includes(query.toLowerCase()))||[]
 const offered=(k:keyof Choices)=>basic[k]||k==='sort'||k==='periods'&&g.style==='chicago'||k==='accepted'&&engine?.allowEdits&&!other&&[...p.notes,...p.bib].some(r=>r.previous)
 const difference=rows.filter(h=>h.suggested!==0&&h.current!==h.suggested)
 return <>
 <div className="fields original">
 <div className="paperLine"><FileText/><span className="grow"><b>{engine?.file.name||'Original manuscript'}</b><small>{p.guide?g.file||'Saved university rules':'No manual selected'}</small></span>
 <button className="link" disabled={!!busy} onClick={manual}>{p.guide?'View rules':'Add manual'}</button></div>
 <p>Apply selected changes to a copy of your Word file. The manuscript keeps its original content, including figures, tables and footnotes. Workspace drafts and outline changes stay separate.</p>
 <input type="file" hidden accept=".docx" ref={input} onChange={e=>{const f=e.target.files?.[0];if(f)void read(f);e.target.value=''}}/>
 {!engine&&!busy&&<><button className="paperDrop" onClick={()=>input.current?.click()}><Upload/>Choose original Word file<small>DOCX · up to 25 MB · read on this device</small></button><small>{/\.pdf$/i.test(p.imported?.name)?'A PDF can be reviewed, but it does not contain the original Word structure. Choose the corresponding Word file.':'If you imported an earlier version, choose the manuscript you want to correct. No re-import is needed.'}</small></>}
 {busy&&<div role="status" className="paperStats">{busy}</div>}
 {error&&<div role="alert" className="warning">{error}</div>}
 {engine&&inv&&<>
 <div className="paperStats"><span>{amount(inv.sections,'section')}</span><span>{amount(inv.tables,'table')}</span><span>{amount(inv.images,'media file')}</span><span>{amount(inv.notes,'note reference')}</span><button className="link" disabled={!!busy} onClick={()=>input.current?.click()}>Change file</button></div>
 {other&&<small>Separately supplied copy. Confirm that the cover and selected rules belong together. Saved citation text will not be transferred.</small>}
 {engine.title&&engine.title!==p.title&&<div className="coverChoice"><small>Title found on the cover</small><b dir="auto">{engine.title}</b><button className="link" onClick={()=>rename(engine.title)}>Use this title on the overview</button></div>}
 <details className="report"><summary>Choose corrections</summary>
 {(Object.keys(choices) as (keyof Choices)[]).filter(offered).map(k=><label key={k} className="tick"><input type="checkbox" disabled={!!busy} checked={selection[k]} onChange={e=>{invalidate();S({...selection,[k]:e.target.checked})}}/>{choices[k]}</label>)}
 <small>Sorting uses the beginning of each entry. Check names with prefixes, repeated authors and non-Latin entries. Citation wording changes require an exact match to a simple, previously edited record.</small>
 </details>
 {selection.headings&&<details className="report"><summary>Heading levels · {engine.headings.length} to inspect{difference.length?' · '+amount(difference.length,'suggested change'):''}</summary>
 <p>Sizes follow your saved rules. Numbered headings are suggestions. Only assigned levels change. Existing automatic numbering is kept.</p>
 {difference.length>1&&<button type="button" className="secondary" disabled={!!busy} onClick={()=>{invalidate();const next={...over};for(const h of difference)next[h.index]=h.suggested;L(next)}}>Use {difference.length} visible suggestions</button>}
 <input type="search" value={query} onChange={e=>Q(e.target.value)} placeholder="Find a heading"/>
 <div className="headReview">{[...difference,...rows.filter(h=>!difference.includes(h))].map(h=><div key={h.index} className="paperLine"><span className="grow"><small>¶ {h.index+1} · {h.current?'Heading '+h.current:'Body text'}{h.suggested&&h.current!==h.suggested?' · Suggested Heading '+h.suggested:''}</small><span dir="auto">{h.text.slice(0,170)}</span></span>
 <select value={over[h.index]||0} disabled={!!busy} aria-label={'Level for paragraph '+(h.index+1)} onChange={e=>{invalidate();L({...over,[h.index]:+e.target.value})}}><option value={0}>Keep level</option>{[1,2,3].map(n=><option key={n} value={n}>Heading {n}</option>)}</select></div>)}</div></details>}
 {result&&<>
 <div className="changeBlock"><h3>{done?'Downloaded copy':result.changed.length?'Proposed changes':'No matching changes'}</h3>
 {Object.entries(result.changes).map(([group,n])=><div className="paperLine" key={group}><span className="grow">{group}</span><b>{n}</b></div>)}
 {!!result.logs.length&&<details><summary>View every change</summary><div className="headReview">{result.logs.map((v,i)=><div className="paperLine" key={i}>{v}</div>)}</div></details>}
 {!result.logs.length&&<small>Choose corrections above or add university rules. Downloading now returns the unchanged original.</small>}
 </div>
 <details className="report"><summary>What still needs review</summary>{[...result.warnings,...engine.guide.checks,...engine.guide.manual].map((v,i)=><p key={i}>{v}</p>)}</details>
 {done&&<div role="status" className="paperLine"><Check/>Word package verified. {inv.parts-result.changed.length} of {inv.parts} parts are byte-for-byte unchanged.</div>}
 </>}
 </>}
 </div>
 {engine&&<footer className="correctFooter">{result?<><button className="secondary" disabled={!!busy} onClick={report}>Change report</button><button className="primary" disabled={!!busy} onClick={download}><Download/>{result.changed.length?'Download corrected Word':'Download original'}</button></>:<button className="primary" disabled={!!busy} onClick={preview}><FileCheck2/>Preview changes</button>}</footer>}
 </>
}
