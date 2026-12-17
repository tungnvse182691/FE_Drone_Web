// Local Playwright MCP fixture. Supply sample images from the RoadGuard QA kit.
async page => {
  await page.unrouteAll({behavior:'wait'})
  const id = n => '70000000-0000-4000-8000-'+String(n).padStart(12,'0')
  const version='AAAAAAAAAAE=', next='AAAAAAAAAAI='
  const rows=['A7K29','C4H81','M3V70','K6N42','T8B16','G4P58','H5D34','R8S62','V7L31','X2C97'].map((reportCode,i)=>({
    caseId:id(i===1?100:100+i),reportId:id(10+i),reportCode,caseCode:['N8D32','N8D32','J4S32','D9Y62','N7M34','P2F64','B4A18','T6V32','Q4Z89','R5M97'][i],
    state:'AWAITING_ROUTING',reportCount:i<2?2:1,queuedAt:new Date(Date.UTC(2026,11,17,1,14+i*17)).toISOString(),
    point:i===2?{longitude:null,latitude:null}:{latitude:10.77605+i*.00045,longitude:106.70097-i*.00038,accuracyMeters:6},
    photoFileId:i===2?null:id(200+i),version
  }))
  const routes=['Bảo trì đường Lê Thánh Tôn','Bảo trì đường Nguyễn Huệ'].map((projectName,i)=>({
    projectId:id(50+i),projectName,roadSectionId:id(60+i),roadSectionName:i?'Nguyễn Huệ':'Lê Thánh Tôn',roadSectionCode:i?'NH-02':'LTT-01',
    routeVersionId:id(70+i),routeId:id(70+i),eligible:true,insideEnds:true,centerlineDistanceM:i?12.8:3.2
  }))
  // Synthetic WGS84, origin just below the first Report. Units are metres.
  const project=(east,north)=>[106.70097+east/109368,10.77605+north/110613]
  const features=routes.map((r,i)=>{
    const coordinates=[-120,0,120].map(m=>i?project(.6*m+10.24,-.8*m+7.68):project(.8*m+1.92,.6*m-2.56))
    return {type:'Feature',id:r.routeVersionId,properties:{...r,isCurrent:true,versionNo:1,projectStatus:'ACTIVE',geometryHash:'demo',effectiveFrom:'2026-10-01'},geometry:{type:'LineString',coordinates}}
  })
  const photos=['DS2-01-DJI_0151_00m06s.jpg','DS2-02-DJI_0151_00m19s.jpg','DS2-03-DJI_0151_00m42s.jpg']
  const photoRoot='D:/RoadGuard-Bo-Test/Bản chính/04-Anh-demo/02-Duong-so-2/'
  const closed=new Set()
  await page.route('**/api/v1/**',async route=>{
    const req=route.request(), u=new URL(req.url()), path=u.pathname, q=u.searchParams
    const send=(json,status=200)=>route.fulfill({status,json,headers:{'x-dispatch-fixture':'local',etag:'"'+version+'"'}})
    if(path.endsWith('/auth/web/session'))return send({user:{id:id(1),displayName:'Minh Anh',fullName:'Minh Anh',role:'SUPERVISOR'},mustChangePassword:false,issuedAt:new Date().toISOString(),absoluteExpiresAt:null,idleExpiresAt:null,renewable:true,ticketLifetimeSeconds:3600})
    if(path.endsWith('/auth/web/csrf'))return send({requestToken:'local-only',headerName:'X-CSRF-TOKEN'})
    if(['/api/v1/projects','/api/v1/notifications/operations'].includes(path))return send({items:[],nextCursor:null})
    if(path.endsWith('/operations/routing-inbox')){
      const term=(q.get('search')||'').toUpperCase(),sort=q.get('sort')||'queuedAtAsc',key=sort.replace(/Asc$|Desc$/,'')
      const items=rows.filter(x=>!closed.has(x.reportId)&&(x.reportCode.includes(term)||x.caseCode.includes(term))).sort((a,b)=>String(a[key]).localeCompare(String(b[key]))*(sort.endsWith('Desc')?-1:1))
      const start=Number(q.get('cursor')||0),end=start+Math.min(8,Number(q.get('limit')||8))
      return send({items:items.slice(start,end),nextCursor:end<items.length?String(end):null})
    }
    if(path.endsWith('/routing')){
      const row=rows.find(x=>x.reportId===q.get('reportId')&&path.includes(x.caseId))
      if(!row)return send({code:'not_found'},404)
      return send({...row,evaluationVersion:'eval-'+row.reportCode,photoFileIds:row.photoFileId?[row.photoFileId]:[],candidates:row.photoFileId?routes:[]})
    }
    if(path.endsWith('/company/road-map'))return send({type:'FeatureCollection',features,nextCursor:null,unavailableRoutes:[],snapshotVersion:'demo'})
    if(path.endsWith('/geometry') && req.method()==='GET'){
      const feature=features.find(({properties:r})=>path==='/api/v1/projects/'+r.projectId+'/road-sections/'+r.roadSectionId+'/versions/'+r.routeVersionId+'/geometry')
      if(!feature)return send({code:'not_found'},404)
      const {projectId,roadSectionId,routeVersionId}=feature.properties
      return send({projectId,roadSectionId,routeVersionId,versionNo:1,isCurrent:true,effectiveFrom:'2026-10-01T00:00:00Z',
        engineeringSrid:32648,stationOriginMeters:1000,lengthMeters:240,wgs84Centerline:feature.geometry,
        widthProfile:[{fromOffsetMeters:0,toOffsetMeters:110,widthMeters:3},{fromOffsetMeters:110,toOffsetMeters:240,widthMeters:4}]})
    }
    if(path.includes('/files/')){
      const row=rows.find(x=>x.photoFileId&&path.includes(x.photoFileId)&&path.includes(x.reportId)&&path.includes(x.caseId))
      if(!row)return send({code:'access_forbidden'},403)
      if(path.endsWith('/content'))return route.fulfill({path:photoRoot+photos[rows.indexOf(row)%photos.length],contentType:'image/jpeg'})
      return send({contentUrl:path+'/content?proof=local',expiresAt:new Date(Date.now()+600000).toISOString(),mediaType:'image/jpeg'})
    }
    if(req.method()==='POST'&&/\/(route|supplement-requests)$/.test(path)){
      const b=req.postDataJSON(),r=rows.find(x=>x.reportId===b.reportId&&path.includes(x.caseId))
      if(!r||!req.headers()['idempotency-key']||req.headers()['if-match']!=='"'+version+'"')return send({code:'invalid'},400)
      if(path.endsWith('/route')&&(!routes.some(x=>x.routeId===b.routeId&&x.projectId===b.projectId)||b.evaluationVersion!=='eval-'+r.reportCode||!r.point.latitude))return send({code:'invalid'},400)
      closed.add(r.reportId)
      return send(path.endsWith('/route')?{caseId:r.caseId,state:'ROUTED',version:next}:{reportId:r.reportId,requestId:id(88),state:'WAITING_REPORTER',version:next})
    }
    return send({code:'unexpected_fixture_route'},501)
  })
  await page.setViewportSize({width:1280,height:720})
  await page.goto('http://127.0.0.1:5186/sup/cases')
}
