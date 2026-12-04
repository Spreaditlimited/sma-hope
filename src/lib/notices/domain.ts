export type Audience = 'all' | 'clinicians' | 'selected';
export type NoticeInput = {requestKey:string;title:string;body:string;audience:Audience;userIds:string[]};
export class NoticeError extends Error {constructor(message:string,public status=400){super(message);}}
export function noticeId(value:unknown){if(typeof value!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value))throw new NoticeError('Invalid notice or account reference.');return value;}
export function accountReference(value:unknown){if(typeof value!=='string'||!/^[A-Za-z0-9_-]{16,36}$/.test(value))throw new NoticeError('Invalid account reference.');return value;}
export function noticeInput(value:unknown):NoticeInput {
 if(!value||typeof value!=='object')throw new NoticeError('Provide the notice details.');
 const v=value as Record<string,unknown>;
 const title=typeof v.title==='string'?v.title.trim():'';
 const body=typeof v.body==='string'?v.body.replace(/\r\n?/g,'\n').trim():'';
 if(title.length<3||title.length>160||/[\x00-\x1f]/.test(title))throw new NoticeError('Use a subject of 3–160 characters.');
 if(body.length<10||body.length>12000||/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(body))throw new NoticeError('Use a message of 10–12,000 characters.');
 if(!['all','clinicians','selected'].includes(String(v.audience)))throw new NoticeError('Choose who should receive this notice.');
 if(!Array.isArray(v.userIds)||v.userIds.length>100)throw new NoticeError('Select up to 100 individual accounts.');
 const userIds=[...new Set(v.userIds.map(accountReference))].sort();
 if(v.audience==='selected'&&!userIds.length)throw new NoticeError('Select at least one account.');
 if(v.audience!=='selected'&&userIds.length)throw new NoticeError('Individual accounts are only used with the selected-accounts audience.');
 return {requestKey:noticeId(v.requestKey),title,body,audience:v.audience as Audience,userIds};
}
export function pageNumber(value:unknown){const n=Number(value||1);if(!Number.isSafeInteger(n)||n<1||n>100000)throw new NoticeError('Invalid page number.');return n;}
export function noticeEmail(origin:string,id:string){
 const url=origin+'/account/inbox/'+noticeId(id);
 return {subject:'You have a new private notice from SMA Hope',text:'SMA Hope Foundation has sent you a private notice.\n\nSign in to your SMA Hope account to read it:\n'+url+'\n\nPlease do not reply with medical records or personal information.',design:{eyebrow:'SMA Hope · Your inbox',heading:'A new notice is waiting for you.',action:{label:'Sign in and read notice',url}}};
}
