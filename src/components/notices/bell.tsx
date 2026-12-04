'use client';
import Link from 'next/link';
import {useEffect,useState} from 'react';
import {usePathname} from 'next/navigation';
import {Icon} from '@/components/icon';
import styles from './notices.module.css';
export function NoticeBell(){const [unread,setUnread]=useState<number|null>(null),path=usePathname();
 useEffect(()=>{let active=true;const controller=new AbortController();async function refresh(){if(document.visibilityState==='hidden')return;try{const r=await fetch('/api/account/notices?count=1',{cache:'no-store',signal:controller.signal});if(r.ok){const v=await r.json();if(active)setUnread(Number(v.unread));}else if(active)setUnread(null);}catch{}}
 void refresh();const timer=setInterval(refresh,60000);window.addEventListener('focus',refresh);window.addEventListener('sma-inbox-changed',refresh);document.addEventListener('visibilitychange',refresh);return()=>{active=false;controller.abort();clearInterval(timer);window.removeEventListener('focus',refresh);window.removeEventListener('sma-inbox-changed',refresh);document.removeEventListener('visibilitychange',refresh);};},[path]);
 return <Link href="/account/inbox" className={styles.bell} aria-label={unread===null?'Open inbox':`Open inbox, ${unread} unread notice${unread===1?'':'s'}`} title="Your inbox"><Icon name="bell" size={21}/>{unread!==null&&unread>0&&<span className={styles.counter} aria-hidden="true">{unread>99?'99+':unread}</span>}</Link>;
}
