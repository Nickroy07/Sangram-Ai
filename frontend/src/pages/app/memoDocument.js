// Build the preview and download from the same explicit, text-only selection.
const fields = [['question','Question'],['answer','Recommendation'],['dissent','Unresolved concern']]
const escape = value => value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')

export function memoDocument(values,selected) {
  const sections=fields.filter(([key])=>selected[key]===true && typeof values[key]==='string' && values[key].trim())
  if(!sections.length) return ''
  const content=sections.map(([key,label])=>'<section><h2>'+label+'</h2><p dir="auto">'+escape(values[key])+'</p></section>').join('')
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'">'+
    '<title>Decision memo</title><style>body{font:17px/1.65 system-ui,sans-serif;color:#13243c;background:white;max-width:44rem;margin:auto;padding:clamp(12px,4vw,40px);overflow-wrap:anywhere}h1{font-size:1.65rem}h2{font-size:1.12rem;color:#155960;break-after:avoid}p{white-space:pre-wrap;orphans:3;widows:3}section{border-top:1px solid #abc;margin-top:1.5rem}@page{margin:18mm}@media print{body{font-size:11pt;padding:0}}</style></head>'+
    '<body><main><h1>Decision memo</h1>'+content+'</main></body></html>'
}
