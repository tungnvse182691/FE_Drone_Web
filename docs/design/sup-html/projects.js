'use strict';

(() => {
  const initialDay = '2026-12-17';
  const staff = [
    { id: 'PM101', name: 'Nguyễn Minh Khôi', role: 'PM' },
    { id: 'PM102', name: 'Trần Hoài Nam', role: 'PM' },
    { id: 'PM103', name: 'Phạm Thanh Vy', role: 'PM' },
    { id: 'CR101', name: 'Lê Văn Dũng', role: 'Crew' },
    { id: 'OP101', name: 'Võ Quốc Anh', role: 'Operator' },
    { id: 'CR102', name: 'Đặng Bảo Linh', role: 'Crew' }
  ];
  const managers = staff.filter(person => person.role === 'PM');
  const personName = id => staff.find(person => person.id === id)?.name ?? 'Chưa phân công';
  const roles = { PM: 'PM chính', Crew: 'Crew', Operator: 'Operator' };
  const projectStatus = { warranty: 'Đang bảo hành', closed: 'Hết bảo hành' };
  const reviewStatus = { SUBMITTED: 'Chờ duyệt', REJECTED: 'Đã trả lại', CONFIRMED: 'Đã xác nhận' };
  const uid = number => `9b75be70-53b1-448f-8d1c-${String(number).padStart(12, '0')}`;
  const records = new Map();
  const clock = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short' });
  const normalize = value => String(value ?? '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd');
  const displayDate = date => date ? date.split('-').reverse().join('/') : '—';
  const button = (label, attributes, primary = false) =>
    `<button type="button" class="btn${primary ? ' primary' : ''}" ${attributes}>${label}</button>`;
  const notice = (message, tone = 'warn') => `<p class="sup-project-notice ${tone}" role="status">${message}</p>`;
  const fields = items => `<dl class="sup-project-facts">${items.map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('')}</dl>`;
  const table = (headers, rows) => `<div class="table-wrap"><table><thead><tr><th scope="col" class="pm-stt-col">STT</th>${headers.map(label => `<th scope="col">${label}</th>`).join('')}</tr></thead>
    <tbody>${rows.map((cells, index) => `<tr><td class="pm-stt-col">${index + 1}</td>${cells.map(cell => `<td>${cell}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  const section = (title, body, action = '') =>
    `<section class="panel"><div class="section-head"><h2>${title}</h2>${action}</div>${body}</section>`;
  const options = (entries, selected) => entries.map(([id, label]) =>
    `<option value="${id}"${id === selected ? ' selected' : ''}>${label}</option>`).join('');
  const managerOptions = selected => options([['', 'Chọn PM đủ điều kiện'], ...managers.map(pm => [pm.id, pm.name])], selected);
  const pages = [['projects', 'Danh mục'], ['alignment', 'Tuyến và hình học'], ['members', 'Nhân sự dự án']];
  const tabs = ctx => ctx.tabs(pages);

  // Cặp điểm [kinh độ, vĩ độ] và định danh chỉ dùng cho bản HTML.
  const eastLine = [[106.683,10.763],[106.6917,10.7664],[106.7000,10.7700],[106.7042,10.7722],[106.7109,10.7757],[106.716,10.7775]];
  const westLine = [[106.6812,10.7956],[106.687,10.7987],[106.6933,10.8012],[106.7003,10.8033],[106.712,10.807]];
  const northLine = [[106.304, 10.731], [106.307, 10.734], [106.312, 10.735], [106.317, 10.738]];
  const eastHold = { id: '60000000-0000-4000-8000-000000000101', code: 'NV101' };
  const fixtures = {
    'kenh-dong': { line: eastLine, pm: 'PM101', locality: 'Kênh Đông', handover: '2026-09-21', end: '2027-09-21' },
    'ben-vam': { line: westLine, pm: 'PM102', locality: 'Bến Vàm', handover: '2026-07-15', end: '2027-07-15' },
    'an-phu': { line: northLine, pm: 'PM103', locality: 'An Phú', handover: '2025-11-30', end: '2026-11-30' }
  };

  function makeVersion(number, version, points, widths) {
    const length = Math.round(stations(points).at(-1));
    return {
      id: uid(number), setId: uid(number + 100), version, points,
      segments: widths.map((width, index) => ({
        id: uid(number), from: Math.round(index * length / widths.length),
        to: Math.round((index + 1) * length / widths.length), width
      }))
    };
  }

  function branch(version) {
    const points=[...version.points.slice(0,3),[106.7021,10.7741],[106.7064,10.7785]];
    const length=Math.round(stations(points).at(-1));
    return {...version,points,segments:[{...version.segments[0],to:1500},
      {id:uid(982),from:1500,to:length,width:5.5}]};
  }
  function seed(project) {
    const fixture = fixtures[project.id];
    if (!fixture || records.has(project.id)) return;
    const index = Object.keys(fixtures).indexOf(project.id) + 1;
    const record = {
      ...project, ...fixture, sectionId: uid(100 + index), stableVersion: null, revision: 1, pmRevision: 1,
      description: '', srid: '32648', pdf: `Ban-giao-${project.code}.pdf`,
      assignments: [{ person: fixture.pm, from: fixture.handover }], routes: [],
      crew: [{ person: 'CR101', from: fixture.handover }, { person: 'OP101', from: fixture.handover },
        { person: 'CR102', from: fixture.handover, to: '2026-12-01' }]
    };
    if (project.id !== 'an-phu') {
      const current = makeVersion(201 + index, 2, fixture.line, [6, 9, 7]);
      const older = makeVersion(211 + index, 1, fixture.line.slice(0, -1), [6, 7]);
      if(project.id==='kenh-dong'){
        current.segments[0].to=current.segments[1].from=1500;
        current.segments[1].to=current.segments[2].from=2700;
      }
      record.stableVersion = current;
      record.routes.push({ id: uid(index), name: project.route, versions: [current, older], task: project.id === 'kenh-dong' ? eastHold : null });
      if (project.id === 'kenh-dong') {
        record.routes.push({ id: uid(12), name: 'Nhánh giao Kênh Đông', versions: [branch(current), branch(older)], task: eastHold });
      }
    }
    if (project.id !== 'ben-vam') {
      record.submission = { id: uid(300 + index), revision: 1, content: 1, status: 'SUBMITTED',
        points: fixture.line, widths:[6,9,7], from: initialDay, author: fixture.pm, readiness: true, previous: '', review: '' };
    }
    records.set(project.id, record);
  }

  const projectState = record => record.end < initialDay ? 'closed' : 'warranty';
  const currentManager = (record, day = initialDay) =>
    record.assignments.find(item => item.from <= day && (!item.to || day < item.to));
  const dateFrom = ctx => {
    const instant = Date.parse(ctx.params.get('at') ?? '');
    return Number.isFinite(instant) ? clock.format(instant) : initialDay;
  };
  const projectDate = ctx => ctx.params.get('at');
  const scope = record => fixtures[record.id] ? { projectId: record.id } : { projectId: 'all', record: record.id };
  const pageScope = (ctx, record) => ({ ...scope(record), ...(projectDate(ctx) ? { at: projectDate(ctx) } : {}) });
  const recordFor = ctx => records.get(ctx.projectId !== 'all' ? ctx.projectId : ctx.params.get('record'));
  const missing = (ctx, title) => {
    ctx.root.innerHTML = ctx.head(title) + `<section class="panel empty">${notice('Hồ sơ không tồn tại hoặc nằm ngoài dự án đang chọn.')}${button('Quay lại', 'data-pr-back')}</section>`;
    ctx.root.querySelector('[data-pr-back]').onclick = () => ctx.back();
  };
  const writeReady = ctx => ctx.params.get('permission') !== 'read-only';
  const writeNotice = ctx => writeReady(ctx) ? '' : notice('Bạn có quyền xem hồ sơ này.');
  const feedback = (container, message, tone = 'bad') => {
    const target = container.querySelector('[data-pr-feedback]');
    target.className = `sup-project-notice ${tone}`;
    target.textContent = message;
    target.hidden = !message;
  };

  function filters(ctx, selectors, placeholder) {
    const q = ctx.params.get('q') ?? '';
    return `<form data-pr-filters class="line sup-project-filters">
      <label class="field">Tìm kiếm<input type="search" name="q" value="${ctx.esc(q)}" placeholder="${placeholder}"></label>
      ${selectors.map(([name, label, list]) => `<label class="field">${label}<select name="${name}">${options(list, ctx.params.get(name) ?? '')}</select></label>`).join('')}
      <button type="submit" class="btn">Áp dụng</button>${button('Xóa lọc', 'data-pr-clear')}
    </form>`;
  }

  function bindFilters(ctx) {
    const form = ctx.root.querySelector('[data-pr-filters]');
    if (!form) return;
    form.onsubmit = event => {
      event.preventDefault();
      ctx.patch(Object.fromEntries([...new FormData(form)].map(([name, value]) => [name, value.trim() || null])));
    };
    form.querySelector('[data-pr-clear]').onclick = () => {
      ctx.patch(Object.fromEntries([...new FormData(form)].map(([name]) => [name, null])));
    };
  }

  function bindLinks(ctx, record) {
    ctx.root.querySelectorAll('.sup-tabs a').forEach((link, index) => {
      if (fixtures[record.id] || index === 0) return;
      link.href += `${link.href.includes('?') ? '&' : '?'}record=${encodeURIComponent(record.id)}`;
    });
    ctx.root.querySelectorAll('[data-pr-page]').forEach(control => {
      control.onclick = () => ctx.go(control.dataset.prPage, control.dataset.prId ?? '', pageScope(ctx, record));
    });
  }

  function pendingReceipt(ctx, record) {
    if (!record.receipt) return '';
    return `<div class="sup-project-receipt" role="status">${notice(record.receipt, 'good')}
      ${record.readPending ? `${notice('Đã ghi nhận thao tác. Chưa đọc lại được hồ sơ.', 'warn')}${button('Thử đọc lại', 'data-pr-read')}` : ''}
    </div>`;
  }

  function bindReceipt(ctx, record) {
    const retry = ctx.root.querySelector('[data-pr-read]');
    if (retry) retry.onclick = () => {
      record.readPending = false;
      render(ctx);
    };
  }

  function saved(ctx, record, message) {
    record.receipt = message;
    record.readPending = ctx.state === 'read-error';
    ctx.toast(message);
  }

  function projectList(ctx) {
    const q = normalize(ctx.params.get('q'));
    const status = ctx.params.get('status');
    const visible = SUP.sorted(ctx,[...records.values()].filter(record => (
      (ctx.projectId === 'all' || record.id === ctx.projectId) &&
      (!status || projectState(record) === status) &&
      normalize(`${record.name} ${record.code} ${record.route}`).includes(q)
    )));
    const rows=visible.map((record,i)=>`<button class="work-row" data-pr-open="${ctx.esc(record.id)}">
    <span class="pm-stt">${String(i+1).padStart(2,'0')}</span><span class="office-work-copy"><b>${ctx.esc(record.name)}</b>
    <small>${ctx.esc(record.code)} · ${ctx.esc(record.route || 'Chưa có tuyến')}</small><small>PM · ${personName(currentManager(record,dateFrom(ctx))?.person)}</small>
    <small>Bảo hành đến ${displayDate(record.end)}</small></span>
    <span class="office-work-status">${projectStatus[projectState(record)]}</span>${ctx.icon('chevron-right')}</button>`).join('')
    ctx.root.innerHTML = '<div class="pm-office office-catalog">'+ctx.head('Danh mục dự án', '', writeReady(ctx) ? button('Tạo dự án', 'data-pr-create', true) : '') +
      '<div class="office-layout">'+section('Dự án', filters(ctx, [['status', 'Tình trạng', [['', 'Tất cả'], ...Object.entries(projectStatus)]]], 'Tên, mã dự án hoặc tuyến') +
      (rows ? '<div class="office-column-label office-card-heading">STT</div>'+rows : '<p class="empty">Không có dự án phù hợp.</p>')) + SUP.routeMap(visible,ctx.esc)+'</div></div>'
    ctx.root.querySelectorAll('[data-line]').forEach(b=>b.onclick=()=>ctx.go('alignment',b.dataset.line,scope(records.get(b.dataset.scope))))
    bindFilters(ctx);
    ctx.root.querySelectorAll('[data-pr-open]').forEach(control => {
      control.onclick = () => {
        const record = records.get(control.dataset.prOpen);
        ctx.go('projects', record.id, scope(record));
      };
    });
    ctx.root.querySelector('[data-pr-create]')?.addEventListener('click', () => createProject(ctx));
  }

  function createProject(ctx) {
    const labels = ['Thông tin', 'PDF bàn giao', 'PM chính', 'Xem lại'];
    const draft = { code: '', name: '', handover: '', end: '', pdf: '', pm: '' };
    let step = 0;
    ctx.modal('Tạo dự án', '', (body, close) => {
      const steps = [
        () => `<div class="form-grid">
          <label class="field">Mã dự án<input required name="code" maxlength="40" value="${ctx.esc(draft.code)}"></label>
          <label class="field">Tên dự án<input required name="name" maxlength="150" value="${ctx.esc(draft.name)}"></label>
          <label class="field">Ngày bàn giao<input required type="date" name="handover" value="${draft.handover}"></label>
          <label class="field">Hết hạn bảo hành<input required type="date" name="end" value="${draft.end}"></label>
        </div>`,
        () => `<label class="field">PDF bàn giao<input type="file" name="file" accept=".pdf,application/pdf"${draft.pdf ? '' : ' required'}></label>
          ${draft.pdf ? `<p class="good">${ctx.esc(draft.pdf)} · Đã kiểm tra trong bản mẫu</p>` : '<p class="muted small">Chọn tệp PDF để tiếp tục.</p>'}`,
        () => `<label class="field">PM chính<select required name="pm">${managerOptions(draft.pm)}</select></label>`,
        () => fields([['Mã dự án', ctx.esc(draft.code)], ['Tên dự án', ctx.esc(draft.name)], ['Bàn giao', displayDate(draft.handover)],
          ['Hết hạn bảo hành', displayDate(draft.end)], ['PDF bàn giao', ctx.esc(draft.pdf)], ['PM chính', personName(draft.pm)]])
      ];

      function paint() {
        body.innerHTML = `<form class="stack sup-project-form"><ol class="sup-project-steps">${labels.map((label, i) =>
          `<li${i === step ? ' aria-current="step"' : ''}>${label}</li>`).join('')}</ol>
          <h3>${labels[step]}</h3>${steps[step]()}<p data-pr-feedback role="status" hidden></p>
          <div class="actions">${step ? button('Bước trước', 'data-pr-prev') : button('Hủy', 'data-pr-cancel')}
          <button type="submit" class="btn primary">${step === 3 ? 'Xác nhận tạo' : 'Tiếp tục'}</button></div></form>`;
        const form = body.querySelector('form');
        form.querySelector('[data-pr-cancel]')?.addEventListener('click', close);
        form.querySelector('[data-pr-prev]')?.addEventListener('click', () => {
          retainValues(form);
          step -= 1;
          paint();
        });
        form.onsubmit = event => {
          event.preventDefault();
          advance(form);
        };
      }

      function retainValues(form) {
        for (const [name, value] of new FormData(form)) {
          if (name !== 'file') draft[name] = value.trim();
        }
      }

      async function validatePdf(form) {
        const input = form.elements.file;
        const file = input.files[0];
        if (!file) return Boolean(draft.pdf);
        draft.pdf = '';
        const submit = form.querySelector('[type="submit"]');
        submit.disabled = true;
        try {
          const header = await file.slice(0, 5).text();
          if (!form.isConnected) return false;
          if (!/\.pdf$/i.test(file.name) || header !== '%PDF-') {
            feedback(form, 'Tệp bàn giao phải là PDF hợp lệ.');
            return false;
          }
          if (ctx.state === 'photo-error' && !form.dataset.retried) {
            form.dataset.retried = 'true';
            feedback(form, 'Chưa kiểm tra được PDF. Tệp đã chọn được giữ lại. Bấm Tiếp tục để thử lại.');
            return false;
          }
          draft.pdf = file.name;
          return true;
        } catch {
          if (form.isConnected) feedback(form, 'Không đọc được tệp đã chọn. Hãy chọn lại PDF.');
          return false;
        } finally {
          submit.disabled = false;
        }
      }

      async function advance(form) {
        retainValues(form);
        if (step === 0 && (!draft.code || !draft.name || draft.end < draft.handover)) {
          feedback(form, 'Nhập mã, tên dự án và ngày hết bảo hành bằng hoặc sau ngày bàn giao.');
          return;
        }
        if ((step === 0 || step === 3) && [...records.values()].some(record => normalize(record.code) === normalize(draft.code))) {
          feedback(form, 'Mã dự án đã được sử dụng. Quay về bước Thông tin để đổi mã.');
          return;
        }
        if (step === 1 && !(await validatePdf(form))) return;
        if (step < 3) {
          step += 1;
          paint();
          body.querySelector('input, select, button')?.focus();
          return;
        }
        const id = uid(1000 + records.size);
        const record = { ...draft, id, route: '', locality: '', description: '', srid: '32648',
          revision: 1, pmRevision: 1, routes: [], crew: [], assignments: [{ person: draft.pm, from: draft.handover }] };
        records.set(id, record);
        saved(ctx, record, 'Đã tạo dự án trong bản mẫu.');
        close();
        ctx.go('projects', id, scope(record));
      }
      paint();
      body.querySelector('input')?.focus();
    });
  }

  function editProject(ctx, record) {
    const formHtml = `<form class="stack sup-project-form">
      <label class="field">Tên dự án<input name="name" value="${ctx.esc(record.name)}" required maxlength="150"></label>
      <label class="field">Mô tả<textarea name="description" maxlength="500">${ctx.esc(record.description)}</textarea></label>
      <div class="form-grid"><label class="field">Hệ tọa độ kỹ thuật<select name="srid">
      ${options([['32648', 'WGS 84 / UTM 48N'], ['32649', 'WGS 84 / UTM 49N']], record.srid)}</select></label>
      <label class="field">Hết hạn bảo hành<input type="date" name="end" value="${record.end}" min="${record.handover}" required></label></div>
      <p data-pr-feedback role="status" hidden></p><div class="actions">${button('Hủy', 'data-pr-cancel')}
      <button class="btn primary" type="submit">Lưu thay đổi</button></div></form>`;
    versionedForm(ctx, 'Cập nhật dự án', formHtml, {
      version: () => record.revision,
      concurrentUpdate: () => { record.revision += 1; },
      latest: () => `Phiên bản ${record.revision} · ${record.name} · Bảo hành đến ${displayDate(record.end)}.`,
      apply(data) {
        if (!data.name.trim()) return 'Vui lòng nhập tên dự án.';
        Object.assign(record, { name: data.name.trim(), description: data.description.trim(), srid: data.srid, end: data.end });
        record.revision += 1;
        const ref = ctx.projects.find(p => p.id === record.id);
        if (ref) ref.name = record.name;
        saved(ctx, record, 'Đã cập nhật dự án.');
      }
    });
  }

  function versionedForm(ctx, title, html, action) {
    let expectedVersion = action.version();
    let forceConflict = ctx.state === 'conflict';
    ctx.modal(title, html, (body, close) => {
      const form = body.querySelector('form');
      const submit = form.querySelector('[type="submit"]');
      form.querySelector('[data-pr-cancel]').onclick = close;
      const readLatest = submit.insertAdjacentElement('beforebegin', submit.cloneNode());
      readLatest.type = 'button';
      readLatest.textContent = 'Đọc lại và đối chiếu';
      readLatest.hidden = true;
      readLatest.onclick = () => {
        expectedVersion = action.version();
        feedback(form, `${action.latest()} Kiểm tra lại nội dung đã nhập trước khi xác nhận.`, 'warn');
        readLatest.hidden = true;
        submit.hidden = false;
        submit.focus();
      };
      form.onsubmit = event => {
        event.preventDefault();
        if (submit.hidden) return;
        if (forceConflict) {
          action.concurrentUpdate();
          forceConflict = false;
        }
        if (action.version() !== expectedVersion) {
          feedback(form, 'Phiên bản đang mở đã cũ. Nội dung đã nhập được giữ lại.');
          readLatest.hidden = false;
          submit.hidden = true;
          readLatest.focus();
          return;
        }
        const issue = action.apply(Object.fromEntries(new FormData(form)));
        if (issue) {
          feedback(form, issue);
          return;
        }
        close();
        render(ctx);
      };
    });
  }

  function warranty(ctx, record) {
    versionedForm(ctx, 'Thêm bảo hành', `<form class="stack sup-project-form">
      <p>${ctx.esc(record.name)} · Bàn giao ${displayDate(record.handover)}</p>
      <label class="field">Phạm vi<select name="scope"><option value="project">Toàn dự án</option>
      ${record.stableVersion ? '<option value="section">Đoạn đường đã công bố · '+ctx.esc(record.route)+'</option>' : ''}</select></label>
      <label class="field">Ngày bắt đầu<input type="date" name="start" min="${record.handover}" value="${record.handover}" required></label>
      <label class="field">Ngày hết hạn<input type="date" name="end" required></label>
      <label class="field">Điều khoản<textarea name="terms"></textarea></label>
      <p data-pr-feedback role="status" hidden></p><div class="actions">${button('Hủy','data-pr-cancel')}
      <button type="submit" class="btn primary">Lưu bảo hành</button></div></form>`, {
      version: () => record.revision, concurrentUpdate: () => record.revision++,
      latest: () => 'Bảo hành dự án đến ' + displayDate(record.end),
      apply(data) {
        if(data.end < data.start) return 'Ngày hết hạn không được trước ngày bắt đầu.';
        (record.warranties ||= []).push({...data, sectionId:data.scope==='section'?record.sectionId:null});
        if(data.scope==='project') record.end=data.end;
        record.revision++;
        saved(ctx,record,'Đã thêm bảo hành.');
      }
    });
  }

  function projectDetail(ctx, record) {
    const pm = currentManager(record, dateFrom(ctx));
    const future = record.assignments.find(item => item.from > dateFrom(ctx));
    ctx.root.innerHTML = ctx.head(record.name, record.code,
      writeReady(ctx) ? button('Cập nhật dự án', 'data-pr-edit') : '') + tabs(ctx) + pendingReceipt(ctx, record) +
      `<div class="sup-project-columns">
        ${section('Hồ sơ bàn giao', fields([['Tuyến', ctx.esc(record.route || 'Chưa có tuyến')],
          ['Địa bàn', ctx.esc(record.locality || 'Chưa cập nhật')], ['Bàn giao', displayDate(record.handover)],
          ['Hồ sơ PDF', ctx.esc(record.pdf)], ['Mô tả', ctx.esc(record.description || '—')]]))}
        ${section('Bảo hành và vòng đời', fields([['Tình trạng', projectStatus[projectState(record)]], ['Hết hạn bảo hành', displayDate(record.end)],
          ['Phạm vi', 'Dự án'], ['Tuyến đã công bố', String(record.routes.length)],
          ...(record.warranties || []).map(w=>[w.sectionId?'Đoạn đường':'Toàn dự án',displayDate(w.start)+' – '+displayDate(w.end)+' '+ctx.esc(w.terms)])]),
          writeReady(ctx) ? button('Thêm bảo hành','data-pr-warranty') : '')}
        ${section('Phân công dự án', fields([['PM chính', personName(pm?.person)], ['Hiệu lực từ', displayDate(pm?.from)],
          ...(future ? [['Phân công tiếp theo', `${personName(future.person)} · ${displayDate(future.from)}`]] : [])]),
          button('Nhân sự dự án', 'data-pr-page="members"'))}
        ${section('Tuyến và hình học', `<div class="pad">${record.routes.length ? `${record.routes.length} tuyến đã công bố.` : 'Chưa có tuyến đã công bố.'}
          ${record.submission ? `<p class="muted small">Hồ sơ hình học · ${reviewStatus[record.submission.status]}</p>` : ''}</div>`,
          button('Xem tuyến', 'data-pr-page="alignment"'))}
      </div>`;
    bindLinks(ctx, record);
    bindReceipt(ctx, record);
    ctx.root.querySelector('[data-pr-warranty]')?.addEventListener('click', () => warranty(ctx, record));
    ctx.root.querySelector('[data-pr-edit]')?.addEventListener('click', () => editProject(ctx, record));
  }

  function assignManager(ctx, record) {
    const upcoming = record.assignments.find(item => item.from > initialDay);
    const incumbent = currentManager(record);
    const formHtml = `<form class="stack sup-project-form">
      ${fields([['PM đang phụ trách', personName(incumbent?.person)], ['Hiệu lực từ', displayDate(incumbent?.from)],
        ...(upcoming ? [['Đã lên lịch', `${personName(upcoming.person)} · ${displayDate(upcoming.from)}`]] : [])])}
      <label class="field">PM chính mới<select required name="pm">${managerOptions(upcoming?.person ?? '')}</select></label>
      <label class="field">Ngày hiệu lực (giờ Việt Nam)<input required type="date" name="from" min="${initialDay}" value="${upcoming?.from ?? initialDay}"></label>
      <label class="field">Lý do thay đổi<textarea name="reason" required maxlength="1000"></textarea></label>
      <p data-pr-feedback role="status" hidden></p>
      <div class="actions">${button('Hủy', 'data-pr-cancel')}<button type="submit" class="btn primary">Xác nhận phân công</button></div></form>`;
    versionedForm(ctx, 'Phân công PM chính', formHtml, {
      version: () => record.pmRevision,
      concurrentUpdate: () => { record.pmRevision += 1; },
      latest: () => `Hồ sơ phân công phiên bản ${record.pmRevision} · PM hiện tại ${personName(currentManager(record)?.person)}.`,
      apply(data) {
        if (!data.reason.trim()) return 'Nhập lý do thay đổi.';
        if (incumbent?.person === data.pm && !upcoming) return 'Người này đang phụ trách dự án.';
        if (data.from < initialDay) return 'Chọn ngày hiệu lực từ ngày làm việc hiện tại.';
        const assignments = record.assignments.filter(item => item.from < data.from && item.from <= initialDay);
        if (assignments.length) assignments.at(-1).to = data.from;
        assignments.push({ person: data.pm, from: data.from, reason: data.reason.trim() });
        record.assignments = assignments;
        record.pmRevision += 1;
        saved(ctx, record, `Đã phân công ${personName(data.pm)} từ ${displayDate(data.from)}.`);
      }
    });
  }

  function members(ctx, record) {
    const day = dateFrom(ctx);
    const pm = currentManager(record, day);
    const next = record.assignments.find(item => item.from > day);
    const q = normalize(ctx.params.get('q'));
    const role = ctx.params.get('role');
    const history = ctx.params.get('status') === 'history';
    const all = [...record.assignments, ...record.crew].map(item => ({
      ...item, staff: staff.find(person => person.id === item.person)
    }));
    const rows = SUP.sorted(ctx,all.filter(item => (history ? Boolean(item.to && item.to <= day) : (!item.to || day < item.to)) &&
      (!role || item.staff.role === role) && normalize(`${item.staff.name} ${item.staff.id}`).includes(q))).map(item => [
      `<strong>${item.staff.name}</strong><br><span class="muted">${item.staff.id}</span>`, roles[item.staff.role],
      displayDate(item.from), displayDate(item.to),
      `<span class="pill ${item.from > day ? 'warn' : history ? '' : 'good'}">${item.from > day ? 'Chờ hiệu lực' : history ? 'Đã kết thúc' : 'Hiện hành'}</span>`
    ]);
    const boundary = next?.from ?? record.assignments.at(-1)?.from ?? initialDay;
    const midnight = Date.parse(`${boundary}T00:00:00+07:00`);
    ctx.root.innerHTML = ctx.head('Nhân sự dự án', record.name,
      writeReady(ctx) ? button('Phân công PM chính', 'data-pr-assign', true) : '') + tabs(ctx) + pendingReceipt(ctx, record) +
      section('PM chính', fields([['Đang phụ trách', personName(pm?.person)], ['Ngày đang xem (Việt Nam)', displayDate(day)],
        ['Phân công tiếp theo', next ? `${personName(next.person)} · ${displayDate(next.from)}` : '—']]) +
        `<div class="pad line"><span class="muted small">Kiểm tra mốc 00:00 ngày ${displayDate(boundary)} (giờ Việt Nam)</span>
        ${button('Trước 1 giây', 'data-pr-clock="-1000"')}${button('Tại 00:00', 'data-pr-clock="0"')}
        ${projectDate(ctx) ? button('Ngày mặc định', 'data-pr-clock="reset"') : ''}</div>`) +
      section('Danh bạ dự án', filters(ctx, [['role', 'Vai trò', [['', 'Tất cả'], ...Object.entries(roles)]],
        ['status', 'Phân công', [['', 'Hiện hành và sắp tới'], ['history', 'Lịch sử']]]], 'Tên hoặc mã nhân sự') +
        (rows.length ? table(['Họ tên', 'Vai trò', 'Hiệu lực từ', 'Kết thúc', 'Trạng thái'], rows) :
          '<p class="empty">Không có phân công phù hợp.</p>'), button('Hồ sơ dự án', `data-pr-page="projects" data-pr-id="${ctx.esc(record.id)}"`)) +
      writeNotice(ctx);
    bindFilters(ctx);
    bindLinks(ctx, record);
    bindReceipt(ctx, record);
    ctx.root.querySelectorAll('[data-pr-clock]').forEach(control => {
      control.onclick = () => ctx.patch({ at: control.dataset.prClock === 'reset' ? null :
        new Date(midnight + Number(control.dataset.prClock)).toISOString() });
    });
    ctx.root.querySelector('[data-pr-assign]')?.addEventListener('click', () => assignManager(ctx, record));
  }

  function localPoints(points) {
    const [longitude, latitude] = points[0];
    const metersPerLongitude = 111320 * Math.cos(latitude * Math.PI / 180);
    return points.map(([lon, lat]) => [(lon - longitude) * metersPerLongitude, (latitude - lat) * 111320]);
  }

  function distances(points) {
    let distance = 0;
    return points.map(([x, y], i) => {
      if (i) distance += Math.hypot(x - points[i - 1][0], y - points[i - 1][1]);
      return distance;
    });
  }

  function stations(points) {
    return distances(localPoints(points));
  }

  SUP.road=(route,version=route.versions[0])=>({
    id:route.id,name:route.name,points:version.points,segments:version.segments
  })
  // Place sample defects by their declared station on the sample route.
  SUP.samplePoint=(route,station)=>{
    const cumulative=stations(route.points),last=cumulative.at(-1)
    const m=station*last/route.segments.at(-1).to
    const i=cumulative.findIndex(v=>v>=m)
    if(i<1)return null
    const k=(m-cumulative[i-1])/(cumulative[i]-cumulative[i-1])
    return route.points[i].map((v,j)=>route.points[i-1][j]*(1-k)+v*k)
  }
  function mapGraphic(road) {
    const {points}=road
    if(!points||points.length<2)return '<p class="empty">Chưa đủ điểm để hiển thị bản đồ.</p>'
    return SUP.map({routes:[road],pins:[[points[0],'A'],[points.at(-1),'B']]})
  }

  function alignment(ctx, record) {
    if (ctx.id) {
      const route = record.routes.find(item => item.id === ctx.id);
      if (!route) return missing(ctx, 'Tuyến và hình học');
      return routeDetail(ctx, record, route);
    }
    const locked = ctx.params.get('locked');
    const q = normalize(ctx.params.get('q'));
    const rows = SUP.sorted(ctx,record.routes.filter(route => normalize(`${route.name} ${route.task?.code ?? ''}`).includes(q) &&
      (!locked || Boolean(route.task) === (locked === 'yes')))).map(route => [
      `<strong>${ctx.esc(route.name)}</strong>`, `Phiên bản ${route.versions[0].version}`,
      route.task ? `<span class="pill warn">Đang giữ · ${route.task.code}</span>` : '<span class="pill good">Không bị giữ</span>',
      button('Mở bản đồ', `data-pr-page="alignment" data-pr-id="${route.id}" aria-label="Mở bản đồ ${ctx.esc(route.name)}"`)
    ]);
    ctx.root.innerHTML = ctx.head('Tuyến và hình học', record.name) + tabs(ctx) + pendingReceipt(ctx, record) +
      section('Tuyến đã công bố', filters(ctx, [['locked', 'Khóa tuyến', [['', 'Tất cả'], ['yes', 'Đang bị giữ'], ['no', 'Không bị giữ']]]],
        'Tên tuyến hoặc mã nhiệm vụ') + (rows.length ? table(['Tuyến', 'Hình học công bố', 'Nhiệm vụ giữ tuyến', 'Bản đồ'], rows) :
        `<p class="empty">${record.routes.length ? 'Không có tuyến phù hợp.' : 'Dự án chưa có tuyến đã công bố.'}</p>`),
        button('Hồ sơ dự án', `data-pr-page="projects" data-pr-id="${ctx.esc(record.id)}"`)) +
      geometry(ctx, record) + writeNotice(ctx);
    bindFilters(ctx);
    bindLinks(ctx, record);
    bindReceipt(ctx, record);
    bindGeometry(ctx, record);
  }

  function routeDetail(ctx, record, route) {
    const requested = ctx.params.get('version');
    const version = requested ? route.versions.find(item => item.id === requested) : route.versions[0];
    if (!version) return missing(ctx, 'Phiên bản tuyến');
    const old = version.id !== record.stableVersion?.id;
    const rows = version.segments.map(segment => [`${segment.from} m`, `${segment.to} m`, `${segment.width} m`,
      button(`Phiên bản ${version.version}`, `data-pr-segment="${segment.id}"`)]);
    ctx.root.innerHTML = ctx.head(route.name, record.name) + tabs(ctx) + pendingReceipt(ctx, record) +
      section('Bản đồ tuyến', `<div class="pad stack">
        <label class="field sup-project-version">Phiên bản hình học<select data-pr-version>
        ${options(route.versions.map(item => [item.id, `Phiên bản ${item.version} · ${item.id === route.versions[0].id ? 'Đang công bố' : 'Lịch sử'}`]), version.id)}
        </select></label>
        ${old ? notice('Bản đồ đang dùng phiên bản đoạn cũ.') : ''}
        ${route.task ? notice(`Nhiệm vụ ${route.task.code} đang giữ đoạn dùng chung. Khóa áp dụng trên các tuyến sử dụng đoạn này.`) : ''}
        ${route.task ? `<div>${button(`Mở nhiệm vụ ${route.task.code}`, `data-pr-page="tasks" data-pr-id="${route.task.id}"`)}</div>` : ''}
        ${mapGraphic(SUP.road(route,version))}
      </div>`) +
      section('Các đoạn trên tuyến', table(['Từ lý trình', 'Đến lý trình', 'Bề rộng', 'Hồ sơ đoạn'], rows));
    bindLinks(ctx, record);
    bindReceipt(ctx, record);
    ctx.root.querySelector('[data-pr-version]').onchange = event => ctx.patch({ version: event.target.value });
    ctx.root.querySelectorAll('[data-pr-segment]').forEach(control => {
      control.onclick = () => ctx.modal('Hồ sơ đoạn tuyến', fields([
        ['Tuyến', ctx.esc(route.name)], ['Định danh đoạn', record.sectionId], ['Phiên bản đoạn', control.dataset.prSegment],
        ['Tập phân đoạn đã công bố', version.setId], ['Số đoạn trong tập', String(version.segments.length)],
        ['Hết hạn bảo hành', displayDate(record.end)]
      ]));
    });
  }

  function geometry(ctx, record) {
    const item = record.submission;
    if (!item) return section('Hồ sơ trình hình học', '<p class="empty">Chưa có hồ sơ trình.</p>');
    const open = ctx.params.get('geometry') === item.id;
    const status = `<span class="pill ${item.status === 'CONFIRMED' ? 'good' : 'warn'}">${reviewStatus[item.status]}</span>`;
    const details = !open ? '' : `<div class="pad stack">
      ${fields([['PM trình', personName(item.author)], ['Ngày trình', displayDate(item.from)],
        ['Phiên bản nội dung', `${item.content}`], ['Phiên bản hồ sơ trình', `${item.revision}`],
        ['Điều kiện thẩm định', item.readiness ? 'Sẵn sàng' : 'Chưa đủ dữ kiện'],
        ['Kết quả duyệt hiện tại', ctx.esc(item.review || 'Đang chờ quyết định')],
        ...(item.previous ? [['Lý do trả lại vòng trước', ctx.esc(item.previous)]] : []),
        ...(item.confirmed ? [['Phiên bản đoạn đã xác nhận', item.confirmed]] : [])])}
      ${mapGraphic({id:item.id,name:record.route,points:item.points,segments:makeVersion(900,item.content,item.points,item.widths).segments})}
      ${writeReady(ctx) && !record.readPending && item.status === 'SUBMITTED' ? `<div class="actions">
        ${button('Trả lại', 'data-pr-review="reject"')}
        ${button('Xác nhận hình học', `data-pr-review="confirm"${item.readiness ? '' : ' disabled'}`, true)}</div>` : ''}
      ${item.status === 'CONFIRMED' && !item.published ? notice('Đã xác nhận đoạn. Đang chờ PM công bố tập phân đoạn.') : ''}
      ${writeReady(ctx) && !record.readPending && item.status === 'REJECTED' ?
        `<div class="line">${button('Mô phỏng PM trình lại', 'data-pr-pm="resubmit"')}</div>` : ''}
      ${writeReady(ctx) && !record.readPending && item.status === 'CONFIRMED' && !item.published ?
        `<div class="line">${button('Mô phỏng PM công bố tập phân đoạn', 'data-pr-pm="publish"')}</div>` : ''}
    </div>`;
    return section('Hồ sơ trình hình học', `<div class="pad line">${status}<span>${ctx.esc(record.route)}</span></div>${details}`,
      button(open ? 'Đóng bản xem trước' : 'Mở bản xem trước', `data-pr-preview aria-expanded="${open}"`));
  }

  function bindGeometry(ctx, record) {
    const item = record.submission;
    if (!item) return;
    const preview = ctx.root.querySelector('[data-pr-preview]');
    preview.onclick = () => ctx.patch({ geometry: ctx.params.get('geometry') === item.id ? null : item.id });
    ctx.root.querySelectorAll('[data-pr-review]').forEach(control => {
      control.onclick = () => reviewGeometry(ctx, record, control.dataset.prReview);
    });
    ctx.root.querySelector('[data-pr-pm]')?.addEventListener('click', event => {
      if (event.currentTarget.dataset.prPm === 'resubmit') {
        item.previous = item.review;
        item.review = '';
        item.status = 'SUBMITTED';
        item.content += 1;
        item.revision += 1;
        item.points = item.points.map(([x, y], index) => [x, index === 1 ? y + 0.0003 : y]);
        saved(ctx, record, 'Đã mở bản trình lại trong dữ liệu minh họa.');
        // Đây là dữ liệu PM cung cấp cho màn SUP, không phải thao tác ghi của SUP.
        record.readPending = false;
      } else {
        publishVersion(record);
        saved(ctx, record, 'Đã đọc tuyến công bố trong dữ liệu minh họa.');
        record.readPending = false;
      }
      render(ctx);
    });
  }

  function reviewGeometry(ctx, record, decision) {
    const item = record.submission;
    const confirm = decision === 'confirm';
    const title = confirm ? 'Xác nhận hình học' : 'Trả lại hồ sơ hình học';
    const formHtml = `<form class="stack sup-project-form">
      <p>Hồ sơ trình phiên bản ${item.content} · ${ctx.esc(record.route)}</p>
      ${confirm ? `<label class="field">Ngày hiệu lực<input type="date" name="from" value="${initialDay}" required></label>` : ''}
      <label class="field">${confirm ? 'Lý do xác nhận' : 'Lý do trả lại'}<textarea name="reason" required maxlength="2000" rows="4"></textarea></label>
      <p data-pr-feedback role="status" hidden></p><div class="actions">${button('Hủy', 'data-pr-cancel')}
      <button type="submit" class="btn primary">${title}</button></div></form>`;
    versionedForm(ctx, title, formHtml, {
      version: () => `${item.revision}/${confirm ? record.stableVersion?.id ?? '' : ''}`,
      concurrentUpdate: () => { item.revision += 1; },
      latest: () => `Nội dung phiên bản ${item.content} · ${reviewStatus[item.status]}. ${record.stableVersion ?
        `Phiên bản đoạn hiện hành ${record.stableVersion.version}.` : 'Đây là đoạn đầu tiên.'}`,
      apply(data) {
        if (item.status !== 'SUBMITTED') return 'Hồ sơ đã được xử lý. Đóng hộp thoại để xem quyết định mới.';
        if (confirm && !item.readiness) return 'Hồ sơ chưa đủ điều kiện thẩm định.';
        if (!data.reason.trim()) return 'Nhập lý do trước khi xác nhận.';
        item.review = data.reason.trim();
        item.revision += 1;
        item.status = confirm ? 'CONFIRMED' : 'REJECTED';
        if (confirm) {
          record.sectionId ??= uid(870 + records.size);
          record.stableVersion = makeVersion(4000 + Number(item.id.slice(-3)) * 10 + item.revision,
            (record.stableVersion?.version ?? 0) + 1, item.points, item.widths);
          item.confirmed = record.stableVersion.id;
          item.effectiveFrom = data.from;
        }
        saved(ctx, record, confirm ? 'Đã xác nhận phiên bản đoạn.' : 'Đã trả lại hồ sơ cùng lý do.');
      }
    });
  }

  function publishVersion(record) {
    const item = record.submission;
    if (!record.routes.length) record.routes.push({ id: uid(500 + Number(item.id.slice(-3))), name: record.route, versions: [], task: null });
    record.routes.forEach((route,i) => route.versions.unshift(i ? branch(record.stableVersion) : record.stableVersion));
    item.published = true;
  }

  function render(ctx) {
    ctx.projects.forEach(seed);
    if (ctx.page === 'projects') {
      if (!ctx.id) return projectList(ctx);
      const record = records.get(ctx.id);
      if (!record || (ctx.projectId !== 'all' && record.id !== ctx.projectId)) return missing(ctx, 'Hồ sơ dự án');
      return projectDetail(ctx, record);
    }
    const record = recordFor(ctx);
    if (!record && ctx.projectId === 'all' && !ctx.params.has('record')) {
      ctx.root.innerHTML = ctx.chooseProject();
      return;
    }
    if (!record || (ctx.page === 'members' && ctx.id && ctx.id !== record.id)) return missing(ctx, 'Hồ sơ dự án');
    if (ctx.page === 'members') return members(ctx, record);
    return alignment(ctx, record);
  }

  SUP.projectInfo = project => {
    seed(project);
    const record = records.get(project.id);
    return { end: record?.end, routes: record?.routes || [], pending: record?.submission?.status === 'SUBMITTED' };
  };
  SUP.register(['projects', 'alignment', 'members'], render);
})();