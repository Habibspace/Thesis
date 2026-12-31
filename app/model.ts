export type Row={id:string,title:string,[key:string]:any}
export type Project=Row & {chapters:Row[],questions:Row[],sources:Row[],claims:Row[],quotes:Row[],notes:Row[],bib:Row[],outlines:Row[]}
export type Desk={projects:Project[],current:string}
export const kinds=['chapters','questions','sources','claims','quotes','notes','bib','outlines']
export const labels:Record<string,string>={chapters:'Chapter',questions:'Research question',sources:'Source',claims:'Claim',quotes:'Quotation',notes:'Footnote',bib:'Bibliography entry',outlines:'Outline',project:'Project'}
export const terms='ḥadīth = hadith, ḥadith, hadīth\nisnād = isnad\nQurʾān = Quran, Qur’an, Qur\'an, Qurān\nal-Bukhārī = al-Bukhari, al-Bukhāri\nsunna = sunnah\nsharīʿa = sharia, shariʿa, shari’a'
export const uid=()=>crypto.randomUUID()
export function blank(id:string):Project{
 return {id,title:'',degree:'Master’s thesis',field:'',due:'',goal:40000,stage:'Research',terms:'',chapters:[],questions:[],sources:[],claims:[],quotes:[],notes:[],bib:[],outlines:[]}
}
export function sample():Desk{
 const p=blank('sample')
 Object.assign(p,{title:'Digital Reading and Student Comprehension',field:'Education',due:'2027-05-15',stage:'Drafting',sample:true})
 p.chapters=['Introduction','Literature Review','Research Methodology','Findings and Analysis','Discussion','Conclusion'].map((title,i)=>({id:'c'+i,title,status:['Revised','Verified','Drafted','In progress','Not started','Not started'][i],words:[3240,6850,4120,2250,0,0][i],draft:[
 'Does the page change what a reader remembers? Students often choose between a printed chapter and a digital copy of the same text. This study separates recall of the main argument from recall of supporting details.\n\nSinger and Alexander asked ninety undergraduates to read passages in both formats.[1]',
 'The studies use different definitions of comprehension. A reader who can state the main idea may still miss an important qualification. In one experiment the difference between formats was clearer for supporting details than for the main idea.[1]\n\nTime limits may also affect the comparison.[2]',
 'Each participant reads two texts of similar length. Half the group starts with a printed text. The other half starts on a screen. A short questionnaire records prior knowledge before each reading.',
 'I will report recall scores by question type and reading format. The first table will show how many students completed both readings.','',''][i]}))
 p.questions=[{id:'q1',title:'How does reading format affect recall of supporting details?',chapter:'c3',status:'In progress'},{id:'q2',title:'Does time pressure change the difference between print and screen reading?',chapter:'c1',status:'Drafted'}]
 p.sources=[
 ['Reading Across Mediums: Effects of Reading Digital and Print Texts on Comprehension and Calibration','Lauren M. Singer and Patricia A. Alexander','Singer, Lauren M., and Patricia A. Alexander','The Journal of Experimental Education','85, no. 1','2017','155–172','10.1080/00220973.2016.1143794'],
 ['Don’t Throw Away Your Printed Books: A Meta-Analysis on the Effects of Reading Media on Reading Comprehension','Pablo Delgado et al.','Delgado, Pablo, Cristina Vargas, Rakefet Ackerman, and Ladislao Salmerón','Educational Research Review','25','2018','23–38','10.1016/j.edurev.2018.09.003'],
 ['Reading from Paper Compared to Screens: A Systematic Review and Meta-Analysis','Virginia Clinton','Clinton, Virginia','Journal of Research in Reading','42, no. 2','2019','288–325','10.1111/1467-9817.12269'],
 ['Reading on Paper and Digitally: What the Past Decades of Empirical Research Reveal','Lauren M. Singer and Patricia A. Alexander','Singer, Lauren M., and Patricia A. Alexander','Review of Educational Research','87, no. 6','2017','1007–1041','10.3102/0034654317722961']
 ].map(([title,author,sort,journal,volume,year,pages,doi],i)=>({id:'s'+i,title,author,sort,journal,volume,year,pages,url:'https://doi.org/'+doi,type:'Journal article',status:i<2?'Verified':'To read'}))
 p.claims=[
 ['The study included ninety undergraduates.','c0','s0'],
 ['Students recalled more supporting details in print.','c1','s0'],
 ['Time limits can increase the advantage of paper.','c1','s1'],
 ['Students who annotate a passage remember more of its examples.','c1',''],
 ['Familiarity with a device may influence reading speed.','c2',''],
 ['Text genre affects the difference between reading formats.','c1','s1']
 ].map(([title,chapter,source],i)=>({id:'a'+i,title,chapter,sources:source?[source]:[],status:i<3?'Verified':'Drafted',locator:source?'abstract':''}))
 p.notes=p.claims.slice(0,3).map((a,i)=>({title:i===2?'Delgado et al., “Don’t Throw Away Your Printed Books”':citation(p.sources[0],'abstract'),chapter:a.chapter,source:a.sources[0],claim:a.id,locator:i===2?'':'abstract',number:i===2?2:1,id:'n'+i,status:i===2?'Drafted':'Verified'}))
 p.quotes=[{id:'e1',title:'Ninety undergraduates read both digital and print versions',chapter:'c0',source:'s0',locator:'abstract',status:'Verified',note:'n0'}]
 p.bib=p.sources.slice(0,2).map((s,i)=>({id:'b'+i,title:bibliography(s),source:s.id,status:'Drafted'}))
 p.outlines=[{id:'o1',title:'Thematic approach',lines:'Introduction\nReading on Paper and on Screens\nResearch Methodology\nRecall of Main Ideas\nRecall of Supporting Details\nDiscussion and Conclusion',memo:'Organize the findings around the two recall tasks.'}]
 return {current:p.id,projects:[p]}
}
export function citation(s:Row,loc:string,short=false){
 const a=s.author||'', name=s.short||s.title.split(':')[0],url=s.url?', '+s.url:''
 const article=s.type==='Journal article'
 if(short)return (s.surname||s.sort?.split(',')[0]||a.split(' ').pop())+', '+(article?'“'+name+',”':'*'+name+'*,')+' '+loc+'.'
 const core=article?a+', “'+s.title+',” *'+(s.journal||'')+'* '+(s.volume||'')+' ('+(s.year||'')+')'+(loc?': '+loc:''):
 a+', *'+s.title+'*'+(s.edition?', '+s.edition:'')+' ('+[s.publisher,s.year].filter(Boolean).join(', ')+')'+(loc?', '+loc:'')
 return core+url+'.'
}
export function bibliography(s:Row){
 const by=s.sort||s.author?.replace(/^(.+) (\S+)$/,'$2, $1')||''
 const article=s.type==='Journal article'
 return by.replace(/\.$/,'')+'. '+(article?'“'+s.title+'.” *'+(s.journal||'')+'* '+(s.volume||'')+' ('+(s.year||'')+'): '+(s.pages||'')+'.':'*'+s.title+'*. '+(s.edition?s.edition+'. ':'')+[s.publisher,s.year].filter(Boolean).join(', ')+'.')+(s.url?' '+s.url+'.':'')
}
export const wordCount=(s='')=>s.replace(/\[\d+\]/g,'').trim().split(/\s+/u).filter(Boolean).length
export const words=(c:Row)=>Number(c.words)||wordCount(c.draft)
export const get=(p:Project,k:string,id:string):Row|undefined=>p[k]?.find((v:Row)=>v.id===id)
export const outline=(p:Project)=>p.chapters.map(c=>c.title).join('\n')
export const lines=(str:string)=>str.split('\n').map(s=>s.trim()).filter(Boolean)
export type Issue={group:string,chapter:string,kind:string,row:Row,text:string}
export const categories=['Unsupported claims','Citation gaps','Footnote issues','Transliteration','Bibliography gaps','Missing drafts','Manuscript checks']
export function check(p:Project){
 const out:Issue[]=[]
 function flag(i:number,kind:string,row:Row,text:string,ch=row.chapter||''){
 out.push({group:categories[i],chapter:ch,kind,row,text})}
 const unique=new Map<string,Row>()
 const key=(value:string)=>value.normalize().toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()
 for(const k of ['sources','bib']){
  for(const r of p[k] as Row[]){
   const id=k+'-'+(k==='sources'?(r.url?.match(/10\.\d{4,9}\/\S+/i)?.[0]?.toLowerCase()||key([r.title,r.author,r.year].join(' '))):key(r.title))
   if(unique.has(id))flag(6,k,r,k==='sources'?'Possible duplicate source. Compare the authors, year and edition.':'This bibliography entry appears more than once.')
   unique.set(id,r)
  }
 }
 const paragraphs=new Map<string,string>()
 for(const c of p.chapters){
  const notes=p.notes.filter(n=>n.chapter===c.id)
  const draft:string=c.draft||''
  if(unique.has('chapter-'+key(c.title)))flag(6,'chapters',c,'This chapter title occurs more than once. Check chapter breaks.',c.id)
  unique.set('chapter-'+key(c.title),c)
  if(/\b(?:TODO|TBD|FIXME|XXX)\b|\[(?:insert|add|check|revise|complete|finish)\b[^\]]*\]|Error! (?:Bookmark|Reference source)/i.test(draft))flag(6,'chapters',c,'Look for unfinished text, an editing reminder or a broken Word reference.',c.id)
  let repeated=false
  for(const s of draft.split(/\n+/)){
   if(s.length<140)continue
   const signature=key(s)
   if(!repeated&&paragraphs.has(signature)){
    flag(6,'chapters',c,'Repeated paragraph, also in '+paragraphs.get(signature)+' — “'+s.slice(0,65)+'…”',c.id)
    repeated=true
   }
   paragraphs.set(signature,c.title)
  }
  if(!draft.trim()&&!/^table of contents$/i.test(c.title))flag(5,'chapters',c,'Add the chapter text before reviewing the draft.',c.id)
  const refs=Array.from(draft.matchAll(/\[(\d+)\]/g),m=>Number(m[1]))
  for(const r of new Set(refs))if(!notes.some(n=>Number(n.number)===r))flag(1,'chapters',c,'There is no footnote for ['+r+'].',c.id)
  if(draft && /\[(?:citation needed|cite|source|\?)\]/i.test(draft))flag(1,'chapters',c,'Replace the citation placeholder in the draft.',c.id)
  if(draft && /[“"][^”"\n]{5,}[”"]/.test(draft)&&draft.split(/\n/).some(line=>/[“"][^”"\n]{5,}[”"]/.test(line)&&!line.match(/\[\d+\]/)))flag(1,'chapters',c,'Check the quotation in a paragraph without a note marker.',c.id)
  if(!c.front&&wordCount(draft)>80&&!refs.length)flag(1,'chapters',c,'This draft has no note markers. Check any material drawn from sources.',c.id)
  if(refs.some((n,i)=>n!==i+1))flag(2,'chapters',c,'Check the order of note markers. Start at [1] in each chapter.',c.id)
 }
 for(const a of p.claims){
  const src=(a.sources||[]).filter((id:string)=>get(p,'sources',id))
  if(!src.length)flag(0,'claims',a,'Link at least one supporting source.')
  else if(!p.notes.some(n=>n.chapter===a.chapter&&n.claim===a.id&&src.includes(n.source)))flag(1,'claims',a,'Add a footnote linked to this claim and its source.')
 }
 for(const q of p.quotes){
  const n=get(p,'notes',q.note)
  if(!get(p,'sources',q.source)||!q.locator||!n||n.source!==q.source||n.chapter!==q.chapter)flag(1,'quotes',q,'Check the source, locator and matching chapter footnote.')
 }
 for(const n of p.notes){
  const s=get(p,'sources',n.source), c=get(p,'chapters',n.chapter)
  const errors:string[]=[]
  if(!s)errors.push('link a source')
  if(!c)errors.push('assign a chapter')
  if(c&&!c.draft?.includes('['+n.number+']'))errors.push('insert ['+n.number+'] in the draft')
  if(p.notes.some(x=>x!==n&&x.chapter===n.chapter&&+x.number===+n.number))errors.push('fix duplicate numbering')
  if(!n.locator||!n.title.includes(n.locator))errors.push('check the page or locator')
  const chicago=p.guide?.style!=='custom'
  if(chicago&&!n.title.trim().endsWith('.'))errors.push('end with a period')
  if(chicago&&!/[,،]/.test(n.title))errors.push('check author and title punctuation')
  if(s){
   const first=!p.notes.some(x=>x.chapter===n.chapter&&x.source===n.source&&+x.number<+n.number)
   if(chicago&&first && (!s.year||!n.title.includes(s.year)||!n.title.includes(s.title)))errors.push('check full title and date on first use')
   if(chicago&&first&&s.type==='Book'&&(!s.publisher||!n.title.includes(s.publisher)))errors.push('check publisher')
   if(!p.bib.some(b=>b.source===s.id)&&!out.some(i=>i.kind==='sources'&&i.row===s&&i.chapter===n.chapter))flag(4,'sources',s,'Add the cited work to the bibliography.',n.chapter)
  }
  if(errors.length)flag(2,'notes',n,'Note '+n.number+' — '+errors.join(', ')+'.')
 }
 // Detect mixed romanizations across drafts, including terms not in a glossary.
 const fold=(v:string)=>v.normalize('NFD').replace(/[\p{M}ʿʾ’']/gu,'').toLowerCase()
 const configured=new Set(lines(p.terms||'').flatMap(rule=>rule.split(/[=,]/).map(t=>fold(t.trim()))))
 const seen=new Map<string,Set<string>>()
 for(const c of p.chapters){
  const changed=new Set<string>()
  for(const word of (c.draft||'').normalize().toLowerCase().match(/[\p{Script=Latin}ʿʾ’']+/gu)||[]){
   const base=fold(word)
   if(base.length<4||configured.has(base))continue
   if(!seen.has(base))seen.set(base,new Set())
   if(!seen.get(base)!.has(word))changed.add(base)
   seen.get(base)!.add(word)
  }
  for(const base of changed){
   const set=seen.get(base)!
   const variants=[...set]
   if(set.size>1&&variants.some(v=>/[āīūḥḍẓṭḏṯḫġṣšʿʾ]/i.test(v)))flag(3,'chapters',c,'Compare the spellings “'+variants.join('” and “')+'”. Keep original spellings in quotations.',c.id)
  }
 }
 for(const rule of lines(p.terms||'')){
  const [preferred,alternatives]=rule.split('=').map(s=>s.trim())
  if(!preferred||!alternatives)continue
  const variants=alternatives.split(',').map(x=>x.trim().normalize().toLowerCase()).filter(Boolean)
  for(const k of ['chapters','claims','notes','questions']){
   for(const r of p[k] as Row[]){
    const tokens=(r.title+' '+(r.draft||'')).normalize().toLowerCase().split(/[^\p{L}\p{M}ʿʾ’'\-]+/u)
    const found=variants.filter(v=>tokens.includes(v)&&v!==preferred.normalize().toLowerCase())
    if(found.length)flag(3,k,r,'Check “'+found.join('”, “')+'” against “'+preferred+'”. Preserve original spellings in titles and quotations.',k==='chapters'?r.id:r.chapter)
   }
  }
 }
 return out
}
