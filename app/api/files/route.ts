import {env} from 'cloudflare:workers'
import {getChatGPTUser} from '../../chatgpt-auth'
export const dynamic="force-dynamic"
const fail=(status:number)=>new Response(null,{status,headers:{'Cache-Control':'private, no-store'}})
export async function GET(req:Request){
 const user=await getChatGPTUser()
 if(!user)return fail(401)
 const id=new URL(req.url).searchParams.get('id')
 if(!id||!/^[\da-f-]{36}$/i.test(id))return fail(400)
 if(!env.BUCKET)return fail(503)
 const item=await env.BUCKET.get(encodeURIComponent(user.userId)+'/'+id)
 if(!item)return fail(404)
 return new Response(item.body as any,{headers:{'Content-Type':'application/octet-stream','Content-Disposition':'attachment','X-Content-Type-Options':'nosniff','Cache-Control':'private, no-store'}})
}
export async function POST(req:Request){
 const user=await getChatGPTUser()
 if(!user)return fail(401)
 if(req.headers.get('x-workspace')!==encodeURIComponent(user.userId)||req.headers.get('sec-fetch-site')==='cross-site'||req.headers.get('content-type')!=='application/octet-stream')return fail(403)
 if(!env.BUCKET)return fail(503)
 const length=Number(req.headers.get('content-length'))
 if(!length||length>25000000||!req.body)return fail(413)
 const prefix=encodeURIComponent(user.userId)+'/'
 const current=await env.BUCKET.list({prefix,limit:120})
 if(current.truncated||current.objects.length>=120||current.objects.reduce((n,f)=>n+f.size,length)>300000000)return fail(422)
 const id=crypto.randomUUID()
 await env.BUCKET.put(prefix+id,req.body)
 return Response.json({id},{headers:{'Cache-Control':'private, no-store'}})
}
