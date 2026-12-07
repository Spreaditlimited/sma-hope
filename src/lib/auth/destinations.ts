// Shared allowlists for password and Google sign-in; never accept arbitrary redirects.
const accountPages=['/account','/account/inbox','/account/learn','/account/orders','/account/donations','/account/subscriptions','/account/email-preferences','/account/learn/feedback','/account/diagnostics','/account/clinician','/account/clinician/learning'];
const uuid='[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}';
export function accountDestination(value:unknown):string|null {
 return typeof value==='string'&&(accountPages.includes(value)||new RegExp('^/account/inbox/'+uuid+'$').test(value)||new RegExp('^/account/diagnostics/'+uuid+'(?:\\?request='+uuid+')?$').test(value))?value:null;
}
export function adminDestination(value:unknown):string|null {
 return typeof value==='string'&&(['/admin','/admin/access','/admin/donations','/admin/support-items','/admin/book-orders','/admin/donors','/admin/learning','/admin/learning/feedback','/admin/marketing','/admin/content','/admin/settings','/admin/diagnostics','/admin/notices','/admin/funding','/admin/learning/clinicians','/admin/learning/clinicians/preview'].includes(value)||new RegExp('^/admin/diagnostics/'+uuid+'(?:\\?request='+uuid+')?$').test(value))?value:null;
}
