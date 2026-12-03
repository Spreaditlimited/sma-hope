import { DiagnosticError, id, object, text, choice } from './domain';
export type Question = {id:string; prompt:string; kind:'text'|'files'|'both'};
export type Answer = {questionId:string; text:string; unavailable:boolean; files:string[]};
export function requestInput(raw:unknown) {
 const v=object(raw);
 if(!Array.isArray(v.questions)||!v.questions.length||v.questions.length>10)throw new DiagnosticError('Add between one and ten requested items.');
 const questions=v.questions.map(raw=>{const q=object(raw);return {id:id(q.id),prompt:text(q.prompt,'requested item',600,5),kind:choice(q.kind,['text','files','both'],'response format') as Question['kind']};});
 if(new Set(questions.map(q=>q.id)).size!==questions.length)throw new DiagnosticError('Requested item references must be unique.');
 return {message:text(v.message,'message to the family',3000,20),questions};
}
export function responseInput(raw:unknown,questions:Question[],submit:boolean):Answer[] {
 const v=object(raw);
 if(!Array.isArray(v.answers)||v.answers.length!==questions.length)throw new DiagnosticError('Check the requested items.');
 const answers=v.answers.map(raw=>{const a=object(raw),q=questions.find(q=>q.id===a.questionId);if(!q)throw new DiagnosticError('Unknown requested item.');
  if(typeof a.unavailable!=='boolean'||!Array.isArray(a.files)||a.files.length>10)throw new DiagnosticError('Check the response.');
  const files=a.files.map(id),answer=text(a.text,'your answer',4000,0);
  if(new Set(files).size!==files.length)throw new DiagnosticError('A file was selected more than once.');
  if(q.kind==='text'&&files.length)throw new DiagnosticError('This item accepts a written answer.');
  if(submit&&!a.unavailable&&!answer&&!files.length)throw new DiagnosticError('Answer each item or select “I cannot provide this yet”.');
  return {questionId:q.id,text:answer,unavailable:a.unavailable,files};});
 if(new Set(answers.map(a=>a.questionId)).size!==questions.length)throw new DiagnosticError('Answer each requested item once.');
 return answers;
}
// Patient-facing messages never include the assigned clinician's identifying name.
export function familyText(value:string|null|undefined,name:string|null|undefined) {
 let result=value||'';
 if(name?.trim()) {
  const parts=name.trim().split(/\s+/).filter(p=>!/^dr\.?$|^doctor$|^prof\.?$/i.test(p));
  const escape=(s:string)=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  const full=parts.map(escape).join('\\s+');
  const titled=parts.map(p=>'(?:Dr\\.?|Doctor|Prof\\.?)\\s+'+escape(p));
  if(full)result=result.replace(new RegExp('(?<![\\p{L}\\p{N}])(?:'+[escape(name),full,...titled].join('|')+')(?![\\p{L}\\p{N}])','giu'),'SMA Hope clinical team');
 }
 return result;
}
