import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
const compiled = await build({ entryPoints: ['src/utils/fieldTaskMapData.ts'], bundle: true, platform: 'node', format: 'esm', write: false })
const { fieldMapPhotos, validMapPoint, proposedMapOffsets } = await import('data:text/javascript;base64,' + Buffer.from(compiled.outputFiles[0].text).toString('base64'))
const task = { id:'task', projectId:'p', routeVersionId:'v', segmentSetId:'set', latestSubmissionId:'sub' }
const submission = { id:'sub', taskId:'task', evidence:[{ fileId:'photo', captureOriginId:'capture', purpose:'BEFORE', coordinates:{longitude:106.7,latitude:10.8},capturedAt:'2026-12-10T10:00:00Z' }] }
test('map preserves exact photo GPS off route, metadata and purpose in each supported task mode', () => {
  for (const mode of ['MEASURE_ONLY','NORMAL','CONDITIONAL_FT']) {
    const currentRepair={itemId:'item',attemptId:'attempt',effectiveSubmissionId:'sub',isEffectiveSubmission:true}
    const repair=mode==='MEASURE_ONLY'?undefined:{packageId:'pkg',itemId:'item',attemptId:'attempt',submissionId:'sub'}
    const photos=fieldMapPhotos({...task,mode},{...submission,currentRepair},repair)
    assert.equal(photos.length,1)
    assert.deepEqual(photos[0].coordinates,submission.evidence[0].coordinates)
    assert.equal(photos[0].capturedAt,submission.evidence[0].capturedAt)
    assert.equal(photos[0].purpose,'BEFORE')
  }
})
test('map rejects foreign tasks and old submissions', () => {
  assert.deepEqual(fieldMapPhotos(task,{...submission,taskId:'other'}),[])
  assert.deepEqual(fieldMapPhotos(task,{...submission,id:'old'}),[])
})
test('repair map requires exact item, effective submission and construction attempt', () => {
  const repair={packageId:'pkg',itemId:'item',attemptId:'attempt',submissionId:'sub'}
  const scoped={...submission,currentRepair:{itemId:'item',attemptId:'attempt',effectiveSubmissionId:'sub',isEffectiveSubmission:true}}
  assert.equal(fieldMapPhotos(task,scoped,repair).length,1)
  for (const patch of [{itemId:'other'},{attemptId:'old'},{effectiveSubmissionId:'old'},{isEffectiveSubmission:false}]) {
    assert.deepEqual(fieldMapPhotos(task,{...scoped,currentRepair:{...scoped.currentRepair,...patch}},repair),[])
  }
  assert.deepEqual(fieldMapPhotos(task,scoped,{...repair,attemptId:null}),[])
})
test('invalid, absent GPS and unsupported photo purpose never fabricate markers', () => {
  for (const coordinates of [null,{longitude:Infinity,latitude:10},{longitude:106,latitude:91}]) {
    assert.deepEqual(fieldMapPhotos(task,{...submission,evidence:[{...submission.evidence[0],coordinates}]}),[])
  }
  assert.deepEqual(fieldMapPhotos(task,{...submission,evidence:[{...submission.evidence[0],purpose:'UNKNOWN'}]}),[])
  assert.equal(validMapPoint([NaN,10]),false)
  assert.equal(validMapPoint([106,10]),true)
})
test('PM proposed point is derived only from validated instructions, never photo or Drone GPS', () => {
  assert.deepEqual(proposedMapOffsets(task, 'item'),[])
  const instructions='[Vị trí PM đề xuất v1]\nLý trình (m): 1200\nKhoảng cách từ đầu tuyến (m): 200\nPhân đoạn tham khảo: -\n---\nĐo tại đây'
  assert.deepEqual(proposedMapOffsets({...task,mode:'MEASURE_ONLY',instructions},null),[200])
  assert.deepEqual(proposedMapOffsets({...task,mode:'NORMAL',instructions},null),[])
})

test('unscoped repair and conflicting evidence references do not expose photo locations',()=>{
 assert.deepEqual(fieldMapPhotos({...task,mode:'NORMAL'},submission),[])
 assert.deepEqual(fieldMapPhotos(task,{...submission,evidenceReferences:[{captureOriginId:'capture',fileId:'different'}]}),[])
})
