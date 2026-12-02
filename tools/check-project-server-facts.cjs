// Isolated server read-model/caller regressions; no network/database mutation.
const fs=require('fs'),vm=require('vm'),ts=require('typescript'),assert=require('assert/strict'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server')
let epoch=1;const pid='22222222-2222-4222-8222-222222222222',sid='11111111-1111-4111-8111-111111111111',vid='33333333-3333-4333-8333-333333333333'
const auth={useAuthStore:Object.assign(f=>f?f({user:{id:'sup',role:'SUPERVISOR'},authEpoch:epoch}):{user:{id:'sup',role:'SUPERVISOR'},authEpoch:epoch},{getState:()=>({user:{id:'sup',role:'SUPERVISOR'},authEpoch:epoch}),subscribe:()=>()=>{}})}
function load(file,mocks,source){const m={exports:{}};vm.runInNewContext(ts.transpileModule((source||fs.readFileSync(file,'utf8')).replaceAll('import.meta.env','({VITE_USE_MOCK_PROJECTS:"false"})'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.React}}).outputText,{module:m,exports:m.exports,require:n=>{if(n in mocks)return mocks[n];if(n.endsWith('/authStore'))return auth;if(n.endsWith('/projectDistanceDisplay'))return load('src/utils/projectDistanceDisplay.ts',{});if(n.endsWith('/mapConcurrent'))return load('src/utils/mapConcurrent.ts',{});if(n.endsWith('/enums'))return{RoleCode:{SUPERVISOR:'SUPERVISOR',PROJECT_MANAGER:'PROJECT_MANAGER'}};throw Error('Missing mock '+n)},console:{log(){},warn(){},error(){}},sessionStorage:{getItem:()=>null,setItem(){},removeItem(){}},localStorage:{getItem:()=>assert.fail('No local alignment reads')},Date,setTimeout,URLSearchParams});return m.exports}
const valid=(a,b)=>typeof a==='string'&&typeof b==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(a)&&/^\d{4}-\d{2}-\d{2}$/.test(b)&&b>=a
const route=(over={})=>({projectId:pid,roadSectionId:sid,routeVersionId:vid,lengthMeters:701.2905185122771,isCurrent:true,stationOriginMeters:0,metricCenterline:{type:'LineString',coordinates:[[1,2],[3,4]]},approvedAt:'2026-11-10T00:00:00Z',approvedBy:'sup',sourceDraftId:'draft',...over})
const warranty=(over={})=>({warrantyId:'w',scope:'PROJECT',roadSectionId:null,handoverDate:'2026-11-01',warrantyStartDate:'2026-11-02',warrantyEndDate:'2029-11-02',...over})
function setup(){let context={projectId:pid,description:'Server description',roadSections:[{roadSectionId:sid,currentVersionId:vid,code:'R',name:'Road'}],warranties:[warranty()]},geometry=route(),submission=null;const calls=[],api={get:async p=>{calls.push(p);if(p.endsWith('/work-package'))return{data:context};if(p.endsWith('/primary-project-manager'))return{data:{primaryProjectManager:{userId:'pm',membershipId:'m',displayName:'Server PM'}}};if(p.endsWith('/geometry'))return{data:geometry};throw Error(p)}};const sub={geometrySubmissionService:{read:async()=>submission}};const module=load('src/api/services/projectServerFacts.ts',{'../client':{apiClient:api},'./geometrySubmissionService':sub,'../../utils/projectWarranty':{validWarrantyDates:valid}});return{read:module.readProjectServerFacts,api,calls,sub,set context(x){context=x},get context(){return context},set geometry(x){geometry=x},set submission(x){submission=x}}}
let count=0;async function test(name,fn){epoch=1;await fn();count++;console.log('PASS '+name)}
;(async()=>{
 await test('321 confirmed geometry uses exact server length/ref/source; warranty uses PROJECT dates; never reads local alignment or makes a segment-set claim',async()=>{const h=setup();h.submission={status:'CONFIRMED',roadSectionId:sid,confirmedRouteVersionId:vid};const f=await h.read(pid);assert.equal(f.geometryState,'CONFIRMED');assert.equal(f.lengthKm,701.2905185122771/1000);assert.equal(f.warrantyStartDate,'2026-11-02');assert.equal(f.warrantyEndDate,'2029-11-02');assert.equal(f.handoverDate,'2026-11-01');assert.equal(f.mainlineLengthKm,undefined);assert.equal(f.branchesCount,undefined);assert.ok(h.calls.includes(`/projects/${pid}/road-sections/${sid}/versions/${vid}/geometry`));assert.ok(!h.calls.some(p=>p.includes('segment-sets')));assert.equal(f.primary.displayName,'Server PM')})
 await test('SBX-A legacy geometry survives absent submission; not every route is claimed confirmed, lengths are summed from server',async()=>{const h=setup();h.context={...h.context,roadSections:[{roadSectionId:sid,currentVersionId:vid},{roadSectionId:vid,currentVersionId:sid}],warranties:[]};h.api.get=async p=>p.endsWith('/work-package')?{data:h.context}:p.endsWith('/primary-project-manager')?{data:{primaryProjectManager:null}}:{data:p.includes('/road-sections/'+sid+'/')?route({lengthMeters:353.5533905932738,approvedAt:null,approvedBy:null,stationOriginMeters:null}):route({roadSectionId:vid,routeVersionId:sid,lengthMeters:200})};const f=await h.read(pid);assert.equal(f.routes.length,2);assert.equal(f.geometryState,'PRESENT');assert.equal(f.lengthKm,(353.5533905932738+200)/1000);assert.equal(f.warrantyMessage,'Chưa có hồ sơ bảo hành');assert.equal(f.warrantyError,'');assert.equal(f.submission,null)})
 await test('QQ11 empty roadSections is no current geometry; API500 or wrong reference remains error, never no-route default/0km',async()=>{const h=setup();h.context={...h.context,roadSections:[]};let f=await h.read(pid);assert.equal(f.geometryState,'NONE');assert.equal(f.lengthKm,undefined);assert.equal(f.geometryError,'');const x=setup(),get=x.api.get;x.api.get=async p=>{if(p.endsWith('/geometry'))throw Object.assign(Error('fail'),{response:{status:500,data:{code:'server_error'}}});return get(p)};f=await x.read(pid);assert.equal(f.geometryState,'ERROR');assert.ok(f.geometryError.includes('500'));assert.equal(f.lengthKm,undefined);x.geometry=route({projectId:'other'});const y=setup();y.geometry=route({projectId:'other'});assert.equal((await y.read(pid)).geometryState,'ERROR')})
 await test('lookup error not-found-specific behavior is separate from legacy geometry; generic500 is surfaced and package error marks both reads as errors',async()=>{const h=setup();h.sub.geometrySubmissionService.read=async()=>{throw Object.assign(Error('submission failed'),{response:{status:500}})};let f=await h.read(pid);assert.equal(f.routes.length,1);assert.ok(f.submissionError.includes('500'));h.context={...h.context,roadSections:[]};const noRoute=await h.read(pid);assert.equal(noRoute.geometryState,'ERROR');assert.ok(noRoute.geometryLabel.includes('Không đọc'));const get=h.api.get;h.api.get=async p=>{if(p.endsWith('/work-package'))throw Object.assign(Error('package denied'),{response:{status:403}});return get(p)};f=await h.read(pid);assert.equal(f.geometryState,'ERROR');assert.ok(f.geometryError.includes('403'));assert.ok(f.warrantyError.includes('403'));assert.equal(f.warrantyMessage,'')})
 await test('multiple PROJECT warranties need selection rule; section-only warranty cannot supply project card dates and no fallback from /projects',async()=>{for(const warranties of [[warranty(),warranty({warrantyId:'w2',warrantyEndDate:'2030-01-01'})],[warranty({scope:'ROAD_SECTION',roadSectionId:sid})]]){const h=setup();h.context={...h.context,warranties};const f=await h.read(pid);assert.equal(f.warrantyEndDate,undefined);assert.ok(f.warrantyMessage);assert.ok(Number.isNaN(f.daysRemaining))}const h=setup();h.context={...h.context,warranties:undefined};assert.ok((await h.read(pid)).warrantyError)})
 await test('late actor epoch response is rejected, confirmed lookup historical ref cannot be borrowed from another project',async()=>{const h=setup(),get=h.api.get;h.api.get=async p=>{const r=await get(p);epoch++;return r};await assert.rejects(h.read(pid),/Phiên/);const x=setup();x.context={...x.context,roadSections:[]};x.submission={status:'CONFIRMED',roadSectionId:sid,confirmedRouteVersionId:vid};const f=await x.read(pid);assert.equal(f.lengthKm,undefined);assert.equal(f.routes.length,0);assert.equal(f.submission.status,'CONFIRMED')})
 await test('actual project service feeds original cards from facts even getProjects is called again; no local storage geometry enrichment',async()=>{const h=setup();const fact=await h.read(pid);const api={get:async p=>{if(p==='/projects')return{data:{items:[{projectId:pid,projectCode:'321',name:'Server project',status:'ACTIVE'}],nextCursor:null}};if(p.endsWith('/repair-packages'))return{data:{items:[],nextCursor:null}};if(p.endsWith('/defect-statistics'))return{data:{statistics:{openDefectsCount:0}}};throw Error(p)}};const mod=load('src/api/services/projectService.ts',{'./projectServerFacts':{readProjectServerFacts:async()=>fact},'../../utils/projectWarranty':{validWarrantyDates:valid},'./personnelService':{personnelService:{fetchStaffDirectory:async()=>[]}},'./handoverUploadService':{},'../client':{apiClient:api},'./storageHelper':{getFromStorage:()=>[],saveToStorage(){},STORAGE_KEYS:{}},'./userDirectory':{userDirectory:{}}});const projects=await mod.projectService.fetchProjects();assert.equal(projects[0].length_km,fact.lengthKm);assert.equal(projects[0].kml_status,'Tim tuyến đã xác nhận');assert.equal(projects[0].warranty_end_date,'2029-11-02');assert.equal(mod.projectService.getProjects()[0].length_km,fact.lengthKm);const react={__esModule:true,default:React,...React};const Card=load('src/pages/(pm)/projects/ProjectGridView.tsx',{react,'../../../utils/projectWarranty':{hasWarrantyData:p=>!p.warranty_data_missing},'../../../components/ui/Icon':{Icon:()=>null}}).ProjectGridView;const html=renderToStaticMarkup(React.createElement(Card,{filteredProjects:projects,isSupervisor:true}));assert.ok(html.includes('0,70129 km'));assert.ok(html.includes('Tim tuyến đã xác nhận'));assert.ok(!html.includes('Chưa thiết lập tim tuyến'))})
 await test('project list overlaps facts and statistics while detail waits for facts; an expired list stops queued reads', async () => {
  const deferred = () => {
    let resolve
    const promise = new Promise(done => { resolve = done })
    return { promise, resolve }
  }
  const projects = Array.from({ length: 4 }, (_, index) => ({ projectId: `project-${index}`, projectCode: `P${index}`, name: `Project ${index}`, status: 'ACTIVE' }))
  const fact = await setup().read(pid)
  function fixture() {
    const gate = deferred(), factsStarted = deferred(), calls = []
    const client = { get: async path => {
      calls.push(path)
      if (path === '/projects') return { data: { items: projects } }
      if (path === '/projects/overviews') return { data: [] }
      if (path.endsWith('/defect-statistics')) return { data: { statistics: { openDefectsCount: 0 } } }
      if (path.endsWith('/repair-packages')) return { data: { items: [] } }
      throw Error(path)
    } }
    const service = load('src/api/services/projectService.ts', {
      './projectServerFacts': { readProjectServerFacts: async id => {
        calls.push('facts:' + id)
        factsStarted.resolve()
        await gate.promise
        return fact
      } },
      '../../utils/projectWarranty': { validWarrantyDates: valid }, './personnelService': { personnelService: { fetchStaffDirectory: async () => [] } },
      './handoverUploadService': {}, '../client': { apiClient: client }, './storageHelper': {}, './userDirectory': { userDirectory: {} },
    }).projectService
    return { service, gate, factsStarted, calls }
  }
  const list = fixture()
  const listRead = list.service.fetchProjects()
  await list.factsStarted.promise
  assert.ok(list.calls.includes('/projects/project-0/repair-packages'))
  epoch++
  list.gate.resolve()
  await assert.rejects(listRead, /Phiên đã thay đổi/)
  assert.ok(!list.calls.includes('facts:project-3'))

  const detail = fixture()
  const detailRead = detail.service.fetchProjectById('project-0')
  await detail.factsStarted.promise
  assert.ok(!detail.calls.includes('/projects/project-0/repair-packages'))
  detail.gate.resolve()
  assert.equal((await detailRead).id, 'project-0')
  assert.ok(detail.calls.includes('/projects/project-0/repair-packages'))
 })
 await test('original overview card distinguishes read errors/no data and never infers MAIN/BRANCH or locked SHA from length alone',()=>{
  const react={__esModule:true,default:React,...React},Grid=load('src/pages/(pm)/project-overview/ProjectHighlightsGrid.tsx',{react,'../../../utils/projectWarranty':{hasWarrantyData:()=>false},'../../../components/ui/Icon':{Icon:()=>null}}).ProjectHighlightsGrid
  const project={id:pid,name:'Project',status:'ACTIVE',server_data_loaded:true,geometry_read_error:'HTTP500',warranty_read_error:'HTTP403',length_km:undefined,open_defects:NaN,repair_packages:NaN,stationing_text:'Không tải được',kml_status:'Không tải được tim tuyến'}
  const html=renderToStaticMarkup(React.createElement(Grid,{project,mainlineLengthKm:NaN,branchesLengthKm:NaN,branchesCount:NaN}));assert.ok(html.includes('Không tải được tim tuyến'));assert.ok(html.includes('Không tải được bảo hành'));assert.ok(!html.includes('NaN'));assert.ok(!html.includes('0 nhánh'))
  const overview=fs.readFileSync('src/pages/(pm)/ProjectOverview.tsx','utf8');assert.ok(overview.includes('const facts = data.server_facts'));assert.ok(!overview.includes('getAlignmentData'));assert.ok(!overview.includes('calculateCoordsLengthKm'));assert.ok(!overview.includes("prj-ql1a-02"));const timeline=fs.readFileSync('src/pages/(pm)/project-overview/ProjectTimelineStepper.tsx','utf8');assert.ok(!timeline.includes('Đã duyệt & khóa SHA-256'));assert.ok(timeline.includes('geometryState'))
 })
 await test('empty current references plus CONFIRMED historical submission never produce a current route; non-current geometry is inconsistent',async()=>{const h=setup();h.context={...h.context,roadSections:[]};h.submission={status:'CONFIRMED',roadSectionId:sid,confirmedRouteVersionId:vid};let f=await h.read(pid);assert.equal(f.routes.length,0);assert.equal(f.lengthKm,undefined);assert.equal(h.calls.filter(p=>p.endsWith('/geometry')).length,0);assert.equal(f.submission.status,'CONFIRMED');const x=setup();x.geometry=route({isCurrent:false});f=await x.read(pid);assert.equal(f.geometryState,'ERROR');assert.equal(f.lengthKm,undefined);assert.ok(f.geometryError.includes('hiện hành'));assert.ok(f.geometryLabel.includes('không nhất quán'))})
 console.log(`${count} project server-binding scenarios PASS (isolated mock/SSR; runtime mutation NOT_RUN).`)
})().catch(e=>{console.error(e);process.exitCode=1})
