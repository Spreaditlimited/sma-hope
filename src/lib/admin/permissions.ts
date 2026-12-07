// Shared route policy. The server rechecks these grants on every request.
export const adminSections = [
 {id:"overview",label:"Overview",path:"/admin",description:"Foundation totals and recent activity."},
 {id:"donations",label:"Donations",path:"/admin/donations",description:"Donation records and payments."},
 {id:"support_catalogue",label:"Support catalogue",path:"/admin/support-items",description:"Support items, costs and suppliers."},
 {id:"book_orders",label:"Book orders",path:"/admin/book-orders",description:"Book purchases and delivery."},
 {id:"supporters",label:"Supporters",path:"/admin/donors",description:"Supporter records and contributions."},
 {id:"diagnostics",label:"Diagnostic access",path:"/admin/diagnostics",description:"Cases, clinicians, correspondence and payouts."},
 {id:"funding",label:"Funding",path:"/admin/funding",description:"Opportunities, applications and research."},
 {id:"notices",label:"Notices",path:"/admin/notices",description:"Notices and recipient management."},
 {id:"clinician_learning",label:"Clinician learning",path:"/admin/learning/clinicians",description:"Clinician course, private preview and clinical review."},
 {id:"learning",label:"Family learning",path:"/admin/learning",description:"Family-course participation and learners."},
 {id:"learning_feedback",label:"Course feedback",path:"/admin/learning/feedback",description:"Family-course reviews and feedback."},
 {id:"learning_emails",label:"Learning emails",path:"/admin/marketing",description:"Learning reminders and email activity."},
 {id:"content",label:"Content library",path:"/admin/content",description:"Website content and resources."},
 {id:"settings",label:"Settings",path:"/admin/settings",description:"Delivery integration settings."},
] as const;
export type AdminSection = typeof adminSections[number]["id"];
export type AccessGrant = {role:string;access_mode:string;sections_json:unknown};
const opsExcluded = new Set<AdminSection>(["settings","diagnostics","funding","notices","clinician_learning"]);
export function fullAdministrator(row:AccessGrant) {return row.role==="admin" && row.access_mode==="all";}
export function parseSections(value:unknown):AdminSection[] {
 if(typeof value==="string") {try {value=JSON.parse(value);} catch {return [];}}
 if(!Array.isArray(value)) return [];
 return adminSections.filter(s=>value.includes(s.id)).map(s=>s.id);
}
export function grantedSections(row:AccessGrant):AdminSection[] {
 if(row.access_mode==="all") return adminSections.filter(s=>row.role==="admin" || (row.role==="ops"&&!opsExcluded.has(s.id))).map(s=>s.id);
 return row.access_mode==="selected"?parseSections(row.sections_json):[];
}
const apiRoutes:[string,AdminSection][] = [
 ["/api/admin/dashboard","overview"],["/api/admin/donations","donations"],
 ["/api/admin/support-items","support_catalogue"],["/api/admin/book-orders","book_orders"],
 ["/api/admin/donors","supporters"],["/api/admin/diagnostics","diagnostics"],
 ["/api/admin/funding","funding"],["/api/admin/notices","notices"],
 ["/api/admin/clinician-learning","clinician_learning"],["/api/admin/learning/feedback","learning_feedback"],
 ["/api/admin/learning","learning"],["/api/admin/marketing","learning_emails"],
 ["/api/admin/content","content"],["/api/admin/integrations","settings"],
 ["/api/diagnostics/correspondence","diagnostics"],["/api/diagnostics/credentials","diagnostics"],["/api/diagnostics/uploads","diagnostics"],
];
const within=(path:string,root:string)=>path===root||path.startsWith(root+"/");
export function sectionForPath(path:string):AdminSection|null {
 const page=[...adminSections].sort((a,b)=>b.path.length-a.path.length).find(s=>s.path==="/admin"?path===s.path:within(path,s.path));
 if(page)return page.id;
 return apiRoutes.find(([root])=>within(path,root))?.[1]??null;
}
export function canAccessAdminPath(path:string,sections:readonly AdminSection[],fullAccess:boolean) {
 if(path==="/api/admin/me")return true;
 if(within(path,"/api/admin/users")||within(path,"/admin/access"))return fullAccess;
 const section=sectionForPath(path);
 return !!section&&sections.includes(section);
}
export function adminHome(sections:readonly AdminSection[]) {
 return adminSections.find(s=>sections.includes(s.id))?.path??"/admin/login";
}
export function validateAccess(mode:unknown,sections:unknown):{mode:"all"|"selected";sections:AdminSection[]} {
 if(mode!=="all"&&mode!=="selected")throw new Error("Choose full access or selected sections.");
 if(!Array.isArray(sections)||sections.some(s=>typeof s!=="string"||!adminSections.some(a=>a.id===s)))throw new Error("Choose valid admin sections.");
 const chosen=parseSections(sections);
 if(mode==="selected"&&!chosen.length)throw new Error("Select at least one section.");
 return {mode,sections:mode==="all"?[]:chosen};
}
