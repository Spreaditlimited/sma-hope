'use client';
import type {ReactNode} from 'react';
import styles from './notices.module.css';
export const noticeDate=(value:string)=>new Intl.DateTimeFormat('en-GB',{dateStyle:'medium',timeStyle:'short'}).format(new Date(value));
export const audienceLabel=(value:string)=>({all:'All users',clinicians:'Clinicians',selected:'Selected accounts'}[value]||value);
export async function noticeFetch<T>(path:string,body?:unknown):Promise<T>{const r=await fetch(path,{cache:'no-store',...(body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})});const v=await r.json();if(!r.ok)throw Error(v.error||'Unable to load notices.');return v;}
export function NoticeCopy({body}:{body:string}){return <div className={styles.copy}>{body.split(/\n\s*\n/).map((p,i)=><p key={i}>{p}</p>)}</div>;}
export function Empty({children}:{children:ReactNode}){return <div className={styles.empty}>{children}</div>;}
export function Pager({page,total,size,change}:{page:number;total:number;size:number;change:(p:number)=>void}){return <nav className={styles.pager} aria-label="Notice pages"><button type="button" className="btn btn-secondary" disabled={page===1} onClick={()=>change(page-1)}>Previous</button><span>Page {page} of {Math.max(1,Math.ceil(total/size))}</span><button type="button" className="btn btn-secondary" disabled={page*size>=total} onClick={()=>change(page+1)}>Next</button></nav>;}
