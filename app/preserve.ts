import {unzipSync,zipSync,strToU8,strFromU8} from 'fflate'
import {type Project,type Row} from './model'
import {type Block,readDocument,bibHead,chapterLine,displayText} from './documents'
import {compareGuide,type Guide} from './guidelines'

// Keep the original XML spellings, prefix declarations, field codes and whitespace.
// Only change the explicitly requested property tags, or move entire paragraphs.
type Part={tag:string,open:string,kids:(Part|string)[],close:string}
function xmlTree(raw:string){
 const root:Part={tag:'',open:'',close:'',kids:[]},stack=[root]
 const token=/<(?:!--[\s\S]*?--|\?[\s\S]*?\?|!\[CDATA\[[\s\S]*?\]\]|(?:[^<>"']|"[^"]*"|'[^']*')+)>/g
 let start=0
 for(const m of raw.matchAll(token)){
  const s=m[0],node=stack[stack.length-1]
  if(m.index!>start)node.kids.push(raw.slice(start,m.index))
  start=m.index!+s.length
  if(/^<[?!]/.test(s)){node.kids.push(s);continue}
  if(s.startsWith('</')){
   if(stack.length<2||s.slice(2,-1).trim()!==node.tag)throw Error('Unexpected XML structure. No changes made.')
   node.close=s;stack.pop();continue
  }
  const tag=s.match(/^<([^\s/>]+)/)?.[1]
  if(!tag||stack.length>200)throw Error('Unsupported Word structure.')
  const next={tag,open:s,kids:[],close:''}
  node.kids.push(next)
  if(!s.endsWith('/>'))stack.push(next)
 }
 root.kids.push(raw.slice(start))
 if(stack.length!==1||render(root)!==raw)throw Error('The original file could not be read losslessly.')
 return root
}
function render(node:Part|string):string{return typeof node==='string'?node:node.open+node.kids.map(render).join('')+node.close}
const children=(p?:Part):Part[]=>p?p.kids.filter((item):item is Part=>typeof item!=='string'):[]
const child=(p:Part|undefined,k:string)=>children(p).find(x=>x.tag==='w:'+k)
function all(root:Part,key:string){
 const list:Part[]=[]
 function walk(x:Part){if(x.tag==='w:'+key)list.push(x);for(const v of children(x))walk(v)}
 walk(root);return list
}
const esc=(s:string)=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')
const plain=(s:string)=>s.replace(/&(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-f]+);/gi,t=>t[1]==='#'?String.fromCodePoint(t[2]==='x'?parseInt(t.slice(3),16):parseInt(t.slice(2))):({'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&apos;':"'"} as Guide)[t]||t)
const attrRE=(k:string)=>new RegExp('\\s+w:'+k+'\\s*=\\s*("[^"]*"|\\x27[^\\x27]*\\x27)')
const get=(x:Part|undefined,k='val')=>plain(x?.open.match(attrRE(k))?.[1].slice(1,-1)||'')
function set(x:Part,k:string,v:string|number){
 const re=attrRE(k)
 if(get(x,k)===String(v))return
 if(x.open.match(re))x.open=x.open.replace(re,'')
 if(v!=='')x.open=x.open.replace(/\/?>$/,end=>' w:'+k+'="'+esc(String(v))+'"'+end)
}
const orders:Record<string,string[]>={
 'w:sectPr':'headerReference footerReference footnotePr endnotePr type pgSz pgMar paperSrc pgBorders lnNumType pgNumType cols formProt vAlign noEndnote titlePg textDirection bidi rtlGutter docGrid printerSettings sectPrChange'.split(' '),
 'w:pPr':'pStyle keepNext keepLines pageBreakBefore framePr widowControl numPr suppressLineNumbers pBdr shd tabs suppressAutoHyphens kinsoku wordWrap overflowPunct topLinePunct autoSpaceDE autoSpaceDN bidi adjustRightInd snapToGrid spacing ind contextualSpacing mirrorIndents suppressOverlap jc textDirection textAlignment textboxTightWrap outlineLvl divId cnfStyle rPr sectPr pPrChange'.split(' '),
 'w:rPr':'rStyle rFonts b bCs i iCs caps smallCaps strike dstrike outline shadow emboss imprint noProof snapToGrid vanish webHidden color spacing w kern position sz szCs highlight u effect bdr shd fitText vertAlign rtl cs em lang eastAsianLayout specVanish oMath rPrChange'.split(' ')
}
function ensure(x:Part,k:string){
 const old=child(x,k)
 if(old)return old
 const tag='w:'+k,next:Part={tag,open:'<'+tag+'/>',kids:[],close:''}
 if(x.open.endsWith('/>')){x.open=x.open.slice(0,-2)+'>';x.close='</'+x.tag+'>'}
 const order=orders[x.tag]
 const pos=order?x.kids.findIndex(n=>typeof n!=='string'&&order.indexOf(n.tag.slice(2))>order.indexOf(k)):0
 x.kids.splice(pos<0?x.kids.length:pos,0,next)
 return next
}
const textOf=(p:Part)=>all(p,'t').map(x=>plain(x.kids.map(render).join(''))).join('').trim()
const risky=/<w:(?:fldChar|fldSimple|instrText|del|ins|moveFrom|moveTo|pPrChange|rPrChange|sdt|drawing|pict|object|txbxContent|altChunk|customXml)\b|<m:oMath|<mc:AlternateContent/
const anchored=/<w:(?:bookmark\w*|comment\w*|permissions?\w*|permStart|permEnd|footnoteReference|endnoteReference|sectPr|numPr|pageBreakBefore|br|keepNext|sym|tab)\b/
const point=(n:string)=>Math.round(+n*2)
function typography(p:Part,size:string,font='',space='',indent=''){
 if(space){
  const line=ensure(ensure(p,'pPr'),'spacing')
  set(line,'line',Math.round(+space*240));set(line,'lineRule','auto')
 }
 if(indent){
  const ind=ensure(ensure(p,'pPr'),'ind')
  if(!get(ind,'startChars')&&!get(ind,'leftChars')&&!get(ind,'hangingChars')){
   const width=Math.round(+indent*1440/2.54)
   set(ind,'firstLine','');set(ind,'firstLineChars','');set(ind,'hanging',width);set(ind,get(ind,'start')?'start':'left',width)
  }
 }
 if(!size&&!font)return
 for(const run of all(p,'r')){
  if(!child(run,'t')||child(child(run,'rPr'),'vertAlign')||child(child(run,'rPr'),'vanish')||child(run,'footnoteRef')||child(run,'endnoteRef'))continue
  const pr=ensure(run,'rPr')
  if(font&&/[A-Za-z\u00c0-\u024f]/.test(textOf(run))){
   const f=ensure(pr,'rFonts')
   set(f,'asciiTheme','');set(f,'hAnsiTheme','');set(f,'ascii',font);set(f,'hAnsi',font)
  }
  if(size){
   set(ensure(pr,'sz'),'val',point(size))
   if(!font||!/\p{Script=Arabic}/u.test(textOf(run))||!child(pr,'szCs'))set(ensure(pr,'szCs'),'val',point(size))
  }
 }
}
export type Choices={layout:boolean,body:boolean,headings:boolean,notes:boolean,bib:boolean,sort:boolean,periods:boolean,accepted:boolean}
export const choices:Record<keyof Choices,string>={layout:'Paper size and margins',body:'Body font, size and spacing',headings:'Heading sizes and levels',notes:'Footnote and endnote formatting',bib:'Bibliography indentation and spacing',sort:'Alphabetize complete bibliography entries',periods:'Add missing final periods in simple citations',accepted:'Apply previously approved citation edits'}
export type Heading={index:number,text:string,current:number,suggested:number}
const normalize=(s:string)=>s.toLowerCase().trim().replace(/\s+/g,' ')
function headingLevel(b:Block,g:Guide){
 const s=displayText(b.text)
 if(s.length>220||/[?؟!]$/.test(s))return 0
 for(const rule of (g.headingMap||'').split('\n')){
  const m=rule.match(/^\s*(.+?)\s*=\s*([123])\s*$/)
  if(m&&normalize(m[1])===normalize(s))return +m[2]
 }
 if(chapterLine.test(s)||/^chapter\s+(?:\d+|[ivxlcdm]+|one|two|three|four|five|six|seven|eight|nine|ten)\s*[:.–—-]/i.test(s))return 1
 const num=s.match(/^(\d+(?:\.\d+){1,2})\.?\s+\p{L}/u)
 if(num&&s.length<130&&!/[.:;]$/.test(s))return num[1].split('.').length
 return 0
}
const describe=(g:Guide,keys:string[])=>keys.filter(k=>g[k]).map(k=>k+' '+g[k]).join(', ')
function safeXml(raw:string){
 if(/<!DOCTYPE|<!ENTITY/i.test(raw)||!raw.includes('xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'))throw Error('This Word XML variant needs manual review. The original was left alone.')
 const d=new DOMParser().parseFromString(raw,'application/xml')
 if(d.getElementsByTagName('parsererror').length)throw Error('The Word file did not pass XML validation. No copy was produced.')
}
function manifest(xml:string){
 return [...xml.matchAll(/<w:(p|r|tbl|drawing|object|pict|footnoteReference|endnoteReference|sectPr|instrText|fldChar|hyperlink|bookmarkStart|bookmarkEnd|t)(?=[\s/>])/g)].reduce((a,v)=>{a[v[1]]=(a[v[1]]||0)+1;return a},{} as Record<string,number>)
}
function guarded(xml:string,output:string){
 const a=manifest(xml),b=manifest(output)
 if(Object.keys({...a,...b}).some(k=>a[k]!==b[k]))throw Error('Structural check failed. Keep your original and review the file in Word.')
 safeXml(output)
}
export async function prepare(file:File,p:Project,allowEdits=true){
 if(!/\.docx$/i.test(file.name))throw Error('Choose your original .docx file. A PDF can be reviewed but cannot supply editable Word layout.')
 const d=await readDocument(file)
 const g:Guide=p.guide||{},guide=compareGuide(p,g)
 const bytes=new Uint8Array(await file.arrayBuffer())
 let total=0
 const seen=new Set<string>()
 const parts=unzipSync(bytes,{filter:entry=>{
  total+=entry.originalSize
  if(total>105000000||seen.size>4000||entry.name.split('/').includes('..')||seen.has(entry.name))throw Error('This package is too large or has ambiguous parts. Use your original in Word.')
  if(/_xmlsignatures|vbaProject\.bin/i.test(entry.name))throw Error('Signed and macro-enabled files must be edited in Word.')
  seen.add(entry.name);return true
 }})
 const names=['word/document.xml','word/footnotes.xml','word/endnotes.xml'].filter(k=>parts[k])
 const raw=names.map(k=>strFromU8(parts[k]))
 for(const xml of raw)safeXml(xml)
 const main=xmlTree(raw[0]),body=child(child(main,'document'),'body')!
 if(!body)throw Error('The manuscript has no Word document body.')
 const paragraphs=all(main,'p')
 const targets=new Set(children(body).filter(n=>n.tag==='w:p'))
 const byIndex=new Map(d.blocks.map(b=>[b.index!,b]))
 const styles=parts['word/styles.xml']?xmlTree(strFromU8(parts['word/styles.xml'])):undefined
 const styleIds:Guide={}
 if(styles)for(const style of all(styles,'style')){
  const level=(get(child(style,'name'))||get(style,'styleId')).match(/^heading\s*([123])$/i)?.[1]
  if(level&&get(style,'type')==='paragraph')styleIds[level]=get(style,'styleId')
 }
 const headings:Heading[]=[]
 for(const b of d.blocks){
  const i=b.index!,node=paragraphs[i]
  if(!targets.has(node)||risky.test(render(node)))continue
  const suggested=headingLevel(b,g)
  if((b.level&&b.level<=3)||suggested)headings.push({index:i,text:displayText(b.text),current:b.level||0,suggested})
 }
 const inventory={paragraphs:paragraphs.length,tables:all(main,'tbl').length,images:Object.keys(parts).filter(k=>/^word\/media\/[^/]+$/.test(k)).length,sections:all(main,'sectPr').length,notes:all(main,'footnoteReference').length+all(main,'endnoteReference').length,parts:Object.keys(parts).length}
 const order=new Intl.Collator('en',{sensitivity:'base',ignorePunctuation:true,numeric:true})
 function plan(active:Choices,levels:Record<number,number>){
  const logs:string[]=[],warnings=new Set<string>(),changes:Record<string,number>={}
  const log=(group:string,s:string)=>{changes[group]=(changes[group]||0)+1;logs.push(s)}
  const output=raw.map(s=>xmlTree(s))
  const root=output[0],page=child(child(root,'document'),'body')!,ps=all(root,'p')
  if(active.layout){
   let num=0
   for(const sect of all(root,'sectPr')){
    num++
    const before=render(sect)
    if(/<w:sectPrChange/.test(before)){warnings.add('Check tracked section changes in Word.');continue}
    const pg=child(sect,'pgSz'),mar=child(sect,'pgMar')
    const mm=(n:number)=>+(n*2.54/1440).toFixed(2)
    const list:string[]=[]
    if(pg&&g.paper){
     const land=get(pg,'orient')==='landscape'||+get(pg,'w')>+get(pg,'h')
     const [w,h]=g.paper==='Letter'?[12240,15840]:[11906,16838]
     if(Math.abs(+get(pg,'w')-(land?h:w))>25||Math.abs(+get(pg,'h')-(land?w:h))>25){
      set(pg,'w',land?h:w);set(pg,'h',land?w:h);set(pg,'code','');list.push(g.paper+(land?' landscape':''))
     }
    }else if(!pg&&g.paper)warnings.add('Check inherited page sizes in Word.')
    for(const k of ['top','right','bottom','left']){
     if(!+g[k])continue
     if(!mar||!get(mar,k)||+get(mar,k)<0){warnings.add('Check inherited or negative margins in section '+num+'.');continue}
     const old=mm(+get(mar,k))
     if(Math.abs(old-+g[k])>.015){set(mar,k,Math.round(+g[k]*1440/2.54));list.push(k+' '+old+' → '+g[k]+' cm')}
    }
    if(render(sect)!==before)log('Sections','Section '+num+' · '+list.join(', '))
   }
  }

  let locked=0
  const blocked=new Set<Part>()
  // Avoid TOC, citation fields, revisions and cross-paragraph bookmarks.
  for(const part of children(page)){
   const xml=render(part)
   if(locked||risky.test(xml))blocked.add(part)
   for(const m of xml.matchAll(/<w:(fldChar|bookmarkStart|bookmarkEnd|commentRangeStart|commentRangeEnd)\b[^>]*>/g)){
    if(m[1]==='fldChar'){if(/fldCharType="begin"/.test(m[0]))locked++;if(/fldCharType="end"/.test(m[0]))locked--}
    else locked+=m[1].endsWith('Start')?1:-1
    locked=Math.max(0,locked)
   }
   if(locked)blocked.add(part)
  }
  const bib:Part[]=[],idx=new Map(ps.map((v,i)=>[v,i]))
  let section=false,unsafe=false,groups=0,bodyStarted=false,boundary=false
  const excluded=new Set<number>()
  function citationEdit(node:Part,row:Row|undefined,label:string){
   if(!active.periods&&!active.accepted)return
   const xml=render(node)
   if(risky.test(xml)||/<w:(?:hyperlink|br|bookmarkStart|commentRangeStart|drawing|sym)\b/.test(xml)){
    if(row?.previous)warnings.add(label+' · formatted citation or field left intact.')
    return
   }
   const text=textOf(node),runs=all(node,'t').filter(t=>t.kids.map(render).join('').trim())
   if(!text||!runs.length)return
   if(active.accepted&&row?.previous&&allowEdits){
    if(text===row.previous&&runs.length===1&&!row.title.includes('*')&&!/[\r\n]/.test(row.title)&&!/<w:(?:i|b|rtl)\b/.test(xml)){
     const t=runs[0],before=plain(t.kids.map(render).join(''))
     t.kids=[esc(before.replace(text,()=>row.title))]
     log('Citation edits',label+' · replace “'+text+'” with “'+row.title+'”')
     return
    }else if(text!==row.title){warnings.add(label+' · apply the revised wording manually to retain its formatting.');return}
   }
   if(active.periods&&/[,\u060c]/.test(text)&&/[\p{L}\d)]$/u.test(text)&&!/(?:https?:|doi:|10\.\d{4,9}\/)/i.test(text)&&text.length>=12){
    const t=runs[runs.length-1]
    t.kids=[t.kids.map(render).join('').replace(/\s*$/,s=>'.'+s)]
    log('Final periods',label+' · add a period after “'+text.slice(-55)+'”')
   }
  }
  for(const para of children(page)){
   const index=idx.get(para),b=index!=null?byIndex.get(index):undefined
   if(!b){
    if(section&&para.tag!=='w:sectPr'){
     if(textOf(para)||/<w:(?:drawing|fldChar|bookmarkStart)\b/.test(render(para)))unsafe=true
     else if(/<w:(?:sectPr|br)\b/.test(render(para)))boundary=true
    }
    continue
   }
   const text=displayText(b.text),i=b.index!,label='¶ '+(i+1)
   const startBib=bibHead.test(text)
   if(startBib){section=true;groups++}
   else if(section&&(b.level===1||/^(?:appendix|appendices|glossary|index|الملاحق)\b/i.test(text)))section=false
   if(section&&!startBib){
    if(boundary)unsafe=true
    bib.push(para)
    if(blocked.has(para)||anchored.test(render(para))||b.level||text.length<8||/^(?:—|___|---)|^\s*\[?\d+[.)\]]/.test(text))unsafe=true
    if(!blocked.has(para)&&!b.level){
     const before=render(para)
     if(active.bib)typography(para,'','',g.bibSpace,g.hanging)
     if(before!==render(para))log('Bibliography',label+' · '+describe(g,['hanging','bibSpace']))
     citationEdit(para,p.bib.find(r=>r.index===i),label+' bibliography')
    }
    continue
   }
   if(b.level===1||chapterLine.test(text))bodyStarted=true
   if(blocked.has(para)){excluded.add(i);continue}
   const level=active.headings&&levels[i]||b.level||0
   if(level&&active.headings&&level<=3){
    const before=render(para)
    if(level!==b.level){
     const pr=ensure(para,'pPr')
     if(styleIds[level])set(ensure(pr,'pStyle'),'val',styleIds[level])
     set(ensure(pr,'outlineLvl'),'val',level-1)
    }
    typography(para,g['h'+level])
    if(before!==render(para))log('Headings',label+' · '+text.slice(0,95)+' · Heading '+level+(g['h'+level]?' · '+g['h'+level]+' pt':''))
   }else if(active.body&&!level&&!b.title&&bodyStarted&&text.length>=40&&/^(normal|body text|bodytext|standard)?$/i.test(b.style||'')&&!child(child(para,'pPr'),'numPr')){
    const before=render(para)
    typography(para,g.size,g.font,g.space)
    if(before!==render(para))log('Body paragraphs',label+' · '+describe(g,['font','size','space']))
   }
  }
  if(active.body&&!bodyStarted)warnings.add('No chapter start identified. Body formatting was skipped to protect preliminary pages.')
  if(excluded.size)warnings.add(excluded.size+' paragraphs with fields, revisions, bookmarks or other embedded content were left intact.')
  if(active.sort){
   if(groups!==1||bib.length<2||unsafe)warnings.add('Sort the bibliography manually. A single list of standalone entries could not be verified.')
   else{
    const sorted=bib.slice().sort((a,b)=>order.compare(textOf(a),textOf(b)))
    const slots=bib.map(x=>page.kids.indexOf(x))
    sorted.forEach((v,i)=>{
     page.kids[slots[i]]=v
     if(v!==bib[i])log('Entries moved','Bibliography '+(bib.indexOf(v)+1)+' → '+(i+1)+' · '+textOf(v).slice(0,85))
    })
   }
  }
  for(let i=1;i<output.length;i++){
   const kind=names[i].includes('endnotes')?'endnote':'footnote'
   for(const note of all(output[i],kind)){
    const id=get(note,'id'),label=(kind==='footnote'?'Footnote ':'Endnote ')+id
    if(!/^\d+$/.test(id)||get(note,'type')&&get(note,'type')!=='normal')continue
    const pars=children(note).filter(x=>x.tag==='w:p')
    const before=render(note)
    if(risky.test(before)){warnings.add('Some notes contain fields or tracked edits. Check their formatting in Word.');continue}
    if(active.notes)for(const para of pars)typography(para,g.noteSize,'',g.noteSpace)
    if(before!==render(note))log('Notes',label+' · '+describe(g,['noteSize','noteSpace']))
    if(pars.length===1)citationEdit(pars[0],p.notes.find(r=>r.original===kind[0]+id),label)
   }
  }
  if(!allowEdits)warnings.add('The original file identity could not be confirmed. Workspace citation edits are excluded.')
  if(!Object.keys(g).length)warnings.add('No university rules saved. Add a manual for specific formatting.')
  if(g.style==='chicago')warnings.add('Check publication details, translated titles and locators. Review suggested full and short notes in University manual.')
  warnings.add('This copy uses the original manuscript. Later workspace drafts, outline edits and new records are not merged.')
  warnings.add('Open the copy in Word, update fields and check page breaks, contents, cross-references and tables.')
  const revised=output.map(render)
  if(!active.periods&&!active.accepted){
   // Paragraph moves may affect order, but never content or linked references.
   const protectedText=(s:string)=>[...s.matchAll(/<w:(?:t|instrText)(?=[\s>])[^>]*>[^<]*<\/w:(?:t|instrText)>|<w:(?:footnoteReference|endnoteReference|bookmarkStart|bookmarkEnd|fldChar)\b[^>]*>/g)].map(m=>m[0]).sort().join('\n')
   for(let i=0;i<raw.length;i++)if(revised[i]!==raw[i]&&protectedText(raw[i])!==protectedText(revised[i]))throw Error('Content comparison failed. Keep the original and check the document manually.')
  }
  const changed=names.filter((_,i)=>raw[i]!==revised[i])
  function download(){
   if(!changed.length)return bytes
   const files={...parts}
   revised.forEach((xml,i)=>{
    if(xml===raw[i])return
    guarded(raw[i],xml)
    files[names[i]]=strToU8(xml)
   })
   const result=zipSync(files,{level:4}),verify=unzipSync(result)
   if(Object.keys(verify).length!==seen.size||Object.keys(files).some(k=>!verify[k]||files[k].length!==verify[k].length||files[k].some((v,i)=>v!==verify[k][i])))throw Error('Package verification failed. Your original is unchanged.')
   return result
  }
  return {logs,warnings:[...warnings],changes,changed,download}
 }
 return {headings,inventory,plan,guide,file,title:d.title,allowEdits}
}
