"use client";
import { createContext,useContext } from "react";
import type { AdminSection } from "./permissions";
export type AdminSession = {loading:boolean;userId:string;email:string;role:"admin"|"ops"|"";sections:AdminSection[];fullAccess:boolean;home:string};
export const emptyAdminSession:AdminSession={loading:true,userId:"",email:"",role:"",sections:[],fullAccess:false,home:"/admin/login"};
export const AdminSessionContext=createContext<AdminSession>(emptyAdminSession);
export function useAdminSession() {return useContext(AdminSessionContext);}
