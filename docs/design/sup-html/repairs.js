(() => {
  'use strict';

  const tabs = [['proposals', 'Duyệt kế hoạch'], ['acceptance', 'Nghiệm thu'], ['closed', 'Lịch sử']];
  const labels = {
    SUBMITTED: ['Chờ duyệt', 'warn'], RETURNED: ['Đã trả để chỉnh sửa', 'warn'],
    APPROVED: ['Chờ PM giao việc', ''], EXECUTION: ['Đang thi công và hậu kiểm', 'warn'],
    READY: ['Chờ xác nhận cuối', 'warn'], CLOSED: ['Đã nghiệm thu', 'good']
  };
  const kinds = { NORMAL: 'Sửa chữa thường', MIXED: 'Hỗn hợp', FAST: 'Chỉ Fast Track' };
  const defect = (id, code, name, location, method) => ({ id, code, name, location, method });
  const reports = [
    { id: 'PA107', reporter: 'Người báo A', defectId: 'D1', code: 'LO101' },
    { id: 'PA108', reporter: 'Người báo B', defectId: 'D1', code: 'LO101' },
    { id: 'PA109', reporter: 'Người báo A', defectId: 'D2', code: 'LO102' }
  ];
  const packages = [
    {
      id: 'GSC01', projectId: 'kenh-dong', title: 'Vá mặt đường đoạn chợ Kênh Đông', route: 'Đoạn chợ Kênh Đông',
      kind: 'MIXED', status: 'SUBMITTED', revision: 1, planVersion: 1, executionVersion: 1, round: 1, stage: 0,
      normal: [
        defect('D3', 'LO103', 'Nứt dọc', 'Km 1+240', 'Vệ sinh và trám kín khe nứt.'),
        defect('D4', 'LO104', 'Bong bật mặt đường', 'Km 1+380', 'Bóc lớp hư hỏng và thảm bù tại chỗ.')
      ],
      fast: [
        defect('D6', 'LO106', 'Ổ gà nhỏ', 'Km 1+520', 'Đã vá 0,24 m²'),
        defect('D7', 'LO107', 'Nứt ngang', 'Km 1+580', 'Đã trám 720 mm'),
        defect('D8', 'LO108', 'Bong tróc cục bộ', 'Km 1+620', 'Đã vá 0,12 m²')
      ], decisions: [], history: []
    },
    {
      id: 'GSC02', projectId: 'kenh-dong', title: 'Sửa mặt đường đoạn cầu Kênh Đông', route: 'Đoạn cầu Kênh Đông',
      kind: 'NORMAL', status: 'EXECUTION', revision: 1, planVersion: 1, executionVersion: 1, round: 1, stage: 0,
      normal: [
        defect('D1', 'LO101', 'Ổ gà', 'Km 0+680', 'Cắt mép, vá bằng bê tông nhựa.'),
        defect('D5', 'LO105', 'Nứt ngang', 'Km 0+940', 'Vệ sinh và trám khe ngang.')
      ], fast: [], decisions: [], history: [], reports
    },
    {
      id: 'GSC03', projectId: 'kenh-dong', title: 'Sửa nhanh đoạn cống Kênh Đông', route: 'Đoạn cống Kênh Đông',
      kind: 'FAST', status: 'READY', revision: 1, planVersion: 1, fast: [
        defect('D9', 'LO109', 'Ổ gà nhỏ', 'Km 2+140', 'Đã vá 0,30 m²'),
        defect('D10', 'LO110', 'Nứt ngang', 'Km 2+225', 'Đã trám 960 mm')
      ], history: []
    },
    {
      id: 'GSC04', projectId: 'ben-vam', title: 'Vá mặt đường đầu tuyến Bến Vàm', route: 'Tuyến Bến Vàm',
      kind: 'NORMAL', status: 'CLOSED', revision: 1, routeReleased: true,
      legacy: true, normal: [
        { ...defect('D11', 'LO111', 'Ổ gà', 'Km 0+320', 'Cắt mép và vá cục bộ.'), itemId: 'HM041' }
      ], fast: []
    }
  ];
  const drafts = new Map();
  const panel = (title, body) => '<section class="panel"><div class="section-head"><h2>' + title +
    '</h2></div><div class="pad stack">' + body + '</div></section>';
  const button = (action, title, primary = false) => '<button type="button" class="btn' +
    (primary ? ' primary' : '') + '" data-repairs-action="' + action + '">' + title + '</button>';
  const badge = status => '<span class="pill ' + labels[status][1] + '">' + labels[status][0] + '</span>';
  const note = text => '<p class="small muted">' + text + '</p>';
  const banner = (text, tone = 'warn') => '<p role="status" class="repairs-notice ' + tone + '">' + text + '</p>';
  const pageFor = pkg => {
    if (pkg.status === 'CLOSED') return 'closed';
    return ['SUBMITTED', 'RETURNED'].includes(pkg.status) ? 'proposals' : 'acceptance';
  };
  const fold = value => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/đ/g, 'd').trim();
  const draftKey = pkg => [pkg.projectId, pkg.id, pkg.revision].join('/');
  const normalRows = pkg => pkg.normal.map(row => pkg.revision === 1 ? row : {
    ...row, method: row.method + ' Bổ sung kiểm tra độ ổn định trước khi thi công.'
  });

  function table(headers, rows, caption) {
    return '<div class="table-wrap repairs-table" tabindex="0" role="region" aria-label="' + caption +
      '"><table><thead><tr><th scope="col" class="pm-stt-col">STT</th>' + headers.map(header =>
        '<th scope="col">' + header + '</th>').join('') + '</tr></thead><tbody>' +
      rows.map((cells, index) => '<tr><td class="pm-stt-col">' + (index + 1) + '</td>' +
        cells.map(cell => '<td>' + cell + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
  }

  function showList(ctx) {
    const { page, projectId, projects, root, params, esc } = ctx;
    const name = tabs.find(tab => tab[0] === page)[1];
    const query = (params.get('q') || '').trim();
    const status = params.get('status') || '';
    const kind = params.get('kind') || '';
    const statuses = {
      proposals: ['SUBMITTED', 'RETURNED'], acceptance: ['APPROVED', 'EXECUTION', 'READY'], closed: ['CLOSED']
    }[page];
    const projectName = pkg => projects.find(project => project.id === pkg.projectId)?.name || pkg.route;
    const hits = SUP.sorted(ctx,packages.filter(pkg => {
      const text = [pkg.id, projectName(pkg), pkg.title, pkg.route, ...(pkg.normal || []).map(row => row.code),
        ...pkg.fast.map(row => row.code)].join(' ');
      return (pkg.receipt?.previousPage || pageFor(pkg)) === page &&
        (projectId === 'all' || projectId === pkg.projectId) &&
        (!status || status === (pkg.receipt?.previousStatus || pkg.status)) &&
        (params.get('revision') !== 'new' || pkg.revision === 1) &&
        (params.get('revision') !== 'again' || pkg.revision > 1) &&
        (!kind || kind === pkg.kind) && fold(text).includes(fold(query));
    }));
    const options = (entries, current) => entries.map(([value, title]) =>
      '<option value="' + value + '"' + (current === value ? ' selected' : '') + '>' + title + '</option>').join('');
    const filters = '<form class="repairs-filter"><label class="field">Tìm hồ sơ' +
      '<input name="q" type="search" value="' + esc(query) + '" placeholder="Mã gói, mã lỗi hoặc tên tuyến"></label>' +
      '<label class="field">Loại gói<select name="kind"><option value="">Tất cả</option>' +
      options(Object.entries(kinds), kind) + '</select></label>' +
      '<label class="field">Trạng thái<select name="status"><option value="">Tất cả</option>' +
      options(statuses.map(value => [value, labels[value][0]]), status) + '</select></label>' +
      '<button class="btn" type="submit">Lọc</button>' + button('clear', 'Xóa lọc') + '</form>';
    const rows=hits.map(pkg=>({
      code:pkg.id,title:esc(pkg.title),scope:esc(pkg.route),
      info:esc(projectName(pkg))+' · '+kinds[pkg.kind]+' · Bản '+pkg.revision,
      photo:SUP.packagePhoto(pkg.id)?'<button class="ux-preview" aria-label="Xem ảnh '+pkg.id+'" data-ux-image>'+SUP.packagePhoto(pkg.id)+'</button>':'',
      badge:pkg.receipt?'<span class="pill warn">Chờ đọc lại</span>':badge(pkg.status),
      open:'<button type="button" class="btn" data-repairs-id="'+pkg.id+'" aria-label="Mở hồ sơ '+pkg.id+'">Mở</button>'
    }))
    root.innerHTML=ctx.head(name)+SUP.workList('gói sửa chữa',filters,rows,'Không có hồ sơ phù hợp trong phạm vi đang chọn.')

    const form = root.querySelector('form');
    form.addEventListener('submit', event => {
      event.preventDefault();
      ctx.patch({ q: form.elements.q.value.trim() || null, kind: form.elements.kind.value || null,
        status: form.elements.status.value || null });
    });
    root.querySelector('[data-repairs-action="clear"]').addEventListener('click',
      () => ctx.patch({ q: null, kind: null, status: null, revision: null }));
    root.querySelectorAll('[data-repairs-id]').forEach(element => {
      const pkg = hits.find(item => item.id === element.dataset.repairsId);
      element.addEventListener('click', () => ctx.go(page, pkg.id, { projectId: pkg.projectId }));
    });
  }

  function historyOfDecisions(ctx, pkg) {
    return pkg.decisions.map(entry => '<li>Lần trình ' + entry.revision + ' · ' +
      (entry.returned ? 'Đã trả để chỉnh sửa' : 'Đã duyệt') + '<ul>' + entry.results.map(result =>
        '<li>' + result.code + ' · ' + (result.decision === 'PASS' ? 'Đạt' : 'Trả lại · ' + ctx.esc(result.reason)) +
        '</li>').join('') + '</ul></li>').join('');
  }

  function proposal(ctx, pkg) {
    const prior = historyOfDecisions(ctx, pkg);
    if (pkg.status !== 'SUBMITTED') {
      return panel('Quyết định của Giám sát', '<ul class="repairs-log">' + prior + '</ul>' +
        (pkg.status === 'RETURNED' ? '<div class="line">' + button('resubmit', 'Xem lần PM trình lại') + '</div>' :
          '<div class="line">' + button('next-page', 'Mở nghiệm thu', true) + '</div>'));
    }
    const values = drafts.get(draftKey(pkg)) || {};
    const oldDrafts = [...drafts.entries()].filter(([key]) => key.startsWith(pkg.projectId + '/' + pkg.id + '/') &&
      key !== draftKey(pkg));
    const rows = normalRows(pkg).map(row => {
      const value = values[row.id] || {};
      const decision = value.decision || '';
      return [
        '<strong>' + row.code + ' · ' + row.name + '</strong><br>' + row.location,
        row.method,
        '<div class="repairs-choice" data-repairs-row="' + row.id + '">' +
        '<label class="field">Đánh giá ' + row.code + '<select name="decision" aria-describedby="repair-error-' + row.id +
        '"><option value="">Chọn đánh giá</option><option value="PASS"' + (decision === 'PASS' ? ' selected' : '') +
        '>Đạt</option><option value="RETURN"' + (decision === 'RETURN' ? ' selected' : '') + '>Trả lại</option></select></label>' +
        '<label class="field"' + (decision === 'RETURN' ? '' : ' hidden') + '>Lý do trả ' + row.code +
        '<textarea name="reason" rows="2" aria-describedby="repair-error-' + row.id + '">' +
        ctx.esc(value.reason || '') + '</textarea></label><p class="small bad" id="repair-error-' + row.id +
        '" role="alert" hidden></p></div>'
      ];
    });
    const older = prior || oldDrafts.length ? '<details><summary>Lần trình trước</summary>' +
      (prior ? '<ul class="repairs-log">' + prior + '</ul>' : '') +
      oldDrafts.map(([key, draft]) => '<p>Nháp lần trình ' + key.split('/').at(-1) + '</p><ul>' +
        pkg.normal.filter(row => draft[row.id]?.decision).map(row => '<li>' + row.code + ' · ' +
          (draft[row.id].decision === 'PASS' ? 'Đạt' : 'Trả lại · ' + ctx.esc(draft[row.id].reason.trim())) +
          '</li>').join('') + '</ul>').join('') + '</details>' : '';
    return panel('Đánh giá từng lỗi sửa chữa thường',
      note('Chấm mỗi lỗi một lần. Nếu có dòng bị trả lại, cả lần trình sẽ được trả.') + older +
      '<form data-repairs-decision class="stack">' + table(['Lỗi và vị trí', 'Phương án', 'Quyết định'], rows, 'Các lỗi cần duyệt') +
      '<div class="line"><button type="submit" class="btn primary">Xem lại quyết định</button></div></form>');
  }

  function readOnlyFast(pkg) {
    if (!pkg.fast.length) return '';
    return panel('Kết quả Fast Track đã được PM chấp nhận',
      table(['Lỗi và vị trí', 'Khối lượng', 'Bằng chứng'], pkg.fast.map(row => [
        '<strong>' + row.code + ' · ' + row.name + '</strong><br>' + row.location, row.method,
        '<button type="button" class="btn" data-repairs-photo="fast:' + row.id + '">Xem ảnh ' + row.code + '</button>'
      ]), 'Kết quả sửa nhanh') + note('Kết quả tham chiếu, chỉ xem.'));
  }

  function roundDetails(pkg, round, stage) {
    const closedRound = round < pkg.round;
    const required = round === 1 ? pkg.normal.length : 1;
    const received = stage === 0 ? 0 : stage === 1 ? 1 : required;
    const rows = round === 1 ? pkg.normal : pkg.normal.slice(0, 1);
    return '<p class="small">Đã nhận ' + received + '/' + required + ' kết quả cần có' +
      (received > 0 ? ' · Nộp lúc 17:20 ' + (round === 1 ? '16' : '17') + '/12/2026 (UTC+07) · Sau hạn 16:00' : '') + '</p>' +
      table(['Lỗi', 'Hậu kiểm của PM', 'Bằng chứng'], rows.map((row, index) => {
        let outcome = 'Chờ đội nộp';
        const hasEvidence = index < received;
        if (hasEvidence) {
          outcome = closedRound && index === 0 ? 'Yêu cầu làm lại · Mép vá chưa kín.' :
            closedRound || stage === 3 ? 'Đạt' : 'Chờ PM hậu kiểm';
        }
        return ['<strong>' + row.code + '</strong> · ' + row.name, outcome, hasEvidence ?
          '<button type="button" class="btn" data-repairs-photo="round-' + round + ':' + row.id +
          '">Xem ảnh ' + row.code + '</button>' : 'Chờ ảnh'];
      }), 'Kết quả vòng ' + round);
  }

  function acceptance(pkg) {
    if (pkg.kind === 'FAST') {
      return panel('Xác nhận gói chỉ Fast Track',
        '<p>Các lỗi đã được sửa và được PM chấp nhận. Gói có thể xác nhận ngay.</p>' +
        (pkg.status === 'READY' ? '<div class="line">' + button('sign', 'Xác nhận cuối', true) + '</div>' : ''));
    }
    const approved = pkg.status === 'APPROVED';
    const readiness = pkg.status === 'READY' || pkg.status === 'CLOSED';
    const steps = approved ? 'Xem khi PM giao cho Đội 02' :
      pkg.stage === 0 ? 'Xem khi đội nộp vòng ' + pkg.round :
        pkg.stage === 1 ? 'Xem khi đội nộp đủ kết quả' :
          pkg.round === 1 ? 'Xem khi PM yêu cầu làm lại' : 'Xem khi PM hậu kiểm đạt';
    return panel('Thi công và hậu kiểm',
      (approved ? '<p>Chờ PM giao gói cho đội thi công.</p>' :
        '<p><strong>Đội 02 · Vòng ' + pkg.round + '</strong></p>' +
        note('Giao việc ngày 14/12/2026. Bảo hành đến 15/12/2026. Gói đã giao trong hạn tiếp tục được xử lý. ' +
          (pkg.status === 'CLOSED' ? '' : 'Tuyến đang giữ cho gói sửa chữa.')) +
        roundDetails(pkg, pkg.round, pkg.stage)) +
      pkg.history.map(entry => '<details><summary>Vòng ' + entry.round + ' · ' + entry.event + '</summary>' +
        roundDetails(pkg, entry.round, entry.stage) + '</details>').join('') +
      (readiness ? '' : '<details class="repairs-sample"><summary>Diễn tiến minh họa của PM và đội</summary>' +
        '<div class="line">' + button('advance', steps) + '</div></details>') +
      (pkg.status === 'READY' ? banner('PM đã hậu kiểm đủ tất cả vòng.', 'good') +
        '<div class="line">' + button('sign', 'Xác nhận cuối', true) + '</div>' : ''));
  }

  function publication(pkg) {
    if (!pkg.reports) return '';
    return panel('Tiến độ công bố theo phản ánh',
      table(['Phản ánh', 'Người báo', 'Lỗi liên kết', 'Trạng thái'], pkg.reports.map(report => [
        '<strong>' + report.id + '</strong>', report.reporter, report.code,
        published(pkg, report) ? '<span class="pill good">Đã sửa xong</span>' :
          '<span class="pill warn">' + (report.defectId === 'D2' ? 'Chờ xử lý' : 'Đang sửa chữa') + '</span>'
      ]), 'Trạng thái từng phản ánh') +
      '<div class="line">' + button('reporter', 'Xem theo người báo') + '</div>');
  }

  function published(pkg, report) {
    return pkg.status === 'CLOSED' && [...pkg.normal, ...pkg.fast].some(row => row.id === report.defectId);
  }

  function reporterPreview(ctx, pkg) {
    ctx.modal('Góc nhìn người báo · Minh họa', '<div class="stack">' +
      '<label class="field">Người xem<select><option value="Người báo A">Người báo A</option>' +
      '<option value="Người báo B">Người báo B</option></select></label><div class="stack" data-repairs-reports></div></div>',
    body => {
      const select = body.querySelector('select');
      const view = body.querySelector('[data-repairs-reports]');
      function showReports() {
        view.innerHTML = pkg.reports.filter(report => report.reporter === select.value).map(report =>
          '<section class="repairs-report"><h3>' + report.id + ' · ' + report.code + '</h3>' +
          (published(pkg, report) ? '<p class="good">Đã sửa xong</p>' + photoMarkup(report.code, 'after') :
            '<p>' + (report.defectId === 'D2' ? 'Chờ xử lý' : 'Đang sửa chữa') + '</p>') + '</section>').join('');
      }
      select.addEventListener('change', showReports);
      showReports();
    });
  }

  SUP.packagePhoto=id=>{
    const pkg=packages.find(p=>p.id===id)
    const code=pkg?.normal?.[0]?.code||pkg?.fast?.[0]?.code
    if(!code)return ''
    const index=[...code].reduce((sum,c)=>sum+c.charCodeAt(0),0)%samplePhotos.length
    return `<img loading="lazy" src="${samplePhotos[index]}" alt="${id} · Hiện trường ${code}">`
  }

  function photoMarkup(code, source) {
    const index = source === 'after' ? 1 : source === 'round-1' ? 0 :
      [...code].reduce((sum, char) => sum + char.charCodeAt(0), 0) % samplePhotos.length;
    return '<figure class="repairs-evidence"><img src="' + samplePhotos[index] + '" alt="' +
      (source === 'after' ? 'Ảnh minh họa sau sửa ' : 'Ảnh hiện trường minh họa ') + code +
      '"><figcaption class="small muted">' + (source === 'after' ? 'Ảnh sau sửa · ' : 'Ảnh kết quả · ') +
      code + ' · Minh họa</figcaption></figure>';
  }

  function openPhoto(ctx, pkg, reference) {
    const [source, id] = reference.split(':');
    const row = (source === 'fast' ? pkg.fast : pkg.normal).find(item => item.id === id);
    if (!row) return;
    ctx.modal('Bằng chứng · ' + row.code,
      '<div class="stack" data-repairs-photo-view>' +
      (ctx.state === 'photo-error' ? banner('Chưa đọc được ảnh hiện trường.') +
        '<div class="line">' + button('read-photo', 'Thử đọc ảnh lại') + '</div>' : photoMarkup(row.code, source)) +
      '</div>', body => {
        body.querySelector('[data-repairs-action="read-photo"]')?.addEventListener('click', () => {
          body.querySelector('[data-repairs-photo-view]').innerHTML = photoMarkup(row.code, source);
        });
      });
  }

  function legacyDetail(pkg, item) {
    if (!item) {
      return panel('Hạng mục đã nghiệm thu',
        table(['Hạng mục', 'Lỗi', 'Vị trí', 'Thao tác'], pkg.normal.map(row => [
          row.itemId, row.code + ' · ' + row.name, row.location,
          '<button type="button" class="btn" data-repairs-item="' + row.itemId + '">Mở hạng mục</button>'
        ]), 'Hạng mục cũ'));
    }
    return panel('Hạng mục ' + item.itemId, '<p><strong>' + item.code + ' · ' + item.name + '</strong> · ' +
      item.location + '</p><p>' + item.method + '</p><details><summary>Lịch sử hạng mục</summary>' +
      '<p>Vòng 1 · PM hậu kiểm đạt, Giám sát đã nghiệm thu.</p></details><div class="line">' +
      '<button type="button" class="btn" data-repairs-photo="round-1:' + item.id + '">Xem bằng chứng</button></div>');
  }

  function confirm(ctx, title, summary, label, apply) {
    ctx.modal(title, '<div class="stack">' + summary + '<div class="line">' +
      button('cancel', 'Quay lại') + button('apply', label, true) + '</div></div>', (body, close) => {
      body.querySelector('[data-repairs-action="cancel"]').addEventListener('click', close);
      const commit = body.querySelector('[data-repairs-action="apply"]');
      commit.addEventListener('click', () => {
        if (commit.disabled) return;
        commit.disabled = true;
        close();
        apply();
      });
    });
  }

  function finish(ctx, pkg, versionField, expected, apply, success) {
    if (pkg.pendingConflict || pkg.receipt) return;
    if (pkg[versionField] !== expected || (ctx.state === 'conflict' && !pkg.conflictSeen)) {
      pkg.pendingConflict = versionField;
      render(ctx);
      ctx.root.querySelector('[data-repairs-action="reload-conflict"]').focus();
      return;
    }
    const previousPage = pageFor(pkg);
    const previousStatus = pkg.status;
    apply();
    if (ctx.state === 'read-error') pkg.receipt = { previousPage, previousStatus, success };
    else ctx.toast(success);
    render(ctx);
    ctx.root.focus({ preventScroll: true });
  }

  function bindDecision(ctx, pkg, form) {
    const key = draftKey(pkg);
    const values = drafts.get(key) || {};
    const expected = pkg.planVersion;
    const revision = pkg.revision;
    const controls = [...form.querySelectorAll('[data-repairs-row]')].map(group => {
      const select = group.querySelector('select');
      const textarea = group.querySelector('textarea');
      const error = group.querySelector('[role="alert"]');
      function clearError() {
        error.hidden = true;
        select.removeAttribute('aria-invalid');
        textarea.removeAttribute('aria-invalid');
      }
      function save() {
        values[group.dataset.repairsRow] = { decision: select.value, reason: textarea.value };
        drafts.set(key, values);
        textarea.closest('label').hidden = select.value !== 'RETURN';
        clearError();
      }
      select.addEventListener('change', save);
      textarea.addEventListener('input', save);
      return { group, select, textarea, error };
    });
    form.addEventListener('submit', event => {
      event.preventDefault();
      const ids = controls.map(({ group }) => group.dataset.repairsRow);
      const missing = pkg.normal.filter(row => !ids.includes(row.id));
      let firstInvalid;
      const results = [];
      controls.forEach(({ group, select, textarea, error }) => {
        const id = group.dataset.repairsRow;
        const row = pkg.normal.find(item => item.id === id);
        const decision = select.value;
        const reason = textarea.value.trim();
        const badReason = decision === 'RETURN' && (!reason || reason.length > 2000);
        let message = '';
        if (!row || ids.indexOf(id) !== ids.lastIndexOf(id)) message = 'Mỗi lỗi chỉ được chấm một lần.';
        else if (!['PASS', 'RETURN'].includes(decision)) message = 'Chọn Đạt hoặc Trả lại cho lỗi này.';
        else if (badReason) message = 'Nhập lý do từ 1 đến 2.000 ký tự.';
        error.hidden = !message;
        error.textContent = message;
        select.removeAttribute('aria-invalid');
        textarea.removeAttribute('aria-invalid');
        if (message) {
          const invalid = badReason ? textarea : select;
          invalid.setAttribute('aria-invalid', 'true');
          firstInvalid ||= invalid;
          return;
        }
        results.push({ defectId: id, code: row.code, decision, ...(decision === 'RETURN' ? { reason } : {}) });
      });
      if (missing.length) ctx.toast('Thiếu dòng đánh giá ' + missing.map(row => row.code).join(', ') + '.');
      if (firstInvalid || missing.length) {
        firstInvalid?.focus();
        return;
      }
      const returnedCount = results.filter(result => result.decision === 'RETURN').length;
      const returned = returnedCount > 0;
      confirm(ctx, 'Kiểm tra quyết định ' + pkg.id,
        '<p>Lần trình ' + revision + ' · ' + (results.length - returnedCount) + ' đạt · ' + returnedCount + ' trả lại</p>' +
        '<ul class="repairs-log">' + results.map(result => '<li>' + result.code + ' · ' +
          (result.decision === 'PASS' ? 'Đạt' : 'Trả lại · ' + ctx.esc(result.reason)) + '</li>').join('') +
        '</ul>' + (returned ? banner('Toàn bộ lần trình sẽ được trả để PM chỉnh sửa.') : ''),
        returned ? 'Trả lại lần trình' : 'Duyệt lần trình',
        () => finish(ctx, pkg, 'planVersion', expected, () => {
          pkg.decisions.push({ revision, results, returned });
          drafts.delete(key);
          pkg.status = returned ? 'RETURNED' : 'APPROVED';
          pkg.planVersion += 1;
        }, returned ? 'Đã trả lại lần trình.' : 'Đã duyệt kế hoạch.'));
    });
  }

  function bindDetail(ctx, pkg) {
    const { root } = ctx;
    const gotoCurrent = () => ctx.go(pageFor(pkg), pkg.id, { projectId: pkg.projectId });
    const actions = {
      'next-page': gotoCurrent,
      resubmit() {
        pkg.revision += 1;
        pkg.planVersion += 1;
        pkg.status = 'SUBMITTED';
        render(ctx, banner('PM đã trình lại. Hãy đánh giá từng lỗi trên lần trình mới.'));
        root.focus({ preventScroll: true });
      },
      advance() {
        if (pkg.status === 'APPROVED') pkg.status = 'EXECUTION';
        else if (pkg.stage === 0 && pkg.round === 1) pkg.stage = 1;
        else if (pkg.stage < 2) pkg.stage = 2;
        else if (pkg.round === 1) {
          pkg.history.push({ round: 1, stage: 2, event: 'Có lỗi phải làm lại' });
          pkg.round = 2;
          pkg.stage = 0;
        } else {
          pkg.stage = 3;
          pkg.status = 'READY';
        }
        pkg.executionVersion += 1;
        render(ctx, '', 'advance');
      },
      sign() {
        if (pkg.status !== 'READY') return;
        const onlyFast = pkg.kind === 'FAST';
        const versionField = onlyFast ? 'planVersion' : 'executionVersion';
        const expected = pkg[versionField];
        const review = onlyFast ? { planRevisionId: pkg.revision } : { planRevisionId: pkg.revision, round: pkg.round };
        confirm(ctx, 'Xác nhận cuối ' + pkg.id, '<p>' + pkg.title + '</p><p>Lần trình ' + review.planRevisionId +
          (onlyFast ? ' · Chỉ Fast Track' : ' · Vòng ' + review.round + ' · PM đã hậu kiểm đủ') +
          '</p><p>Các phản ánh đủ điều kiện sẽ được cập nhật sau khi xác nhận.</p>',
        'Xác nhận nghiệm thu', () => finish(ctx, pkg, versionField, expected, () => {
          pkg.status = 'CLOSED';
          pkg.routeReleased = !onlyFast;
          pkg[versionField] += 1;
        }, 'Đã xác nhận nghiệm thu.'));
      },
      'reload-conflict'() {
        pkg[pkg.pendingConflict] += 1;
        delete pkg.pendingConflict;
        pkg.conflictSeen = true;
        if (pkg.status === 'SUBMITTED') pkg.revision += 1;
        render(ctx, banner(pkg.status === 'SUBMITTED' ?
          'Đã đọc lần trình mới. Bản nháp cũ được giữ trong Lần trình trước. Hãy chấm lại từng lỗi.' :
          'Đã đọc hồ sơ mới nhất. Hãy kiểm tra lại và xác nhận lần nữa.'));
        root.focus({ preventScroll: true });
      },
      'reload-receipt'() {
        const success = pkg.receipt.success;
        delete pkg.receipt;
        ctx.toast(success);
        render(ctx, banner('Đã đọc lại hồ sơ.', 'good'));
        root.focus({ preventScroll: true });
      },
      reporter: () => reporterPreview(ctx, pkg)
    };
    root.querySelectorAll('[data-repairs-action]').forEach(element => {
      element.addEventListener('click', actions[element.dataset.repairsAction]);
    });
    root.querySelectorAll('[data-repairs-photo]').forEach(element => {
      element.addEventListener('click', () => openPhoto(ctx, pkg, element.dataset.repairsPhoto));
    });
    root.querySelectorAll('[data-repairs-item]').forEach(element => {
      element.addEventListener('click', () => ctx.go('closed', pkg.id,
        { projectId: pkg.projectId, itemId: element.dataset.repairsItem }));
    });
    const form = root.querySelector('[data-repairs-decision]');
    if (form) bindDecision(ctx, pkg, form);
  }

  function render(ctx, message = '', focusAction = '') {
    const { root, page, id, projectId, params } = ctx;
    if (['denied', 'empty', 'loading'].includes(ctx.state)) return;
    if (!id) {
      showList(ctx);
      return;
    }
    const pkg = packages.find(item => item.id === id && (projectId === 'all' || item.projectId === projectId));
    const itemId = params.get('itemId');
    const item = itemId && pkg?.legacy ? pkg.normal.find(row => row.itemId === itemId) : null;
    if (!pkg || (itemId && !item)) {
      root.innerHTML = ctx.head('Hồ sơ sửa chữa') + '<section class="panel empty">' +
        'Không tìm thấy hồ sơ trong phạm vi đang chọn.</section>';
      return;
    }
    const status = pkg.receipt?.previousStatus || pkg.status;
    const approvedProposal = page === 'proposals' && pkg.status === 'APPROVED' && pkg.decisions.length;
    let content;
    if (pkg.receipt) {
      content = panel('Đọc lại hồ sơ', banner('Đã ghi nhận thao tác. Chưa đọc lại được hồ sơ mới nhất.') +
        '<div class="line">' + button('reload-receipt', 'Thử đọc lại', true) + '</div>');
    } else if (pkg.pendingConflict) {
      content = panel('Hồ sơ đã thay đổi', banner('Có phiên bản mới. Đọc lại trước khi tiếp tục.') +
        '<div class="line">' + button('reload-conflict', 'Đọc hồ sơ mới nhất', true) + '</div>');
    } else if (page === 'proposals' && (pageFor(pkg) === page || approvedProposal)) {
      content = proposal(ctx, pkg) + readOnlyFast(pkg);
    } else if (pkg.legacy) {
      content = legacyDetail(pkg, item);
    } else if (pageFor(pkg) === 'proposals' || page === 'proposals' || (page === 'closed' && pkg.status !== 'CLOSED')) {
      content = panel('Vị trí hồ sơ', '<p>Hồ sơ hiện ở mục ' + tabs.find(tab => tab[0] === pageFor(pkg))[1] +
        '.</p><div class="line">' + button('next-page', 'Mở đúng mục', true) + '</div>');
    } else {
      const earlier = pkg.decisions?.length ? panel('Lịch sử duyệt kế hoạch', '<ul class="repairs-log">' +
        historyOfDecisions(ctx, pkg) + '</ul>') : '';
      content = acceptance(pkg) + readOnlyFast(pkg) + publication(pkg) + earlier;
    }
    const closeout = status === 'CLOSED' ? panel('Kết quả xác nhận',
      banner(pkg.routeReleased ? 'Đã nhả tuyến sau nghiệm thu.' : 'Gói chỉ Fast Track không giữ tuyến khi thi công.', 'good') +
      (page !== 'closed' ? '<div class="line">' + button('next-page', 'Mở lịch sử', true) + '</div>' : '')) : '';
    const project = ctx.projects.find(entry => entry.id === pkg.projectId);
    root.innerHTML = ctx.head(pkg.id + ' · ' + pkg.title, [project?.name, pkg.route].filter(Boolean).join(' · ')) +
      ctx.tabs(tabs) + '<div class="repairs stack">' + message + '<div class="line">' +
      badge(status) + '<span class="pill">' + kinds[pkg.kind] + '</span>' +
      (pkg.legacy ? '<span class="pill">Hồ sơ cũ</span>' : '<span class="small muted">Lần trình ' +
        (pkg.receipt ? 'đã ghi nhận' : pkg.revision) + '</span>') + '</div>' +
      closeout + content + '</div>';
    bindDetail(ctx, pkg);
    if (focusAction) {
      const next = root.querySelector('[data-repairs-action="' + focusAction + '"]');
      if (next) {
        next.closest('details').open = true;
        next.focus();
      } else root.querySelector('[data-repairs-action="sign"]')?.focus();
    }
  }

  // Embedded, illustrative photos reused from the approved PM preview.
  const samplePhotos = [
    "data:image/webp;base64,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",
    "data:image/webp;base64,UklGRjIOAABXRUJQVlA4ICYOAAAQWACdASpAAbQAPtFiqVGoJSOnojcLgQAaCWlqFzA8uaB/A1QcoCntwtJLq1E9s7OSX/1f3uZx/uT+GsAxZk3rwf//qARJCJxLVHEBxub/MG0BeJHW26EUKgN1W5HLo6X99UqYurfJ7XF/PGE7i9BO0MzyCW4Ct3BFS/zqaUpfmD7f9MHlvMYWm4Sk5kU5EsYbuhcbRxvpcFbuqJbw7qbi+K2IBTJF9ncn/2vf8/9g4ICaC3DdbTapd0N3mQuLvV7K7j4hQ+119J/1mP/RyCr4wEQhZIt6uwhozq7kautBS7PxuUrZ0roE6f3I1Hm8vW9MxBbgFPG6lVHvhDK1OgVg1wU3lkHaFPery8d3FU7QWF6qdbCUW84subJRmRto7pbrzSVSGCpZ8HnMEq8HRCGmIYFwSnhuwjpCgS0MKQU5Psdp8KzmVNirhS/+ILklc6PBN/HZDL4UM9N9dmTemyzTANOZR+iujNgFDSHFnXRt441HktXxEAiTvmo0aWMogILCuwZt1xfB9gsJBS7mJLN9ku4EiPTBS21DX96OlbM16jHIzklOJk7YrBXU/qkXpomWWyn6JOupBmfLoEqZO2j8kYARvlwgtyNANyONNA3HqYPH3AvFcirhMnBsOog0FnsrSH2XLP65pGmpPMbN/xI5hIrv3TcKVpauViK8ZAzyEC7SRH26LHwDG+LMo0TxUcad0JpwY38FnDVnc3PjywpUU85C9ji3WI7r9h+JJwxnY5TCwjlcz7AEp9WjO4qZoe0YwPyM66s2dlldVM2sRJt5PQtHzJ5LMxH0AiuYXBk/SRLivVY2ythaEjCnrioCHLTT783vBY+ClP+QZxgSbcMPS67sUo5/8i55unFrxdTL6P/AhlKkya632hr167hcHGDMljCVRijs+XFt+iBQojLgFx76Qe/OpkUDXqRnRUiwCfyxj1WOB/GyAAD+upxIreJQ+DjnyO80px2KLTqDX2fEpHDZsEB2LuVEhWoufEvyvZ2o4I+/TifSoQbcVW0KCGZqu9PfEBqsx4A4Ojg+KAaD41DjVHhJmV4lS7eZbffgb+csiBHX/hNqSQeHrOV1TQvbW8lP1ZRz2RHQDWG4/dDzCpopb3Huzb9VRjq4G9lIRk3x8WH+kc+nnmy8yx/nUCbDWn0kuJcpDNqojAZXxbQbkyC9wA1vN4gy80RkhAcUgGPQYKMurAzbJViviMCg3G+MrsXIyLSDH45HRGmd9rFEllEM2cQKGFgHhKJlG8R+OlrO2t39iIxKjSZ4+GtI2EEc+Dc9lq0i/EhEzcGNqXwS/DDHyXgE9UHuejVdMmOFefOFnpq6vOOnfNaYVM4Z9hUtp1WqqtMoTBH3ziqMYLLs6leZHHCFNFmNjMyUVdMiSqTExijsxjCUVSeSPtV+k2TE4kJYcX9LvjT0JGNedKVBNH2g1vMbyoPHHqPO4/ozRNIa4iTad4vnhRAd4cL2nwIRqAlFK1rixKGsSZe397NCv0/suHXqYP2aDhZ5q0gHCnoqe7g2I20Jphi81mpJX1tigToz2WE/xX48t7rtkCz6QCE9vn8TlfoWE4yuOySypP2vyakTL6QHNuePpLWnAOD0K7zM2UMENfKZ9Wx7Fa58y5Z+KV5HTSQYJfZ5C8CCln4fU7V8CKaBd0NoRpUG9HOtv48VWWLxzH9dFLGGT/87Q71x/MH76rJR/DWxiGeGRHPd0u3EUuSmw8/DKLdR6DlusMuYt4dYs2n7HP/YdAWUWs4HaNDVUh4AT/z2Hz2vqjYoXB2RTqPLg8LhGw1JuxVYKuR948i2hBtiGZDIpE4vA0OtvbW0sFVcRQU5ZrDE6xGZBmwi2X1fBAoSHVfkhpfTXz6grb7Gni8gF6iBuolMV4GldH+x+B6k8gvod/PK00dDOcFx2l+tmwWWEHr6LHlT/dU833Ii746zN6BJJuymYFplRTaCdNDX7PV3IOzmkiZNPZZTK3wbfn5gI/F2g9b+/wJkpVKK0tOfldcU81MZUtoEu5XTaZMfUN/2iF8Eb1n5C78LUKkHQeffj9PIjvGbLar/gSrgOoEYhElby15UsSdA1Cm9qh2p+zE2toHoLny8fSycYbPeFvHsyj/wz9h1ohCSBn7d/m5dkLAjv6zjQSRtoYmYvCLeoQvdsxV5P44nhg+cGS6O/q4G74R82wp7V7/Xvp75ht3BderFyAUoKoXjUescxtGzT6mFRBo93bAYSuppLPPJcomxUBh/PUMwPOBveMLqd4JaB5LTFLYQgtX6h9W+ofwpRTvuPLYZg/TTnEkqirbzVoKR5k5GcMBXL+OcBiI1ZezoGi1Djh7Zb4U0vQp/RzP28yHIciqm5DjgwhS213XBHhMdtY3tHmi6pQT5kfIaBWn49uV63XmB6HmI83bD1dzdK7+K+lyLWxmXBz33PkOo+RNTPbVZIB4LTV8VJnfld+cbMuHPDE7nnaHrLmybdbI1xyWnY0qaHYxyIPGCFFAeGIKGl/4aUUZ7Mer+veJKNZNcBfgRuFqet6DDTIBThWLo8Y7cVhgToGDyS3lhvBQuA7sVPYZs4kJkCLGsIaQQlHd5Ycb0mVtUrfeLtJio9Cu7s0M8EdpagfE2Jh3SnMhQdWfM4IPLBNnVGvYcoTmlzwHzVanoOj9I6hfnNpUxtawVruQ5bSNTvLlIAqpPxDmkUCeylFaq2twcZQs5uhSmH/Jzg47QdXE5lMZODUpYpnJiK0O1jCiCrr7wzAvmT8IwpkJ2U+57AIwH0w2o2AylmRUtXp3pRXsCS7EuG9IiGmiuQP/EiplAxFLFhp27U5FUc4BB9qCo82F+V12oViyu6kKoCfe0bF6CXVbBDcM2k/DVfFls9HgpbZ851JgME+gvVSVjzAVcrx9ILZIov/l2py6ZGT7iVWroBDHh2+u9Ir5TJBziPyI34rcO8Lt+Wbx/qYLJqjUMrCMoUp5RqgPtWmORZowXy2cyqNjIFc3DxTauDCkdH9PnxTPUXT7uP8bbiOA9jJHXfd4JEtXwBtcYXJu7r5tQ9j2Oh5CpHcerIqXIA8pf0wMHI0UY1Z1av7BRkSAeSidIkrsi4J7k8AByp8Uh8jgAyejozMpqFqXd2tUVTKIcvaEkaV24nyl+o5Z9qs1LszbTlQVhxRh9LqRPK2zhY3Y+FB35zTBRCTJpetKaFGk3Md0WXmGBGEpT0R0AHsQk2WTMrXw6+gJeQ4JW1/V6MaOSQ7nsEoggspgPsa1ouZCfJhbOSX4cv3u41w7HnZdQ5gGfhvgylY1ug2v9XdbEup6a8yVidPMQF6oxI61K1cpcU5xUO1TlwAbIUtvBWBlweyE8y1EmAwTw8+UvEgNyKz/fCHCOZ5kQ6hjAIh9TakEZoaWxQ7ViceDZFBWrg9T2JXtitk7U7ESSN4d0TSLsT0yH3tivDwJYF7v/gIuDidqbRWe0GIMXqzNAfGdh28gCVb54TjrTceFtzzYJ9fZg9tvmp4Ka2Joo4SHrle4l6mVHXYqNuO72fUbepg4ELjjaJVwjr5unzI9b9HqpmxLAXe9WrN90Dny8xQ9P7cUdjfLL+v3cj/uq/hBCVml2CJVQTiObXebYgm3lE/WCxr58pkrsqQ0GcBjh4y+APMSdDdB7QwEbuIYULJZfEIHuHpb5qHd0nQwnRh7XuEOsPkHIgTmoBqGwHljCQy57eHDQhqUb/7l7gOLl+InKqqMDEsolxOAKQKrKc2mR+0x+bgn/JzU6wzS2wn0UpdrY/sIORHf5/n/NkUW9NiheyvlYwu028+fVXOF5DLmyyA3gwABG+T4kcUJq4ivULAZWFeQqPG1zTEclWNLHFGwgjiu9xlkiag81NxRfYR0Ww7ZfQkHxvTm03jiRFDjKY2lsBUh4WNwGOp+dy7gkri5o41J1flnDxi7/BIgc1PDH6yRXmm5vttYzQh2G2rvmtVdiPRCPzbs0ia10N/DiYMyEFVpX6jOXGzsHQ/FpAheu5+cj1NvUr3N4RCUjIj0v63v5X1CMIe9jcYjl8MX67p1QOU2Bc17EW5Pwv4vXAwLfZmGk89K+nZ6ChUg3GyZ9sS8w+0sd3HbEbPN1Mx+KbQHStSo3TwLzLlILHEg4gudruqDNyVdpDrlU9ONje1ekModnqbKvHBRBkoZcmQWF1GrSlRWglgtMIREgP/Kw/MmrJXTeR90b/8WZ5wZ3gErC/gQfUFPH44gGigh9dMys9tGC2gk9r264Di4+fGpJgcuRd55Zkx7o88TG+ulOPRiobFrjZlRGDdz0HEQLRweJJHconYRTrRchbt5lJR6hhrdl8X0lWibIBT6Csix4i7fX/G6KWIEwtiL6B9sf2U1ejP0ly2e0GcGJLfWx5wl4VJ3//NvCFl7JGfX1XC3eDZJRUK4PWkpyHKOkDHX4K9VeeESHQkdK3jAWzOUYeDblmwhcBeId69n1dK7dyp/MlxdW0dXICVZxGA+0AFa0R5TxMHAwJSpEJRMYI3p4ka/0yRxHOnP24cUHGIH08MB1GiA4MkfCMFPhDA93lVH9Va3XjWUc2FsyUpBBerrMsUK0Ahi3QVhMqOe3j6JjJ4B8PEoDtzVbIniVvqJsVWyE0Hw4a/xqHEhEaYQ/jp/GHCRhCJHlb7KndUpfuTGoVvKKy5L6ktoy7uXnT08MLUXXz1OPvlBs4EHr0BBvtYjb+fB1BGhGkUYec1fcNGjhAMWYAQOzLxSg+HJ5S8QGgpuyEmmjsQID7DEGWnBtlShwBEjbu7gNYBisrQ+55KEathAFrZrJ7t+4w6yWGTZUNmitaR24nUDGG42oUPk5DtuzCpJDeN/FFr5UNcygoDI+hZkSrxV5wAAA",
    "data:image/webp;base64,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"
];

  SUP.bridgeClosed = () => packages.some(p => p.id === 'GSC02' && p.status === 'CLOSED' && !p.receipt);
  SUP.repairQueue = scope => packages.filter(p => (!scope || p.projectId === scope) &&
    ['SUBMITTED','READY'].includes(p.receipt?.previousStatus || p.status))
    .map(p => ({id:p.id, projectId:p.projectId, revision:p.revision, status:p.receipt?.previousStatus || p.status}));
  SUP.register(['proposals', 'acceptance', 'closed'], render);
})();
