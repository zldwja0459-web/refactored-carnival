// 기존 해남소방서 XLSX 서식 전용. 브라우저 내에서 필요한 셀만 파싱합니다.
// 외부 스프레드시트 서비스나 파일 전송을 사용하지 않습니다.
const decoder=new TextDecoder();
function xml(text){const root=new DOMParser().parseFromString(text,'application/xml');if(root.getElementsByTagName('parsererror').length)throw Error('엑셀 XML을 읽을 수 없습니다.');return root;}
const tags=(node,name)=>Array.from(node.getElementsByTagNameNS('*',name));
const textOf=(node,name)=>tags(node,name).map(e=>e.textContent).join('');
function normPath(base,target){const arr=(target.startsWith('/')?target.slice(1):base+'/'+target).split('/'),out=[];for(const s of arr){if(s==='..')out.pop();else if(s&&s!=='.')out.push(s);}return out.join('/');}
async function unzip(buffer){
 const v=new DataView(buffer),b=new Uint8Array(buffer);let end=-1;
 for(let p=b.length-22;p>=Math.max(0,b.length-65557);p--)if(v.getUint32(p,true)===0x06054b50&&p+22+v.getUint16(p+20,true)===b.length){end=p;break;}
 if(end<0)throw Error('정상적인 .xlsx 압축 파일이 아닙니다.');
 let p=v.getUint32(end+16,true),count=v.getUint16(end+10,true),files=new Map();
 if(count>3000)throw Error('지원 범위를 초과한 파일입니다.');
 for(let i=0;i<count;i++){if(p+46>b.length||v.getUint32(p,true)!==0x02014b50)throw Error('압축 파일 구조 오류');const flags=v.getUint16(p+8,true),method=v.getUint16(p+10,true),size=v.getUint32(p+20,true),usize=v.getUint32(p+24,true),n=v.getUint16(p+28,true),extra=v.getUint16(p+30,true),comment=v.getUint16(p+32,true),offset=v.getUint32(p+42,true),name=decoder.decode(b.subarray(p+46,p+46+n));files.set(name,{flags,method,size,usize,offset});p+=46+n+extra+comment;}
 return async name=>{const info=files.get(name);if(!info)return null;const {flags,method,size,usize,offset}=info;if(flags&1)throw Error('암호화된 엑셀은 지원하지 않습니다.');if(usize>20_000_000||offset+30>b.length||v.getUint32(offset,true)!==0x04034b50)throw Error('엑셀 내부 파일이 너무 크거나 손상되었습니다.');const start=offset+30+v.getUint16(offset+26,true)+v.getUint16(offset+28,true);if(start+size>b.length)throw Error('압축 데이터 오류');const data=b.slice(start,start+size);if(method===0)return decoder.decode(data);if(method!==8||typeof DecompressionStream==='undefined')throw Error('최신 Chrome·Edge·Safari에서 다시 시도해 주세요.');let stream;try{stream=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));}catch{throw Error('이 브라우저는 XLSX 압축 해제를 지원하지 않습니다. 최신 Chrome 또는 Edge를 이용하세요.');}const reader=stream.getReader();let length=0;const chunks=[];while(true){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;if(length>20_000_000||length>usize){reader.cancel();throw Error('엑셀 압축 해제 용량 초과');}chunks.push(value);}const out=new Uint8Array(length);let at=0;for(const c of chunks){out.set(c,at);at+=c.byteLength;}return decoder.decode(out);};
}
function col(letter){let n=0;for(const c of letter)n=n*26+c.charCodeAt(0)-64;return n;}
export async function readRosterFile(file){
 if(!/\.xlsx$/i.test(file.name)||file.size>15_000_000)throw Error('15MB 이하의 .xlsx 파일만 지원합니다.');
 const get=await unzip(await file.arrayBuffer()),workbook=await get('xl/workbook.xml'),rels=await get('xl/_rels/workbook.xml.rels');
 if(!workbook||!rels)throw Error('엑셀 통합문서 구조를 찾지 못했습니다.');
 const book=xml(workbook),rr=xml(rels),sheet=tags(book,'sheet').find(s=>s.getAttribute('name').includes('출동부대편성표')||s.getAttribute('name').replace(/\s/g,'').includes('출동부대편성표'));
 if(!sheet)throw Error('출동부대편성표 시트를 찾지 못했습니다. 기존 해남소방서 서식을 사용하세요.');
 const rid=sheet.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id')||sheet.getAttribute('r:id');
 const rel=tags(rr,'Relationship').find(r=>r.getAttribute('Id')===rid);
 if(!rel)throw Error('편성표 시트 경로를 찾지 못했습니다.');
 const sheetText=await get(normPath('xl',rel.getAttribute('Target')));if(!sheetText)throw Error('편성표 시트가 비어 있습니다.');
 const sharedRel=tags(rr,'Relationship').find(r=>r.getAttribute('Type')?.endsWith('/sharedStrings'));
 const sharedText=await get(sharedRel?normPath('xl',sharedRel.getAttribute('Target')):'xl/sharedStrings.xml');
 const ss=sharedText?tags(xml(sharedText),'si').map(si=>textOf(si,'t')):[];
 const ws=xml(sheetText),cells={},merges={};
 for(const c of tags(ws,'c')){const ref=c.getAttribute('r'),type=c.getAttribute('t'),m=ref?.match(/^([A-Z]+)(\d+)$/);if(!m||col(m[1])>23||+m[2]>68)continue;const raw=textOf(c,'v');cells[ref]=type==='s'?(ss[Number(raw)]||''):type==='inlineStr'?textOf(c,'t'):type==='e'?'':raw;}
 for(const m of tags(ws,'mergeCell')){const ref=m.getAttribute('ref')||'',match=ref.match(/^([A-Z]+)(\d+):([A-Z]+)(\d+)$/);if(match)merges[match[1]+match[2]]=Number(match[4]);}
 return parseRoster(cells,merges);
}
const groups=[
 ['해남센터','C','D','E',46],['해남 관할 지역대','F','G','H',46],['땅끝센터','I','J','K',46],
 ['땅끝 관할 지역대','L','M','N',46],['해남구조대','O','P','Q',24],['현장대응단','R','S','T',24],
 ['행정부서','U','V','W',28]
];
export function parseRoster(cells,merges={}){
 const val=(c,r)=>String(cells[c+r]??'').trim(),num=(c,r)=>{const x=val(c,r);return x!==''&&Number.isFinite(+x)?+x:null;};
 const title=val('B',2),date=title.match(/(20\d{2})\s*[.\-년]\s*(\d{1,2})\s*[.\-월]\s*(\d{1,2})/);
 if(!date||!val('B',11).includes('총계')||!val('B',14).includes('근무'))throw Error('편성표의 날짜 또는 표 구조가 일치하지 않습니다.');
 const dateStr=date[1]+'-'+date[2].padStart(2,'0')+'-'+date[3].padStart(2,'0');
 if(isNaN(Date.parse(dateStr))||new Date(dateStr+'T00:00:00Z').toISOString().slice(0,10)!==dateStr)throw Error('편성 날짜가 올바르지 않습니다.');
 const units=groups.map(([name,vc,dc,nc,end])=>{
  const vehicles=[];for(let r=16;r<=end;r++){const label=val(vc,r);if(!label)continue;const stop=Math.min(merges[vc+r]||r,end);let day=[],night=[];for(let k=r;k<=stop;k++){if(val(dc,k))day.push(val(dc,k));if(val(nc,k))night.push(val(nc,k));}vehicles.push({name:label,day,night});}
  return {name,total:num(dc,11),vehicleTotal:num(vc,11),workDay:num(dc,14),workNight:num(nc,14),offDay:num(dc,13),offNight:num(nc,13),absentDay:num(dc,12),absentNight:num(nc,12),vehicles};
 });
 if(units.reduce((n,u)=>n+u.vehicles.length,0)<5)throw Error('차량 편성을 충분히 읽지 못했습니다. 기존 서식의 셀 위치를 확인하세요.');
 const absenceLabels=['연가','특가','병가','공가','교육','출장','휴직','휴무','기타'];
 const absence=absenceLabels.map((name,i)=>({name,day:num(String.fromCharCode(75+i),6),night:num(String.fromCharCode(75+i),7)}));
 const command=[];for(let r=31;r<=42;r++){const row=['P','R','T','V'].map(c=>val(c,r));if(row.some(Boolean))command.push(row);}
 const match=title.match(/당번\s*([^,\n\-]+)[,，]?\s*본부\s*([^\n\-]+)/);
 const teams=match?'당번 '+match[1].trim()+' · 본부 '+match[2].trim():title.split('\n').slice(1).join(' ').replace(/^-|-$/g,'').trim();
 return {date:dateStr,teams,summary:{personnel:num('K',3),day:num('N',3),night:num('N',4),absDay:num('L',3),absNight:num('L',4),offDay:num('M',3),offNight:num('M',4),vehicleTotal:num('O',4),vehiclesReady:num('P',4),wildfire:num('Q',4),broken:num('R',4),other:num('S',4)},duty:[val('T',4),val('V',4)],units,absence,command,commandTitle:val('P',29)};
}
