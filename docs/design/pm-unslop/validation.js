// B preview. Rules scoped to specific forms. Never infer business limits from the example data.
const pmInput = (() => {
  function localMinute(d) {
    return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);
  }
  function deadline() {
    const now=new Date(), proposed=new Date(now);
    proposed.setDate(now.getDate()+2);
    proposed.setHours(17,0,0,0);
    return `min="${localMinute(new Date(now.getTime()+60000))}" value="${localMinute(proposed)}"`;
  }
  function validate(el) {
    const text=el.value.trim();
    if (el.name==='due' && el.type==='datetime-local' && !(new Date(text)>new Date()))
      return 'Chọn hạn sau thời điểm hiện tại.';
    if (el.type==='number') {
      const value=el.valueAsNumber;
      if (!Number.isFinite(value)||value<=0) return 'Nhập một số lớn hơn 0.';
      const scale=1/Number(el.step||1);
      if (!Number.isSafeInteger(Math.round(value*scale))) return 'Số quá lớn để giữ đúng độ chính xác. Hãy kiểm tra đơn vị.';
      if (el.name==='width' && el.form.dataset.surveyWidthMeters && value>Number(el.form.dataset.surveyWidthMeters))
        return 'Bề rộng đoạn vượt bề rộng khảo sát của tuyến.';
    }
    if (el.matches('textarea[name=reason],textarea[name=summary],input[name=method]')) {
      if (!text) return 'Vui lòng nhập nội dung, không chỉ dùng khoảng trắng.';
      const limit=el.form.matches('[data-flight-form],#request-form,#conclude-form')?1000:
        el.form.dataset.crewForm==='extend'?500:
        el.name==='method'||el.form.matches('[data-crew-form]')?2000:el.maxLength;
      if (limit>0 && (limit===500?el.value:text).length>limit) return 'Tối đa '+limit.toLocaleString('vi-VN')+' ký tự.';
    }
    if (el.id==='align-geojson' && new Blob([el.value]).size>16*1024*1024)
      return 'Bản xem trước hỗ trợ tối đa 16 MiB. Hãy chỉ giữ dữ liệu tim tuyến.';
    return '';
  }
  document.addEventListener('input',e=>{
    if(e.target.dataset?.pmInvalid){
      e.target.setCustomValidity('');
      delete e.target.dataset.pmInvalid;
    }
  },true);
  document.addEventListener('submit',e=>{
    for(const el of e.target.querySelectorAll('input[name=due],input[type=number],textarea[name=reason],textarea[name=summary],input[name=method],#align-geojson')){
      if(!el.willValidate)continue;
      const message=validate(el);
      if(!message)continue;
      e.preventDefault();
      e.stopImmediatePropagation();
      el.dataset.pmInvalid='true';
      el.setCustomValidity(message);
      el.reportValidity();
      return;
    }
  },true);
  return {deadline};
})();
