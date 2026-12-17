(() => {
  const tabs = [['personnel', 'Tài khoản'], ['drones', 'Drone'], ['catalog', 'Danh mục lỗi'], ['retention', 'Lưu trữ']];
  const roles = { SUPERVISOR: 'Giám sát', PM: 'Quản lý dự án', OPERATOR: 'Vận hành drone', CREW: 'Đội hiện trường', REPORTER: 'Người phản ánh' };
  const accountStatus = { ACTIVE: 'Đang hoạt động', SUSPENDED: 'Đã tạm khóa', PENDING: 'Đang chờ' };
  const droneStatus = { ACTIVE: 'Đang hoạt động', MAINTENANCE: 'Đang bảo trì', RETIRED: 'Ngừng sử dụng' };
  const holdStatus = { ACTIVE: 'Đang giữ', RELEASED: 'Đã gỡ giữ' };
  const evaluationStatus = { QUEUED: 'Đang chờ đánh giá', COMPLETE: 'Đã đánh giá' };
  const eligibility = {
    BLOCKED_HOLD: 'Đang áp dụng giữ hồ sơ', WAITING_RETENTION_BASIS: 'Chờ căn cứ lưu trữ',
    RETAIN_UNTIL: 'Còn thời hạn lưu trữ', ELIGIBLE_FOR_REVIEW: 'Đủ điều kiện xem xét'
  };
  const reasonLabels = {
    ACTIVE_HOLD: 'Có lệnh giữ đang áp dụng', BASIS_UNCONFIRMED: 'Chưa xác nhận căn cứ',
    RETENTION_PERIOD_ACTIVE: 'Chưa hết thời hạn lưu trữ'
  };

  const accounts = [
    { id: 'TK101', name: 'Nguyễn Minh An', email: 'minh-an@example.test', role: 'SUPERVISOR', status: 'ACTIVE', projects: [], version: 1 },
    { id: 'TK102', name: 'Trần Hải Nam', email: 'hai-nam@example.test', role: 'PM', status: 'ACTIVE', projects: ['kenh-dong'], version: 1 },
    { id: 'TK103', name: 'Lê Thanh Vân', email: 'thanh-van@example.test', role: 'OPERATOR', status: 'ACTIVE', projects: ['kenh-dong', 'ben-vam'], version: 1 },
    { id: 'TK104', name: 'Phạm Đức Tiến', email: 'duc-tien@example.test', role: 'CREW', status: 'SUSPENDED', projects: ['ben-vam'], version: 1 },
    { id: 'TK105', name: 'Võ Thảo Linh', email: 'thao-linh@example.test', role: 'REPORTER', status: 'PENDING', projects: [], version: 1 },
    { id: 'TK106', name: 'Đỗ Gia Bảo', email: 'gia-bao@example.test', role: 'CREW', status: 'ACTIVE', projects: ['an-phu'], version: 1 }
  ];
  const drones = [
    { id: 'DR101', serial: 'RG-KD-032', model: 'DJI Mavic 3 Enterprise', status: 'ACTIVE', checklist: '2.1', version: 1 },
    { id: 'DR102', serial: 'RG-BV-018', model: 'DJI Matrice 350 RTK', status: 'MAINTENANCE', checklist: '2.0', version: 1 },
    { id: 'DR103', serial: 'RG-AP-006', model: 'DJI Phantom 4 RTK', status: 'RETIRED', checklist: '', version: 1 }
  ];
  const catalog = [
    { id: 'POTHOLE', name: 'Ổ gà', desc: 'Hốc cục bộ do vật liệu mặt đường bị bong bật.' },
    { id: 'LONGITUDINAL_CRACK', name: 'Nứt dọc', desc: 'Vết nứt chạy dọc theo hướng tuyến.' },
    { id: 'TRANSVERSE_CRACK', name: 'Nứt ngang', desc: 'Vết nứt cắt ngang hướng tuyến.' },
    { id: 'OBLIQUE_CRACK', name: 'Nứt xiên', desc: 'Vết nứt tạo góc xiên với hướng tuyến.' },
    { id: 'ALLIGATOR_CRACK', name: 'Nứt da cá', desc: 'Các vết nứt giao nhau thành mạng trên mặt đường.' },
    { id: 'REPAIR_PATCH', name: 'Miếng vá', desc: 'Vùng mặt đường đã được vá cục bộ.' }
  ];
  const invitations = [];
  const retention = new Map(['kenh-dong', 'ben-vam', 'an-phu'].map((id, index) => {
    const number = 101 + index;
    const files = [
      { id: 'TL' + number + 'A', name: 'Biên bản bàn giao.pdf', reference: 'Hồ sơ bàn giao tuyến', version: 1, inventory: 1, based: true, end: '2025-12-17', boundary: '18/12/2030' },
      { id: 'TL' + number + 'B', name: 'Ảnh hiện trường.jpg', reference: 'Bộ ảnh kiểm tra mặt đường', version: 1, inventory: 1, based: false, end: '2026-08-12', boundary: '13/08/2031' }
    ];
    return [id, {
      files,
      holds: index === 0 ? [{ id: 'GH101', fileId: files[1].id, status: 'ACTIVE', reason: 'Giữ ảnh để đối chiếu hồ sơ hiện trường.', version: 1 }] : [],
      evaluations: index === 0 ? [{ id: 'DG101', status: 'COMPLETE', items: [{
        fileId: files[0].id, eligibility: 'RETAIN_UNTIL', reason: 'RETENTION_PERIOD_ACTIVE', boundary: files[0].boundary
      }] }] : []
    }];
  }));
  let nextDrone = 104;
  let nextHold = 102;
  let nextEvaluation = 102;
  let nextReceipt = 1;

  const button = (label, attrs = '', primary = false) =>
    '<button type="button" class="btn' + (primary ? ' primary' : '') + '" ' + attrs + '>' + label + '</button>';
  const esc = (ctx, value) => ctx.esc(String(value ?? ''));
  const pill = (label, color = '') => '<span class="pill ' + color + '">' + label + '</span>';
  const statusPill = (labels, status) =>
    pill(labels[status], { ACTIVE: 'good', COMPLETE: 'good', MAINTENANCE: 'warn', PENDING: 'warn', QUEUED: 'warn', SUSPENDED: 'bad' }[status]);
  const optionList = (ctx, values, selected) => Object.entries(values).map(([id, label]) =>
    '<option value="' + esc(ctx, id) + '"' + (id === selected ? ' selected' : '') + '>' + esc(ctx, label) + '</option>').join('');
  const normalize = value => value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('đ', 'd').trim();
  const matches = (query, ...values) => values.some(value => normalize(value).includes(normalize(query)));
  const field = (label, html) => '<label class="field">' + label + html + '</label>';
  const select = (ctx, name, values, value, required = false) =>
    '<select name="' + name + '"' + (required ? ' required' : '') + '>' + optionList(ctx, values, value) + '</select>';
  const input = (ctx, name, value = '', attrs = '') =>
    '<input name="' + name + '" value="' + esc(ctx, value) + '" ' + attrs + '>';
  const reasonField = limit => field('Lý do', '<textarea name="reason" rows="3" required' +
    (limit ? ' maxlength="' + limit + '"' : '') + '></textarea>');
  const reason = reasonField();
  const retentionReason = reasonField(2000);
  const checkboxes = (ctx, entries, name, selected = []) => entries.map(([id, label]) =>
    '<label><input type="checkbox" name="' + name + '" value="' + esc(ctx, id) + '"' +
    (selected.includes(id) ? ' checked' : '') + '> ' + esc(ctx, label) + '</label>').join('');
  const action = (label, id, primary = false) => button(label, 'data-admin-action="' + id + '"', primary);
  const open = (label, id) => button(label, 'data-admin-open="' + id + '"');
  const noData = label => '<p class="empty">' + label + '</p>';

  function table(headers, rows, empty = 'Không có kết quả phù hợp.') {
    if (!rows.length) return noData(empty);
    return '<div class="table-wrap" tabindex="0" role="region" aria-label="Bảng kết quả"><table><thead><tr>' +
      '<th scope="col" class="pm-stt-col">STT</th>' + headers.map(header => '<th scope="col">' + header + '</th>').join('') +
      '</tr></thead><tbody>' + rows.map((row, i) => '<tr><td class="pm-stt-col">' + (i + 1) +
      '</td>' + row.map(cell => '<td>' + cell + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
  }

  function section(title, body, actions = '') {
    return '<section class="panel"><div class="section-head"><h2>' + title + '</h2>' + actions + '</div>' + body + '</section>';
  }

  function facts(ctx, rows) {
    return '<dl class="sup-admin-facts pad">' + rows.map(([label, value]) =>
      '<div><dt class="muted small">' + label + '</dt><dd>' + esc(ctx, value || 'Chưa có') + '</dd></div>').join('') + '</dl>';
  }

  function filters(ctx, placeholder, fields = [], help = '') {
    return '<form class="sup-admin-filter line pad" data-admin-filter>' +
      field('Tìm kiếm', input(ctx, 'q', ctx.params.get('q') || '', 'type="search" placeholder="' + placeholder + '"')) +
      fields.map(([key, label, values]) => field(label, select(ctx, key, { '': 'Tất cả', ...values }, ctx.params.get(key) || ''))).join('') +
      '<div class="line"><button type="submit" class="btn">Lọc</button>' + action('Xóa lọc', 'clear') + '</div>' +
      (help ? '<p class="small muted sup-admin-filter-note">' + help + '</p>' : '') + '</form>';
  }

  function paint(ctx, title, subtitle, content, actions = '', handlers = {}) {
    ctx.root.innerHTML = '<div class="stack sup-admin">' + ctx.head(title, subtitle, actions) + ctx.tabs(tabs) + content + '</div>';
    ctx.root.querySelectorAll('[data-admin-open]').forEach(control => {
      control.onclick = () => ctx.go(ctx.page, control.dataset.adminOpen, { projectId: ctx.projectId });
    });
    ctx.root.querySelectorAll('[data-admin-action]').forEach(control => {
      const key = control.dataset.adminAction;
      control.onclick = key === 'clear' ? () => {
        const form = ctx.root.querySelector('[data-admin-filter]');
        ctx.patch(Object.fromEntries(Array.from(form.elements).filter(item => item.name).map(item => [item.name, null])));
      } : handlers[key];
    });
    const form = ctx.root.querySelector('[data-admin-filter]');
    if (form) form.onsubmit = event => {
      event.preventDefault();
      ctx.patch(Object.fromEntries(Array.from(form.elements).filter(item => item.name).map(item => [item.name, item.value.trim() || null])));
    };
  }

  function write(ctx, spec) {
    const scenarios = { normal: 'Giám sát · thao tác bình thường', pm: 'Quản lý dự án · thử quyền ghi' };
    if (spec.record) scenarios.conflict = 'Giám sát · dùng phiên bản cũ';
    scenarios['read-error'] = 'Giám sát · lỗi tải lại sau ghi';

    ctx.modal(spec.title, '<div class="stack sup-admin-write">' +
      '<form class="stack" data-admin-edit>' + spec.fields +
      '<details' + (ctx.state in scenarios && ctx.state !== 'normal' ? ' open' : '') + '><summary>Kịch bản kiểm thử</summary>' +
      field('Tình huống', select(ctx, 'scenario', scenarios, ctx.state)) + '</details>' +
      '<p class="bad small" data-admin-form-error role="alert" hidden></p>' +
      '<div class="line">' + action('Hủy', 'cancel') + '<button type="submit" class="btn primary">Xem lại thay đổi</button></div></form>' +
      '<section data-admin-review hidden></section></div>', (body, close) => {
      const form = body.querySelector('[data-admin-edit]');
      const review = body.querySelector('[data-admin-review]');
      const error = body.querySelector('[data-admin-form-error]');
      let baseVersion = spec.record?.version;

      const showEdit = (message = '') => {
        review.hidden = true;
        form.hidden = false;
        error.textContent = message;
        error.hidden = !message;
        (message ? form.querySelector('[type=submit]') : form.elements[0]).focus();
      };
      const showReview = (html, nextLabel, next, backLabel, back) => {
        form.hidden = true;
        review.hidden = false;
        review.innerHTML = '<div class="stack">' + html + '<div class="line">' +
          (backLabel ? action(backLabel, 'back') : '') + action(nextLabel, 'next', true) + '</div></div>';
        if (backLabel) review.querySelector('[data-admin-action="back"]').onclick = back;
        const nextButton = review.querySelector('[data-admin-action="next"]');
        nextButton.onclick = () => {
          nextButton.disabled = true;
          next();
        };
        nextButton.focus();
      };
      const cancel = form.querySelector('[data-admin-action="cancel"]');
      cancel.onclick = close;
      form.onsubmit = event => {
        event.preventDefault();
        const values = new FormData(form);
        const invalid = spec.validate?.(values) || (values.has('reason') && !value(values, 'reason') ? ['reason', 'Nhập lý do cho thao tác này.'] : null);
        if (invalid) {
          showEdit(invalid[1]);
          form.querySelector('[name="' + invalid[0] + '"]')?.focus();
          return;
        }

        const scenario = value(values, 'scenario');
        showReview('<h3>Xác nhận thao tác</h3>' +
          '<p>' + esc(ctx, spec.summary(values)) + '</p>' +
          (values.has('reason') ? '<p class="small">Lý do · ' + esc(ctx, value(values, 'reason')) + '</p>' : ''),
        'Xác nhận', () => {
          if (scenario === 'pm') {
            showEdit('Từ chối thao tác. Quyền ghi này chỉ dành cho Giám sát.');
            return;
          }
          if (spec.record && (scenario === 'conflict' || spec.record.version !== baseVersion)) {
            if (scenario === 'conflict' && spec.record.version === baseVersion) spec.record.version++;
            showReview('<h3>Phiên bản đã thay đổi</h3><p role="alert">Cần đọc lại hồ sơ trước khi xác nhận. Nội dung bạn nhập vẫn được giữ.</p>',
              'Đọc bản mới', () => {
                baseVersion = spec.record.version;
                form.elements.namedItem('scenario').value = 'normal';
                showEdit('Đã đọc phiên bản ' + baseVersion + '. ' + spec.current() + ' Kiểm tra và xác nhận lại thay đổi.');
              }, 'Hủy', close);
            return;
          }

          const receipt = spec.commit(values) || 'BC' + String(nextReceipt++).padStart(3, '0');
          if (spec.record) spec.record.version++;
          values.delete('password');
          form.reset();
          const confirmation = '<h3>Đã ghi nhận</h3><p role="status">Biên nhận <strong>' + esc(ctx, receipt) + '</strong></p>';
          const sync = () => {
            render(ctx);
            showReview(confirmation + '<p>Đã tải lại hồ sơ liên quan.</p>', 'Đóng', () => {
              close();
              ctx.root.focus({ preventScroll: true });
            },
              spec.result ? 'Mở chi tiết' : '', () => {
                close();
                ctx.go(ctx.page, receipt, { projectId: ctx.projectId });
              });
          };
          if (scenario === 'read-error') {
            showReview(confirmation + '<p class="bad" role="alert">Chưa tải lại được dữ liệu. Hãy thử đọc lại.</p>', 'Thử đọc lại', sync);
          } else {
            sync();
          }
        }, 'Sửa nội dung', () => showEdit());
      };
    });
  }

  const value = (values, key) => String(values.get(key) ?? '').trim();

  function invite(ctx) {
    write(ctx, {
      title: 'Mời nhân sự',
      fields: field('Email', input(ctx, 'email', '', 'type="email" required')) +
        field('Vai trò', select(ctx, 'role', { '': 'Chọn vai trò', SUPERVISOR: roles.SUPERVISOR, PM: roles.PM, OPERATOR: roles.OPERATOR, CREW: roles.CREW }, '', true)) +
        '<fieldset class="stack"><legend>Dự án mời tham gia</legend>' +
        checkboxes(ctx, ctx.projects.map(project => [project.id, project.name]), 'project') + '</fieldset>' +
        '<p class="small muted">Để giao Quản lý dự án chính, mở hồ sơ dự án.</p>',
      summary: values => 'Tạo lời mời cho ' + value(values, 'email') + ' với vai trò ' + roles[value(values, 'role')] +
        '. Dự án mời tham gia · ' + (ctx.projects.filter(project => values.getAll('project').includes(project.id)).map(project => project.name).join(', ') || 'Chưa chọn') + '.',
      commit: values => {
        const id = 'LM' + String(nextReceipt++).padStart(3, '0');
        invitations.unshift({ id, role: value(values, 'role'), projects: values.getAll('project') });
        return id;
      }
    });
  }

  function personnel(ctx) {
    const scope = accounts.filter(item => ctx.projectId === 'all' || item.projects.includes(ctx.projectId));
    if (!ctx.id) {
      const q = ctx.params.get('q') || '';
      const role = ctx.params.get('role');
      const status = ctx.params.get('status');
      const rows = SUP.sorted(ctx,scope.filter(item => matches(q, item.id, item.name, item.email) &&
        (!role || item.role === role) && (!status || item.status === status))
        );
      const sent = invitations.filter(item => ctx.projectId === 'all' || item.projects.includes(ctx.projectId));
      const invitationHistory = sent.length ? section('Biên nhận lời mời mẫu', table(['Biên nhận', 'Vai trò', 'Dự án'], sent.map(item => [
        esc(ctx, item.id), roles[item.role], esc(ctx, ctx.projects.filter(project => item.projects.includes(project.id)).map(project => project.name).join(', ') || 'Chưa chọn')
      ]))) : '';
      paint(ctx, 'Tài khoản', ctx.project?.name || 'Toàn công ty', section('Danh sách tài khoản',
        filters(ctx, 'Tên, mã hoặc email', [['role', 'Vai trò', roles], ['status', 'Trạng thái', accountStatus]]) +
        table(['Tài khoản', 'Vai trò', 'Trạng thái', ''], rows.map(item => [
          '<strong>' + esc(ctx, item.name) + '</strong><div class="small muted">' + esc(ctx, item.email) + '</div>',
          roles[item.role], statusPill(accountStatus, item.status), open('Xem tài khoản', item.id)
        ]))) + invitationHistory, action('Mời nhân sự', 'invite', true), { invite: () => invite(ctx) });
      return;
    }
    const item = scope.find(account => account.id === ctx.id);
    if (!item) return missing(ctx, 'Tài khoản');

    const current = () => 'Vai trò hiện tại là ' + roles[item.role] + ', trạng thái ' + accountStatus[item.status].toLowerCase() + '.';
    paint(ctx, item.name, item.id, section('Thông tin tài khoản',
      facts(ctx, [['Email', item.email], ['Số điện thoại', item.phone], ['Vai trò', roles[item.role]],
        ['Trạng thái', accountStatus[item.status]], ['Phiên bản', String(item.version)],
        ['Dự án', ctx.projects.filter(project => item.projects.includes(project.id)).map(project => project.name).join(', ')]]) +
      '<div class="line pad">' + action('Cập nhật số điện thoại', 'phone') + (item.status === 'ACTIVE' ? action('Đặt lại mật khẩu', 'reset') :
        '<p class="small muted">Chỉ đặt lại mật khẩu cho tài khoản đang hoạt động.</p>') + '</div>'),
    action('Đổi vai trò hoặc trạng thái', 'edit', true), {
      edit: () => write(ctx, {
        title: 'Đổi vai trò hoặc trạng thái', record: item, current,
        fields: '<p>' + esc(ctx, item.name) + ' · ' + esc(ctx, current()) + '</p>' +
          field('Vai trò mới', select(ctx, 'role', roles, item.role, true)) +
          field('Trạng thái mới', select(ctx, 'status', { '': 'Chọn trạng thái', ACTIVE: accountStatus.ACTIVE, SUSPENDED: accountStatus.SUSPENDED },
            item.status === 'PENDING' ? '' : item.status, true)) + reason,
        validate: data => value(data, 'role') === item.role && value(data, 'status') === item.status ?
          ['role', 'Chọn vai trò hoặc trạng thái khác với hồ sơ hiện tại.'] : null,
        summary: data => item.name + ' · ' + roles[item.role] + ' → ' + roles[value(data, 'role')] + ' · ' +
          accountStatus[item.status] + ' → ' + accountStatus[value(data, 'status')] + '.',
        commit: data => { item.role = value(data, 'role'); item.status = value(data, 'status'); }
      }),
      phone: () => write(ctx, {
        title: 'Cập nhật số điện thoại', record: item, current: () => 'Số điện thoại hiện tại · ' + (item.phone || 'Chưa có') + '.',
        fields: field('Số điện thoại', input(ctx, 'phone', item.phone, 'type="tel" required')),
        validate: data => !/^\+?[0-9]{7,15}$/.test(value(data, 'phone')) ? ['phone', 'Nhập số điện thoại hợp lệ, gồm 7–15 chữ số.'] : null,
        summary: data => 'Cập nhật số liên hệ của ' + item.name + ' thành ' + value(data, 'phone') + '.',
        commit: data => { item.phone = value(data, 'phone'); }
      }),
      reset: () => write(ctx, {
        title: 'Đặt lại mật khẩu',
        fields: field('Mật khẩu tạm mẫu', '<input name="password" type="password" autocomplete="new-password" required>') + reason +
          '<p class="small muted">Dùng mật khẩu thử. Khi cấp tài khoản, chuyển thông tin qua kênh riêng.</p>',
        validate: data => !value(data, 'password') ? ['password', 'Nhập mật khẩu tạm mẫu.'] : null,
        summary: () => 'Đặt lại mật khẩu cho ' + item.name + '.',
        commit: () => {}
      })
    });
  }

  function droneForm(ctx, item) {
    const current = () => 'Thiết bị đang ở trạng thái ' + droneStatus[item.status].toLowerCase() +
      ', mẫu máy ' + (item.model || 'chưa có') + ', phiên bản danh sách kiểm tra ' + (item.checklist || 'chưa có') + '.';
    write(ctx, {
      title: item ? 'Cập nhật drone' : 'Đăng ký drone', record: item, current, result: !item,
      fields: (item ? '<p>Số sê-ri · ' + esc(ctx, item.serial) + '</p>' : field('Số sê-ri', input(ctx, 'serial', '', 'maxlength="120" required'))) +
        field('Mẫu máy', input(ctx, 'model', item?.model, 'maxlength="120"')) +
        field('Trạng thái', select(ctx, 'status', droneStatus, item?.status || 'ACTIVE', true)) +
        field('Phiên bản danh sách kiểm tra', input(ctx, 'checklist', item?.checklist, 'maxlength="50"')) +
        (item ? '<p class="small muted">Để xóa mẫu máy hoặc phiên bản danh sách kiểm tra, xóa nội dung ô rồi kiểm tra lại ở bước xác nhận.</p>' : '') + reasonField(1000),
      validate: data => {
        if (!/^[ -~]*$/.test(value(data, 'checklist'))) return ['checklist', 'Dùng ký tự ASCII cho phiên bản danh sách kiểm tra.'];
        if (item && item.model === value(data, 'model') && item.checklist === value(data, 'checklist') &&
          item.status === value(data, 'status')) return ['status', 'Thay đổi ít nhất một trường của thiết bị.'];
        if (item) return null;
        const serial = value(data, 'serial');
        if (!/^[ -~]+$/.test(serial)) return ['serial', 'Nhập số sê-ri bằng ký tự ASCII.'];
        return drones.some(row => row.serial.toUpperCase() === serial.toUpperCase()) ? ['serial', 'Số sê-ri đã có trong danh sách thiết bị.'] : null;
      },
      summary: data => {
        const serial = item?.serial || value(data, 'serial');
        const updates = [
          ['Trạng thái', 'status', droneStatus[value(data, 'status')]],
          ['Mẫu máy', 'model', value(data, 'model')],
          ['Danh sách kiểm tra', 'checklist', value(data, 'checklist')]
        ].filter(([, key]) => !item || item[key] !== value(data, key));
        return serial + ' · ' + updates.map(([label, , next]) => label + ' · ' + (next || (item ? 'Xóa giá trị' : 'Chưa có'))).join(' / ') + '.';
      },
      commit: data => {
        const changes = { status: value(data, 'status'), model: value(data, 'model'), checklist: value(data, 'checklist') };
        if (item) {
          Object.assign(item, changes);
        } else {
          const id = 'DR' + nextDrone++;
          drones.unshift({ id, serial: value(data, 'serial'), ...changes, version: 1 });
          return id;
        }
      }
    });
  }

  function dronePage(ctx) {
    if (!ctx.id) {
      const q = ctx.params.get('q') || '';
      const status = ctx.params.get('status');
      const rows = SUP.sorted(ctx,drones.filter(item => matches(q, item.serial, item.model, item.id) && (!status || item.status === status)));
      paint(ctx, 'Drone', 'Danh mục thiết bị toàn công ty', section('Danh sách thiết bị',
        filters(ctx, 'Số sê-ri hoặc mẫu máy', [['status', 'Trạng thái', droneStatus]], 'Tìm kiếm trên các thiết bị đã tải trong bản mẫu.') +
        table(['Số sê-ri', 'Mẫu máy', 'Trạng thái', ''], rows.map(item => [
          esc(ctx, item.serial), esc(ctx, item.model || 'Chưa có'), statusPill(droneStatus, item.status), open('Xem thiết bị', item.id)
        ]))), action('Đăng ký drone', 'register', true), { register: () => droneForm(ctx) });
      return;
    }
    const item = drones.find(row => row.id === ctx.id);
    if (!item) return missing(ctx, 'Drone');
    paint(ctx, item.serial, 'Hồ sơ thiết bị', section('Thông tin thiết bị',
      facts(ctx, [['Mẫu máy', item.model], ['Trạng thái', droneStatus[item.status]],
        ['Phiên bản danh sách kiểm tra', item.checklist], ['Phiên bản hồ sơ', String(item.version)]])),
    action('Cập nhật drone', 'edit', true), { edit: () => droneForm(ctx, item) });
  }

  function catalogPage(ctx) {
    if (!ctx.id) {
      const rows = SUP.sorted(ctx,catalog.filter(item => matches(ctx.params.get('q') || '', item.name, item.id)));
      paint(ctx, 'Danh mục lỗi', 'Dùng chung cho kho lỗi và kết quả hiện trường', section('Loại lỗi',
        filters(ctx, 'Tên hoặc mã loại lỗi') + table(['Loại lỗi', 'Mã', ''], rows.map(item =>
          [esc(ctx, item.name), esc(ctx, item.id), open('Xem loại lỗi', item.id)]))));
      return;
    }
    const item = catalog.find(row => row.id === ctx.id);
    if (!item) return missing(ctx, 'Danh mục lỗi');
    paint(ctx, item.name, 'Loại lỗi', section('Thông tin loại lỗi', facts(ctx, [['Mã', item.id], ['Mô tả', item.desc]])));
  }
  const holdApplies = (hold, file) => hold.status === 'ACTIVE' && (!hold.fileId || hold.fileId === file.id);
  const fileName = (data, fileId) => data.files.find(file => file.id === fileId)?.name || fileId;
  const scopeName = (ctx, data, fileId) => fileId ? 'Tệp · ' + fileName(data, fileId) : 'Dự án · ' + ctx.project.name;

  function showHoldForm(ctx, data, preset = '') {
    const scopes = Object.fromEntries([['PROJECT', 'Dự án · ' + ctx.project.name],
      ...data.files.map(file => [file.id, 'Tệp · ' + file.name])]);
    write(ctx, {
      title: 'Tạo lệnh giữ hồ sơ', result: true,
      fields: field('Phạm vi áp dụng', select(ctx, 'scope', scopes, preset || 'PROJECT', true)) + retentionReason,
      summary: values => 'Giữ hồ sơ trong phạm vi ' + scopes[value(values, 'scope')] + '.',
      commit: values => {
        const id = 'GH' + nextHold++;
        const scope = value(values, 'scope');
        data.holds.unshift({ id, fileId: scope === 'PROJECT' ? '' : scope, status: 'ACTIVE', reason: value(values, 'reason'), version: 1 });
        return id;
      }
    });
  }

  function showBasisForm(ctx, file) {
    write(ctx, {
      title: 'Xác nhận căn cứ lưu trữ', record: file,
      current: () => 'Danh sách tham chiếu hiện ở bản ' + file.inventory + ' và căn cứ ' + (file.based ? 'đã được xác nhận.' : 'chưa được xác nhận.'),
      fields: '<p>' + esc(ctx, file.name) + ' · Bản tham chiếu ' + file.inventory + '</p>' +
        '<fieldset class="stack"><legend>Nghĩa vụ bảo hành áp dụng</legend>' +
        checkboxes(ctx, [['warranty', 'Bảo hành tuyến · hết hạn ' + file.end]], 'warranty', file.based ? ['warranty'] : []) + '</fieldset>' +
        retentionReason,
      validate: values => !values.has('warranty') ? ['warranty', 'Chọn nghĩa vụ bảo hành đã được đối chiếu với hồ sơ.'] : null,
      summary: () => 'Xác nhận căn cứ cho ' + file.name + ' theo nghĩa vụ bảo hành tuyến, bản tham chiếu ' + file.inventory + '.',
      commit: values => { file.based = true; file.basisReason = value(values, 'reason'); }
    });
  }

  function calculateItem(data, file) {
    const base = { fileId: file.id, boundary: file.based ? file.boundary : '' };
    if (data.holds.some(hold => holdApplies(hold, file))) return { ...base, eligibility: 'BLOCKED_HOLD', reason: 'ACTIVE_HOLD' };
    if (!file.based) return { ...base, eligibility: 'WAITING_RETENTION_BASIS', reason: 'BASIS_UNCONFIRMED' };
    return { ...base, eligibility: 'RETAIN_UNTIL', reason: 'RETENTION_PERIOD_ACTIVE' };
  }

  function showEvaluationForm(ctx, data, preset = '') {
    write(ctx, {
      title: 'Yêu cầu đánh giá lưu trữ', result: true,
      fields: '<p>Phạm vi dự án · ' + esc(ctx, ctx.project.name) + '</p>' +
        '<fieldset class="stack"><legend>Tệp cần đánh giá</legend>' +
        checkboxes(ctx, data.files.map(file => [file.id, file.name]), 'file', preset ? [preset] : []) +
        '<p class="small muted">Bỏ trống để đánh giá toàn bộ tệp trong phạm vi.</p></fieldset>',
      summary: values => 'Đánh giá ' + (values.has('file') ? values.getAll('file').map(id => fileName(data, id)).join(', ') : 'toàn bộ tệp trong phạm vi') +
        ' thuộc dự án ' + ctx.project.name + '.',
      commit: values => {
        const id = 'DG' + nextEvaluation++;
        const selected = values.getAll('file');
        data.evaluations.unshift({ id, status: 'QUEUED', fileIds: selected.length ? selected : data.files.map(file => file.id), items: [] });
        return id;
      }
    });
  }

  function retentionPage(ctx) {
    if (ctx.projectId === 'all' || !ctx.project) {
      ctx.root.innerHTML = ctx.chooseProject();
      return;
    }
    const data = retention.get(ctx.projectId);
    if (!data) return missing(ctx, 'Lưu trữ');
    if (!ctx.id) {
      const found = SUP.sorted(ctx,data.evaluations.filter(item => matches(ctx.params.get('q') || '', item.id)));
      const evaluations = section('Đợt đánh giá lưu trữ', filters(ctx, 'Mã đợt đánh giá') +
        table(['Đợt đánh giá', 'Trạng thái', ''], found.map(item =>
          [esc(ctx, item.id), statusPill(evaluationStatus, item.status), open('Xem đánh giá', item.id)]), 'Không có đợt đánh giá phù hợp.'),
      action('Yêu cầu đánh giá', 'evaluate', true));
      const files = section('Tệp từ hồ sơ dự án', table(['Tệp', 'Căn cứ', ''], data.files.map(file => [
        esc(ctx, file.name), file.based ? 'Đã xác nhận' : 'Chưa xác nhận', open('Xem căn cứ', file.id)
      ])));
      const holds = section('Lệnh giữ đã biết', table(['Lệnh giữ', 'Phạm vi', 'Trạng thái', ''], data.holds.map(hold => [
        esc(ctx, hold.id), esc(ctx, scopeName(ctx, data, hold.fileId)), statusPill(holdStatus, hold.status), open('Xem lệnh giữ', hold.id)
      ]), 'Chưa có lệnh giữ trong bản mẫu.'), action('Tạo lệnh giữ', 'hold'));
      paint(ctx, 'Lưu trữ', ctx.project.name, evaluations + files + holds, '', {
        evaluate: () => showEvaluationForm(ctx, data), hold: () => showHoldForm(ctx, data)
      });
      return;
    }

    const file = data.files.find(row => row.id === ctx.id);
    if (file) {
      const count = data.holds.filter(hold => holdApplies(hold, file)).length;
      paint(ctx, file.name, ctx.project.name, section('Căn cứ lưu trữ', facts(ctx, [
        ['Tham chiếu', file.reference], ['Phiên bản tham chiếu', String(file.inventory)], ['Bảo hành đến', file.end],
        ['Trạng thái căn cứ', file.based ? 'Đã xác nhận' : 'Chưa xác nhận'], ['Phiên bản căn cứ', String(file.version)],
        ['Lý do xác nhận', file.basisReason], ['Lệnh giữ đang áp dụng', String(count)]
      ]) + '<div class="pad line">' + action('Tạo lệnh giữ tệp', 'hold') + action('Đánh giá tệp', 'evaluate') + '</div>'),
      action('Xác nhận căn cứ', 'basis', true), {
        basis: () => showBasisForm(ctx, file),
        hold: () => showHoldForm(ctx, data, file.id),
        evaluate: () => showEvaluationForm(ctx, data, file.id)
      });
      return;
    }

    const hold = data.holds.find(row => row.id === ctx.id);
    if (hold) {
      const scope = scopeName(ctx, data, hold.fileId);
      const detail = [['Phạm vi', scope], ['Trạng thái', holdStatus[hold.status]], ['Lý do giữ', hold.reason], ['Phiên bản', String(hold.version)]];
      if (hold.releaseReason) detail.push(['Lý do gỡ giữ', hold.releaseReason]);
      paint(ctx, 'Lệnh giữ ' + hold.id, ctx.project.name, section('Thông tin lệnh giữ', facts(ctx, detail)),
        hold.status === 'ACTIVE' ? action('Gỡ lệnh giữ', 'release', true) : '', {
          release: () => write(ctx, {
            title: 'Gỡ lệnh giữ', record: hold, current: () => 'Trạng thái hiện tại · ' + holdStatus[hold.status] + '.',
            fields: '<p>Phạm vi áp dụng · ' + esc(ctx, scope) + '</p>' + retentionReason,
            summary: () => 'Gỡ lệnh ' + hold.id + ' trong phạm vi ' + scope + '.',
            commit: values => { hold.status = 'RELEASED'; hold.releaseReason = value(values, 'reason'); return hold.id; }
          })
        });
      return;
    }

    const evaluation = data.evaluations.find(row => row.id === ctx.id);
    if (evaluation) {
      const queued = evaluation.status === 'QUEUED';
      const details = queued ? noData('Yêu cầu đã được ghi nhận. Đọc lại để theo dõi kết quả.') :
        '<p class="small muted pad">Kết quả phản ánh thời điểm đánh giá và chỉ dùng để xem xét điều kiện lưu trữ.</p>' +
        table(['Tệp', 'Điều kiện', 'Lý do', 'Có thể xem xét từ'], evaluation.items.map(item =>
          [open(esc(ctx, fileName(data, item.fileId)), item.fileId), eligibility[item.eligibility],
            reasonLabels[item.reason], item.boundary ? esc(ctx, item.boundary) : 'Chưa xác định']));
      paint(ctx, 'Đợt đánh giá ' + evaluation.id, ctx.project.name,
        section('Kết quả đánh giá', details, statusPill(evaluationStatus, evaluation.status)),
        queued ? action('Đọc lại kết quả', 'refresh', true) : '', {
          refresh: () => {
            evaluation.items = data.files.filter(file => evaluation.fileIds.includes(file.id)).map(file => calculateItem(data, file));
            evaluation.status = 'COMPLETE';
            render(ctx);
            ctx.toast('Đã tải kết quả đánh giá.');
          }
        });
      return;
    }

    missing(ctx, 'Lưu trữ');
  }

  function missing(ctx, title) {
    paint(ctx, title, '', section('Hồ sơ không khả dụng', noData('Hồ sơ không có trong phạm vi hiện tại.')));
  }

  const pages = { personnel, drones: dronePage, catalog: catalogPage, retention: retentionPage };
  function render(ctx) {
    pages[ctx.page](ctx);
  }

  SUP.register(Object.keys(pages), render);
})();
