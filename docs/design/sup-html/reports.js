(() => {
  const tabs = [
    ['reports', 'Chỉ số'], ['audit', 'Nhật ký'], ['research', 'Kiểm định RPT-09'], ['exports', 'Xuất hồ sơ']
  ];
  const period = { from: '2026-12-01', to: '2026-12-31' };
  const segmentLabels = { 'D01': 'Km 0+000 – Km 0+500', 'D02': 'Km 0+500 – Km 1+000' };
  const sourceLabels = {
    Project: 'Dự án', SurveyRequest: 'Yêu cầu khảo sát', SurveyDataVersion: 'Phiên bản dữ liệu',
    DatasetAssessment: 'Đánh giá tập dữ liệu', BaselineSelection: 'Mốc đối chiếu'
  };
  const metricLabels = {
    reportsReceived: 'Phản ánh đã tiếp nhận', surveyTasksByStatus: 'Nhiệm vụ khảo sát theo trạng thái',
    repairAcceptanceRate: 'Tỷ lệ nghiệm thu sửa chữa'
  };
  const metricRows = {
    reportsReceived: [
      { id: 'PA101', type: 'Phản ánh', status: 'Đã điều phối', route: 'T02', set: 'PD02', segment: 'D01', date: '2026-12-08' },
      { id: 'PA102', type: 'Phản ánh', status: 'Chờ điều phối', route: 'T02', set: 'PD02', segment: 'D02', date: '2026-12-11' },
      { id: 'PA103', type: 'Phản ánh', status: 'Đã điều phối', route: 'T01', set: 'PD01', segment: 'D01', date: '2026-11-20' }
    ],
    surveyTasksByStatus: [
      { id: 'KS101', type: 'Yêu cầu khảo sát', status: 'Hoàn thành', route: 'T02', set: 'PD02', segment: 'D01' },
      { id: 'KS102', type: 'Yêu cầu khảo sát', status: 'Hoàn thành', route: 'T02', set: 'PD02', segment: 'D02' },
      { id: 'KS103', type: 'Yêu cầu khảo sát', status: 'Hoàn thành', route: 'T01', set: 'PD01', segment: 'D02' }
    ]
  };
  const events = [
    ['NK105', '2026-12-16', '14:30', 'BaselineSelection', 'MC101', 'Đã chọn mốc đối chiếu', 'Bản đối chiếu đã được chọn cho đoạn D01.'],
    ['NK104', '2026-12-15', '10:05', 'DatasetAssessment', 'DG101', 'Đã đánh giá tập dữ liệu', 'Đã lưu kết quả đánh giá độ phủ.'],
    ['NK103', '2026-12-14', '09:20', 'SurveyDataVersion', 'DL101', 'Đã lưu phiên bản dữ liệu', 'Phiên bản dữ liệu của yêu cầu KS101 đã được lưu.'],
    ['NK102', '2026-12-12', '08:15', 'SurveyRequest', 'KS101', 'Đã hoàn thành khảo sát', 'Kết quả của yêu cầu KS101 đã được ghi nhận.'],
    ['NK101', '2026-12-01', '09:00', 'Project', 'kenh-dong', 'Đã cập nhật hồ sơ dự án', 'Đã ghi nhận thông tin tuyến của dự án.']
  ].map(([id, date, time, type, sourceId, title, description]) => ({ id, date, time, type, sourceId, title, description }));
  const runs = [
    { id: 'KD101', date: '2026-12-16', sample: 'M01', version: 'D01 · T02', type: 'Chiều rộng', unit: 'mm', actual: 20, derived: 22, source: 'DL101' },
    { id: 'KD102', date: '2026-12-15', sample: 'M02', version: 'D02 · T02', type: 'Chiều sâu', unit: 'mm', actual: 8, derived: 7, source: 'DL101' },
    { id: 'KD103', date: '2026-12-14', sample: 'M03', version: 'D01 · T01', type: 'Diện tích', unit: 'm²', actual: 1.2, derived: 1.4, source: null }
  ];
  const pairs = runs.map((run, index) => ({ ...run, runId: run.id, id: 'CAP10' + (index + 1) }));
  const initialJobs = [
    { id: 'XH101', status: 'QUEUED', format: 'PDF' },
    { id: 'XH102', status: 'SUCCEEDED', format: 'ZIP' },
    { id: 'XH103', status: 'SUCCEEDED', format: 'ZIP', missing: 'Ảnh hiện trường của đoạn D02' },
    { id: 'XH104', status: 'FAILED', format: 'PDF' },
    { id: 'XH105', status: 'SUCCEEDED', format: 'PDF', expires: '2026-12-16' },
    { id: 'XH106', status: 'SUCCEEDED', format: 'PDF', contentIssue: 'denied' },
    { id: 'XH107', status: 'SUCCEEDED', format: 'PDF', contentIssue: 'missing' }
  ].map(job => ({
    kind: 'DOSSIER', created: '2026-12-17', expires: '2026-12-24', includeOriginalFiles: false,
    scope: { ...period, segments: '' }, ...job
  }));
  const jobsByProject = new Map();
  let nextJob = 108;
  const timeOfRead = '17/12/2026 17:18 (UTC+07:00)';
  const sampleToday = '2026-12-17';
  const pageSize = 2;
  const fold = value => String(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replaceAll('đ', 'd');
  const day = value => value ? value.split('-').reverse().join('/') : '—';
  const validDay = value => /^\d{4}-\d{2}-\d{2}$/.test(value || '') &&
    new Date(value + 'T00:00:00Z').toJSON()?.slice(0, 10) === value;
  const inPeriod = (date, scope) => date >= scope.from && date <= scope.to;
  const periodText = scope => day(scope.from) + ' – ' + day(scope.to);
  const number = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 3 });
  const availabilityLabels = { AVAILABLE: 'Có dữ liệu', PARTIAL: 'Dữ liệu một phần', UNAVAILABLE: 'Chưa có dữ liệu' };
  const statusLabels = { QUEUED: 'Đang chờ tạo', RUNNING: 'Đang tạo tệp', SUCCEEDED: 'Hoàn tất', FAILED: 'Tạo tệp thất bại' };

  function projectJobs(projectId) {
    if (!jobsByProject.has(projectId)) {
      jobsByProject.set(projectId, projectId === 'kenh-dong' ? initialJobs.map(job => ({ ...job })) : []);
    }
    return jobsByProject.get(projectId);
  }

  function readScope(params) {
    const from = params.get('from');
    const to = params.get('to');
    const routeVersionId = ['T01', 'T02'].includes(params.get('routeVersionId')) ? params.get('routeVersionId') : '';
    const set = params.get('segmentSetId');
    const segmentSetId = routeVersionId && set === 'PD' + routeVersionId.slice(1) ? set : '';
    const segments = (params.get('segmentIds') || '').split(',').filter(id => Object.hasOwn(segmentLabels, id));
    return {
      ...(validDay(from) && validDay(to) && from <= to ? { from, to } : period),
      routeVersionId, segmentSetId, segments: segmentSetId ? [...new Set(segments)].join(',') : ''
    };
  }

  function scopeQuery(scope) {
    return {
      from: scope.from, to: scope.to,
      ...(scope.routeVersionId && { routeVersionId: scope.routeVersionId }),
      ...(scope.segmentSetId && { segmentSetId: scope.segmentSetId }),
      ...(scope.segments && { segmentIds: scope.segments })
    };
  }

  function button(label, attrs = '', primary = false) {
    return '<button type="button" class="btn' + (primary ? ' primary' : '') + '" ' + attrs + '>' + label + '</button>';
  }

  function pill(label, tone = '') {
    return '<span class="pill ' + tone + '">' + label + '</span>';
  }

  function availability(status) {
    return pill(availabilityLabels[status], { AVAILABLE: 'good', PARTIAL: 'warn', UNAVAILABLE: 'bad' }[status]);
  }

  function panel(title, html, action = '') {
    return '<section class="panel"><div class="section-head"><h2>' + title + '</h2>' + action + '</div>' + html + '</section>';
  }

  function table(esc, labels, rows, empty) {
    if (!rows.length) return '<p class="pad muted" role="status">' + empty + '</p>';
    return '<div class="table-wrap sup-reports-table"><table><thead><tr>' +
      ['STT', ...labels].map(label => '<th scope="col">' + label + '</th>').join('') +
      '</tr></thead><tbody>' + rows.map(({ cells, action, index }) =>
        '<tr><td>' + index + '</td>' + cells.map(cell => '<td>' + esc(cell ?? '—') + '</td>').join('') +
        (action ? '<td>' + action + '</td>' : '') + '</tr>'
      ).join('') + '</tbody></table></div>';
  }

  function row(cells, index, action) {
    return { cells, index: index + 1, action };
  }

  function detail(esc, entries) {
    return '<dl class="sup-reports-detail">' + entries.map(([label, value]) =>
      '<div><dt>' + label + '</dt><dd>' + esc(value ?? '—') + '</dd></div>'
    ).join('') + '</dl>';
  }

  function field(label, name, value, type = 'search') {
    return '<label class="field">' + label + '<input name="' + name + '" type="' + type + '" value="' + value + '"' +
      (type === 'date' ? ' required' : '') + '></label>';
  }

  function select(esc, label, name, options, selected) {
    return '<label class="field">' + label + '<select name="' + name + '">' + options.map(([id, text]) =>
      '<option value="' + esc(id) + '"' + (id === selected ? ' selected' : '') + '>' + esc(text) + '</option>'
    ).join('') + '</select></label>';
  }

  function searchForm(ctx, q, fields = '') {
    return '<form class="pad sup-reports-form" data-reports-search>' +
      field('Tìm kiếm', 'q', ctx.esc(q)) + fields +
      '<button class="btn" id="sup-reports-apply-search" type="submit">Lọc kết quả</button></form>';
  }

  function scopeForm(ctx, scope, spatial) {
    const { esc } = ctx;
    return '<form class="pad sup-reports-form" data-reports-scope>' +
      field('Từ ngày', 'from', scope.from, 'date') + field('Đến ngày', 'to', scope.to, 'date') +
      (spatial ? select(esc, 'Phiên bản tuyến', 'routeVersionId', [['', 'Tất cả phiên bản'], ['T02', 'T02 · Hiện hành'], ['T01', 'T01 · Lịch sử']], scope.routeVersionId) +
        select(esc, 'Bộ phân đoạn', 'segmentSetId', [['', 'Tất cả bộ phân đoạn'], ...(scope.routeVersionId ? [['PD' + scope.routeVersionId.slice(1), 'PD' + scope.routeVersionId.slice(1)]] : [])], scope.segmentSetId) +
        (scope.segmentSetId ? select(esc, 'Đoạn tuyến', 'segmentIds', [['', 'Tất cả đoạn trong bộ'], ['D01', segmentLabels.D01], ['D02', segmentLabels.D02], ['D01,D02', 'D01 và D02']], scope.segments) : '') : '') +
      '<button type="submit" class="btn" id="sup-reports-apply-scope">Áp dụng</button><p class="small" data-reports-error role="alert" hidden></p></form>';
  }

  function bindScope(ctx, scope) {
    const form = ctx.root.querySelector('[data-reports-scope]');
    if (!form) return;
    form.addEventListener('submit', event => {
      event.preventDefault();
      const data = new FormData(form);
      const from = data.get('from');
      const to = data.get('to');
      if (!validDay(from) || !validDay(to) || from > to) {
        const error = form.querySelector('[data-reports-error]');
        error.textContent = 'Chọn kỳ hợp lệ. Ngày kết thúc phải từ ngày bắt đầu trở đi.';
        error.hidden = false;
        return;
      }
      const route = data.get('routeVersionId') ?? scope.routeVersionId;
      const set = route === scope.routeVersionId ? data.get('segmentSetId') ?? scope.segmentSetId : '';
      const segments = set && set === scope.segmentSetId ? data.get('segmentIds') ?? scope.segments : '';
      ctx.patch({ from, to, routeVersionId: route || null, segmentSetId: set || null, segmentIds: segments || null, offset: null });
    });
  }

  function bindSearch(ctx) {
    ctx.root.querySelector('[data-reports-search]')?.addEventListener('submit', event => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      ctx.patch({
        q: data.get('q').trim() || null, offset: null,
        ...(data.has('sourceType') && { sourceType: data.get('sourceType') || null }),
        ...(data.has('sort') && { sort: data.get('sort') })
      });
    });
  }

  function navigation(ctx) {
    return '<nav class="sup-tabs ux-report-tabs" aria-label="Mở báo cáo cùng kỳ">'+tabs.map(([page,label])=>
      `<button data-report-page="${page}" ${ctx.page===page?'aria-current="page"':''}>${label}</button>`).join('')+'</nav>'
  }

  function display(ctx, scope, title, subtitle, content, actions = '') {
    ctx.root.innerHTML = ctx.head(title, subtitle, actions) + '<div class="stack sup-reports">' +
      content + (ctx.id?'':navigation(ctx)) + '</div>';
    ctx.root.querySelectorAll('[data-report-page]').forEach(control => {
      control.addEventListener('click', () => ctx.go(control.dataset.reportPage, '', scopeQuery(scope)));
    });
    bindScope(ctx, scope);
    bindSearch(ctx);
  }

  function missing(ctx, scope, title) {
    display(ctx, scope, title, ctx.project.name, '<section class="panel pad" role="status"><h2>Không tìm thấy hồ sơ</h2>' +
      '<p>Mã đã mở không có trong dữ liệu của dự án này.</p></section>');
  }

  function offset(params, name) {
    const value = Number(params.get(name));
    return Number.isSafeInteger(value) && value > 0 ? value : 0;
  }

  function paged(ctx, key, rows, size) {
    const requested = offset(ctx.params, key);
    const start = requested < rows.length ? requested : 0;
    const buttons = (start > 0 ? button('Trang trước', 'data-report-offset="' + key + '" data-next="' + Math.max(0, start - size) + '"') : '') +
      (start + size < rows.length ? button('Trang sau', 'data-report-offset="' + key + '" data-next="' + (start + size) + '"') : '');
    return {
      rows: rows.slice(start, start + size), start,
      controls: buttons ? '<div class="line pad sup-reports-pagination"><span class="small muted">' +
        (start + 1) + '–' + Math.min(start + size, rows.length) + ' / ' + rows.length + '</span>' + buttons + '</div>' : ''
    };
  }

  function bindPagination(ctx) {
    ctx.root.querySelectorAll('[data-report-offset]').forEach(control => {
      control.addEventListener('click', () => ctx.patch({ [control.dataset.reportOffset]: control.dataset.next === '0' ? null : control.dataset.next }));
    });
  }

  function reportMetrics(ctx, scope) {
    const hasData = ctx.projectId === 'kenh-dong';
    const unavailable = ctx.projectId === 'an-phu';
    return Object.entries(metricLabels).map(([code, label]) => {
      const rows = (hasData ? metricRows[code] || [] : []).filter(item =>
        (!item.date || inPeriod(item.date, scope)) &&
        (!scope.routeVersionId || item.route === scope.routeVersionId) &&
        (!scope.segmentSetId || item.set === scope.segmentSetId) &&
        (!scope.segments || scope.segments.split(',').includes(item.segment)));
      const status = unavailable || code === 'repairAcceptanceRate' ? 'UNAVAILABLE'
        : hasData && code === 'reportsReceived' ? 'PARTIAL' : 'AVAILABLE';
      return { code, label, rows, status, value: status === 'UNAVAILABLE' ? '—' : number.format(rows.length) };
    });
  }

  function renderReports(ctx, scope) {
    const { esc } = ctx;
    const metrics = reportMetrics(ctx, scope);
    const metric = metrics.find(item => item.code === ctx.id);
    if (ctx.id && !metric) return missing(ctx, scope, 'Chi tiết chỉ số');
    const scopePanel = panel('Kỳ và phạm vi tuyến', scopeForm(ctx, scope, true));
    const context = '<div class="line small muted sup-reports-context"><span>' + esc(ctx.project.name) +
      '</span><span>' + periodText(scope) + '</span><span>Mốc đọc ' + timeOfRead + '</span></div>';

    if (!metric) {
      const cards = metrics.map(item => '<section class="panel pad sup-reports-metric"><h3>' + item.label + '</h3>' +
        '<div class="line"><strong>' + item.value + '</strong>' + availability(item.status) + '</div>' +
        (item.code === 'surveyTasksByStatus' ? '<p class="small muted">Hoàn thành · Theo trạng thái tại mốc đọc</p>' : '') +
        (item.status !== 'UNAVAILABLE' ? button('Xem danh sách', 'data-report-metric="' + item.code + '" aria-label="Xem danh sách ' + item.label.toLowerCase() + '"') : '') +
        '</section>').join('');
      display(ctx, scope, 'Chỉ số báo cáo', ctx.project.name, scopePanel + context + '<div class="sup-reports-cards">' + cards + '</div>');
      ctx.root.querySelectorAll('[data-report-metric]').forEach(control => {
        control.addEventListener('click', () => ctx.go('reports', control.dataset.reportMetric, scopeQuery(scope)));
      });
      return;
    }

    const q = ctx.params.get('q') || '';
    const page = paged(ctx, 'offset', SUP.sorted(ctx,metric.rows.filter(item =>
      fold([item.id, item.status, item.type, item.segment].join(' ')).includes(fold(q.trim())))), pageSize);
    const listing = table(esc, ['Hồ sơ', 'Loại', 'Trạng thái', 'Phiên bản tuyến', 'Đoạn', 'Ngày tiếp nhận', 'Chi tiết'],
      page.rows.map((item, index) => row([item.id, item.type, item.status, item.route, item.segment, day(item.date)],
        page.start + index, button('Mở', 'data-report-item="' + item.id + '" aria-label="Mở ' + item.id + '"'))),
      metric.status === 'UNAVAILABLE' ? 'Chưa có nguồn dữ liệu cho chỉ số này.' : 'Không có hồ sơ theo bộ lọc.');
    display(ctx, scope, metric.label, ctx.project.name, scopePanel + context +
      panel('Dòng chi tiết', searchForm(ctx, q) + listing + page.controls, availability(metric.status)));
    bindPagination(ctx);
    ctx.root.querySelectorAll('[data-report-item]').forEach(control => control.addEventListener('click', () => {
      const item = page.rows.find(entry => entry.id === control.dataset.reportItem);
      const event = events.find(entry => entry.sourceId === item.id);
      ctx.modal(item.type + ' ' + item.id, detail(esc, [
        ['Trạng thái', item.status], ['Phiên bản tuyến', item.route], ['Bộ phân đoạn', item.set],
        ['Đoạn tuyến', segmentLabels[item.segment]], ['Ngày tiếp nhận', day(item.date)]
      ]) + (event ? '<div class="pad">' + button('Xem nhật ký nguồn', 'data-report-source', true) + '</div>' : ''),
      (body, close) => body.querySelector('[data-report-source]')?.addEventListener('click', () => {
        close();
        ctx.go('audit', '', { ...scopeQuery(scope), aggregateType: event.type, aggregateId: event.sourceId });
      }));
    }));
  }

  function renderAudit(ctx, scope) {
    const { esc, params } = ctx;
    const projectEvents = ctx.projectId === 'kenh-dong' ? events : [];
    const requestedType = params.get('aggregateType') || 'Project';
    const requestedId = params.get('aggregateId') || (requestedType === 'Project' ? ctx.projectId : '');
    const project = requestedType === 'Project';
    const source = Object.hasOwn(sourceLabels, requestedType) &&
      (project ? requestedId === ctx.projectId : projectEvents.some(event => event.type === requestedType && event.sourceId === requestedId));
    const event = ctx.id ? projectEvents.find(entry => entry.id === ctx.id && (project || entry.sourceId === requestedId && entry.type === requestedType)) : null;
    if (!source || (ctx.id && !event)) return missing(ctx, scope, 'Nhật ký');
    if (event) {
      display(ctx, scope, event.title, ctx.project.name, panel('Chi tiết sự kiện', detail(esc, [
        ['Mã sự kiện', event.id], ['Thời điểm (UTC+07:00)', day(event.date) + ' ' + event.time],
        ['Nguồn', sourceLabels[event.type] + ' · ' + event.sourceId], ['Nội dung', event.description]
      ]), availability('PARTIAL')));
      return;
    }
    const q = project ? params.get('q') || '' : '';
    const selectedType = project ? params.get('sourceType') || '' : '';
    const sort = project && params.get('sort') === 'oldest' ? 'oldest' : 'newest';
    const filtered = projectEvents.filter(item => inPeriod(item.date, scope) &&
      (project ? (!selectedType || item.type === selectedType) &&
        fold([item.id, item.title, item.sourceId, sourceLabels[item.type]].join(' ')).includes(fold(q.trim()))
        : item.type === requestedType && item.sourceId === requestedId));
    if (sort === 'oldest') filtered.reverse();
    const page = paged(ctx, 'offset', filtered, 20);
    const groups=new Map()
    for(const item of page.rows){
      if(!groups.has(item.date))groups.set(item.date,[])
      groups.get(item.date).push(item)
    }
    let seq=page.start
    const listing=groups.size?'<div class="pm-sequence-heading audit-sequence-heading">STT</div>'+Array.from(groups,([date,rows])=>
      `<section class="audit-day"><h3>${day(date)}</h3><ol class="sg-events">${rows.map(item=>
       `<li><span class="pm-stt">${String(++seq).padStart(2,'0')}</span><button class="audit-entry" data-report-event="${item.id}">
        <time datetime="${item.date}T${item.time}:00+07:00">${item.time}</time>
        <span class="audit-icon">${ctx.icon(item.type==='Project'?'folder':'files')}</span>
        <div><div class="line"><span class="mono">${esc(item.sourceId)}</span><small>${esc(sourceLabels[item.type])}</small></div>
        <b>${esc(item.title)}</b><p class="muted">${esc(item.description)}</p></div>${ctx.icon('chevron-right')}</button></li>`).join('')}</ol></section>`).join(''):'<p class="empty">Không có sự kiện trong phạm vi đã chọn.</p>'
    const aggregateOptions = [['Project/' + ctx.projectId, 'Toàn dự án'], ...projectEvents.filter(item => item.type !== 'Project')
      .map(item => [item.type + '/' + item.sourceId, sourceLabels[item.type] + ' · ' + item.sourceId])];
    const controls = '<form data-audit-filter>' +
      (project ? field('Tìm theo hoạt động hoặc mã', 'q', esc(q)) : '') +
      field('Từ ngày','from',scope.from,'date') + field('Đến ngày','to',scope.to,'date') +
      select(esc,'Đối tượng','aggregate',aggregateOptions,requestedType+'/'+requestedId) +
      (project ? select(esc,'Loại nguồn','sourceType',[['','Tất cả nguồn'],...Object.entries(sourceLabels)],selectedType) +
        select(esc,'Thứ tự','sort',[['newest','Mới nhất trước'],['oldest','Cũ nhất trước']],sort) : '') + '</form>'
    display(ctx,scope,'Nhật ký hoạt động',ctx.project.name+' · '+periodText(scope),
      '<div class="audit-view"><section class="panel"><div class="section-head"><h2>Tất cả hoạt động</h2><button class="btn ghost" data-report-page="reports">Xem báo cáo chỉ số '+ctx.icon('arrow-up-right')+'</button></div>'+
      controls+'<div class="ux-coverage">Dữ liệu một phần · Chỉ gồm các nguồn đã liên kết · Cập nhật '+timeOfRead+'</div>'+
      listing+page.controls+'</section></div>','<button class="btn" data-jump="calendar">'+ctx.icon('calendar-days')+' Lịch công việc</button>')
    const form=ctx.root.querySelector('[data-audit-filter]')
    form.onsubmit=event=>{
      event.preventDefault()
      const data=Object.fromEntries(new FormData(form))
      const [aggregateType,aggregateId]=data.aggregate.split('/')
      const all=aggregateType==='Project'
      ctx.patch({aggregateType,aggregateId,from:data.from,to:data.to,
        q:all&&data.q?.trim()||null,sourceType:all&&data.sourceType||null,sort:all&&data.sort||null,offset:null})
    }
    ctx.root.querySelectorAll('[data-report-event]').forEach(control => {
      control.addEventListener('click', () => ctx.go('audit', control.dataset.reportEvent,
        { ...scopeQuery(scope), aggregateType: requestedType, aggregateId: requestedId }));
    });
    bindPagination(ctx);
  }

  function renderResearch(ctx, scope) {
    const { esc } = ctx;
    const scopedRuns = ctx.projectId === 'kenh-dong' ? runs : [];
    const scopedPairs = ctx.projectId === 'kenh-dong' ? pairs : [];
    if (ctx.id) {
      const run = scopedRuns.find(item => item.id === ctx.id);
      if (!run) return missing(ctx, scope, 'Kết quả kiểm định');
      const matching = scopedPairs.find(pair => pair.runId === run.id && pair.sample === run.sample &&
        pair.version === run.version && pair.type === run.type && pair.unit === run.unit);
      const bias = matching ? matching.derived - matching.actual : null;
      display(ctx, scope, 'Kiểm định ' + run.id, ctx.project.name,
        panel('Nguồn và phép đo', detail(esc, [
          ['Ngày kiểm định', day(run.date)], ['Cặp mẫu', matching?.id], ['Mẫu', run.sample], ['Phiên bản đoạn', run.version],
          ['Loại phép đo', run.type], ['Đơn vị', run.unit], ['Dữ liệu khảo sát', run.source || 'Chưa có nguồn dữ liệu']
        ]) + (run.source ? '<div class="pad">' + button('Xem nhật ký dữ liệu', 'data-report-validation-source') + '</div>' : '')) +
        panel('Kết quả đối chiếu', matching ? detail(esc, [
          ['Số đo đối chứng', number.format(matching.actual) + ' ' + run.unit],
          ['Số đo suy ra', number.format(matching.derived) + ' ' + run.unit],
          ['Sai lệch (bias)', number.format(bias) + ' ' + run.unit],
          ['MAE', number.format(Math.abs(bias)) + ' ' + run.unit],
          ['RMSE', number.format(Math.abs(bias)) + ' ' + run.unit]
        ]) : '<p class="pad muted">Chưa có cặp phù hợp.</p>'));
      ctx.root.querySelector('[data-report-validation-source]')?.addEventListener('click', () =>
        ctx.go('audit', '', { ...scopeQuery(scope), aggregateType: 'SurveyDataVersion', aggregateId: run.source }));
      return;
    }
    const runPage = paged(ctx, 'runOffset', SUP.sorted(ctx,scopedRuns,'runs'), 2);
    const pairPage = paged(ctx, 'pairOffset', SUP.sorted(ctx,scopedPairs,'pairs'), 2);
    const runLink = item => button('Mở kết quả', 'data-report-run="' + (item.runId || item.id) + '"');
    display(ctx, scope, 'Kiểm định RPT-09', ctx.project.name,
      panel('Lần kiểm định', SUP.sortControl(ctx,'runs')+table(esc, ['Mã kiểm định', 'Ngày', 'Phiên bản đoạn', 'Phép đo', 'Chi tiết'],
        runPage.rows.map((item, index) => row([item.id, day(item.date), item.version, item.type], runPage.start + index, runLink(item))),
        'Chưa có lần kiểm định cho dự án này.') + runPage.controls) +
      panel('Cặp đối chiếu', SUP.sortControl(ctx,'pairs')+table(esc, ['Mã cặp', 'Mẫu', 'Phiên bản đoạn', 'Phép đo', 'Đối chứng', 'Suy ra', 'Chi tiết'],
        pairPage.rows.map((item, index) => row([item.id, item.sample, item.version, item.type,
          number.format(item.actual) + ' ' + item.unit, number.format(item.derived) + ' ' + item.unit],
        pairPage.start + index, runLink(item))), 'Chưa có cặp đối chiếu cho dự án này.') + pairPage.controls));
    bindPagination(ctx);
    ctx.root.querySelectorAll('[data-report-run]').forEach(control => control.addEventListener('click', () =>
      ctx.go('research', control.dataset.reportRun, scopeQuery(scope))));
  }


  function exportStatus(job) {
    if (job.checked && job.contentIssue) return [job.contentIssue === 'denied' ? 'Đã mất quyền tải' : 'Không tìm thấy tệp', 'bad'];
    if (job.status === 'SUCCEEDED' && job.expires < sampleToday) return ['Hết hạn', 'bad'];
    if (job.status === 'SUCCEEDED' && job.missing) return ['Hoàn tất, thiếu tài liệu', 'warn'];
    return [statusLabels[job.status], { QUEUED: 'warn', RUNNING: 'warn', SUCCEEDED: 'good', FAILED: 'bad' }[job.status]];
  }

  function pdfExample(job, projectId) {
    const lines = [
      'Ho so minh hoa ' + job.id, 'Du an ' + projectId,
      'Ky ' + job.scope.from + ' - ' + job.scope.to,
      'Doan tuyen ' + (job.scope.segments || 'Toan du an'), 'Han tai ' + job.expires
    ];
    const stream = 'BT /F1 12 Tf 17 TL 50 760 Td (' + lines.join(') Tj T* (') + ') Tj ET\n';
    const objects = [
      '<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
      '<< /Length ' + stream.length + ' >>\nstream\n' + stream + 'endstream',
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'
    ];
    let pdf = '%PDF-1.4\n';
    const locations = objects.map((object, index) => {
      const start = pdf.length;
      pdf += (index + 1) + ' 0 obj\n' + object + '\nendobj\n';
      return String(start).padStart(10, '0') + ' 00000 n \n';
    });
    return pdf + 'xref\n0 6\n0000000000 65535 f \n' + locations.join('') +
      'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + pdf.length + '\n%%EOF\n';
  }

  function zipExample(manifest) {
    const encoder = new TextEncoder();
    const name = encoder.encode('manifest.json');
    const content = encoder.encode(JSON.stringify(manifest, null, 2));
    let crc = 0xffffffff;
    for (const byte of content) {
      crc ^= byte;
      for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
    }
    crc ^= 0xffffffff;
    const central = 30 + name.length + content.length;
    const end = central + 46 + name.length;
    const zip = new Uint8Array(end + 22);
    const view = new DataView(zip.buffer);
    const word = (index, value) => view.setUint16(index, value, true);
    const dword = (index, value) => view.setUint32(index, value, true);
    dword(0, 0x04034b50);
    word(4, 20);
    word(12, 33);
    dword(14, crc);
    dword(18, content.length);
    dword(22, content.length);
    word(26, name.length);
    zip.set(name, 30);
    zip.set(content, 30 + name.length);
    dword(central, 0x02014b50);
    word(central + 4, 20);
    word(central + 6, 20);
    word(central + 14, 33);
    dword(central + 16, crc);
    dword(central + 20, content.length);
    dword(central + 24, content.length);
    word(central + 28, name.length);
    zip.set(name, central + 46);
    dword(end, 0x06054b50);
    word(end + 8, 1);
    word(end + 10, 1);
    dword(end + 12, end - central);
    dword(end + 16, central);
    return zip;
  }

  function manifestEntries(job, project) {
    return [
      ['Dự án', project], ['Kỳ báo cáo', periodText(job.scope)], ['Đoạn tuyến', job.scope.segments || 'Toàn dự án'],
      ['Định dạng', job.format], ['Mốc chụp dữ liệu', timeOfRead], ['Hạn tải', day(job.expires)],
      ['Tệp gốc', job.includeOriginalFiles ? 'Đã yêu cầu' : 'Không kèm'],
      ['Phần thiếu', job.missing || 'Không ghi nhận phần thiếu']
    ];
  }

  function downloadExample(ctx, job) {
    const pdf = job.format === 'PDF';
    const bytes = pdf ? pdfExample(job, ctx.projectId) : zipExample(Object.fromEntries(manifestEntries(job, ctx.project.name)));
    const url = URL.createObjectURL(new Blob([bytes], { type: pdf ? 'application/pdf' : 'application/zip' }));
    const link = ctx.root.ownerDocument.createElement('a');
    link.href = url;
    link.download = job.id + '.' + job.format.toLowerCase();
    ctx.root.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function createExport(ctx, scope, jobs) {
    const { esc } = ctx;
    if ((scope.routeVersionId || scope.segmentSetId) && !scope.segments) {
      ctx.toast('Chọn bộ phân đoạn và đoạn tuyến trước khi xuất hồ sơ theo phiên bản.');
      return;
    }
    let needsReview = ctx.state === 'conflict';
    ctx.modal('Xác nhận xuất hồ sơ', detail(esc, [
      ['Dự án', ctx.project.name], ['Kỳ báo cáo', periodText(scope)], ['Đoạn tuyến', scope.segments || 'Toàn dự án']
    ]) + '<form class="pad stack sup-reports-export-form">' +
      select(esc, 'Loại hồ sơ', 'kind', [['DOSSIER', 'Hồ sơ dự án'], ['TRAINING', 'Dữ liệu huấn luyện']], 'DOSSIER') +
      '<p class="small muted" data-training-note hidden>Chưa có nguồn nhãn được cấp quyền trong bản mẫu.</p>' +
      select(esc, 'Định dạng', 'format', [['PDF', 'PDF'], ['ZIP', 'ZIP']], 'PDF') +
      '<label class="line" data-original-row hidden><input name="originals" type="checkbox"> Kèm tệp gốc</label>' +
      '<p class="small" data-export-error role="alert" hidden></p><div class="line">' +
      '<button class="btn primary" type="submit">Tạo tác vụ</button>' + button('Hủy', 'data-cancel-export') + '</div></form>',
    (body, close) => {
      const form = body.querySelector('form');
      const { kind, format, originals } = form.elements;
      const submit = form.querySelector('[type="submit"]');
      const error = form.querySelector('[data-export-error]');
      const pdfOption = format.querySelector('[value="PDF"]');
      const sync = () => {
        const training = kind.value === 'TRAINING';
        if (training) format.value = 'ZIP';
        pdfOption.disabled = training;
        form.querySelector('[data-training-note]').hidden = !training;
        originals.disabled = format.value === 'PDF' || training;
        form.querySelector('[data-original-row]').hidden = originals.disabled;
        if (originals.disabled) originals.checked = false;
        submit.disabled = training;
      };
      sync();
      kind.addEventListener('change', sync);
      format.addEventListener('change', sync);
      body.querySelector('[data-cancel-export]').addEventListener('click', close);
      form.addEventListener('submit', event => {
        event.preventDefault();
        if (submit.disabled || kind.value !== 'DOSSIER') return;
        if (needsReview) {
          needsReview = false;
          error.textContent = 'Cần xác nhận lại phạm vi. Kiểm tra kỳ và đoạn tuyến rồi chọn Tạo tác vụ.';
          error.hidden = false;
          return;
        }
        submit.disabled = true;
        const job = {
          id: 'XH' + nextJob++, kind: kind.value, format: format.value, status: 'QUEUED',
          includeOriginalFiles: format.value === 'ZIP' && originals.checked, scope: { ...scope },
          created: sampleToday, expires: '2026-12-24', readError: ctx.state === 'read-error'
        };
        jobs.unshift(job);
        close();
        ctx.toast('Đã tiếp nhận tác vụ ' + job.id + '.');
        ctx.go('exports', job.id, scopeQuery(scope));
      });
    });
  }

  function renderExportDetail(ctx, scope, job) {
    const { esc } = ctx;
    let showManifest = false;
    function draw() {
      if (job.readError) {
        display(ctx, scope, 'Tác vụ ' + job.id, ctx.project.name, panel('Đã tiếp nhận yêu cầu',
          '<div class="pad stack" role="status"><p>Chưa đọc lại được trạng thái. Mã tác vụ ' + job.id + ' đã được giữ.</p><div>' +
          button('Đọc lại trạng thái', 'data-refresh-export') + '</div></div>'));
        ctx.root.querySelector('[data-refresh-export]').addEventListener('click', () => {
          job.readError = false;
          draw();
        });
        return;
      }
      const [status, tone] = exportStatus(job);
      const readable = job.status === 'SUCCEEDED' && !(job.checked && job.contentIssue);
      const ready = readable && job.expires >= sampleToday;
      const pending = job.status === 'QUEUED' || job.status === 'RUNNING';
      const actions = '<div class="line pad">' +
        (pending ? button('Cập nhật tiến trình', 'data-refresh-export') : '') +
        (readable ? button(showManifest ? 'Đóng danh mục tệp' : 'Xem danh mục tệp', 'data-export-manifest aria-expanded="' + showManifest + '"') : '') +
        (ready ? button('Tải tệp minh họa', 'data-download-export', true) : '') + '</div>';
      const manifest = showManifest && readable ? panel('Danh mục tệp', detail(esc, manifestEntries(job, ctx.project.name))) : '';
      display(ctx, scope, 'Tác vụ ' + job.id, ctx.project.name, panel('Trạng thái xuất hồ sơ', detail(esc, [
        ['Loại hồ sơ', 'Hồ sơ dự án'], ['Định dạng', job.format], ['Ngày tạo', day(job.created)],
        ['Kỳ báo cáo', periodText(job.scope)], ['Đoạn tuyến', job.scope.segments || 'Toàn dự án'],
        ['Hạn tải', job.status === 'SUCCEEDED' ? day(job.expires) : '—'],
        ...(job.missing ? [['Phần thiếu', job.missing]] : []),
        ...(job.status === 'FAILED' ? [['Kết quả', 'Tác vụ không tạo được tệp. Có thể tạo yêu cầu xuất mới.']] : []),
        ...(job.checked && job.contentIssue ? [['Kết quả', 'Đã đọc lại trạng thái và gỡ liên kết tải.']] : [])
      ]) + actions, pill(status, tone)) + manifest);
      ctx.root.querySelector('[data-refresh-export]')?.addEventListener('click', () => {
        job.status = job.status === 'QUEUED' ? 'RUNNING' : 'SUCCEEDED';
        if (job.status === 'SUCCEEDED' && job.includeOriginalFiles) job.missing = 'Tệp gốc chưa có trong bản minh họa';
        draw();
      });
      ctx.root.querySelector('[data-export-manifest]')?.addEventListener('click', () => {
        showManifest = !showManifest;
        draw();
        ctx.root.querySelector('[data-export-manifest]').focus();
      });
      ctx.root.querySelector('[data-download-export]')?.addEventListener('click', () => {
        if (job.contentIssue) {
          job.checked = true;
          showManifest = false;
          ctx.toast(job.contentIssue === 'denied' ? 'Quyền tải đã thay đổi.' : 'Không còn tìm thấy tệp xuất.');
          draw();
          return;
        }
        downloadExample(ctx, job);
      });
    }
    draw();
  }

  function renderExports(ctx, scope) {
    const jobs = projectJobs(ctx.projectId);
    if (ctx.id) {
      const job = jobs.find(entry => entry.id === ctx.id);
      if (!job) return missing(ctx, scope, 'Tác vụ xuất hồ sơ');
      renderExportDetail(ctx, scope, job);
      return;
    }
    const page = paged(ctx, 'offset', SUP.sorted(ctx,jobs), 5);
    display(ctx, scope, 'Xuất hồ sơ', ctx.project.name,
      panel('Kỳ và phạm vi xuất', scopeForm(ctx, scope, true)) +
      panel('Lịch sử xuất hồ sơ', SUP.sortControl(ctx)+table(ctx.esc, ['Tác vụ', 'Ngày tạo', 'Định dạng', 'Kỳ báo cáo', 'Trạng thái', 'Chi tiết'],
        page.rows.map((job, index) => row([job.id, day(job.created), job.format, periodText(job.scope), exportStatus(job)[0]],
          page.start + index, button('Mở', 'data-export-job="' + job.id + '" aria-label="Mở ' + job.id + '"'))),
        'Dự án này chưa có tác vụ xuất hồ sơ.') + page.controls),
      button('Tạo tác vụ xuất', 'data-create-export', true));
    ctx.root.querySelector('[data-create-export]').addEventListener('click', () => createExport(ctx, scope, jobs));
    ctx.root.querySelectorAll('[data-export-job]').forEach(control => control.addEventListener('click', () =>
      ctx.go('exports', control.dataset.exportJob, scopeQuery(scope))));
    bindPagination(ctx);
  }

  const pages = { reports: renderReports, audit: renderAudit, research: renderResearch, exports: renderExports };
  SUP.register(tabs.map(([page]) => page), ctx => {
    if (ctx.projectId === 'all' || !ctx.project) {
      ctx.root.innerHTML = ctx.chooseProject();
      return;
    }
    pages[ctx.page](ctx, readScope(ctx.params));
  });
})();
