// Форматирование дат, сроков и экранирование HTML в окне программы.
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[c]))}
function now(){let d=new Date(),weekday=d.toLocaleDateString('ru-RU',{weekday:'long'});weekday=weekday.charAt(0).toUpperCase()+weekday.slice(1);return {d,ds:d.toLocaleDateString('ru-RU'),weekday,ts:d.toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit',second:'2-digit'}),iso:d.toISOString(),short:d.toLocaleString('ru-RU',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})}}
const ISO_DATE_RE=/^\d{4}-\d{2}-\d{2}T/;
function fmtShort(v){
  if(!v)return '';
  if(ISO_DATE_RE.test(String(v))){const d=new Date(v);if(!isNaN(d))return d.toLocaleString('ru-RU',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});}
  return String(v);
}
function hhmm(v){const d=parseStoredDate?.(v)||new Date(v);return d&&!isNaN(d)?d.toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'}):'';}
function plural(n,one,few,many){const m10=n%10,m100=n%100;return m10===1&&m100!==11?one:m10>=2&&m10<=4&&(m100<12||m100>14)?few:many;}
function durationText(ms){
  let m=Math.floor(Math.abs(ms)/60000),days=Math.floor(m/1440);m%=1440;let h=Math.floor(m/60),min=m%60;
  let parts=[];if(days)parts.push(days+' '+plural(days,'день','дня','дней'));if(h)parts.push(h+' '+plural(h,'час','часа','часов'));if(min||!parts.length)parts.push(min+' '+plural(min,'минуту','минуты','минут'));
  return parts.join(' ');
}
function deadlineText(value,stopAt){
  if(!value)return '';
  let d=new Date(value),n=stopAt?new Date(stopAt):new Date(),diff=d-n;
  if(isNaN(d))return '';
  let date=d.toLocaleDateString('ru-RU',{day:'2-digit',month:'2-digit',year:'numeric'}),time=d.toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'});
  if(diff<=0){
    let m=Math.floor(Math.abs(diff)/60000),days=Math.floor(m/1440);m%=1440;let h=Math.floor(m/60),min=m%60;
    let parts=[];if(days)parts.push(days+' '+plural(days,'день','дня','дней'));if(h)parts.push(h+' '+plural(h,'час','часа','часов'));if(min||!parts.length)parts.push(min+' '+plural(min,'минуту','минуты','минут'));
    return {text:'Просрочено на '+parts.join(' '),overdue:true};
  }
  let m=Math.floor(diff/60000),days=Math.floor(m/1440);m%=1440;let h=Math.floor(m/60),min=m%60;
  let parts=[];if(days)parts.push(days+' '+plural(days,'день','дня','дней'));if(h)parts.push(h+' '+plural(h,'час','часа','часов'));if(min||!parts.length)parts.push(min+' '+plural(min,'минуту','минуты','минут'));
  return {text:'Срок: '+date+' '+time+' (через '+parts.join(' ')+')',soon:diff<24*60*60*1000,urgent:diff<2*60*60*1000};
}
function deadlineHtml(value,stopAt){let x=deadlineText(value,stopAt);return x?`<p class="deadline ${x.overdue?'overdue':x.urgent?'urgent':x.soon?'soon':''}">⏱ ${esc(x.text)}</p>`:''}
function fmtDeadlineValue(v){
  if(!v)return 'без срока';
  const d=new Date(v);if(isNaN(d))return String(v);
  return d.toLocaleDateString('ru-RU',{day:'2-digit',month:'2-digit',year:'numeric'})+' '+d.toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'});
}