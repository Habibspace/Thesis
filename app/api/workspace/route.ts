import {env} from 'cloudflare:workers'
import {getChatGPTUser} from '../../chatgpt-auth'
import {getDb} from '@/db'
import {notebooks} from '@/db/schema'
import {eq,and} from 'drizzle-orm'
export const dynamic="force-dynamic"
const reply=(value:unknown,status=200)=>Response.json(value,{status,headers:{"Cache-Control":"private, no-store"}})
export async function GET(){
 const user=await getChatGPTUser()
 if(!user)return reply({},401)
 const record=await getDb().select().from(notebooks).where(eq(notebooks.owner,user.userId)).get()
 return reply({owner:user.userId,data:record?JSON.parse(record.content):null,revision:record?.revision||0})
}
export async function PUT(req:Request){
 const user=await getChatGPTUser()
 if(!user)return reply({},401)
 if(req.headers.get("content-type")!=="application/json" || req.headers.get("sec-fetch-site")==="cross-site")return reply({},403)
 const {data,revision,owner:expected}=await req.json() as any
 if(expected!==user.userId)return reply({},409)
 if(!Array.isArray(data?.projects)||!data.projects.length||!Number.isSafeInteger(revision))return reply({},400)
 const content=JSON.stringify(data)
 if(new TextEncoder().encode(content).length>1850000)return reply({},413)
 const owner=user.userId, db=getDb()
 const old=env.BUCKET&&revision?await db.select({content:notebooks.content}).from(notebooks).where(and(eq(notebooks.owner,owner),eq(notebooks.revision,revision))).get():null
 const result=revision===0?await db.insert(notebooks).values({owner,revision:1,content}).onConflictDoNothing().returning({v:notebooks.revision}):
 await db.update(notebooks).set({content,revision:revision+1}).where(and(eq(notebooks.owner,owner),eq(notebooks.revision,revision))).returning({v:notebooks.revision})
 if(result.length&&old&&env.BUCKET){
  const keys=(d:any):string[]=>d.projects.flatMap((p:any)=>(Array.isArray(p?.files)?p.files:[]).map((f:any)=>f?.id).filter((v:any)=>typeof v==='string'&&/^[a-f0-9-]{36}$/i.test(v)))
  const current=new Set(keys(data)),removed=keys(JSON.parse(old.content)).filter(id=>!current.has(id))
  if(removed.length)await env.BUCKET.delete(removed.map(id=>encodeURIComponent(owner)+'/'+id)).catch(()=>{})
 }
 return result.length?reply({revision:result[0].v}):reply({},409)
}
