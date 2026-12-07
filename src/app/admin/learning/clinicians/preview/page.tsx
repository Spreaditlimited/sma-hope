'use client';
import {AdminShell}from'@/components/admin/admin-shell';import{useAdminSession}from'@/lib/admin/use-admin-session';import{ClinicalCourse}from'@/components/clinician-learning/course';
export default function Page(){const{loading,email,role}=useAdminSession();return <AdminShell title="Clinician course preview" subtitle="Review the complete course before making it available." email={email} role={role}>{!loading&&role==='admin'&&<ClinicalCourse admin/>}</AdminShell>;}
