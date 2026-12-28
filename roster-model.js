// Shared, testable model for independent department registration.
export const DEPTS=[
 ['haenam','해남센터'],['haenam-local','해남 관할 지역대'],['ttangkkeut','땅끝센터'],['ttangkkeut-local','땅끝 관할 지역대'],['rescue','해남구조대'],['response','현장대응단'],['office','행정부서']
];
export const COUNTS=[['total','현원'],['workDay','주간 근무'],['workNight','야간 근무'],['vehicleTotal','차량 총계'],['ready','출동가능 차량'],['broken','고장 차량'],['wildfire','산불진화'],['other','기타 차량'],['absentDay','주간 사고'],['absentNight','야간 사고'],['offDay','주간 비번'],['offNight','야간 비번']];
export function dateKST(now=new Date()){const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);const o=Object.fromEntries(parts.map(x=>[x.type,x.value]));return o.year+'-'+o.month+'-'+o.day;}
export function validDate(date){return /^20\d{2}-\d{2}-\d{2}$/.test(date)&&!Number.isNaN(Date.parse(date))&&new Date(date+'T00:00:00Z').toISOString().slice(0,10)===date;}
export function blankUnit(id){const name=DEPTS.find(x=>x[0]===id)?.[1];if(!name)throw Error('올바른 부서를 선택하세요.');return {name,...Object.fromEntries(COUNTS.map(([k])=>[k,null])),vehicles:[]};}
export function normalizedUnit(id,data){const out=blankUnit(id);for(const [k] of COUNTS){const v=data?.[k];out[k]=typeof v==='number'&&Number.isInteger(v)&&v>=0&&v<=999?v:null;}
 out.vehicles=(Array.isArray(data?.vehicles)?data.vehicles:[]).slice(0,80).map(v=>({name:String(v?.name||'').trim().slice(0,100),day:(Array.isArray(v?.day)?v.day:[]).slice(0,50).map(x=>String(x).trim().slice(0,100)).filter(Boolean),night:(Array.isArray(v?.night)?v.night:[]).slice(0,50).map(x=>String(x).trim().slice(0,100)).filter(Boolean)})).filter(v=>v.name);
 return out;}
export function unitFromLegacy(id,parent){const label=DEPTS.find(x=>x[0]===id)?.[1];return parent?.payload?.units?.find(x=>x.name===label)||null;}
export function composeRoster(date,parent,records){
 if(!parent)return null;
 const legacy=parent.payload||null;
 const units=DEPTS.map(([id])=>{const entry=records.get(id),original=unitFromLegacy(id,parent);return {...normalizedUnit(id,entry?.unit||original),id,registered:Boolean(entry||original),source:entry?'직접 등록':original?'엑셀':'미등록',version:entry?.version||0,updatedAt:entry?.updatedAt||null};});
 const registered=units.filter(u=>u.registered);
 const totals={};const coverage={};const metrics={personnel:'total',day:'workDay',night:'workNight',absDay:'absentDay',absNight:'absentNight',offDay:'offDay',offNight:'offNight',vehicleTotal:'vehicleTotal',vehiclesReady:'ready',wildfire:'wildfire',broken:'broken',other:'other'};
 for(const [key,field] of Object.entries(metrics)){const known=registered.map(u=>u[field]).filter(n=>typeof n==='number');totals[key]=known.length?known.reduce((a,b)=>a+b,0):null;coverage[key]=known.length;}
 // A legacy sheet's original whole-station aggregates are valid only until a unit is edited.
 const useLegacy=legacy&&records.size===0;
 return {date,teams:parent.teams||legacy?.teams||'',units,registeredCount:registered.length,summary:useLegacy?legacy.summary:totals,coverage:useLegacy?null:coverage,absence:useLegacy?legacy.absence||[]:[],duty:legacy?.duty||[],command:legacy?.command||[],commandTitle:legacy?.commandTitle||'',legacyContext:Boolean(legacy)};
}
export function cleanNames(text){const names=String(text||'').split(/[\n,，]+/).map(x=>x.trim()).filter(Boolean);return [...new Set(names)];}
export function validateDraft(id,input){
 const unit=blankUnit(id);
 for(const [key,label] of COUNTS){const value=input[key];if(value===null||value===''||value===undefined){unit[key]=null;continue;}const n=Number(value);if(!Number.isInteger(n)||n<0||n>999)throw Error(label+'은 0~999의 정수로 입력하세요.');unit[key]=n;}
 if(!Array.isArray(input.vehicles)||input.vehicles.length>80)throw Error('차량 행은 최대 80개까지 입력할 수 있습니다.');
 const seen=new Set();
 for(const v of input.vehicles){
  const name=String(v.name||'').trim(),day=Array.isArray(v.day)?[...new Set(v.day.map(x=>String(x).trim()).filter(Boolean))]:cleanNames(v.day),night=Array.isArray(v.night)?[...new Set(v.night.map(x=>String(x).trim()).filter(Boolean))]:cleanNames(v.night);
  if(!name&&!day.length&&!night.length)continue;
  if(!name||name.length>100)throw Error('차량명을 1~100자로 입력하세요.');
  if(seen.has(name))throw Error('같은 차량명이 중복되었습니다: '+name+' (차량을 구분해서 입력하세요).');seen.add(name);
  if(day.length>50||night.length>50||[...day,...night].some(x=>x.length>100))throw Error('차량별 근무자 이름은 각 주·야간 최대 50명, 100자 이내로 입력하세요.');
  unit.vehicles.push({name,day,night});
 }
 return unit;
}
export function assertVersion(expected,actual){if(expected!==actual){const e=new Error('다른 대원이 이 부서를 먼저 수정했습니다. 최신 편성을 다시 불러온 뒤 수정해 주세요.');e.code='conflict';throw e;}}

// A quick registration is merged with the server's latest unit, so unrelated names remain intact.
export function appendPeople(id,source,vehicle,shift,names){
 const u=normalizedUnit(id,source),label=String(vehicle||'').trim();if(!label||label.length>100)throw Error('차량명을 입력하세요.');if(!['day','night','both'].includes(shift))throw Error('근무 구분을 선택하세요.');const add=cleanNames(names);if(!add.length||add.some(n=>n.length>100)||add.length>50)throw Error('등록할 대원 이름을 확인하세요.');
 let v=u.vehicles.find(x=>x.name===label);if(!v){v={name:label,day:[],night:[]};u.vehicles.push(v);}
 for(const s of shift==='both'?['day','night']:[shift])v[s]=[...new Set([...v[s],...add])];
 return validateDraft(id,u);
}
