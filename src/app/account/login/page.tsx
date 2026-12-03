import {accountDestination} from "@/lib/auth/destinations";
import { googleSignInEnabled } from "@/lib/auth/google-registration";
import { LoginPage } from "@/components/login-page";
export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}) {
 const params=await searchParams;
 const next=accountDestination(params.next);
 return <LoginPage returnTo={next} setup={params.setup === "1"} googleEnabled={googleSignInEnabled()} googleError={params.google === "error"} />;
}
