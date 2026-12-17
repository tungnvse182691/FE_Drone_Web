// Splice this block into the preview's classic office script. The shell owns styles and events.
function overviewSection(title, action = '') {
  return `<div class="section-head"><h2>${title}</h2>${action}</div>`;
}

function overviewPanelLink(page, label, projectId, glyph = 'arrow-up-right') {
  return link(page, label + ' ' + icon(glyph), projectId, '', 'btn ghost');
}

function metricSummary(p) {
  const projectId = p.id;
  const { metrics } = summaries[projectId];
  // The preview refreshes the live counters from complete fixture sets.
  metrics[0] = inbox.filter(item => belongs(p, item.pid)).length;
  metrics[2] = crewPreview.results.filter(result =>
    belongs(p, result.project) && result.state === 'PENDING_PM').length;
  metrics[3] = jobs.filter(job =>
    belongs(p, job[0]) && job[1] === 'packages' && stillOpen(job)).length;

  const indicators = [
    ['Hồ sơ xác minh', 'queue', 'files'],
    ['Lỗi đã xác nhận', 'defects', 'map-pin'],
    ['Chờ hậu kiểm', 'results', 'clipboard-list'],
    ['Gói cần chỉnh sửa', 'packages', 'file-pen-line'],
  ];
  const tiles = indicators.map(([label, page, glyph], index) =>
    `<a href="${url(page, projectId)}"><span class="ico-box">${icon(glyph)}</span><strong>${metrics[index]}</strong><span>${label}</span>${icon('arrow-up-right')}</a>`);
  return `<nav class="panel office-metrics" aria-label="Chỉ số dự án">${tiles.join('')}</nav>`;
}

function progressLine(label, done, total, href, glyph) {
  const percentage = total ? Math.round(done / total * 100) : 0;
  const count = total ? `<strong>${done}</strong> / ${total}` : 'Chưa có việc';
  return `<a class="office-progress-row" href="${href}">
    <div class="between"><b>${icon(glyph)} ${label}</b><small>${count}</small></div>
    <div class="office-progress-track" aria-hidden="true"><span style="width:${percentage}%"></span></div>
  </a>`;
}

function projectBreakdown() {
  const rows = projects.map((project, index) => {
    const { id, name, code, length, end } = project;
    return `<a class="office-project-columns office-project-row" data-project-overview="${id}" href="${url('overview', id)}">
      ${pmStt(index)}<div><div class="line"><b>${esc(name)}</b><span class="mono">${code}</span></div><small>${length} <span>Bảo hành đến ${end}</span></small></div>
      <strong>${summaries[id].openDefects}<span class="office-visually-hidden"> lỗi đang mở</span></strong>${icon('chevron-right')}</a>`;
  });
  return `<section class="panel office-projects" data-pm-search="Tìm theo tên hoặc mã dự án" data-pm-rows=".office-project-row">
    ${overviewSection('Dự án đã bàn giao')}
    <div class="office-project-columns office-column-label">${officeSttHeading}<span>Dự án / Bảo hành</span><span>Lỗi đang mở</span><span></span></div>
    ${rows.join('')}</section>`;
}

function progressCard(p) {
  if (p.id === 'all') return projectBreakdown();

  const { submitted, tasks, ready, flights } = workload(p);
  const activity = [
    ['Đội đã nộp', submitted, tasks.length, 'crew', 'users'],
    ['Đợt bay đủ dữ liệu', ready, flights.length, 'drone', 'video'],
  ];
  const heading = overviewSection('Tiến độ công việc', overviewPanelLink('reports', 'Xem chỉ số', p.id));
  const rows = activity.map(([label, done, total, page, glyph]) =>
    progressLine(label, done, total, url(page, p.id), glyph));
  return `<section class="panel office-progress">${heading}
    ${rows.join('\n    ')}</section>`;
}

function officeMap(p) {
  const caption = p.id === 'all'
    ? 'Các vị trí lỗi đã xác nhận trên từng tuyến'
    : 'Tim tuyến và vị trí lỗi đã xác nhận';
  const heading = overviewSection('Bản đồ dự án', overviewPanelLink('map', 'Bản đồ tuyến', p.id));
  return `<section class="panel office-map">${heading}
    ${mapBlock(p.id)}<div class="map-caption">${caption}</div></section>`;
}

function overviewHeading(p) {
  const context = p.id === 'all'
    ? `<span>${icon('layers')} Chọn dự án để xem tiến độ và việc cần xử lý.</span>`
    : `<span>${icon('map-pin')} ${esc(p.route)}</span><span>${icon('clock-3')} Cập nhật lúc ${snapshotTime.format(summaries[p.id].updatedAt)}</span>`;
  return `<div class="page-head office-overview-head"><div><h1>Tổng quan điều hành</h1>
    <div class="line office-scope">${context}</div></div>
    <div class="line">${link('calendar', icon('calendar-days') + ' Lịch công việc', p.id)}<button class="btn primary" data-quick>${icon('plus')} Tạo công việc</button></div></div>`;
}

function overviewPriorities(p, queue) {
  const rows = queue.length
    ? officeCardHeading + queue.slice(0, 6).map((job, index) => workRow(job, index)).join('')
    : '<p class="empty">Bạn đã xử lý hết công việc ưu tiên.</p>';
  return `<section class="panel office-priorities"><div class="section-head"><div class="line"><h2>Việc cần xử lý</h2><span class="office-queue-count">${queue.length}<span class="office-visually-hidden"> việc</span></span></div>
      ${overviewPanelLink('notifications', 'Xem tất cả', p.id, 'arrow-right')}</div>
    ${rows}</section>`;
}

function overview(page, p) {
  const heading = overviewHeading(p);
  if (p.id === 'all') {
    return `${officeStyle}<div class="pm-office office-overview office-all">${heading}<div class="office-layout">${projectBreakdown()}${officeMap(p)}</div></div>`;
  }

  const queue = jobs.filter(job => belongs(p, job[0]) && stillOpen(job))
    .sort((first, second) => Number(second[5] === 'bad') - Number(first[5] === 'bad'));
  const metrics = metricSummary(p);
  const priorities = overviewPriorities(p, queue);
  const supportingPanels = officeMap(p) + progressCard(p);
  return `${officeStyle}<div class="pm-office office-overview">${heading}${metrics}
    <div class="office-layout">${priorities}
    <div class="stack">${supportingPanels}</div></div></div>`;
}
