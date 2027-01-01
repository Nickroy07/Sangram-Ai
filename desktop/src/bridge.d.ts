type Mode = 'arena'
type Turn = {round:number,author:string,text:string,files:string[]}
type Chat = {id:string,title:string,mode:Mode,turns:Turn[],updated:number}
type Preferences = {theme:'dark'|'light',history:boolean,collapsed:boolean,chats:Chat[],welcomed:boolean}
type Plan = {status:string,used:number|null,limit:number|null,price:number|null,interval:string,currency:string,renews:string|null,name:string}
type Account = {state:string,code?:string,email?:string,plan?:Plan,profile?:string,workspace?:Preferences|null,secure?:boolean,freeArena?:boolean}
type Model = {id:string,name:string}
type Capacity = {accountLimit:number,accountRemaining:number,siteLimit:number,siteRemaining:number,retryIn:number,reason:string|null}
type ArenaResponse = {state:string,id?:string,models?:Model[],messages?:Turn[],status?:string}&Partial<Capacity>
type Attachment = {name:string,text:string}
type Folder = {name:string,entries:{name:string,id:string,directory:boolean}[],truncated:boolean}
interface Window {
  sangram:{
    init():Promise<{state:Preferences|null,secure:boolean,version:string,updates:boolean,smoke:boolean}>
    snapshot(stage:'arena'):Promise<void>
    persist(data:Preferences,profile:string|null):Promise<boolean>
    arena(action:'catalog'|'start'|'capacity'|'read'|'cancel',input?:unknown):Promise<ArenaResponse>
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
