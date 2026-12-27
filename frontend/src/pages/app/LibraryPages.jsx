import React from 'react'

export function LibraryPages({page, pages, total, onPage}) {
  return <nav aria-label="Library pages" className="mt-6" style={{display:'flex',alignItems:'center',gap:12,flexWrap:'wrap'}}>
    <span role="status">{total} {total===1?'result':'results'} · Page {page} of {pages}</span>
    {pages > 1 && <>
      <button type="button" className="tag-pill-btn" disabled={page<=1} onClick={()=>onPage(page-1)}>Previous</button>
      <button type="button" className="tag-pill-btn" disabled={page>=pages} onClick={()=>onPage(page+1)}>Next</button>
    </>}
  </nav>
}
