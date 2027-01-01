'use strict';
const data=window.WEBINAR_DATA;
let records=data.records;
let live=false, saving=false, currentEditor="", loadSequence=0;
const $=id=>document.getElementById(id);
const months=['January','February','March','April','May','June','July','August','September','October','November','December'];
const statuses=['Confirmed','Proposed','Offered','Tentative','Cancelled'];
const taCatalog=data.taCatalog;
const taLabel=value=>taCatalog.find(x=>x.value===value)?.label||'Unassigned';
const params=new URLSearchParams(location.search);
let series=['All','TAC','Education'].includes(params.get('series'))?params.get('series'):'All';
let view='list', reviewOnly=false, visibleCalendarMonth=0;
const escapeHtml=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeHref=v=>{try{const u=new URL(v);return ['http:','https:'].includes(u.protocol)?u.href:null}catch{return null}};
const slug=v=>v.toLowerCase();
const count=(arr,key,val)=>arr.filter(r=>r[key]===val).length;
const dayDate=d=>new Date(d+'T12:00:00Z');
const dateText=d=>new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',weekday:'short',timeZone:'UTC'}).format(dayDate(d));
const timeText=t=>{if(!t)return 'Time TBD';let [h,m]=t.split(':').map(Number);return (h%12||12)+':'+String(m).padStart(2,'0')+' '+(h>=12?'PM':'AM')};
const seriesPill=r=>'<span class="series-pill '+slug(r.series)+'">'+escapeHtml(r.series)+'</span>';
const statusPill=r=>'<span class="status-pill '+slug(r.status)+'">'+escapeHtml(r.status)+'</span>';
const seriesScoped=()=>records.filter(r=>(series==='All'||r.series===series)&&($('includeLog').checked||r.source==='Main calendar'));
const scoped=()=>seriesScoped().filter(r=>$('taFilter').value==='All'||r.ta===$('taFilter').value);
const taPill=r=>'<span class="ta-pill '+(r.ta==='Unassigned'?'unassigned':'')+'" title="'+escapeHtml(taLabel(r.ta))+'">'+escapeHtml(r.ta||'Unassigned')+'</span>';
const getFiltered=()=>{
 const q=$('search').value.trim().toLowerCase(),st=$('status').value,mo=$('month').value;
 return scoped().filter(r=>(st==='All'||r.status===st)&&(mo==='All'||r.date.slice(5,7)===mo)&&(!reviewOnly||(r.review&&r.status!=='Cancelled'))&&(!q||[r.speaker,r.topic,r.org,r.position,r.email,r.date,r.state,r.notes,r.planningNotes,r.ta,r.taOther,taLabel(r.ta)].join(' ').toLowerCase().includes(q)));
};
function refreshMetrics(){
 const arr=scoped(),confirmed=count(arr,'status','Confirmed'),tentative=count(arr,'status','Tentative'),proposed=count(arr,'status','Proposed'),offered=count(arr,'status','Offered');
 const sourceMain=count(arr,'source','Main calendar'),sourceLog=arr.length-sourceMain;
 const cancelled=count(arr,'status','Cancelled');
 $('scopeLabel').textContent=series==='All'?'All series · '+(sourceLog?'Main calendar + tentative log':'Main calendar only'):series+' · '+(sourceLog?'Main calendar + tentative log':'Main calendar only');
 if($('taFilter').value!=='All')$('scopeLabel').textContent+=' · '+$('taFilter').value;
 const allTA=seriesScoped();
 $('taBreakdown').innerHTML=taCatalog.map(t=>{const n=count(allTA,'ta',t.value);const sel=$('taFilter').value===t.value;return '<button type="button" class="ta-button '+(sel?'active':'')+'" data-ta="'+escapeHtml(t.value)+'" aria-pressed="'+sel+'" title="'+escapeHtml(t.label)+'"><span>'+escapeHtml(t.value)+'</span><strong>'+n+'</strong></button>'}).join('');
 $('taBreakdown').querySelectorAll('button').forEach(b=>b.onclick=()=>{$('taFilter').value=$('taFilter').value===b.dataset.ta?'All':b.dataset.ta;render();});
 $('kTotal').textContent=arr.length;
 $('kTotalSub').textContent=sourceMain+' main calendar'+(sourceLog?' + '+sourceLog+' from log':'');
 $('kConfirmed').textContent=confirmed;
 $('kConfirmedSub').textContent=arr.length?Math.round(confirmed/arr.length*100)+'% of displayed records':'No records in this view';
 $('kPending').textContent=proposed+offered;
 $('kTentative').textContent=tentative;
 $('kTentativeSub').textContent=count(arr.filter(r=>r.source==='Log tentative'),'status','Tentative')+' currently tentative from log';
 $('kCancelled').textContent=cancelled;
 ['All','TAC','Education'].forEach(key=>{
  const a=records.filter(r=>(key==='All'||r.series===key)&&($('includeLog').checked||r.source==='Main calendar'));
  $(key==='All'?'allCount':key==='TAC'?'tacCount':'eduCount').textContent=a.length;
 });
 const counts=months.map((m,i)=>{
  const selected=arr.filter(r=>Number(r.date.slice(5,7))===i+1);
  return {month:m,tac:count(selected,'series','TAC'),edu:count(selected,'series','Education'),total:selected.length};
 });
 const max=Math.max(1,...counts.map(c=>c.total));
 $('monthlyChart').innerHTML=counts.map((c,i)=>{
  const sel=$('month').value===String(i+1).padStart(2,'0');
  return '<button class="month-bar '+(sel?'selected':'')+'" data-month="'+String(i+1).padStart(2,'0')+'" aria-label="'+c.month+': '+c.total+' records, '+c.tac+' TAC and '+c.edu+' Education" aria-pressed="'+sel+'"><span class="bar-count">'+c.total+'</span><span class="bar-stack" style="height:'+Math.round(c.total/max*110)+'px">'+(c.tac?'<span class="segment tac" style="flex:'+c.tac+'"></span>':'')+(c.edu?'<span class="segment education" style="flex:'+c.edu+'"></span>':'')+'</span><span class="month-label">'+c.month.slice(0,3)+'</span></button>';
 }).join('');
 document.querySelectorAll('.month-bar').forEach(b=>b.onclick=()=>{const m=b.dataset.month;$('month').value=$('month').value===m?'All':m;if($('month').value!=='All')visibleCalendarMonth=Number(m)-1;render();$('schedule').scrollIntoView({block:'start',behavior:'smooth'});});
 const sr=series==='All'?['TAC','Education']:[series];
 $('readiness').innerHTML=sr.map(s=>{
  const group=arr.filter(r=>r.series===s),n=group.length;
  const breakdown=statuses.map(k=>[k,count(group,'status',k)]);
  return '<div class="progress-group"><div class="progress-title"><span>'+s+'</span><span>'+count(group,'status','Confirmed')+' of '+n+' confirmed</span></div><div class="progress" aria-label="'+s+': '+breakdown.map(([k,x])=>x+' '+k).join(', ')+'">'+breakdown.map(([k,x])=>x?'<span class="'+slug(k)+'" title="'+x+' '+k+'" style="width:'+(x/n*100)+'%"></span>':'').join('')+'</div></div>';
 }).join('')+'<div class="readiness-key">'+statuses.map(s=>'<span><i class="status-dot '+slug(s)+'"></i>'+s+'</span>').join('')+'</div>';
 const active=arr.filter(r=>r.status!=='Cancelled');
 const nReview=active.filter(r=>r.review).length;
 const shared=active.reduce((m,r)=>(m[r.date]=(m[r.date]||0)+1,m),{});
 const sameDates=Object.values(shared).filter(n=>n>1).length;
 $('attention').innerHTML='<p><b>'+nReview+'</b> record'+(nReview!==1?'s':'')+' with a different date in the old log; verify the time.</p><p><b>'+sameDates+'</b> date'+(sameDates!==1?'s':'')+' with multiple entries in this view (not necessarily a time collision).</p>';
 $('reviewBtn').disabled=nReview===0;
}
function refreshTable(filtered){
 $('webinarRows').innerHTML=filtered.length?filtered.map(r=>'<tr><td><div class="date-primary">'+dateText(r.date)+'</div><div class="time-secondary '+(r.review?'review-label':'')+'">'+(r.review?'Time to verify':timeText(r.time))+'</div>'+(r.sameDate?'<span class="review-mini">Shared program date</span>':'')+'</td><td>'+seriesPill(r)+taPill(r)+'</td><td><div class="topic"><button class="topic-link" data-record="'+r.id+'">'+escapeHtml(r.topic||'Topic TBD')+'</button></div><div class="speaker">'+escapeHtml(r.speaker)+(r.org?' · '+escapeHtml(r.org):'')+'</div>'+(r.source==='Log tentative'?'<span class="tag-mini">Tentative log</span>':'')+'</td><td>'+statusPill(r)+'</td><td><button class="detail-btn" data-record="'+r.id+'" aria-label="Edit '+escapeHtml(r.speaker)+'">Edit</button></td></tr>').join(''):'<tr><td colspan="5"><div class="empty">No webinars match these filters.</div></td></tr>';
}
function refreshCalendar(filtered){
 const monthFilter=$('month').value;
 if(monthFilter!=='All')visibleCalendarMonth=Number(monthFilter)-1;
 const m=visibleCalendarMonth;
 const start=new Date(Date.UTC(2027,m,1)).getUTCDay();
 const days=new Date(Date.UTC(2027,m+1,0)).getUTCDate();
 const numCells=Math.ceil((start+days)/7)*7;
 const calendarRecords=filtered.filter(r=>Number(r.date.slice(5,7))===m+1);
 const cells=[];
 for(let c=0;c<numCells;c++){
  const day=c-start+1, outside=day<1||day>days;
  if(outside){cells.push('<div class="calendar-day outside"></div>');continue;}
  const date='2027-'+String(m+1).padStart(2,'0')+'-'+String(day).padStart(2,'0');
  const rows=calendarRecords.filter(r=>r.date===date);
  cells.push('<div class="calendar-day"><div class="day-number">'+day+'</div>'+rows.map(r=>'<button class="event-chip '+slug(r.series)+' '+slug(r.status)+'" data-record="'+r.id+'">'+escapeHtml(r.speaker)+'<small>'+escapeHtml(r.status)+' · '+escapeHtml(r.ta)+' · '+(r.review?'Verify time':timeText(r.time))+'</small></button>').join('')+'</div>');
 }
 $('calendarView').innerHTML='<div class="calendar-shell"><div class="calendar-nav"><button id="prevMonth" '+(m===0?'disabled':'')+'>Previous</button><strong>'+months[m]+' 2027</strong><button id="nextMonth" '+(m===11?'disabled':'')+'>Next</button></div><div class="calendar-grid">'+['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(d=>'<div class="day-heading">'+d+'</div>').join('')+cells.join('')+'</div><p class="chart-foot">'+calendarRecords.length+' record'+(calendarRecords.length!==1?'s':'')+' in '+months[m]+' · Select a webinar to view or edit its details.</p></div>';
 $('prevMonth').onclick=()=>moveCalendar(-1);$('nextMonth').onclick=()=>moveCalendar(1);
}
function moveCalendar(delta){visibleCalendarMonth=Math.max(0,Math.min(11,visibleCalendarMonth+delta));$('month').value=String(visibleCalendarMonth+1).padStart(2,'0');render();}
function render(){
 document.querySelectorAll('.series').forEach(b=>{const active=b.dataset.series===series;b.classList.toggle('active',active);b.setAttribute('aria-pressed',active)});
 document.querySelectorAll('[data-view]').forEach(b=>{const active=b.dataset.view===view;b.classList.toggle('active',active);b.setAttribute('aria-pressed',active)});
 $('tableView').hidden=view!=='list';$('calendarView').hidden=view!=='calendar';
 refreshMetrics();
 const f=getFiltered();
 const selected=[$('taFilter').value!=='All'?$('taFilter').value:'',$('status').value!=='All'?$('status').value:'',$('month').value!=='All'?months[Number($('month').value)-1]:'',reviewOnly?'Time review only':''].filter(Boolean);
 $('filterInfo').innerHTML='<b>'+f.length+'</b> of '+scoped().length+' records'+selected.map(s=>'<span class="active-filter">'+escapeHtml(s)+'</span>').join('');
 $('scheduleSub').textContent=series==='All'?'All series, ordered by program date':series+' series, ordered by program date';
 $('footerCount').textContent=f.length+' matching record'+(f.length!==1?'s':'');
 $('exportBtn').disabled=f.length===0;
 if(view==='list')refreshTable(f);else refreshCalendar(f);
}
function field(label,val,full=false){return '<div class="'+(full?'full':'')+'"><span class="field-label">'+escapeHtml(label)+'</span><div class="field-value">'+(val||'Not provided')+'</div></div>'}
function linkField(v,label){const link=safeHref(v);return link?'<a target="_blank" rel="noopener noreferrer" href="'+escapeHtml(link)+'">'+escapeHtml(label)+'</a>':escapeHtml(v||'Not provided')}
function detail(id){
 const r=records.find(x=>x.id===id);if(!r)return;
 const timeLabel=r.review?'Review required — log date differs':r.time?timeText(r.time)+(r.updatedAt?' (current schedule)':' (Management Log)'): 'Not defined';
 $('detailBody').innerHTML='<div class="dialog-header"><div><div class="overline">'+escapeHtml(r.series)+' · WEBINAR RECORD</div><h2>'+escapeHtml(r.topic||'Topic TBD')+'</h2></div><button class="close-button" data-close="detailDialog" aria-label="Close">×</button></div><div class="dialog-content"><div class="detail-tags">'+seriesPill(r)+statusPill(r)+taPill(r)+(r.source==='Log tentative'?'<span class="tag-mini">Tentative log</span>':'')+'</div><div class="detail-subtitle">'+escapeHtml(r.speaker)+'</div><div>'+escapeHtml(r.position||'')+'</div><div style="color:var(--muted);font-size:14px">'+escapeHtml(r.org||'')+'</div><div class="detail-grid">'+field('Technical Activity',escapeHtml(taLabel(r.ta)))+field('TA assignment source',escapeHtml(r.taSource))+field('Original form TA',escapeHtml(r.taOriginal))+field('Additional TA / topic',escapeHtml(r.taOther))+field('Program date',escapeHtml(r.date)) + field('Original workbook date',escapeHtml(r.dateSource))+field('Tijuana time',escapeHtml(timeLabel))+field('Speaker-proposed time',escapeHtml(r.proposedTime))+field('Original log time',escapeHtml(r.logTime))+field('Email',escapeHtml(r.email))+field('LinkedIn',linkField(r.linkedin,'Open LinkedIn profile'))+field('Headshot / photo',linkField(r.photo,'Open photo reference'),true)+field('Status in original file',escapeHtml(r.state),true)+field('Source',escapeHtml(data.source+' · '+r.sourceSheet+' · row '+r.sourceRow),true)+'</div>'+(r.review?'<div class="source-note"><b>Time review:</b> The date in the old log differs from the updated program date. The newer program date is displayed, but the old time is not treated as confirmed.</div>':'')+(r.sameDate?'<div class="source-note">Another active entry shares this program date. Check timing before approving both.</div>':'')+(r.notes?'<div class="source-note">'+escapeHtml(r.notes)+'</div>':'')+field('Planning notes',escapeHtml(r.planningNotes||''),true)+(r.updatedAt?'<p class="edit-meta">Last updated by '+escapeHtml(r.updatedBy)+' · '+escapeHtml(new Date(r.updatedAt).toLocaleString())+'</p>':'')+'<div class="edit-actions"><button class="button primary" id="editRecord" '+(!live?'disabled':'')+'>Edit webinar</button></div></div>';
 $('editRecord').onclick=()=>editRecord(r.id);
 if(!$('detailDialog').open)$('detailDialog').showModal();
}
function showSource(){
 $('sourceContent').innerHTML='<p><b>Original source:</b> '+escapeHtml(data.source)+'</p><p>'+escapeHtml(data.contextNote||'Original scheduling records and TA selections are retained for reference.')+'</p><p>The current program is shared and editable by authorized signed-in visitors. The original dates, status and notes remain available for reference; they are not overwritten by edits. Cancelled webinars remain in the records. Time discrepancies are flagged for review.</p><h2 style="font-size:17px;margin-top:20px">Original workbook notes</h2><ol>'+data.notes.slice(1).map(n=>'<li>'+escapeHtml(n)+'</li>').join('')+'</ol><p style="color:var(--muted)">Changes are saved to the shared protected database, not to the original Excel file, Google Forms, or prior Google Sheet.</p>';
 $('sourceDialog').showModal();
}
const editableFields=['series','date','time','status','topic','speaker','position','org','email','linkedin','photo','planningNotes','ta','taOther'];
function setSync(message,ok){$('syncState').textContent=message;$('syncBar').classList.toggle('offline',!ok)}
async function loadRecords(showMessage=false){
 const sequence=++loadSequence;
 $('refreshData').disabled=true;
 try{
  const res=await window.webinarAPI.list();
  if(!res.ok)throw new Error('Connection unavailable');
  const body=await res.json();
  if(sequence!==loadSequence)return;
  records=body.records;live=true;currentEditor=body.viewer;
  setSync('Shared schedule · Signed in as '+currentEditor,true);render();
  if(showMessage)toast('Shared schedule refreshed');
 }catch(e){
  if(sequence!==loadSequence)return;
  live=false;setSync('Shared schedule unavailable · showing last loaded copy; editing disabled',false);render();
 }finally{if(sequence===loadSequence)$('refreshData').disabled=false}
}
function inputField(label,key,r,type='text',extra=''){
 const value=escapeHtml(r[key]||'');
 return '<label class="edit-field '+(['topic','photo','planningNotes'].includes(key)?'full':'')+'"><span>'+escapeHtml(label)+'</span><input name="'+key+'" type="'+type+'" value="'+value+'" '+extra+'></label>';
}
function editRecord(id){
 if(!live)return;
 const r=records.find(x=>x.id===id);if(!r)return;
 const opt=(values,k)=>values.map(v=>'<option '+(r[k]===v?'selected':'')+'>'+v+'</option>').join('');
 $('detailBody').innerHTML='<div class="dialog-header"><div><div class="overline">SHARED SCHEDULE</div><h2>Edit webinar</h2></div><button class="close-button" data-close="detailDialog" aria-label="Close">×</button></div><form id="editForm" class="dialog-content"><p class="edit-meta">Changes are saved for everyone with access. Cancelling preserves the original record.</p><div class="edit-grid">'+inputField('Webinar title','topic',r,'text','required maxlength="400"')+inputField('Speaker','speaker',r,'text','required maxlength="200"')+'<label class="edit-field"><span>Series</span><select name="series">'+opt(['TAC','Education'],'series')+'</select></label><label class="edit-field"><span>Status</span><select name="status">'+opt(statuses,'status')+'</select></label><label class="edit-field"><span>Technical Activity (TA)</span><select name="ta">'+taCatalog.map(t=>'<option value="'+escapeHtml(t.value)+'" '+(r.ta===t.value?'selected':'')+'>'+escapeHtml(t.label)+'</option>').join('')+'</select></label>'+inputField('Additional TA / topic','taOther',r,'text','maxlength="600"')+inputField('Program date','date',r,'date','required min="2027-01-01" max="2027-12-31"')+inputField('Tijuana time (optional)','time',r,'time')+inputField('Position','position',r,'text','maxlength="250"')+inputField('Organization','org',r,'text','maxlength="250"')+inputField('Email','email',r,'email','maxlength="250"')+inputField('LinkedIn reference','linkedin',r,'text','maxlength="1000"')+inputField('Photo reference','photo',r,'text','maxlength="1000"')+'<label class="edit-field full"><span>Planning notes</span><textarea name="planningNotes" rows="3" maxlength="3000" placeholder="Confirmation, rescheduling or cancellation details">'+escapeHtml(r.planningNotes||'')+'</textarea></label></div><p id="editWarning" class="edit-warning" role="alert" hidden></p><div class="edit-actions"><button type="button" class="button secondary" id="discardEdit">Discard</button><button type="submit" class="button primary" id="saveEdit">Save changes</button></div></form>';
 const form=$('editForm');
 form.elements.date.onchange=()=>{form.elements.time.value='';$('editWarning').textContent='The date changed. Select a new time if known.';$('editWarning').hidden=false};
 $('discardEdit').onclick=()=>detail(id);
 form.onsubmit=async event=>{
  event.preventDefault();if(saving)return;
  const fields=Object.fromEntries(editableFields.map(k=>[k,form.elements[k].value]));
  saving=true;const save=$('saveEdit');save.disabled=true;save.textContent='Saving…';
  $('editWarning').hidden=true;
  try{
   const res=await window.webinarAPI.save(id,r.revision||0,fields);
   const body=await res.json();
   if(!res.ok){
    if(res.status===409&&body.record){const latest=body.record;records=records.map(x=>x.id===id?latest:x);render();detail(id);toast('Updated by another collaborator. Please edit the latest record.');return;}
    throw new Error(body.error||'Changes were not saved');
   }
   ++loadSequence;$('refreshData').disabled=false;records=body.records;live=true;setSync('Shared schedule · Saved for everyone',true);render();detail(id);toast('Webinar saved for everyone');
  }catch(e){if($('editWarning')){$('editWarning').textContent=e.message||'Changes were not saved. Please retry.';$('editWarning').hidden=false}}
  finally{saving=false;if(save.isConnected){save.disabled=false;save.textContent='Save changes'}}
 };
}
$('refreshData').onclick=()=>loadRecords(true);
function toast(msg){const t=$('toast');t.textContent=msg;t.hidden=false;clearTimeout(toast.timer);toast.timer=setTimeout(()=>t.hidden=true,2800)}
function exportCSV(){
 const f=getFiltered();const cols=[['Series','series'],['Technical Activity','ta'],['TA assignment source','taSource'],['Original form TA','taOriginal'],['Additional TA / topic','taOther'],['Program date','date'],['Source date text','dateSource'],['Current Tijuana time','time'],['Speaker proposed time','proposedTime'],['Original log time','logTime'],['Speaker','speaker'],['Position','position'],['Organization','org'],['Topic','topic'],['Email','email'],['LinkedIn','linkedin'],['Photo reference','photo'],['Status','status'],['Original status','state'],['Source sheet','sourceSheet'],['Source row','sourceRow'],['Time review required','review'],['Shared program date','sameDate'],['Notes','notes']];
 const csvVal=v=>'"'+String(v??'').replace(/^[=+\-@]/,m=>"'"+m).replace(/"/g,'""')+'"';
 const csv='\uFEFF'+[cols.map(c=>csvVal(c[0])).join(','),...f.map(r=>cols.map(c=>csvVal(r[c[1]])).join(','))].join('\r\n');
 const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='IEEE_TEMS_Webinars_2027_'+series+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);toast(f.length+' records exported');
}
taCatalog.forEach(t=>$('taFilter').add(new Option(t.label,t.value)));
months.forEach((m,i)=>$('month').add(new Option(m,String(i+1).padStart(2,'0'))));
document.querySelectorAll('.series').forEach(b=>b.onclick=()=>{
 series=b.dataset.series;reviewOnly=false;$('taFilter').value='All';const u=new URL(location.href);if(series==='All')u.searchParams.delete('series');else u.searchParams.set('series',series);history.replaceState({},'',u);render();
});
document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{view=b.dataset.view;if($('month').value!=='All')visibleCalendarMonth=Number($('month').value)-1;render();});
$('includeLog').onchange=render;$('search').oninput=render;$('status').onchange=render;$('taFilter').onchange=render;$('month').onchange=render;
$('reviewBtn').onclick=()=>{reviewOnly=true;$('taFilter').value='All';$('status').value='All';$('month').value='All';$('search').value='';view='list';render();$('schedule').scrollIntoView({block:'start',behavior:'smooth'});};
$('clearFilters').onclick=()=>{reviewOnly=false;$('taFilter').value='All';$('month').value='All';$('status').value='All';$('search').value='';render()};
$('sourceBtn').onclick=showSource;$('exportBtn').onclick=exportCSV;
document.addEventListener('click',e=>{const r=e.target.closest('[data-record]');if(r){detail(r.dataset.record);return;}const c=e.target.closest('[data-close]');if(c)$(c.dataset.close).close();});
for(const id of ['detailDialog','sourceDialog'])$(id).addEventListener('click',e=>{if(e.target===$(id))$(id).close()});
render();
loadRecords();
window.setInterval(()=>{if(!saving&&!$('detailDialog').open&&!$('sourceDialog').open&&!document.hidden)loadRecords();},45000);
