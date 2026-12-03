import {accountDestination} from "@/lib/auth/destinations";
import { googleSignInEnabled } from "@/lib/auth/google-registration";
import { GoogleRegistrationComplete } from "@/components/learning/google-registration-complete";
import { LearnerRegistration } from "@/components/learning/register";
export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){const params=await searchParams;const next=typeof params.next==='string'&&(params.next.startsWith('/account/diagnostics')||params.next==='/account/clinician')?accountDestination(params.next):null;if(params.google==="complete")return <GoogleRegistrationComplete/>;return <LearnerRegistration returnTo={next} googleEnabled={googleSignInEnabled()}/>;}
