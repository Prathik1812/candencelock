(function(){
'use strict';
var KEY='cadencelock.profile.v1';
var $=function(i){return document.getElementById(i)};
var pw=$('pw'),msg=$('msg'),bars=$('bars'),cad=$('cad');
var ts=[];            // timestamps, one per character currently in the input
var mode='enroll';    // 'enroll' | 'verify'
var reps=[];          // enrollment repetitions: {phrase, intervals}
var normalized=false;
var history=[];
var profile=load();

function load(){try{return JSON.parse(localStorage.getItem(KEY))}catch(e){return null}}
function save(p){try{localStorage.setItem(KEY,JSON.stringify(p))}catch(e){}}

function getIntervals(t){var d=[];for(var i=1;i<t.length;i++)d.push(t[i]-t[i-1]);return d}
function clearVerdict(){cad.classList.remove('granted','denied')}

/* keydown: keeps ts in lockstep with text */
pw.addEventListener('keydown',function(e){
  if(e.repeat){e.preventDefault();return}                       // ignore held keys
  var k=e.key;
  if(k==='Backspace'){ if(ts.length)ts.pop(); return }          // one char removed -> one timestamp removed
  if(k==='Enter'||k==='Tab')return;
  if(k==='Delete'||k==='ArrowLeft'||k==='ArrowRight'||k==='Home'||k==='End'){e.preventDefault();return} // caret moves would desync
  if((e.ctrlKey||e.metaKey)&&/^[axvc]$/i.test(k)){e.preventDefault();return}
  if(k.length===1&&!e.ctrlKey&&!e.metaKey&&!e.altKey){clearVerdict();ts.push(performance.now())} // Shift alone has key "Shift" (length>1): ignored; "S" counts once
});
/* input: safety net so ts.length never exceeds text length */
pw.addEventListener('input',function(){
  if(!pw.value){ts=[]}
  else if(ts.length>pw.value.length){ts.length=pw.value.length}
  renderLive();
});
['paste','drop','cut','copy'].forEach(function(n){pw.addEventListener(n,function(e){e.preventDefault();say('Copy/paste is blocked.',null)})});

function say(t,ok){msg.textContent=t;msg.className=ok===true?'ok':ok===false?'bad':''}

/* scoring: per gap = max(0, 1 - |actual-expected|/expected); similarity = mean * 100 */
function score(expected,actual){
  var a=actual.slice();
  if(normalized){
    var se=sum(expected),sa=sum(a);
    if(sa>0)a=a.map(function(x){return x*se/sa});
  }
  var tot=0;
  for(var i=0;i<expected.length;i++){
    var err=Math.abs(a[i]-expected[i])/expected[i];
    tot+=Math.max(0,1-err);
  }
  return {pct:tot/expected.length*100,adj:a};
}
function sum(a){return a.reduce(function(x,y){return x+y},0)}

function drawBars(expected,actual){
  bars.innerHTML='';
  var n=Math.max(expected.length,actual.length);
  $('empty').classList.toggle('hide',n>0);
  var mx=Math.max.apply(null,expected.concat(actual).concat([1]));
  for(var i=0;i<n;i++){
    var b=document.createElement('div');b.className='beat';
    var e=document.createElement('i');e.className='e';
    e.style.height=(expected[i]!=null?expected[i]/mx*100:0)+'%';
    var a=document.createElement('i');a.className='a';
    a.style.height=(actual[i]!=null?actual[i]/mx*100:0)+'%';
    if(actual[i]!=null&&expected[i]!=null&&Math.abs(actual[i]-expected[i])/expected[i]>0.5)a.classList.add('off');
    var l=document.createElement('em');l.textContent=actual[i]!=null?Math.round(actual[i]):(expected[i]!=null?Math.round(expected[i]):'');
    b.title='Gap '+(i+1)+': expected '+(expected[i]!=null?Math.round(expected[i]):'-')+' ms, actual '+(actual[i]!=null?Math.round(actual[i]):'-')+' ms';
    b.appendChild(l);b.appendChild(e);b.appendChild(a);bars.appendChild(b);
  }
}
function setMatch(p){$('matchNum').textContent=p==null?'--':p.toFixed(1)+'%';$('meter').style.width=(p||0)+'%'}
function expectedNow(){
  if(mode==='verify'&&profile)return profile.intervals;
  if(mode==='enroll'&&reps.length){var L=reps[0].intervals.length;return reps[0].intervals.map(function(_,i){return sum(reps.map(function(r){return r.intervals[i]}))/reps.length})}
  return [];
}
function renderLive(){
  var act=getIntervals(ts);
  var exp=expectedNow();
  drawBars(exp,act);
  if(exp.length&&act.length){
    var k=Math.min(exp.length,act.length);
    setMatch(score(exp.slice(0,k),act.slice(0,k)).pct);
  }else setMatch(null);
}

function reset(){ts=[];pw.value='';renderLive()}

$('form').addEventListener('submit',function(e){
  e.preventDefault();
  var phrase=pw.value;
  if(phrase.length<4||ts.length!==phrase.length){say('Passphrase too short or out of sync. Retype it (4+ characters).',false);reset();return}
  var iv=getIntervals(ts);
  if(mode==='enroll')enrol(phrase,iv);else verify(phrase,iv);
});

function steps(){
  var s=$('steps');s.className='steps'+(mode==='verify'?' verify':'');
  [].forEach.call(s.children,function(li,i){
    li.className=mode==='verify'||i<reps.length?'done':(i===reps.length?'active':'');
  });
}
function profInfo(){
  $('profInfo').textContent=profile?'Enrolled: '+profile.intervals.length+' gaps · '+(profile.phrase.length)+' characters · saved locally.':'No profile enrolled.';
}

function enrol(phrase,iv){
  if(reps.length&&reps[0].phrase!==phrase){say('Passphrase differs from repetition 1. Start this repetition again.',false);reset();return}
  reps.push({phrase:phrase,intervals:iv});
  if(reps.length<3){
    $('lab').textContent='Enrollment '+(reps.length+1)+' of 3: type the same passphrase again and press Enter.';
    say('Repetition '+reps.length+' of 3 recorded.',true);steps();reset();return;
  }
  var avg=iv.map(function(_,i){return sum(reps.map(function(r){return r.intervals[i]}))/3});
  profile={phrase:phrase,intervals:avg};save(profile);
  drawBars(avg,avg);setMatch(100);
  reps=[];say('Profile saved. Switch to Unlock.',true);setMode('verify',true);
}

function verify(phrase,iv){
  if(!profile){say('No profile yet. Enroll first.',false);reset();return}
  var need=100-Number($('tol').value);
  var ok=phrase===profile.phrase&&iv.length===profile.intervals.length;
  var r=ok?score(profile.intervals,iv):{pct:0,adj:iv};
  var pass=ok&&r.pct>=need;
  drawBars(profile.intervals,r.adj);
  setMatch(r.pct);
  var p=r.pct.toFixed(1);
  $('vWord').textContent=pass?'ACCESS GRANTED':'ACCESS DENIED';
  $('vPct').textContent=ok?p+'% match · needed '+need+'%':'passphrase text mismatch';
  cad.classList.remove('granted','denied');void cad.offsetWidth;cad.classList.add(pass?'granted':'denied');
  say(pass?'UNLOCKED. Similarity '+p+'% (needed '+need+'%).':(ok?'DENIED. Similarity '+p+'% (needed '+need+'%).':'DENIED. Passphrase text does not match. Similarity 0%.'),pass);
  history.unshift({pass:pass,pct:p,t:new Date().toLocaleTimeString()});history=history.slice(0,5);
  $('hist').innerHTML=history.map(function(h){return '<li class="'+(h.pass?'p':'f')+'"><span>'+h.t+'</span><b>'+(h.pass?'unlocked':'denied')+' · '+h.pct+'%</b></li>'}).join('');
  ts=[];pw.value='';
}

function setMode(m,keepMsg){
  mode=m;reps=[];ts=[];pw.value='';clearVerdict();
  $('tabE').setAttribute('aria-pressed',m==='enroll');
  $('tabV').setAttribute('aria-pressed',m==='verify');
  $('verifyOpts').classList.toggle('hide',m!=='verify');
  $('histS').classList.toggle('hide',m!=='verify');
  $('lab').textContent=m==='enroll'?'Enrollment 1 of 3: type a passphrase (e.g. script wars 2026) and press Enter.':'Type your passphrase with your usual rhythm and press Enter.';
  if(!keepMsg){if(m==='verify'&&!profile){say('No profile yet. Enroll first.',false)}else say('Ready.',null)}
  steps();profInfo();
  if(!keepMsg){renderLive();setMatch(null)}
  pw.focus();
}
$('tabE').onclick=function(){setMode('enroll')};
$('tabV').onclick=function(){setMode('verify')};
$('clr').onclick=function(){reset();pw.focus()};
$('reset').onclick=function(){try{localStorage.removeItem(KEY)}catch(e){}profile=null;setMode('enroll');say('Profile cleared.',null)};
function tolUI(){$('tolv').textContent=$('tol').value;$('need').textContent=100-$('tol').value;$('needNum').textContent=(100-$('tol').value)+'%';$('thresh').style.left=(100-$('tol').value)+'%'}
$('tol').oninput=tolUI;
$('mode').onclick=function(){normalized=!normalized;this.setAttribute('aria-pressed',normalized);this.textContent='Normalized Rhythm Mode: '+(normalized?'on (relative speed)':'off (Strict ms)')};
tolUI();
setMode(profile?'verify':'enroll');
})();
