"use client"
import React,{useState,useMemo} from 'react'
import {type Row,type Project,uid,bibliography,wordCount} from './model'
const normalize=(s:string)=>s.normalize().toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()
const doi=(s:string)=>s.match(/10\.\d{4,9}\/[-._;()/:A-Z0-9]+/i)?.[0].replace(/[.,;]+$/,'').toLowerCase()
const str=(v:any)=>typeof v==='string'||typeof v==='number'?String(v).trim():''
export function parseSources(text:string,existing:Row[]){
 const rows:Row[]=[],keys=new Set<string>()
 let duplicates=0,incomplete=0,completed=0
 const stubs=new Map(existing.filter(s=>s.type==='Other'&&!s.author&&s.title===doi(s.url||'')).map(s=>[s.title,s]))
 function register(s:Row){
  const key=normalize(s.title)+'|'+(s.year||'')+'|'+normalize(s.author||'')
  const mark=doi(s.url||'')
  if(keys.has(key)||mark&&keys.has(mark))return false
  keys.add(key);if(mark)keys.add(mark)
  return true
 }
 existing.forEach(register)
 function add(data:any){
  if(!data.title){incomplete++;return}
  if(data.doi)data.url='https://doi.org/'+data.doi
  delete data.doi
  const row={...data,id:uid(),status:'To read'}
  const stub=stubs.get(doi(row.url||'')||'')
  if(stub){
   rows.push({...stub,...row,id:stub.id});stubs.delete(stub.title);completed++;return
  }
  if(register(row))rows.push(row);else duplicates++
 }
 if(/^\s*[\[{]/.test(text)){
  const list=JSON.parse(text)
  for(const r of Array.isArray(list)?list:[list]){
   const authors=Array.isArray(r.author)?r.author:[]
   add({title:str(r.title),type:r.type==='article-journal'?'Journal article':r.type==='book'?'Book':'Other',author:authors.map((a:any)=>str(a.literal)||[str(a.given),str(a.family)].filter(Boolean).join(' ')).join(', '),surname:str(authors[0]?.family),year:str(r.issued?.['date-parts']?.[0]?.[0]),publisher:str(r.publisher),edition:str(r.edition),pages:str(r.page),volume:[str(r.volume),str(r.issue)].filter(Boolean).join(', no. '),journal:str(r['container-title']),doi:doi(str(r.DOI)),url:str(r.URL)})
  }
 }else{
  for(const item of text.replace(/\r/g,'').split(/^ER\s*-/m)){
   const fields=new Map<string,string[]>()
   for(const [,key,v] of item.matchAll(/^([A-Z0-9]{2})[ \t]*-[ \t]*(.+)$/gm))fields.set(key,[...(fields.get(key)||[]),v.trim()])
   const field=(...keys:string[])=>keys.map(k=>fields.get(k)?.[0]).find(Boolean)||''
   if(!fields.has('TY'))continue
   const authors=fields.get('AU')||fields.get('A1')||[]
   add({title:field('TI','T1','CT'),author:authors.map(a=>a.replace(/^([^,]+),\s*(.+)$/,'$2 $1')).join(', '),sort:authors.join(', '),surname:authors[0]?.split(',')[0],type:field('TY')==='JOUR'?'Journal article':field('TY')==='BOOK'?'Book':'Other',journal:field('JF','JO','T2'),volume:[field('VL'),field('IS')].filter(Boolean).join(', no. '),year:field('PY','Y1','DA').slice(0,4),pages:[field('SP'),field('EP')].filter(Boolean).join('–'),publisher:field('PB'),edition:field('ET'),url:field('UR'),doi:doi(field('DO'))})
  }
 }
 return {rows,duplicates,incomplete,completed}
}
export function SourcesImport({p,finish}:{p:Project,finish:(p:Project)=>void}){
 const [preview,set]=useState<ReturnType<typeof parseSources>>(),[message,M]=useState(''),[bib,B]=useState(false)
 return <div className="fields"><p>Export selected works from your reference manager as RIS or CSL JSON. Matching DOIs can fill empty source records created by thesis import. Existing complete sources are kept.</p>
 <input type="file" accept=".ris,.json" onChange={async e=>{
  const file=e.target.files?.[0];M('');set(undefined)
  if(!file)return
  if(file.size>2000000)return M('Choose an export smaller than 2 MB.')
  try{const data=parseSources(await file.text(),p.sources);set(data);if(!data.rows.length&&!data.duplicates)M('No titled records found. Choose an RIS or CSL JSON export.')}catch{M('Unable to read this file. Check the export format.')}
 }}/>
 {message&&<p role="alert">{message}</p>}
 {preview&&<><b>{preview.rows.length-preview.completed} new · {preview.completed} DOI records to complete · {preview.duplicates} duplicates · {preview.incomplete} missing titles</b>
 <div className="paperList">{preview.rows.slice(0,50).map(r=><p key={r.id}>{r.title}<small>{r.author} {r.year}</small></p>)}</div>
 <label className="tick"><input type="checkbox" checked={bib} onChange={e=>B(e.target.checked)}/>Draft bibliography entries for books and journal articles</label>
 <button className="primary" disabled={!preview.rows.length} onClick={()=>finish({...p,sources:[...p.sources.filter(s=>!preview.rows.some(v=>v.id===s.id)),...preview.rows],bib:bib?[...p.bib,...preview.rows.filter(s=>s.type!=='Other'&&!p.bib.some(b=>b.source===s.id)).map(s=>({id:uid(),title:bibliography(s),source:s.id,status:'Drafted'}))]:p.bib})}>Import sources</button></>}
 </div>
}
export function MatchRecords({p,update}:{p:Project,update:(p:Project)=>void}){
 const [selected,S]=useState<string[]>([])
 const matches=useMemo(()=>{
  const sources=p.sources.map(s=>({s,key:normalize(s.title),mark:doi(s.url||'')}))
  return [...p.notes,...p.bib].filter(r=>!r.source).flatMap(r=>{
   const title=' '+normalize(r.title)+' ',mark=doi(r.title)
   const hit=sources.filter(o=>mark?mark===o.mark:o.key.length>=12&&title.includes(' '+o.key+' '))
   return hit.length===1?[{r,s:hit[0].s}]:[]
  })
 },[p])
 if(!matches.length)return null
 function apply(){
  const links=new Map(matches.filter(m=>selected.includes(m.r.id)).map(({r,s})=>[r.id,s.id]))
  const link=(r:Row)=>links.has(r.id)?{...r,source:links.get(r.id)}:r
  update({...p,notes:p.notes.map(link),bib:p.bib.map(link)});S([])
 }
 return <details className="report"><summary>{matches.length} possible source links</summary><p>These unlinked notes and entries contain a unique matching title or DOI. Confirm the edition before linking.</p>
 {matches.map(({r,s})=><label className="tick" key={r.id}><input type="checkbox" checked={selected.includes(r.id)} onChange={e=>S(e.target.checked?[...selected,r.id]:selected.filter(id=>id!==r.id))}/><span>{r.title}<small>{s.title} · {s.author} {s.year}</small></span></label>)}
 <button className="secondary" disabled={!selected.length} onClick={apply}>Link selected records</button></details>
}
export function History({row,change}:{row:Row,change:(v:string)=>void}){
 const [index,I]=useState(0)
 const versions:Row[]=row.history||[]
 const old=versions[index]
 if(!old)return null
 const current=new Set((row.draft||'').split('\n')),past=new Set<string>(old.draft.split('\n'))
 return <details className="report"><summary>Draft history · {versions.length} saved</summary><p>The three most recent earlier drafts are kept. Shaded paragraphs do not appear in the other draft. Restoring changes the editor text only.</p>
 <select value={index} aria-label="Earlier draft" onChange={e=>I(+e.target.value)}>{versions.map((v,i)=><option key={i} value={i}>{new Date(v.date).toLocaleString()} · {wordCount(v.draft)} words</option>)}</select>
 <div className="two">{[old.draft,row.draft||''].map((v,i)=><div key={i}><h3 className="spaced">{i?'Current':'Earlier'}</h3><div className="paperList">{v.split('\n').map((line:string,j:number)=>line?<p dir="auto" key={j} className={(i?past:current).has(line)?'':'changedText'}>{line}</p>:null)}</div></div>)}</div>
 <button type="button" className="link" onClick={()=>{if(confirm('Replace the editor text with this draft? Save changes to keep it.'))change(old.draft)}}>Restore earlier text</button></details>
}
