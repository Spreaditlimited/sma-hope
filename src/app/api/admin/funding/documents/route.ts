import {requireAdminUser} from '@/lib/admin/server';
import {attachDocument,readDocument} from '@/lib/funding/server';
import {FundingError} from '@/lib/funding/domain';
import {boundedBody,failure} from '@/lib/funding/http';
export const dynamic='force-dynamic';
export async function GET(request:Request){try{await requireAdminUser(request,['admin']);const id=new URL(request.url).searchParams.get('id')||'',file=await readDocument(id);return new Response(new Uint8Array(file.file_data),{headers:{'Content-Type':file.mime,'Content-Disposition':`attachment; filename*=UTF-8''${encodeURIComponent(file.name)}`,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox"}});}catch(e){return failure(e);}}
export async function POST(request:Request){try{const admin=await requireAdminUser(request,['admin']);const bytes=await boundedBody(request,4*1024*1024+12000),form=await new Response(bytes,{headers:{'Content-Type':request.headers.get('Content-Type')||''}}).formData();const file=form.get('file');if(!(file instanceof File))throw new FundingError('Choose a document.');return Response.json(await attachDocument(String(form.get('recordId')||''),file.name,file.type,Buffer.from(await file.arrayBuffer()),admin.userId),{headers:{'Cache-Control':'private, no-store'}});}catch(e){return failure(e);}}
