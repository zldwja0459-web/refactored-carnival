import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseRoster} from '../xlsx.js';
const fixture=()=>({'B2':'출동부대 편성표[2027. 1. 2.(토)]\n-당번 A팀, 본부 B팀-',B11:'총계',B14:'근무',K3:'120',N3:'40',N4:'36',O4:'24',P4:'21',C16:'구급차',D16:'예시 대원 A',E16:'예시 대원 B',D17:'예시 대원 C',E17:'예시 대원 D',F16:'지역대 펌프차',G16:'예시 대원 E',I16:'센터 펌프차',J16:'예시 대원 F',L16:'지역대 구급차',M16:'예시 대원 G',O16:'구조차',P16:'예시 대원 H',R16:'지휘차',S16:'예시 지휘관',K6:'2',P29:'통제단',P31:'예시 담당'});
test('기존 표 위치에 맞춰 날짜, 주야간 인원 및 병합 차량을 파싱',()=>{const r=parseRoster(fixture(),{C16:17});assert.equal(r.date,'2027-01-02');assert.equal(r.summary.personnel,120);assert.equal(r.summary.day,40);assert.equal(r.summary.night,36);assert.deepEqual(r.units[0].vehicles[0].day,['예시 대원 A','예시 대원 C']);assert.equal(r.units.length,7);assert.equal(r.absence[0].day,2);assert.equal(r.command.length,1);});
test('개별 사고자/휴직자 내역은 전송 모델에 포함하지 않음',()=>{const cells=fixture();cells.C47='개별 사고자 비공개';cells.C61='개별 휴직자 비공개';const r=parseRoster(cells);assert.ok(!JSON.stringify(r).includes('비공개'));});
test('다른 양식은 가져오지 않음',()=>{assert.throws(()=>parseRoster({B2:'다른 양식'}));});
test('유효하지 않은 날짜를 거부',()=>{const cells=fixture();cells.B2='2027. 2. 31.';assert.throws(()=>parseRoster(cells));});
