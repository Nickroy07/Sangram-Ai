type Mode = 'chat' | 'arena'
type Turn = {round:number,author:string,text:string,files:string[]}
type Chat = {id:string,title:string,mode:Mode,turns:Turn[],updated:number}
type Preferences = {theme:'dark'|'light',history:boolean,collapsed:boolean,chats:Chat[],welcomed:boolean}
type Plan = {status:string,used:number|null,limit:number|null,price:number|null,interval:string,currency:string,renews:string|null,name:string}
type Account = {state:string,code?:string,email?:string,plan?:Plan}
type Attachment = {name:string,text:string}
type Folder = {name:string,entries:{name:string,id:string,directory:boolean}[],truncated:boolean}
interface Window {
  sangram:{
    init():Promise<{state:Preferences|null,secure:boolean,version:string,updates:boolean,smoke:boolean}>
    snapshot(stage:'home'|'arena'|'light'|'done'):Promise<void>
    persist(data:Preferences):Promise<boolean>
    choose():Promise<Folder|null>
    folder(id:string|null):Promise<Folder>
    preview(id:string):Promise<Attachment>
    detach():Promise<void>
    attachment():Promise<Attachment|null>
    export(text:string,format:'txt'|'md'):Promise<boolean>
    account(action:'status'|'pair'|'exchange'|'logout'):Promise<Account>
    copy(text:string):Promise<void>
    appearance(theme:string):Promise<void>
  }
}
