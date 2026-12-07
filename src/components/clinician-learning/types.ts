export type ClinicalLesson={slug:string;module:number;number:number;title:string;summary:string;duration:number;position:number;completed:boolean;review:{decision:string;notes:string}|null};
export type ClinicalModule={number:number;slug:string;title:string;summary:string;passed:boolean;latest:{score:number;total:number;passed:boolean}|null;questions:{id:string;question:string;options:string[]}[]};
export type ClinicalState={title:string;revision:string;preview:boolean;reviewer:boolean;enrolled:boolean;modules:ClinicalModule[];lessons:ClinicalLesson[]};
