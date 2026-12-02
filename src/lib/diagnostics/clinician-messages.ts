import type {EmailDesign} from '@/lib/email-template';
export type ClinicianMessageKind='doctor_receipt'|'doctor_decision'|'doctor_assignment';
export type ClinicianMessageContext={status?:string;nigeriaAssessmentApproved?:boolean;international?:boolean;caseId?:string};
export function clinicianMessage(kind:ClinicianMessageKind,origin:string,context:ClinicianMessageContext):{subject:string;text:string;design:EmailDesign}{
 const workspace=origin+'/account/clinician';
 const volunteer=context.international?'Your services with SMA Hope are voluntary. No consultation payment is available.':'For eligible consultations, you can receive the agreed fee or donate your services.';
 let subject:string,heading:string,copy:string,url=workspace,label='Open my clinician account';
 if(kind==='doctor_receipt'){
  subject='We received your SMA Hope clinician application';heading='Thank you for joining the effort.';
  copy='Your clinician application has been received and is awaiting professional verification.\n\nIf you have not provided an official regulator verification link, please sign in and upload your current practising licence or registration evidence privately. We will check your credentials and agree an appropriate role before granting case access.\n\n'+volunteer;
 }else if(kind==='doctor_assignment'){
  subject='A consultation is ready for your review — SMA Hope';heading='A new consultation to review.';
  copy='A consultation has been assigned to you in your private SMA Hope account. Sign in to review the responsibilities, available information and any applicable fee, then accept if you can take it on.\n\n'+volunteer+'\n\nNo patient details are included in this email. Please use the secure account to review the referral.';
  url=origin+'/account/diagnostics/'+context.caseId;label='Review assigned consultation';
 }else if(context.status==='approved'){
  subject='Your SMA Hope clinician application is approved';heading='Welcome to the clinician network.';
  copy='Your professional verification has been approved.\n\n'+(context.nigeriaAssessmentApproved?'You are eligible to be considered for appropriate patient assessments in Nigeria. Referrals depend on patient needs, your availability and the agreed scope. You will receive a separate email when a consultation is assigned.':'Your network membership is approved. Patient assessments in Nigeria require a separate scope approval before case access can be granted. The foundation will agree your role with you.')+'\n\n'+volunteer;
 }else if(context.status==='suspended'){
  subject='Your SMA Hope clinician access has been paused';heading='An update on your clinician access.';
  copy='Your clinician access has been paused. You cannot access or take on patient consultations through the platform while this is in place.\n\nPlease contact help@smahope.org if you would like to discuss the next steps. You can still sign in to view your application status.';
 }else{
  subject='An update on your SMA Hope clinician application';heading='Thank you for your interest.';
  copy='We have reviewed your application and are unable to approve it at this stage.\n\nThank you for offering to support families affected by SMA. If you would like clarification or need to provide updated professional information, please contact help@smahope.org.';
 }
 return {subject,text:copy+'\n\n'+url,design:{heading,action:{label,url}}};
}
