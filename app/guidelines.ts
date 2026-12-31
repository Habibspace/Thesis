import {type Project,type Row,lines,words,get,citation,bibliography,uid} from './model'
export type Guide=Record<string,string>
export const fields:Record<string,string>={h1:'Heading 1 (pt)',h2:'Heading 2 (pt)',h3:'Heading 3 (pt)',headingMap:'Heading levels',hanging:'Hanging indent (cm)',bibSpace:'Entry spacing',noteSpace:'Note spacing',sort:'Bibliography order',font:'Body font',size:'Body size (pt)',noteSize:'Footnote size (pt)',space:'Line spacing',paper:'Paper',top:'Top (cm)',right:'Right (cm)',bottom:'Bottom (cm)',left:'Left (cm)',minWords:'Min. words',maxWords:'Max. words',minPages:'Min. pages',maxPages:'Max. pages',style:'Citations',sections:'Required sections'}
const names=['Title page','Declaration','Certificate','Approval page','Acknowledgements','Abstract','Table of contents','List of tables','List of figures','List of abbreviations','Transliteration','Introduction','Literature review','Research methodology','Methodology','Findings','Discussion','Conclusion','Bibliography','References','Appendices']
const measure=(n:string,unit:string)=>String(+(+n*(/^(?:i|")/i.test(unit)?2.54:/mm/i.test(unit)?.1:1)).toFixed(2))
const clean=(s:string)=>s.replace(/\s+/g,' ').trim()
const labels=(s:string)=>clean(s.toLowerCase().replace(/^(?:(?:chapter|part)\s+(?:\d+|[ivx]+|one|two|three|four|five|six|seven|eight|nine|ten)|\d+)[.:—–\s-]+/i,'').replace(/acknowledgments/g,'acknowledgements').replace(/[^\p{L}\p{N}]+/gu,' '))
export function suggest(text:string){
 const values:Guide={},evidence:Guide={}
 const add=(k:string,v:string,line:string)=>{
  if(v&&!values[k]){values[k]=v;evidence[k]=clean(line).slice(0,210)}
 }
 const sections=new Set<string>()
 let sectionList=false
 for(const raw of text.split(/\n|[;。]/)){
  const line=clean(raw).replace(/(\d),(\d{3})\b/g,'$1$2')
  if(!line)continue
  if(/\b(?:chicago|turabian)\b/i.test(line))add('style',/author[- ]date/i.test(line)?'custom':'chicago',line)
  else if(/\b(APA|MLA|Harvard|Vancouver)\b/i.test(line))add('style','custom',line)
  const heading=line.match(/(?:level|heading|heading level)\s*([123])\b|\b(first|second|third)[ -]level (?:headings?|titles?)|\b(chapter (?:titles?|headings?)|main headings?|sub[- ]?headings?|sub[- ]?sub[- ]?headings?)/i)
  const level=heading?.[1]||(heading?.[2]?String(['first','second','third'].indexOf(heading[2].toLowerCase())+1):/^sub[- ]?sub/i.test(heading?.[3]||'')?'3':/^sub/i.test(heading?.[3]||'')?'2':'1')
  if(heading){
   const hSize=line.match(/\b([89]|[12]\d|3[0-6])(?:\.5)?\s*[- ]?(?:pt|points?)\b/i)||line.match(/(?:font size|size)\D{0,12}([89]|[12]\d|3[0-6])\b/i)
   if(hSize)add('h'+level,String(parseFloat(hSize[0])||+hSize[1]),line)
   const assignment=line.match(/^(.{3,90}?)\s*(?:=|:|should (?:use|be)|must (?:use|be))\s*(?:a )?heading\s*([123])\.?$/i)
   if(assignment){
    const pair=assignment[1]+' = '+assignment[2]
    values.headingMap=[values.headingMap,pair].filter(Boolean).join('\n')
    evidence.headingMap=values.headingMap
   }
  }
  const entry=/bibliograph|references|works cited/i.test(line)
  if(entry&&/(?:alphabeti|a\s*[-–]\s*z)/i.test(line)&&!/\b(?:not|never)\b/i.test(line))add('sort','Alphabetical',line)
  const indent=line.match(/(?:hanging indent(?:ation)?\D{0,12})?(\d*\.?\d+)\s*(cm|mm|inches|inch|in\b|"|″)/i)
  if(indent&&/hanging indent/i.test(line))add('hanging',measure(indent[1],indent[2]),line)
  const notes=/foot\s*note|endnote/i.test(line)
  const font=line.match(/Times New Roman|Garamond|Calibri|Cambria|Georgia|Arial|Palatino Linotype|Book Antiqua|Amiri|Traditional Arabic/i)
  if(font&&!notes&&!heading&&!entry)add('font',font[0],line)
  const size=line.match(/\b(8|9|1[0-8])(?:\.5)?\s*[- ]?(?:pt|points?)\b/i)||line.match(/(?:font size|type size|size of type|footnotes?)\D{0,14}\b([89]|1[0-8])\b/i)
  if(size&&!heading&&!entry){
   const before=line.slice(0,size.index)
   const key=notes&&(!font||/foot\s*notes?/i.test(before))?'noteSize':'size'
   if(!/heading|caption/i.test(before)||key==='noteSize')add(key,String(parseFloat(size[0])||+size[1]),line)
  }
  const n=line.match(/foot\s*notes?\D{0,24}(\d{1,2})\s*(?:pt|points?)?\b/i)
  if(n&&+n[1]>=7&&+n[1]<=18)add('noteSize',n[1],line)
  if(!heading){
   const spacing=line.match(/\b(1(?:\.0|\.15|\.5)?|2(?:\.0)?|single|double|one and a half)[ -]*(?:line )?spac/i)||line.match(/line spacing\D{0,18}(1(?:\.0|\.15|\.5)?|2(?:\.0)?|single|double)/i)
   if(spacing)add(notes?'noteSpace':entry?'bibSpace':'space',({single:'1',double:'2','one and a half':'1.5'} as Guide)[spacing[1].toLowerCase()]||String(+spacing[1]),line)
  }
  if(/\bA-?4\b/i.test(line))add('paper','A4',line)
  if(/\b(?:US |paper size:? )letter\b/i.test(line))add('paper','Letter',line)
  const range=line.match(/(\d+)\s*(?:-|–|—|to|and)\s*(\d+)\s*(?:printed\s+)?(words?|pages?)\b/i)
  if(range&&!/abstract|summary/i.test(line)){
   const k=/word/i.test(range[3])?'Words':'Pages'
   add('min'+k,range[1],line);add('max'+k,range[2],line)
  }else{
   const limit=line.match(/(at least|minimum|no more than|maximum|up to|not exceed|at most)\D{0,16}(\d+)\s*(words?|pages?)\b/i)
   if(limit&&!/abstract|summary/i.test(line))add((/minimum|at least/i.test(limit[1])?'min':'max')+(/word/i.test(limit[3])?'Words':'Pages'),limit[2],line)
  }
  if(/margins?|top|bottom|left|right/i.test(line)){
   const units=Array.from(line.matchAll(/(\d+(?:\.\d+)?)\s*(cm|mm|inches|inch|in\b|"|″)/gi))
   for(const side of ['top','right','bottom','left']){
    const pos=line.toLowerCase().indexOf(side)
    if(pos<0&&(!/margins?/i.test(line)||/top|right|bottom|left/i.test(line)&&!/other|remaining/i.test(line)))continue
    const found=pos<0?units.at(-1):units.find(m=>m.index!>pos)||units.at(-1)
    if(found)add(side,measure(found[1],found[2].replace('″','"')),line)
   }
  }
  if(/(?:order of|following (?:sections|parts|order)|structure of|contents of|preliminary pages|required sections)/i.test(line))sectionList=true
  const found=names.filter(name=>labels(line)===labels(name)||labels(line).endsWith(labels(name))&&line.length<name.length+10||((/must|shall|include|required|order|sections/i.test(line)||sectionList)&&line.length<240&&labels(line).includes(labels(name))))
  if(found.includes('Research methodology'))found.splice(found.indexOf('Methodology'),1)
  if(!/optional|example|if applicable/i.test(line))found.sort((a,b)=>labels(line).indexOf(labels(a))-labels(line).indexOf(labels(b))).forEach(v=>sections.add(v))
  if(line.length>240)sectionList=false
 }
 if(sections.size)add('sections',[...sections].join('\n'),[...sections].join(', '))
 return {values,evidence}
}
export function structure(p:Project,g:Guide){
 const missing:string[]=[],empty:string[]=[],order:string[]=[],used=new Set<string>(),required:Row[]=[]
 let previous=-1
 const rest=p.chapters.slice()
 for(const title of lines(g.sections||'')){
  const key=labels(title)
  if(!key||used.has(key))continue
  used.add(key)
  const matches=(c:Row)=>labels(c.title)===key||labels(c.title).startsWith(key+' ')||key==='methodology'&&labels(c.title)==='research methodology'
  const pos=p.chapters.findIndex(matches)
  if(pos<0&&['bibliography','references','works cited','المراجع','المصادر والمراجع'].includes(key)){
   if(!p.bib.length)missing.push(title+' entries')
   continue
  }
  if(pos<0&&key==='title page'&&p.title)continue
  const idx=rest.findIndex(matches)
  if(idx===-1){
   missing.push(title)
   required.push({title,id:uid(),status:'Not started',draft:'',front:/abstract|contents|list of|declaration|certificate|acknowledg|approval/i.test(title)})
  }else{
   const c=rest.splice(idx,1)[0]
   if(pos<previous)order.push(title)
   previous=Math.max(pos,previous)
   if(!c.draft?.trim()&&key!=='table of contents')empty.push(title)
   required.push(c)
  }
 }
 const chapters=required.slice()
 // Place unlisted sections next to the nearest preceding required heading.
 for(const c of rest){
  const prev=p.chapters[p.chapters.indexOf(c)-1],idx=chapters.indexOf(prev)
  if(idx>=0)chapters.splice(idx+1,0,c)
  else if(c.front)chapters.unshift(c)
  else {
   const end=chapters.findIndex(r=>/^(conclusions?|appendices|references|bibliography)$/i.test(labels(r.title)))
   const start=chapters.findIndex(r=>!r.front&&!/^introduction$/i.test(labels(r.title)))
   chapters.splice(start>=0?start:end>=0?end:chapters.length,0,c)
  }
 }
 return {missing,empty,order,chapters}
}
export type Correction={kind:string,row:Row,after:string,reason:string}
export function corrections(p:Project,g:Guide){
 const changes:Correction[]=[],unready=new Set<string>()
 if(g.style!=='chicago')return {changes,unready:[]}
 const cited=new Set<string>()
 for(const kind of ['notes','bib']){
  for(const r of p[kind] as Row[]){
   const s=get(p,'sources',r.source),isNote=kind==='notes'
   if(!s){unready.add('Unlinked '+(isNote?'notes':'bibliography entries'));continue}
   if(isNote)cited.add(s.id)
   const book=s.type==='Book',article=s.type==='Journal article'
   if(!s.author||!s.year||!s.title||!(book||article)||book&&!s.publisher||article&&(!s.journal||!s.volume||(!isNote&&!s.pages))||!isNote&&!s.sort&&/(?:\bet al\.|\band\b|,)/i.test(s.author)){
    unready.add(s.title);continue
   }
   if(isNote&&(!r.locator||!r.chapter)){unready.add('Notes missing a chapter or locator');continue}
   const short=isNote&&g.shorten!=='no'&&p.notes.some(n=>n.chapter===r.chapter&&n.source===r.source&&+n.number<+r.number)
   const after=isNote?citation(s,r.locator,short):bibliography(s)
   if(after!==r.title)changes.push({kind,row:r,after,reason:isNote?(short?'Short note':'Full note')+' '+r.number+' · '+(get(p,'chapters',r.chapter)?.title||''):'Bibliography'})
  }
 }
 for(const id of cited){
  const s=get(p,'sources',id)!
  if(p.bib.some(r=>r.source===id))continue
  if(!s.author||!s.year||(!s.sort&&/(?:\bet al\.|\band\b|,)/i.test(s.author))||!(s.type==='Book'&&s.publisher||s.type==='Journal article'&&s.journal&&s.volume&&s.pages)){unready.add(s.title);continue}
  changes.push({kind:'bib',row:{id:uid(),source:id,title:''},after:bibliography(s),reason:'Add cited work to bibliography'})
 }
 const proposed=new Set(changes.map(c=>c.row.id))
 for(const kind of ['notes','bib']){
  for(const r of p[kind] as Row[]){
   if(proposed.has(r.id)||!r.title.trim()||/[?!…؟。]$/.test(r.title.trim()))continue
   let after=r.title.trim().replace(/[ \t]+([,،;:.])/g,'$1')
   if(!after.endsWith('.')&&!/[,:;،]$/.test(after))after+='.'
   if(after!==r.title)changes.push({kind,row:r,after,reason:'Punctuation only · '+(kind==='notes'?'Note '+r.number:'Bibliography')})
  }
 }
 return {changes,unready:[...unready]}
}
export function compareGuide(p:Project,g:Guide){
 const result=structure(p,g),checks:string[]=[],manual:string[]=[]
 if(result.missing.length)checks.push('Missing sections or entries — '+result.missing.join(', '))
 if(result.empty.length)checks.push('Sections without text — '+result.empty.join(', '))
 if(result.order.length)checks.push('Check the position of '+result.order.join(', ')+'.')
 const total=p.chapters.reduce((n,c)=>n+words(c),0),report=p.imported
 for(const [k,n] of [['Words',total],['Pages',report?.pages]] as const){
  const a=+g['min'+k],b=+g['max'+k]
  if(!a&&!b)continue
  if(n==null)manual.push('Check the page count in a paginated file.')
  else if(n<a||n>b)checks.push(n.toLocaleString()+' '+k.toLowerCase()+' · '+(n<a?'minimum '+a:'maximum '+b))
 }
 const margins:string[]=report?.margins||[]
 for(const [i,k] of ['top','right','bottom','left'].entries()){
  if(!+g[k])continue
  const vals=margins.map(m=>+m.split(' / ')[i]).filter(Number.isFinite)
  if(!vals.length)manual.push('Check the '+k+' margin in Word.')
  else if(vals.some(n=>Math.abs(n-+g[k])>.04))checks.push('Original '+k+' margin · '+vals.join(', ')+' cm. Required '+g[k]+' cm.')
 }
 const formats=Object.entries(report?.formats||{}) as [string,number][]
 for(const [i,k] of ['font','size','space'].entries()){
  if(!g[k])continue
  const field=fields[k],target=g[k]+['',' pt','× spacing'][i]
  let unknown=0,different=0
  for(const [v,n] of formats){
   const value=v.split(' · ')[i]
   if(!value||value.startsWith('Unknown'))unknown+=n
   else if(value.toLowerCase()!==target.toLowerCase())different+=n
  }
  if(!formats.length||unknown)manual.push(field+' could not be read for '+(unknown||'all')+' paragraphs.')
  if(different)checks.push('Original '+field.toLowerCase()+' · '+different+' paragraphs differ from '+target+'.')
 }
 for(const k of ['paper','noteSize']){
  if(!g[k])continue
  if(!report?.[k])manual.push('Check '+fields[k].toLowerCase()+' in Word.')
  else if(String(report[k])!==g[k])checks.push(fields[k]+' · original '+report[k]+', expected '+g[k]+'.')
 }
 if(report?.toc||p.chapters.some(c=>labels(c.title)==='table of contents'))manual.push('Update the contents field and check page numbering in Word.')
 if(g.style==='custom')manual.push('Check notes and bibliography against your chosen style.')
 if(lines(g.sections||'').some(t=>labels(t)==='title page'))manual.push('Check the title page wording, names and institutional details.')
 for(const task of lines(g.tasks||''))if(!p.confirmed?.includes(task))manual.push(task)
 return {checks,manual,...result}
}
