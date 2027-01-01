export const models:string[]
export const examples:{title:string,label:string,question:string}[]
export const stages:string[]
export function run(input:{mode:Mode,pair:string[],question:string,files:Attachment[]},signal:AbortSignal):AsyncGenerator<{kind:'start',round:number,author:string}|{kind:'delta',chunk:string}|{kind:'end'}>
export function exportChat(chat:Chat,format:'md'|'txt'):string
