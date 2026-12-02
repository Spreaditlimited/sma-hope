import {randomUUID} from 'node:crypto';
import {requireAccount} from '@/lib/auth/server';
import {requireAdminUser} from '@/lib/admin/server';
import {body,failure,json,privateHeaders} from '@/lib/diagnostics/http';
import {DiagnosticError,id,matchesMagic} from '@/lib/diagnostics/domain';
import {audit,clinician,rows,transaction} from '@/lib/diagnostics/server';
import {beginUpload,driveFetch} from '@/lib/diagnostics/storage';
import {rateLimit} from '@/lib/learning/server';
export const dynamic='force-dynamic';
export async function GET(request:Request){try{
 const url=new URL(request.url),admin=url.searchParams.get('admin')==='1';
 const user=admin?{id:(await requireAdminUser(request,['admin'])).userId}:await requireAccount(request);
 const cid=admin?id(url.searchParams.get('clinician')):(await clinician(user.id))?.id;
 if(!cid)throw new DiagnosticError('Application not found.',404);
 const files=await rows('SELECT id,name,mime,size_bytes,created_at FROM diagnostic_clinician_credentials WHERE clinician_id=? ORDER BY created_at DESC',[cid]);
 const fileId=url.searchParams.get('file');if(!fileId)return json({files});
 const [file]=await rows('SELECT * FROM diagnostic_clinician_credentials WHERE id=? AND clinician_id=?',[id(fileId),cid]);
 if(!file)throw new DiagnosticError('Evidence not found.',404);
 const response=await driveFetch('https://www.googleapis.com/drive/v3/files/'+encodeURIComponent(file.provider_id)+'?alt=media&supportsAllDrives=true',{headers:{Range:'bytes=0-'+(Number(file.size_bytes)-1)}});
 if(!response.ok)throw new DiagnosticError('Evidence could not be downloaded.',503);
 await transaction(db=>audit(db,{userId:user.id,role:admin?'admin':'account'},'clinician.evidence_downloaded',cid,{fileId:file.id}));
 return new Response(response.body,{headers:{...privateHeaders,'Content-Type':'application/octet-stream','Content-Disposition':"attachment; filename*=UTF-8''"+encodeURIComponent(file.name),'Content-Security-Policy':"sandbox; default-src 'none'"}});
}catch(e){return failure(e);}}
export async function POST(request:Request){try{
 const user=await requireAccount(request);await rateLimit(user.id+':clinician-evidence',6,3600);
 const profile=await clinician(user.id);if(!profile)throw new DiagnosticError('Submit your application first.',409);
 const [count]=await rows('SELECT COUNT(*) total FROM diagnostic_clinician_credentials WHERE clinician_id=?',[profile.id]);
 if(Number(count.total)>=5)throw new DiagnosticError('Five documents are already on file. Contact the foundation to replace evidence.',409);
 const bytes=await body(request,3*1024*1024+65536);
 const form=await new Request('http://localhost/upload',{method:'POST',headers:{'Content-Type':request.headers.get('content-type')||''},body:bytes}).formData();
 const file=form.get('file');if(!(file instanceof File)||!file.size||file.size>3*1024*1024||!['application/pdf','image/jpeg','image/png'].includes(file.type))throw new DiagnosticError('Choose a PDF, JPEG or PNG no larger than 3 MB.');
 const data=Buffer.from(await file.arrayBuffer());if(!matchesMagic(data,file.type))throw new DiagnosticError('The file content does not match its format.');
 const fileId=randomUUID(),name=file.name.replace(/[\\/\x00-\x1f]/g,'_').slice(0,180)||'practice-evidence';
 const location=await beginUpload('clinician-'+fileId,file.type,file.size);
 const response=await driveFetch(location,{method:'PUT',headers:{'Content-Type':file.type,'Content-Range':`bytes 0-${file.size-1}/${file.size}`},body:data});
 const result=await response.json();if(!response.ok||typeof result.id!=='string')throw new DiagnosticError('Private upload could not be completed.',503);
 try{await transaction(async db=>{
 await db.query('INSERT INTO diagnostic_clinician_credentials(id,clinician_id,name,mime,size_bytes,provider_id) VALUES(?,?,?,?,?,?)',[fileId,profile.id,name,file.type,file.size,result.id]);
 await audit(db,{userId:user.id,role:'account'},'clinician.evidence_uploaded',profile.id,{fileId});
 });}catch(e){await driveFetch('https://www.googleapis.com/drive/v3/files/'+encodeURIComponent(result.id)+'?supportsAllDrives=true',{method:'DELETE'});throw e;}
 return json({ok:true,id:fileId});
}catch(e){return failure(e);}}
