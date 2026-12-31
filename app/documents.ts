import {unzipSync,strFromU8,zipSync,strToU8} from 'fflate'
import {blank,uid,wordCount,outline,type Row,type Project} from './model'

export type Block={text:string,index?:number,level?:number,page?:number,title?:boolean,style?:string,format?:string}
export type Report={margins:string[],formats:Record<string,number>,warnings:string[],toc?:boolean,pages?:number,paper?:string,noteSize?:number}
export type Parsed={blocks:Block[],notes:Record<string,string>,report:Report,name:string,title:string}
const descendants=(x:Document|Element|undefined,k:string):Element[]=>x?Array.from(x.getElementsByTagNameNS('*',k)):[]
const sub=(x:Element|undefined,k:string)=>x&&Array.from(x.children).find(t=>t.localName===k)
const attr=(x:Element|undefined,k='val')=>x?.getAttribute('w:'+k)||x?.getAttribute(k)||''
const val=(x:Element|undefined,k:string)=>attr(sub(x,k))
const marker=/\uE100([fe]\d+)\uE101/g
export const displayText=(text:string)=>text.replace(marker,'⁎')
const strip=(s:string)=>s.replace(/[\uE100\uE101]/g,'')
const chLabel=/^(?:(?:chapter|part|book)\s+(?:\d+|[ivxlcdm]+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b|(?:الفصل|الباب)\s+\S+)/i
const landmark=/^(introduction|abstract|preface|acknowledg[e]?ments|literature review|methodology|research methodology|results|discussion|conclusions?|appendi(?:x|ces)(?: [A-Z0-9])?|المقدمة|مقدمة|الخاتمة|الملخص)$/i
export const bibHead=/^(?:(?:\d+|[ivx]+)[.)\s]+\s*)?(?:(?:(?:selected|general|primary|secondary)\s+)?bibliography|references|works cited|bibliographical references|reference list|المصادر والمراجع|قائمة المراجع|المراجع)[:.]?$/i
const looksLikeToc=(s:string)=>/\.{3,}\s*\d+$|\t\d+$/.test(s)
function paragraphText(el:Element,refs=true){
 let s=''
 function visit(x:Element){
  switch(x.localName){
   case 'del':case 'moveFrom':case 'pPr':case 'rPr':case 'drawing':case 'pict':case 'instrText':return
   case 't':s+=strip(x.textContent||'');return
   case 'tab':s+='\t';return
   case 'cr':case 'br':s+='\n';return
   case 'noBreakHyphen':s+='‑';return
   case 'endnoteReference':case 'footnoteReference':if(refs&&/^\d+$/.test(attr(x,'id')))s+='\uE100'+x.localName[0]+attr(x,'id')+'\uE101';return
   default: for(const child of Array.from(x.children))visit(child)
  }
 }
 visit(el);return s.trim()
}
function word(data:Uint8Array,d:Parsed){
 let total=0
 const files=unzipSync(data,{filter:f=>{
  if(!/^(word\/(document|styles|footnotes|endnotes|theme\/theme1)|docProps\/(core|app))\.xml$/.test(f.name))return false
  if((total+=f.originalSize)>32000000)throw Error('The Word content is too large. Save a copy with fewer chapters.')
  return true
 }})
 function xml(file:string){
  const content=files[file+'.xml'];if(!content)return
  const raw=strFromU8(content)
  if(/<!DOCTYPE|<!ENTITY/i.test(raw))throw Error('This file contains unsupported XML.')
  const doc=new DOMParser().parseFromString(raw,'application/xml')
  if(doc.getElementsByTagName('parsererror').length)throw Error('Word could not be read. Save a fresh .docx copy and try again.')
  return doc
 }
 const doc=xml('word/document'),styles=xml('word/styles')
 if(!doc)throw Error('Choose a Word document saved as .docx.')
 const {report:r,blocks,notes}=d
 const theme=xml('word/theme/theme1'),minor=attr(descendants(descendants(theme,'minorFont')[0],'latin')[0],'typeface'),major=attr(descendants(descendants(theme,'majorFont')[0],'latin')[0],'typeface')
 const pages=+String(descendants(xml('docProps/app'),'Pages')[0]?.textContent||0)
 if(pages>0){r.pages=pages;r.warnings.push('Word reports '+pages+' pages. This saved count can be out of date. Check the final PDF.')}
 const page=descendants(doc,'pgSz')[0],width=+attr(page,'w'),height=+attr(page,'h')
 if(Math.abs(width-11906)<28&&Math.abs(height-16838)<28)r.paper='A4'
 else if(Math.abs(width-12240)<28&&Math.abs(height-15840)<28)r.paper='Letter'
 const map=new Map(descendants(styles,'style').map(x=>[attr(x,'styleId'),x]))
 const normal=descendants(styles,'style').find(x=>attr(x,'type')==='paragraph'&&attr(x,'default')==='1')
 const defaults=descendants(styles,'docDefaults')[0]
 const defaultP=sub(sub(defaults,'pPrDefault'),'pPr'),defaultR=sub(sub(defaults,'rPrDefault'),'rPr')
 const chain=(id:string)=>{
  const list:Element[]=[];let item=map.get(id)
  while(item&&!list.includes(item)&&list.length<16){list.push(item);item=map.get(val(item,'basedOn'))}
  return list
 }
 for(const kind of ['footnote','endnote']){
  for(const x of descendants(xml('word/'+kind+'s'),kind)){
   if(attr(x,'type')&&attr(x,'type')!=='normal')continue
   if(!r.noteSize){
    const run=descendants(x,'r').find(y=>sub(y,'t')?.textContent?.trim())
    const rs=[sub(run,'rPr'),...chain(val(sub(descendants(x,'p')[0],'pPr'),'pStyle')).map(y=>sub(y,'rPr')),defaultR]
    const size=rs.map(y=>val(y,'sz')).find(Boolean)
    if(size)r.noteSize=+size/2
   }
   notes[kind[0]+attr(x,'id')]=descendants(x,'p').map(t=>paragraphText(t,false)).filter(Boolean).join('\n')
  }
 }
 let toc=0
 for(const [index,x] of descendants(doc,'p').entries()){
  const text=paragraphText(x);if(!text)continue
  const prop=sub(x,'pPr'),id=val(prop,'pStyle')||attr(normal,'styleId'),parents=chain(id)
  const style=val(parents[0],'name')||id
  if(/^toc\s*(?:\d+|heading)$/i.test(style)||/^TOC(?:\d+|Heading)$/i.test(id)||descendants(x,'instrText').some(t=>/\bTOC\b/.test(t.textContent||''))){toc++;continue}
  const props=[prop,...parents.map(y=>sub(y,'pPr')),defaultP]
  const lvl=props.map(y=>val(y,'outlineLvl')).find(Boolean)
  const byName=[style,id,...parents.map(y=>val(y,'name'))].map(v=>v.match(/^(?:heading|überschrift|titre|عنوان)\s*([1-9])$/i)?.[1]).find(Boolean)
  const level=lvl?(+lvl<9?+lvl+1:0):byName?+byName:/^chapter\s*(title|heading)?$/i.test(style)?1:0
  const b:Block={text,index,style,level,title:/^title$/i.test(style)}
  if(!level&&!b.title&&text.length>40){
   const run=descendants(x,'r').find(y=>sub(y,'t')?.textContent?.trim())
   const direct=sub(run,'rPr')
   const rs=[direct,...chain(val(direct,'rStyle')).map(y=>sub(y,'rPr')),...parents.map(y=>sub(y,'rPr')),defaultR]
   const font=rs.map(y=>attr(sub(y,'rFonts'),'ascii')||attr(sub(y,'rFonts'),'hAnsi')||attr(sub(y,'rFonts'),'cs')||(/^minor/.test(attr(sub(y,'rFonts'),'asciiTheme'))?minor:/^major/.test(attr(sub(y,'rFonts'),'asciiTheme'))?major:'')).find(Boolean)
   const size=rs.map(y=>val(y,'sz')||val(y,'szCs')).find(Boolean)
   const spacing=props.map(y=>sub(y,'spacing')).find(y=>attr(y,'line'))
   const line=+attr(spacing,'line')
   b.format=[font||'Unknown font',size?+size/2+' pt':'Unknown size',line?(!attr(spacing,'lineRule')||attr(spacing,'lineRule')==='auto'?+(line/240).toFixed(2)+'× spacing':line/20+' pt spacing'):'Unknown spacing'].join(' · ')
   r.formats[b.format]=(r.formats[b.format]||0)+1
  }
  blocks.push(b)
 }
 for(const m of descendants(doc,'pgMar')){
  const value=['top','right','bottom','left'].map(k=>attr(m,k)?+(+attr(m,k)*2.54/1440).toFixed(2):'?').join(' / ')
  if(!r.margins.includes(value))r.margins.push(value)
 }
 if(toc){r.toc=true;r.warnings.push('The contents list is hidden in the editor. The original Word copy retains it.')}
 for(const [key,msg] of [['drawing','Pictures and charts stay in the original file.'],['tbl','Table cells are included as text without their grid.'],['oMath','Recheck equations against the original.'],['commentRangeStart','Word comments remain in the original.'],['ins','Inserted text is included. Review tracked changes in Word.'],['del','Deleted text is omitted.'],['numPr','Check automatic list and heading numbers against Word.']]){
  if(descendants(doc,key).length)r.warnings.push(msg)
 }
 const first=blocks[0]
 const cover=first&&!first.level&&first.text.length>12&&first.text.length<260&&(/^(?:by|submitted by|prepared by)$/i.test(blocks[1]?.text||'')||first.title)
 if(cover)first.title=true
 d.title=displayText(blocks.find(b=>b.title)?.text||descendants(xml('docProps/core'),'title')[0]?.textContent?.trim()||d.title)
}
async function pdf(bytes:Uint8Array,d:Parsed,progress:(s:string)=>void){
 if(!(window as any).pdfjsLib)await new Promise<void>((resolve,reject)=>{
  const script=document.createElement('script')
  script.type='module';script.src='/reader/pdf.min.js'
  script.onload=()=>resolve();script.onerror=()=>reject(Error('PDF reader could not load.'))
  document.head.appendChild(script)
 })
 const library=(window as any).pdfjsLib
 library.GlobalWorkerOptions.workerSrc='/reader/pdf.worker.min.js'
 const task=library.getDocument({data:bytes,isEvalSupported:false,disableFontFace:true,useSystemFonts:true,stopAtErrors:false})
 try{
  const doc=await task.promise
  if(doc.numPages>650)throw Error('Choose a PDF with up to 650 pages.')
  d.report.pages=doc.numPages
  let empty=0,length=0
  const sizes:number[]=[]
  for(let page=1;page<=doc.numPages;page++){
   progress('Reading page '+page+' of '+doc.numPages+'…')
   const pg=await doc.getPage(page),content=await pg.getTextContent()
   let line='',y=0,h=0,count=0
   const flush=()=>{
    const text=strip(line.trim())
    if(text&&!/^\d{1,4}$/.test(text)){d.blocks.push({text,page});sizes.push(h);count++;length+=text.length}
    line='';h=0
   }
   for(const it of content.items){
    if(!('str' in it))continue
    if(line&&Math.abs(it.transform[5]-y)>Math.max(3,h*.65))flush()
    y=it.transform[5];h=Math.max(h,Math.round(it.height));line+=it.str
    if(it.hasEOL)flush()
   }
   flush();if(!count)empty++
   pg.cleanup()
   if(length>3000000)throw Error('This file has too much text. Split the PDF and try again.')
  }
  const typical=sizes.slice().sort((a,b)=>a-b)[Math.floor(sizes.length/2)]
  d.blocks.forEach((b,i)=>{if(b.text.length<115&&typical&&sizes[i]>=typical*1.32&&!looksLikeToc(b.text))b.level=1})
  d.report.warnings.push('PDF headings are estimates. Check line order, page headers and note text. Use Word for linked footnotes.')
  if(empty)d.report.warnings.push(empty+' pages had no selectable text.')
 }finally{await task.destroy()}
}
export function coverTitle(blocks:Block[],metadata=''){
 const first=blocks.slice(0,25).filter(b=>!b.page||b.page===1)
 const text=(b:Block)=>displayText(b.text).replace(/\s+/g,' ').trim()
 const by=/^(?:by|(?:prepared|submitted|written|presented|authored)\s+by|author|candidate|إعداد|إعداد الطالب)(?:\s|[.:،]|$)/i
 const stop=/^(?:(?:a |an |this )?(?:doctoral |master'?s? |ph\.?d\.? )?(?:dissertation|thesis|research project|report)\s+(?:submitted|presented|in partial)|in partial fulfi|under the supervision|supervisor|registration no|submitted (?:to|in)|degree of|in fulfil)/i
 const institution=/^(?:department|school|college|university|faculty|institute|centre|center|division) of |\b(?:university|college|institute of technology)\s*$/i
 const possible=(v:string)=>v.length>=2&&v.length<450&&!chLabel.test(v)&&!landmark.test(v)&&!bibHead.test(v)&&!institution.test(v)&&!by.test(v)&&!stop.test(v)&&!/^(?:title page|thesis|title|dissertation|table of contents|contents|[0-9\s-]+)$/i.test(v)
 const titleAt=first.findIndex(b=>b.title&&possible(text(b)))
 const end=first.findIndex(b=>by.test(text(b))||stop.test(text(b)))
 const candidates=first.slice(titleAt<0?0:titleAt,end<0?first.length:end).filter(b=>possible(text(b)))
 let selected:Block[]=[]
 if(titleAt>=0)selected=end>titleAt&&candidates.length<=6?candidates:first.filter(b=>b.title&&possible(text(b)))
 else if(end>0&&candidates.length&&candidates.length<=7)selected=candidates
 else if(first[0]&&possible(text(first[0]))){
  const firstText=text(first[0])
  if(first[0].page&&first[0].level){
   for(const b of first){if(!b.level||!possible(text(b))||selected.length>=5)break;selected.push(b)}
  }else if(first[0].level&&first.slice(1).some(b=>chLabel.test(text(b))||b.level===2))selected=[first[0]]
  else if(!first[0].level&&firstText.length<230&&!/[.!?؟]$/.test(firstText)&&firstText.split(/\s+/).length>=3)selected=[first[0]]
 }
 let value=selected.map(text).join(' ').replace(/^(?:thesis )?title\s*:\s*/i,'').trim()
 if(value.length>460)value=''
 if(value)for(const b of selected)if(b.title||end>0||b.level)b.title=true
 const fallback=metadata.trim().replace(/\s+/g,' ')
 return value||(possible(fallback)&&!/^(?:microsoft word|document\d*|untitled|normal|template)/i.test(fallback)?fallback:'')
}

export async function readDocument(file:File,progress:(s:string)=>void=()=>{}){
 const d:Parsed={name:file.name,title:'',blocks:[],notes:{},report:{formats:{},warnings:[],margins:[]}}
 if(file.size>25000000)throw Error('The maximum file size is 25 MB. Try a copy with compressed images.')
 const bytes=new Uint8Array(await file.arrayBuffer())
 if(/\.docx$/i.test(file.name)){
  try{word(bytes,d)}catch(e){throw Error(e instanceof Error&&/^(The Word|Choose|Word could|This file)/.test(e.message)?e.message:'Could not read the Word file. Save an unprotected .docx copy and try again.')}
 }else if(/\.pdf$/i.test(file.name)){
  try{await pdf(bytes,d,progress)}catch(e){throw Error(e instanceof Error&&/^(Choose|This file)/.test(e.message)?e.message:'Could not read this PDF. Try an unlocked file with selectable text.')}
 }else if(/\.(txt|md)$/i.test(file.name)){
  const text=strip(strFromU8(bytes))
  if(text.includes('\0')||text.includes('\uFFFD'))throw Error('Save your text as UTF-8 and try again.')
  for(const line of text.split(/\r?\n/)){
   const s=line.trim(),match=s.match(/^(#{1,6})\s+(.+)/)
   if(s)d.blocks.push({text:match?match[2]:s,level:match?.[1].length})
  }
 }else throw Error('Choose a .docx, .pdf, .txt or .md file. Save older .doc files as .docx first.')
 if(!d.blocks.length)throw Error('No readable text found. For a scan, create a searchable PDF first or upload a Word copy.')
 if(d.blocks.length>60000||d.blocks.reduce((n,b)=>n+b.text.length,0)>3000000)throw Error('The document is too long. Split it into smaller files.')
 d.title=coverTitle(d.blocks,d.title)
 if(d.title.toLowerCase()===file.name.replace(/\.[^.]+$/,'').toLowerCase()&&!d.blocks.some(b=>b.title||b.text===d.title))d.title=''
 return d
}

export const chapterLine=/^(?:chapter\s+(?:\d+|[ivxlcdm]+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)|(?:الفصل|الباب)\s+\S+)\s*[.:\-–—]?\s*$/i
const questionHeading=/^(?:\d+(?:\.\d+)*\.?\s*)?(?:(?:the |main |specific )?(?:research questions?|questions? of (?:the |this )?(?:study|research)|research sub[- ]questions?)|أسئلة (?:البحث|الدراسة)|تساؤلات الدراسة)\s*[:：]?$/i
export function findQuestions(c:Row){
 const result:Row[]=[]
 let section=false
 const headings=new Set((c.headings||[]).map((h:any)=>h.text))
 for(const raw of [c.title,...(c.draft||'').split(/\n+/)]){
  const text=raw.trim()
  if(questionHeading.test(text)){section=true;continue}
  const explicit=/^(?:(?:research question|rq)\s*\d*\s*[:.)–-])\s*/i
  if(headings.has(text)&&!explicit.test(text)){section=false;continue}
  if(!section&&!explicit.test(text))continue
  const title=text.replace(explicit,'').replace(/^(?:[-•–]|\(?\d+[\).]|[a-z][.)])\s+/i,'').replace(/\[\d+\]$/,'').trim()
  if(title.length>8&&title.length<900&&(/[?؟]$/.test(title)||explicit.test(text))&&!result.some(r=>r.title===title)){
   result.push({id:uid(),title,chapter:c.id,status:'Drafted',memo:'',extracted:true})
  }
 }
 return result
}
export type Mode='chapter'|'body'|'bib'|'title'|'skip'|'front'|'join'
export type Rules=Record<number,Mode>
export function defaultLevel(d:Parsed){
 if(/\.pdf$/i.test(d.name))return -1
 const headings=d.blocks.filter(b=>b.level&&!b.title)
 const labeled=headings.filter(b=>chLabel.test(b.text))
 if(labeled.length)return labeled[0].level!
 if(headings.length===1&&d.blocks.some(b=>!b.level&&chLabel.test(b.text)))return -1
 return headings.length?headings.reduce((n,b)=>Math.min(n,b.level!),9):-1
}
export function mapping(d:Parsed,level:number,custom:Rules){
 const useLabels=d.blocks.some(b=>chLabel.test(b.text)&&!looksLikeToc(b.text))
 let body=false,prev:Mode='body'
 return d.blocks.map((b,i):Mode=>{
  const s=b.text
  let value:Mode='body'
  if(b.title&&!body&&d.blocks.length>1)value='title'
  else if(level!==0&&!looksLikeToc(s)){
   if(bibHead.test(s))value='bib'
   else if(level===-1&&landmark.test(s)&&i>0&&chLabel.test(d.blocks[i-1].text))value='body'
   else if(level===-1?(s.length<=160&&(chLabel.test(s)||landmark.test(s)||(!useLabels&&!!b.level))):b.level===level)value='chapter'
  }
  if(i&&prev==='chapter'&&chapterLine.test(d.blocks[i-1].text)&&s.length<195&&
   !chLabel.test(s)&&!bibHead.test(s)&&!looksLikeToc(s)&&(value==='chapter'||level===-1&&!/[.?!]$/.test(s)))value='join'
  value=custom[i]||value
  if(value==='join'&&prev!=='chapter')value='body'
  prev=value
  if(value==='chapter'||value==='bib')body=true
  return value
 })
}
const doi=(v:string)=>v.match(/10\.\d{4,9}\/[-._;()/:A-Z0-9]+/i)?.[0].replace(/[.,;]+$/,'').toLowerCase()
export function assemble(d:Parsed,rules:Mode[],title:string){
 const p=blank(uid()),warnings=[...d.report.warnings]
 Object.assign(p,{title:title.trim(),stage:'Revision',goal:'',degree:'Thesis'})
 let current:Row|undefined,section:Mode='body',num=0
 const used=new Set<string>()
 const hasChapters=rules.includes('chapter')
 function chapter(name:string,front=false){
  current={id:uid(),title:name,draft:'',status:'Drafted',headings:[],front};p.chapters.push(current);num=0
 }
 function inline(text:string){
  return text.replace(marker,(_,key:string)=>{
   used.add(key)
   const content=d.notes[key]
   num++
   if(content){
    p.notes.push({id:uid(),number:num,chapter:current!.id,title:content,status:'Drafted',source:'',locator:content.match(/(?:,\s*|:\s+|pp?\.\s*)(\d{1,5}(?:[–-]\d+)?)[.]?$/)?.[1]||'',original:key})
   }
   return '['+num+']'
  })
 }
 d.blocks.forEach((b,i)=>{
  const type=rules[i]
  if(type==='skip'||type==='title')return
  if(type==='join'&&current){
   current.title=current.title.replace(/[:\s]+$/,'')+': '+displayText(b.text)
   current.titleIndices=[current.index,b.index]
   return
  }
  if(type==='bib'){section=type;current=undefined;return}
  if(type==='chapter'||type==='front'){
   section=type;chapter(displayText(b.text),type==='front');current!.index=b.index
   return
  }
  if(section==='bib'){
   p.bib.push({id:uid(),index:b.index,title:displayText(b.text),status:'Drafted',source:''});return
  }
  if(!current)chapter(hasChapters?'Front matter':title.trim()||'Draft',hasChapters)
  const text=inline(b.text)
  if(b.level)current!.headings.push({text,level:b.level})
  current!.draft+=(current!.draft?(b.page?'\n':'\n\n'):'')+text
 })
 for(const c of p.chapters){
  if(!c.draft)c.status='Not started'
  for(const q of findQuestions(c))if(!p.questions.some(x=>x.title===q.title))p.questions.push(q)
 }
 const orphan=Object.entries(d.notes).filter(([key,v])=>v&&!used.has(key))
 if(orphan.length){
  warnings.push(orphan.length+' unplaced notes are available in Footnotes. Assign them to the right chapter.')
  for(const [key,v] of orphan)p.notes.push({id:uid(),chapter:'',original:key,title:v,number:+key.slice(1),status:'Drafted'})
 }
 if(p.notes.length&&d.blocks.some(b=>/\[\d+\]/.test(b.text)))warnings.push('Existing bracketed numbers may overlap with Word note markers. Check them in Chapter review.')
 if(p.bib.length)warnings.push('Each bibliography paragraph becomes one entry. Check wrapped references and section labels.')
 const byDoi=new Map<string,Row[]>()
 for(const item of [...p.bib,...p.notes]){
  const key=doi(item.title)
  if(!key)continue
  const list=byDoi.get(key)||[];list.push(item);byDoi.set(key,list)
 }
 for(const [key,items] of byDoi){
  const id=uid()
  p.sources.push({id,title:key,type:'Other',status:'To read',url:'https://doi.org/'+key,memo:'Imported DOI. Check the work and complete its details.\n'+items[0].title})
  items.forEach(item=>item.source=id)
 }
 p.outlines=[{id:uid(),title:'As imported',lines:outline(p),memo:d.name}]
 p.imported={coverTitle:d.title,name:d.name,date:new Date().toISOString(),...d.report,warnings}
 return p
}
export const count=(p:Project)=>p.chapters.reduce((n,c)=>n+wordCount(c.draft),0)


const ns='http://schemas.openxmlformats.org/wordprocessingml/2006/main'
const esc=(s:string)=>s.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
const rtl=(s:string)=>/^[^\p{L}]*[\p{Script=Arabic}\p{Script=Hebrew}]/u.test(s)
const run=(s:string,em=false)=>s.split(/(\n|\t)/).map(t=>t==='\n'?'<w:r><w:br/></w:r>':t==='\t'?'<w:r><w:tab/></w:r>':t?'<w:r><w:rPr>'+(em?'<w:i/><w:iCs/>':'')+(rtl(t)?'<w:rtl/>':'')+'</w:rPr><w:t xml:space="preserve">'+esc(t)+'</w:t></w:r>':'').join('')
const rich=(s:string)=>s.split(/(\*[^*\n]+\*)/g).map((t,i)=>i%2?run(t.slice(1,-1),true):run(t)).join('')
export function exportWord(p:Project){
 const g=p.guide||{}
 const font=esc((g.font||'Times New Roman').trim()).replace(/"/g,'&quot;')
 const bodySize=Math.round((+g.size||12)*2),noteSize=Math.round((+g.noteSize||10)*2),spacing=Math.round((+g.space||1.5)*240)
 const margins=['top','right','bottom','left'].map(k=>'w:'+k+'="'+Math.round((+g[k]||2.54)*1440/2.54)+'"').join(' ')
 const paper=g.paper==='Letter'?'w:w="12240" w:h="15840"':'w:w="11906" w:h="16838"'
 const start='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
 const xml=(s:string)=>strToU8(start+s)
 const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships/'
 const types='application/vnd.openxmlformats-officedocument.wordprocessingml.'
 const relationships=(rs:string[][])=>xml('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+rs.map(([k,t],i)=>'<Relationship Id="rId'+(i+1)+'" Type="'+rel+k+'" Target="'+t+'"/>').join('')+'</Relationships>')
 let id=0,foot='<w:footnote w:type="separator" w:id="-1"><w:p><w:r><w:separator/></w:r></w:p></w:footnote><w:footnote w:type="continuationSeparator" w:id="0"><w:p><w:r><w:continuationSeparator/></w:r></w:p></w:footnote>'
 const para=(s:string,style='Normal',page=false,content=run(s))=>'<w:p><w:pPr><w:pStyle w:val="'+style+'"/>'+(page?'<w:pageBreakBefore/>':'')+(rtl(s)?'<w:bidi/>':'')+'</w:pPr>'+content+'</w:p>'
 const contents='<w:p><w:r><w:fldChar w:fldCharType="begin" w:dirty="true"/></w:r><w:r><w:instrText xml:space="preserve"> TOC \\o &quot;1-3&quot; \\h \\z \\u </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>Update this field in Word to generate the table of contents.</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r></w:p>'
 const isToc=(v:string)=>/^table of contents$/i.test(v.trim())
 let body=para(p.title,'Title')
 if(p.imported?.toc&&!p.chapters.some(c=>isToc(c.title)))body+=para('Table of contents','Title',true)+contents
 const unused=new Set(p.notes)
 for(const c of p.chapters){
  if(isToc(c.title)&&!c.draft?.trim()){
   body+=para(c.title,'Title',true)+contents
   continue
  }
  body+=para(c.title,'Heading1',true)
  const notes=p.notes.filter(n=>n.chapter===c.id)
  const headings=new Map<string,number>((c.headings||[]).map((h:any)=>[h.text,Math.min(9,Math.max(2,h.level))]))
  for(const s of (c.draft||'').split(/\n+/)){
   if(!s.trim())continue
   const content=s.split(/(\[\d+\])/g).map((t:string,i:number)=>{
    if(!(i%2))return run(t)
    const matches=notes.filter(n=>+n.number===+t.slice(1,-1))
    if(matches.length!==1)return run(t)
    const n=matches[0];unused.delete(n);id++
    foot+='<w:footnote w:id="'+id+'">'+para(n.title,'FootnoteText',false,'<w:r><w:rPr><w:vertAlign w:val="superscript"/></w:rPr><w:footnoteRef/></w:r>'+rich(' '+n.title))+'</w:footnote>'
    return '<w:r><w:rPr><w:vertAlign w:val="superscript"/></w:rPr><w:footnoteReference w:id="'+id+'"/></w:r>'
   }).join('')
   body+=para(s,headings.has(s)?'Heading'+headings.get(s):'Normal',false,content)
  }
 }
 if(unused.size){
  body+=para('Notes to place before submission','Heading1',true)
  for(const n of unused)body+=para((p.chapters.find(c=>c.id===n.chapter)?.title||'Unassigned')+' ['+n.number+'] '+n.title)
 }
 if(p.bib.length){
  body+=para('Bibliography','Heading1',true)
  for(const b of [...p.bib].sort((a,b)=>a.title.localeCompare(b.title)))body+=para(b.title,'Bibliography',false,rich(b.title))
 }
 const style=(name:string,size:number,extra='',bold=false)=>'<w:style w:type="paragraph" w:styleId="'+name+'" '+(name==='Normal'?'w:default="1"':'')+'><w:name w:val="'+name.replace('Heading','heading ')+'"/>'+(name==='Normal'?'':'<w:basedOn w:val="Normal"/>')+'<w:pPr>'+extra+'</w:pPr><w:rPr><w:rFonts w:ascii="'+font+'" w:hAnsi="'+font+'" w:cs="'+font+'" />'+(bold?'<w:b/>':'')+'<w:sz w:val="'+size+'"/><w:szCs w:val="'+size+'"/></w:rPr></w:style>'
 const styles=style('Normal',bodySize,'<w:spacing w:after="120" w:line="'+spacing+'" w:lineRule="auto"/>')+style('Title',40,'',true)+style('Bibliography',bodySize,'<w:ind w:left="720" w:hanging="720"/>')+style('FootnoteText',noteSize,'<w:spacing w:line="240" w:lineRule="auto"/>')+Array.from({length:9},(_,i)=>style('Heading'+(i+1),Math.max(24,32-i*4),'<w:keepNext/><w:outlineLvl w:val="'+i+'"/>',true)).join('')
 return zipSync({
  '[Content_Types].xml':xml('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+['document','styles','footnotes','footer1'].map(k=>'<Override PartName="/word/'+k+'.xml" ContentType="'+types+(k==='document'?'document.main':k==='footer1'?'footer':k)+'+xml"/>').join('')+'</Types>'),
  '_rels/.rels':relationships([['officeDocument','word/document.xml']]),
  'word/_rels/document.xml.rels':relationships([['styles','styles.xml'],['footnotes','footnotes.xml'],['footer','footer1.xml']]),
  'word/footer1.xml':xml('<w:ftr xmlns:w="'+ns+'"><w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:fldSimple w:instr="PAGE"><w:r><w:t>1</w:t></w:r></w:fldSimple></w:p></w:ftr>'),
  'word/document.xml':xml('<w:document xmlns:w="'+ns+'" xmlns:r="'+rel.slice(0,-1)+'"><w:body>'+body+'<w:sectPr><w:footerReference w:type="default" r:id="rId3"/><w:pgSz '+paper+'/><w:pgMar '+margins+' w:header="720" w:footer="720" w:gutter="0"/><w:titlePg/></w:sectPr></w:body></w:document>'),
  'word/styles.xml':xml('<w:styles xmlns:w="'+ns+'">'+styles+'</w:styles>'),
  'word/footnotes.xml':xml('<w:footnotes xmlns:w="'+ns+'">'+foot+'</w:footnotes>')
 })
}

