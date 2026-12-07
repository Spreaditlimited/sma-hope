import 'server-only';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { authOrigin } from '@/lib/auth/server';
import { requireAdminUser } from '@/lib/admin/server';
export async function diagnosticPageAdmin(path: string) {
    try {
        return await requireAdminUser(new Request(authOrigin() + path, { headers: await headers() }), ['admin']);
    }
    catch (error) {
        if(error instanceof Error && error.message === "Forbidden") {
            const admin=await requireAdminUser(new Request(authOrigin()+"/api/admin/me",{headers:await headers()}));
            redirect(admin.home);
        }
        redirect('/admin/login?next=' + encodeURIComponent(path));
    }
}
