"use client"
import React,{useMemo,useState,useRef} from 'react'
import {Upload,BookOpen,Download,PenLine,ChevronRight,Check} from 'lucide-react'
import {type Project,type Row,uid,outline,lines} from './model'
import {type Guide,compareGuide,corrections,suggest,fields} from './guidelines'
import {readDocument,displayText} from './documents'
import {ReportView} from './importer'

export function ManualEditor({projects,project,save,close,mark}:{projects:Project[],project:Project,save:(guide:Guide)=>void,close:()=>void,mark:(b:boolean)=>void}){
 const file=useRef<HTMLInputElement>(null)
 const pending=useMemo(()=>project.pendingManual?suggest(project.pendingManual.text):undefined,[project.pendingManual])
 const [g,G]=useState<Guide>(pending?{style:'chicago',...project.pendingManual,...pending.values}:project.guide||{style:'chicago'}),[source,S]=useState<Guide>(pending?.evidence||{}),[error,E]=useState(''),[busy,B]=useState(''),[message,M]=useState(pending?'Review the detected requirements and add any missing rules before saving.':'')
 function change(k:string,v:string){mark(true);G({...g,[k]:v})}
 function detect(text:string,name?:string){
  const {values,evidence}=suggest(text)
  S(evidence)
  const n=Object.keys(values).length
  M(n?n+' suggestions filled in. Review the values below before saving.':'No standard rules recognized. Enter the requirements below.')
  G({...g,...values,text,...(name?{file:name}:{})});mark(true)
 }
 async function read(f:File){
  E('');B('Reading…')
  try{
   const data=await readDocument(f,B)
   const text=data.blocks.map(b=>displayText(b.text)).join('\n')
   if(text.length>300000)throw Error('This guide is long. Paste the pages containing your requirements below.')
   detect(text,f.name)
  }catch(e){E((e as Error).message)}finally{B('')}
 }
 const field=(k:string,opts?:string[])=>{
  const value=g[k]||''
  return <label key={k}>{fields[k]}{opts?<select value={value} onChange={e=>change(k,e.target.value)}><option value="">Unspecified</option>{opts.map(v=><option key={v}>{v}</option>)}</select>:<input value={value} onChange={e=>change(k,e.target.value)} type={k==='font'?'text':'number'} min={/Words|Pages/.test(k)?1:/^(size|noteSize|h[123])$/.test(k)?6:/space/i.test(k)?0.5:0.1} step={/Words|Pages/.test(k)?1:0.01} max={k==='font'?undefined:/space/i.test(k)?4:/^(size|noteSize|h[123])$/.test(k)?60:/Words|Pages/.test(k)?999999:8}/>}</label>
 }
 const others=projects.filter(v=>v.guide&&v.id!==project.id)
 return <form onSubmit={e=>{
  e.preventDefault()
  if(g.maxWords&&+g.minWords>+g.maxWords||g.maxPages&&+g.minPages>+g.maxPages){E('The minimum cannot exceed the maximum.');return}
  if((+g.left||2.54)+(+g.right||2.54)>16){E('Reduce the page margins to leave room for text.');return}
  save(g)
 }}>
 <div className="fields">
 <p>Upload the manual or paste the relevant pages. Thes_is looks for common English instructions, section names and measurements. Only the fields you confirm below become rules.</p>
 {!!others.length&&<label>Copy guidelines from<select value="" onChange={e=>{const guide=others.find(v=>v.id===e.target.value)?.guide;if(guide){G({...guide});mark(true);S({});M('Guidelines copied. Review and save them for this project.')}}}><option value="">Choose another project</option>{others.map(v=><option key={v.id} value={v.id}>{v.title}</option>)}</select></label>}
 <input hidden type="file" ref={file} accept=".pdf,.docx,.txt,.md" onChange={e=>{const f=e.target.files?.[0];if(f)read(f);e.target.value=''}}/>
 <button className="secondary" type="button" disabled={!!busy} onClick={()=>file.current?.click()}><Upload/>{busy||'Upload manual'}</button>
 <small>{g.file||'Searchable PDF, Word or plain text'} · The extracted text stays with this project. Keep your original for diagrams and tables.</small>
 <label>Manual or supervisor’s instructions<textarea dir="auto" rows={5} placeholder="Paste the rules here, including required sections, citation style and formatting." value={g.text||''} onChange={e=>change('text',e.target.value)}/></label>
 <button type="button" className="link" disabled={!g.text?.trim()} onClick={()=>detect(g.text)}>Suggest rules from text <ChevronRight/></button>
 {message&&<div className="guide" role="status"><strong>{message}</strong>{Object.keys(source).length>0&&<details><summary>Show the lines used</summary>{Object.entries(source).map(([k,v])=><p key={k}><b>{fields[k]}</b> · {v}</p>)}</details>}<small>Suggestions replace matching fields. Check any earlier values that remain.</small></div>}
 <h3>Structure</h3>
 <label>Required headings in order<textarea value={g.sections||''} rows={5} dir="auto" onChange={e=>change('sections',e.target.value)} placeholder={'Abstract\nIntroduction\nMethodology\nConclusion\nBibliography'}/></label>
 <small>One per line. Use the exact heading text. Numbered chapter prefixes are optional. The project title and bibliography are checked separately.</small>
 <div className="two">{['minWords','maxWords','minPages','maxPages'].map(k=>field(k))}</div>
 <h3>Word formatting</h3><small>Leave uncertain fields blank to keep the original formatting. Line spacing is a multiplier, e.g. 1.5.</small>
 <div className="two">{field('font')}{field('size')}{field('space')}{field('noteSize')}{field('paper',['A4','Letter'])}</div>
 <details open={!!(g.top||g.left||g.right||g.bottom)}><summary>Page margins</summary><div className="two spaced">{['top','right','bottom','left'].map(k=>field(k))}</div></details>
 <details open={!!(g.h1||g.h2||g.h3||g.headingMap)}><summary>Headings and levels</summary><div className="two spaced">{['h1','h2','h3'].map(k=>field(k))}</div>
 <label className="spaced">Heading assignments<textarea dir="auto" rows={3} value={g.headingMap||''} onChange={e=>change('headingMap',e.target.value)} placeholder={'Introduction = 1\nResearch Questions = 2'}/></label><small>Enter the exact heading followed by its level, one per line. Preview individual assignments before exporting.</small></details>
 <details open={!!(g.hanging||g.sort||g.noteSpace||g.bibSpace)}><summary>Notes and bibliography</summary>
 <div className="two spaced">{field('noteSpace')}{field('bibSpace')}{field('hanging')}{field('sort',['Alphabetical','Keep original order'])}</div>
 <small>Alphabetical order uses the beginning of each entry. Numbered and field-generated lists need manual review.</small></details>
 <label>Citation format<select value={g.style||'custom'} onChange={e=>change('style',e.target.value)}><option value="chicago">Chicago notes and bibliography</option><option value="custom">Other · Check manually</option></select></label>
 {g.style==='chicago'&&<label className="tick"><input type="checkbox" checked={g.shorten!=='no'} onChange={e=>change('shorten',e.target.checked?'yes':'no')}/>Use short notes after the first citation in each chapter</label>}
 <label>Additional checks to do by hand<textarea rows={3} value={g.tasks||''} dir="auto" onChange={e=>change('tasks',e.target.value)} placeholder={'Include the supervisor’s signature\nCheck Roman numerals on preliminary pages'}/></label><small>Enter one requirement per line. These become your submission checklist.</small>
 </div>
 {error&&<div role="alert" className="warning">{error}</div>}
 <footer><button className="secondary" type="button" onClick={close}>Cancel</button><span className="grow"/><button disabled={!!busy} className="primary">Save and check</button></footer></form>
}
export function Tasks({p,update}:{p:Project,update:(v:Project)=>void}){
 const tasks=lines(p.guide?.tasks||'')
 if(!tasks.length)return null
 return <div className="spaced"><h3>University requirements</h3>{tasks.map((t,i)=><label key={i} className="tick"><input type="checkbox" checked={!!p.confirmed?.includes(t)} onChange={e=>update({...p,confirmed:e.target.checked?[...(p.confirmed||[]),t]:p.confirmed.filter((v:string)=>v!==t)})}/>{t}</label>)}</div>
}
export function Manual({p,edit,update,go,original}:{original:()=>void,p:Project,edit:()=>void,update:(v:Project)=>boolean,go:(v:string)=>void}){
 const g:Guide=p.guide||{style:'chicago'}
 const [selected,S]=useState<string[]>([]),[msg,M]=useState(''),[limit,N]=useState(12)
 const report=useMemo(()=>compareGuide(p,g),[p])
 const {changes,unready}=useMemo(()=>corrections(p,g),[p])
 const canOrder=report.chapters.map(c=>c.id).join()!==p.chapters.map(c=>c.id).join()
 function apply(){
  const chosen=changes.filter(c=>selected.includes(c.row.id))
  const revise=(r:Row)=>{
   const c=chosen.find(v=>v.row.id===r.id)
   return c?{...r,title:c.after,previous:r.title,status:'Revised'}:r
  }
  const added=chosen.filter(c=>!c.row.title).map(c=>({...c.row,title:c.after,status:'Drafted'}))
  if(!chosen.length)return
  if(!update({...p,notes:p.notes.map(revise),bib:[...p.bib.map(revise),...added]}))return
  M('Applied '+chosen.length+(chosen.length===1?' change.':' changes.')+' Earlier text is available when you edit a revised record.');S([])
 }
 const missing=report.checks
 return <div className="manual">
 <div className="pageTitle"><h1>University manual</h1><button className="primary" onClick={edit}>{p.guide?<><PenLine/>Edit rules</>:<><Upload/>Add instructions</>}</button></div>
 {!p.guide?<div className="box pad"><h2>Set the requirements for this thesis</h2><p>Upload your university manual or paste a supervisor’s instructions. Confirm the section order, length, page layout and citation rules. You can reuse them on another project.</p><button className="secondary" onClick={edit}><BookOpen/>{p.pendingManual?'Review uploaded manual':'Upload manual or paste text'}</button></div>:<>
 <section className="box pad"><h2>{g.file||'Project requirements'}</h2>
 <p>Section and word checks use the workspace. Layout and page checks use the imported file. Review changes to the original Word file before downloading.</p>
 <details className="report"><summary>Saved instructions and rules</summary>
 {Object.entries(fields).map(([k,v])=>g[k]?<div className="paperLine" key={k}><b>{v}</b><span className="grow">{g[k].replace(/\n/g,' · ')}</span></div>:null)}
 {g.text&&<textarea className="spaced" rows={8} readOnly value={g.text} dir="auto" aria-label="Manual text"/>}</details>
 <ReportView p={p}/>
 <h3 className="spaced">{missing.length?missing.length+' differences to review':'No differences found in the rules checked'}</h3>
 {missing.map((m,i)=><div className="line" key={i}>{m}</div>)}
 {report.manual.length>0&&<details className="report spaced" open><summary>{report.manual.length} checks need a reader</summary>{report.manual.filter(m=>!lines(g.tasks||'').includes(m)).map((m,i)=><p key={i}>{m}</p>)}<Tasks p={p} update={update}/></details>}
 {canOrder&&<details className="report spaced"><summary>Preview proposed structure</summary><p>Missing headings get blank drafts in your workspace. Unlisted chapters are retained. This does not rearrange the original Word file.</p>
 {report.chapters.map((c,i)=><div className="paperLine" key={i}><span className="grow">{i+1}. {c.title}</span><small>{p.chapters.includes(c)?'Keep draft':'New section'}</small></div>)}
 <button className="primary spaced" onClick={()=>{
  if(!update({...p,chapters:report.chapters,outlines:[...p.outlines,{id:uid(),title:'Before manual changes',lines:outline(p)}]}))return;M('Updated the structure. The earlier order is saved in Outlines.')
 }}>Apply structure</button></details>}
 <div className="chips spaced"><button onClick={()=>go('chapters')}>Review chapters</button><button onClick={original}><Download/>Correct original Word file</button></div>
 </section></>}
 {msg&&<p role="status">{msg}</p>}
 {g.style==='chicago'&&<section className="box pad spaced">
 <h2>Chicago citation corrections</h2>
 <p>These changes update the workspace. Word corrections can transfer simple exact matches. Formatted and multi-source notes may need manual editing. Choose changes individually. Keep any commentary, translations and additional citations that belong in a note. Asterisks indicate italics.</p>
 {unready.length>0&&<details className="report"><summary>Complete source details first</summary><p>Link each record and supply the author, title, year, publisher or journal details and page locator. Manuscripts and other special sources need manual review.</p>
 {unready.map(v=><p key={v}>{v}</p>)}</details>}
 {!changes.length&&<small>No replacements available from the current source data.</small>}
 {changes.slice(0,limit).map(c=><label className="tick changeOption" key={c.row.id}><input type="checkbox" checked={selected.includes(c.row.id)} onChange={e=>S(e.target.checked?[...selected,c.row.id]:selected.filter(id=>id!==c.row.id))}/><span><b>{c.reason}</b>{c.row.title&&<><small>Current</small>{c.row.title}</>}<small>Proposed</small>{c.after}</span></label>)}
 {changes.length>limit&&<button className="link spaced" onClick={()=>N(limit+12)}>Show more</button>}
 <div className="chips spaced">{!!changes.length&&<button disabled={!selected.length} onClick={apply}><Check/>Apply selected ({selected.length})</button>}<button onClick={()=>go('sources')}>Sources</button><button onClick={()=>go('notes')}>Footnotes</button><button onClick={()=>go('bib')}>Bibliography</button></div>
 </section>}</div>
}
