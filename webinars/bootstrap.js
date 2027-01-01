'use strict';
const config={"url":"https://hhvilqwdonbwvajmckrr.supabase.co","key":"sb_publishable_k8FSL_J3rLKjFeV-s_KwFQ_MXsKI6l8"};
const sessionKey='tems-webinars-auth-session-v1';
let session=null,refreshing=null,activateMode=false;
const byId=id=>document.getElementById(id);
const form=byId('authForm'), message=byId('authMessage');
function showError(text){message.hidden=false;message.textContent=text}
function clearError(){message.hidden=true;message.textContent=''}
function saveSession(value){session=value;sessionStorage.setItem(sessionKey,JSON.stringify(value))}
function forgetSession(){session=null;sessionStorage.removeItem(sessionKey)}
const publicHeaders=()=>({'apikey':config.key,'Content-Type':'application/json'});
async function json(res){try{return await res.json()}catch{return {}}}
async function authenticate(email,password){
 const res=await fetch(config.url+'/auth/v1/token?grant_type=password',{method:'POST',headers:publicHeaders(),body:JSON.stringify({email,password})});
 const data=await json(res);if(!res.ok||!data.access_token)throw Error('Unable to sign in. Check your credentials or activate your invitation first.');
 saveSession({...data,expires_at:data.expires_at||Math.floor(Date.now()/1000)+data.expires_in});
}
async function refreshSession(){
 if(!session?.refresh_token)throw Error('Please sign in again.');
 if(!refreshing)refreshing=(async()=>{
  const res=await fetch(config.url+'/auth/v1/token?grant_type=refresh_token',{method:'POST',headers:publicHeaders(),body:JSON.stringify({refresh_token:session.refresh_token})});
  const data=await json(res);if(!res.ok||!data.access_token){forgetSession();throw Error('Your session expired. Please sign in again.');}
  saveSession({...data,expires_at:data.expires_at||Math.floor(Date.now()/1000)+data.expires_in});
 })().finally(()=>refreshing=null);
 return refreshing;
}
async function authorizedFetch(path,options={}){
 if(!session?.access_token)throw Error('Please sign in.');
 if(session.expires_at < Math.floor(Date.now()/1000)+45)await refreshSession();
 const perform=()=>fetch(config.url+path,{...options,headers:{...publicHeaders(),...(options.headers||{}),'Authorization':'Bearer '+session.access_token},cache:'no-store'});
 let res=await perform();if(res.status===401){await refreshSession();res=await perform()}return res;
}
function merge(row){
 const r={...row.source_data,...row.fields,id:row.id,revision:row.revision,updatedAt:row.updated_at||'',updatedBy:row.updated_by||'',planningNotes:row.fields.planningNotes||''};
 if(row.ta_source)r.taSource=row.ta_source;
 if(row.revision){const logDate=r.logTime.match(/^\d{4}-\d{2}-\d{2}/)?.[0];r.review=!r.time&&Boolean(logDate&&logDate!==r.date);}
 return r;
}
function decorate(records){
 const counts=new Map();for(const r of records)if(r.status!=='Cancelled')counts.set(r.date,(counts.get(r.date)||0)+1);
 return records.map(r=>({...r,sameDate:r.status!=='Cancelled'&&(counts.get(r.date)||0)>1})).sort((a,b)=>a.date.localeCompare(b.date)||Number(a.source!=='Main calendar')-Number(b.source!=='Main calendar')||a.speaker.localeCompare(b.speaker));
}
async function getRecords(){
 const response=await authorizedFetch('/rest/v1/tems_webinars?select=id,source_data,fields,revision,updated_at,updated_by,ta_source&order=id.asc');
 if(!response.ok)throw Error('The shared schedule is not available.');
 const rows=await response.json();if(!Array.isArray(rows)||!rows.length)throw Error('This account is not authorized for the webinar dashboard.');
 return decorate(rows.map(merge));
}
const asResponse=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});
window.webinarAPI={
 async list(){try{return asResponse({records:await getRecords(),viewer:session.user?.email||'Authorized member'})}catch(e){return asResponse({error:e.message},403)}},
 async save(id,revision,fields){
  try{
   const response=await authorizedFetch('/rest/v1/tems_webinars?id=eq.'+encodeURIComponent(id)+'&revision=eq.'+encodeURIComponent(revision),{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({fields,revision:revision+1})});
   const rows=await json(response);
   if(!response.ok)return asResponse({error:rows.message||'The change was not saved. Please check the details.'},response.status);
   if(!Array.isArray(rows)||!rows.length){const records=await getRecords();return asResponse({error:'Another collaborator changed this webinar.',record:records.find(r=>r.id===id)},409);}
   return asResponse({records:await getRecords(),record:merge(rows[0])})
  }catch(e){return asResponse({error:e.message||'Unable to save'},503)}
 }
};
async function mount(){
 const res=await authorizedFetch('/rest/v1/tems_metadata?id=eq.program&select=data');
 if(!res.ok)throw Error('Unable to reach the protected dashboard.');
 const meta=await res.json();if(!meta[0]?.data)throw Error('This account is not authorized for the webinar dashboard.');
 const records=await getRecords();
 window.WEBINAR_DATA={...meta[0].data,records};
 byId('authPanel').hidden=true;byId('dashboard').hidden=false;
 const script=document.createElement('script');script.src='app.js';script.onerror=()=>{byId('dashboard').hidden=true;byId('authPanel').hidden=false;showError('Dashboard could not load. Refresh and try again.')};document.body.appendChild(script);
}
byId('switchAuth').onclick=()=>{
 activateMode=!activateMode;clearError();byId('codeField').hidden=!activateMode;form.elements.code.required=activateMode;form.elements.password.autocomplete=activateMode?'new-password':'current-password';form.elements.password.minLength=activateMode?12:1;byId('passwordLabel').textContent=activateMode?'Choose your password (at least 12 characters)':'Password';byId('authSubmit').textContent=activateMode?'Activate and sign in':'Sign in';byId('switchAuth').textContent=activateMode?'Already activated? Sign in':'First time? Activate your access';byId('authIntro').textContent=activateMode?'Enter the one-time invitation code provided for your email and choose a password.':'Sign in with your authorized email to manage the shared TAC and Education schedule.';
};
form.onsubmit=async event=>{
 event.preventDefault();clearError();const submit=byId('authSubmit');submit.disabled=true;const oldLabel=submit.textContent;submit.textContent='Please wait…';
 const email=form.elements.email.value.trim().toLowerCase(),password=form.elements.password.value;
 try{
  if(activateMode){const response=await fetch(config.url+'/functions/v1/activate-webinar',{method:'POST',headers:publicHeaders(),body:JSON.stringify({email,password,code:form.elements.code.value.trim()})});const result=await json(response);if(!response.ok||!result.ok)throw Error(result.error||'Activation failed. Contact your administrator.');}
  await authenticate(email,password);form.reset();await mount();
 }catch(e){forgetSession();showError(e.message||'Unable to connect. Please retry.')}
 finally{submit.disabled=false;submit.textContent=oldLabel}
};
byId('signOut').onclick=async()=>{
 try{if(session)await authorizedFetch('/auth/v1/logout',{method:'POST'})}catch{}finally{forgetSession();location.reload()}
};
(async()=>{try{const value=sessionStorage.getItem(sessionKey);if(value){session=JSON.parse(value);await mount()}}catch(e){forgetSession();showError(e.message||'Please sign in again.')}})();
