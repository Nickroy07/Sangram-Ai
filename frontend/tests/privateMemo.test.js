import test from 'node:test'
import assert from 'node:assert/strict'
import {memoDocument} from '../src/pages/app/memoDocument.js'

test('hidden fields are absent from output bytes',()=>{
  const values={question:'SECRET_NAME',answer:'हिंदी <img src=x onerror=alert(1)>',dissent:'HIDDEN',token:'TOKEN'}
  const file=memoDocument(values,{answer:true,token:true})
  assert(!/SECRET_NAME|HIDDEN|TOKEN|<img|<script/.test(file))
  assert(file.includes('हिंदी &lt;img') && file.includes('default-src'))
  assert.equal(memoDocument(values,{}),'')
})
