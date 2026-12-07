import { NextResponse } from "next/server";
import { requireFullAdmin } from "@/lib/admin/server";
import { AccessError,adminDirectory,createAdministrator,updateAdministrator,deliverSetup } from "@/lib/admin/access-service";
function failure(error:unknown) {
 const message=error instanceof Error?error.message:"Unable to manage administrators.";
 const status=error instanceof AccessError?error.status:message==="Unauthorized"?401:message==="Forbidden"?403: /^(Choose|Select)/.test(message)?400:500;
 return NextResponse.json({ok:false,error:status===500?"Unable to manage administrators. Please try again.":message},{status});
}
export async function GET(request:Request) {
 try {await requireFullAdmin(request);return NextResponse.json({ok:true,...await adminDirectory()},{headers:{'Cache-Control':'no-store'}});}catch(error){return failure(error);}
}
export async function POST(request:Request) {
 try {
  const actor=await requireFullAdmin(request);
  const input=await request.json().catch(()=>null);
  if(!input||typeof input!=="object"||Array.isArray(input))throw new AccessError('Invalid account request.');
  if(input.action==='create')return NextResponse.json({ok:true,...await createAdministrator(actor.userId,input)},{status:201});
  if(input.action==='update')return NextResponse.json({ok:true,...await updateAdministrator(actor.userId,input)});
  if(input.action==='send_setup')return NextResponse.json({ok:true,sent:await deliverSetup(actor.userId,String(input.id||''))});
  throw new AccessError('Choose a valid account action.');
 }catch(error){return failure(error);}
}
