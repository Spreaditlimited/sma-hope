'use client';
import {useEffect,useId,useRef,useState} from 'react';
import styles from './diagnostics.module.css';

type BankOption={code:string;name:string};
export function BankSelector({banks,value,onChange,disabled=false}:{banks:BankOption[];value:string;onChange:(code:string)=>void;disabled?:boolean}){
 const id=useId(),input=useRef<HTMLInputElement>(null),list=useRef<HTMLDivElement>(null);
 const [open,setOpen]=useState(false),[query,setQuery]=useState(''),[active,setActive]=useState(0);
 const selected=banks.find(bank=>bank.code===value);
 const filtered=banks.filter(bank=>bank.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
 function choose(bank:BankOption){onChange(bank.code);setQuery('');setOpen(false);input.current?.setCustomValidity('');}
 useEffect(()=>{list.current?.querySelector('[data-highlighted="true"]')?.scrollIntoView({block:'nearest'});},[active,query]);
 return <div className={styles.preferenceField} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget)){setOpen(false);setQuery('');input.current?.setCustomValidity(selected?'':'Choose a bank from the list.');}}}>
  <label htmlFor={id}>Nigerian bank</label>
  <div className={styles.bankCombobox}>
   <input ref={input} id={id} role="combobox" type="text" autoComplete="off" spellCheck={false} required disabled={disabled} aria-expanded={open} aria-controls={id+'-list'} aria-autocomplete="list" aria-activedescendant={open&&filtered[active]?id+'-option-'+active:undefined} aria-describedby={id+'-help'} placeholder="Search for your bank" value={open?query:selected?.name||''}
    onFocus={()=>{setOpen(true);setQuery('');setActive(0);input.current?.setCustomValidity(selected?'':'Choose a bank from the list.');}}
    onClick={()=>setOpen(true)}
    onChange={e=>{setQuery(e.target.value);setActive(0);setOpen(true);e.target.setCustomValidity('Choose a bank from the list.');}}
    onKeyDown={e=>{if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();setOpen(true);setActive(index=>Math.max(0,Math.min(filtered.length-1,index+(e.key==='ArrowDown'?1:-1))));}else if(e.key==='Enter'&&open){e.preventDefault();if(filtered[active])choose(filtered[active]);}else if(e.key==='Escape'){e.preventDefault();setOpen(false);setQuery('');input.current?.setCustomValidity(selected?'':'Choose a bank from the list.');}}}/>
   <svg className={styles.bankSearchIcon} width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/></svg>
   {open&&<div ref={list} id={id+'-list'} role="listbox" aria-label="Nigerian banks" className={`book-marketplace-menu ${styles.bankSearchMenu}`}>
    {filtered.length?filtered.map((bank,index)=><div id={id+'-option-'+index} key={bank.code} role="option" aria-selected={value===bank.code} data-highlighted={index===active?true:undefined} data-state={value===bank.code?'checked':'unchecked'} className="book-marketplace-option" onMouseDown={e=>e.preventDefault()} onMouseMove={()=>setActive(index)} onClick={()=>choose(bank)}>{bank.name}{value===bank.code&&<span className="book-marketplace-check" aria-hidden="true">✓</span>}</div>):<p className={styles.bankSearchEmpty} role="status">No banks found. Try another name.</p>}
   </div>}
  </div>
  <small id={id+'-help'}>Type a bank name, then select it from the list.</small>
 </div>;
}
