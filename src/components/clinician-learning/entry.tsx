'use client';
import Link from 'next/link';
import {useEffect,useState}from'react';
import type {ClinicalState}from'./types';
import styles from './course.module.css';
export function ClinicalCourseEntry(){const[state,setState]=useState<ClinicalState|null>(null);useEffect(()=>{const c=new AbortController();fetch('/api/clinician-learning',{signal:c.signal,cache:'no-store'}).then(async r=>{if(r.ok)setState(await r.json());}).catch(()=>{});return()=>c.abort();},[]);if(!state)return null;return <section className={styles.entry}><div><p className="eyebrow">{state.preview?'Private course review':'Clinician learning'}</p><h2>Recognising SMA, from first concern to coordinated care.</h2><p>Six modules and 25 focused videos, with module questions, transcripts and practical references.</p></div><Link href="/account/clinician/learning" className="btn btn-primary">{state.preview?'Open course review':state.enrolled?'Continue learning':'Explore the course'}</Link></section>;}
